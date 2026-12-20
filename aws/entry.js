// Compiled into the CloudFormation Lambda together with the app and static assets.
const {randomBytes,createHmac} = require('node:crypto')
const {DynamoDBClient} = require('@aws-sdk/client-dynamodb')
const {DynamoDBDocumentClient,GetCommand,TransactWriteCommand,UpdateCommand} = require('@aws-sdk/lib-dynamodb')
const data = require('./data.mjs')
const {makeApi} = require('./api.mjs')
const {awsStore} = require('./aws-store.mjs')
const {gunzipSync} = require('node:zlib')
const assets = require('./assets')
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}))
const TableName = process.env.TABLE_NAME
const Key = {pk:'private#installation'}
const derive = (key,label) => createHmac('sha256',key).update(label).digest('base64url')
const initialPassword = (key,email) => derive(key,'initial/'+email).slice(0,24)
const readSetup = async () => (await db.send(new GetCommand({TableName,Key,ConsistentRead:true}))).Item

// One transaction makes concurrent cold starts safe and preserves edits on redeploy.
async function start() {
  let setup = await readSetup()
  if (!setup) {
    const key = randomBytes(32).toString('hex')
    const rows = [{...Key,key}]
    for (const [kind,list] of Object.entries({
      venue:data.seedVenues(), trip:data.seed(), event:data.seedEvents(),
      announcement:data.seedAnnouncements(), surge:data.seedSurgeRequests(), audit:data.seedAudit()
    })) for (const row of list) rows.push({...row,pk:kind+'#'+row.id})
    for (const user of data.seedUsers(a=>initialPassword(key,a.email))) {
      rows.push({...user,pk:'user#'+user.id},{pk:'email#'+user.email,userId:user.id})
    }
    try {
      await db.send(new TransactWriteCommand({TransactItems:rows.map(Item=>({
        Put:{TableName,Item,ConditionExpression:'attribute_not_exists(pk)'}
      }))}))
      setup=rows[0]
    } catch (error) {
      setup = await readSetup()
      if (!setup) throw error
    }
  }
  if (!setup.key) throw Error('Invalid installation')
  return {key:setup.key,route:makeApi(awsStore,{
    hosted:true,showDemoAccounts:false,jwtSecret:derive(setup.key,'session')
  })}
}

let ready
const controls={
  'content-security-policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'",
  'strict-transport-security':'max-age=31536000',
  'x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer',
  'permissions-policy':'camera=(), microphone=(), geolocation=()'
}
async function handle(event) {
  const http = event.requestContext?.http
  // Only a separate IAM-authorized Lambda invocation can request the initial logins.
  // HTTP API v2 always wraps client data inside body/headers/queryStringParameters.
  const owner = !event.requestContext && event.action==='initial-logins'
  if (!http && !owner) throw Error('Expected HTTP API v2 event')
  const path = event.rawPath
  if (http && !path.startsWith('/api/')) {
    const file = /^\/(login|rider|organizer|dispatcher|admin)?\/?$/.test(path)?'/index.html':path
    if (!['GET','HEAD'].includes(http.method) || !Object.hasOwn(assets,file))
      return {statusCode:404,body:'Not found'}
    const [type,compressed]=assets[file]
    return {statusCode:200,headers:{
      'content-type':type+'; charset=utf-8',
      'x-content-type-options':'nosniff',
      'x-frame-options':'DENY',
      'referrer-policy':'no-referrer',
      'cache-control':file==='/index.html'?'no-store':'public, max-age=86400, immutable'
    },body:http.method==='HEAD'?'':gunzipSync(Buffer.from(compressed,'base64')).toString()}
  }
  ready ??= start().catch(error=>{ ready=undefined; throw error })
  const {key,route}=await ready
  if (owner) return data.DEMO_ACCOUNTS.map(({role,email})=>({role,email,password:initialPassword(key,email)}))
  const body = event.isBase64Encoded?Buffer.from(event.body||'','base64').toString():event.body||''
  if(Buffer.byteLength(body)>16384)return {statusCode:413,body:JSON.stringify({error:'Request too large.'})}
  if(http.sourceIp&&http.method==='POST'&&['/api/auth/login','/api/auth/register'].includes(path)){
    // Shared across cold starts, with a short TTL. No source address in the table.
    const minute=Math.floor(Date.now()/60000)
    const limit=path.endsWith('login')?30:12
    try {
      await db.send(new UpdateCommand({TableName,
        Key:{pk:'limit#'+derive(key,[http.sourceIp,minute,path].join('/'))},
        UpdateExpression:'SET expiresAt = :end ADD #n :one',
        ConditionExpression:'attribute_not_exists(#n) OR #n < :max',
        ExpressionAttributeNames:{'#n':'attempts'},
        ExpressionAttributeValues:{':max':limit,':one':1,':end':(minute+2)*60}
      }))
    } catch(error) {
      if(error.name!=='ConditionalCheckFailedException')throw error
      return {statusCode:429,headers:{'retry-after':'60'},body:JSON.stringify({error:'Please wait a minute before trying again.'})}
    }
  }
  return route(http.method,path,event.headers||{},body)
}

exports.handler=async(event)=>{
  const result=await handle(event)
  if(!event.requestContext?.http)return result
  return {...result,headers:{'cache-control':'no-store','content-type':'application/json; charset=utf-8',...result.headers,...controls}}
}
