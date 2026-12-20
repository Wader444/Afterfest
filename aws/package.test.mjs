import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const stack=JSON.parse(readFileSync(new URL('../AfterFest-AWS.json',import.meta.url)))
const source=stack.Resources.App.Properties.Code.ZipFile
const native=createRequire(import.meta.url)

// Exercise the actual packaged handler with a minimal stand-in for DynamoDB.
function database(){
  const rows=new Map()
  class Command {constructor(input){this.input=input}}
  class GetCommand extends Command {}
  class PutCommand extends Command {}
  class UpdateCommand extends Command {}
  class ScanCommand extends Command {}
  class TransactWriteCommand extends Command {}
  const client={async send(cmd){
    const p=cmd.input
    if(cmd instanceof GetCommand)return {Item:rows.get(p.Key.pk)}
    if(cmd instanceof ScanCommand)return {Items:[...rows.values()].filter(x=>x.pk.startsWith(p.ExpressionAttributeValues[':p']))}
    if(cmd instanceof UpdateCommand&&p.Key.pk.startsWith('limit#')){
      const n=rows.get(p.Key.pk)||0
      if(n>=p.ExpressionAttributeValues[':max'])throw Object.assign(Error('Limited'),{name:'ConditionalCheckFailedException'})
      rows.set(p.Key.pk,n+1)
      return {}
    }
    if(cmd instanceof PutCommand){rows.set(p.Item.pk,p.Item);return {}}
    if(cmd instanceof TransactWriteCommand){
      const items=p.TransactItems.map(x=>x.Put.Item)
      assert.ok(items.length<=100)
      assert.equal(new Set(items.map(i=>i.pk)).size,items.length)
      if(items.some(i=>rows.has(i.pk))) throw Error('Conditional put failed')
      for(const i of items)rows.set(i.pk,i)
      return {}
    }
    throw Error('Unexpected database operation')
  }}
  const sdk={DynamoDBClient:class{},DynamoDBDocumentClient:{from:()=>client},GetCommand,ScanCommand,TransactWriteCommand,PutCommand,UpdateCommand}
  return function coldStart(){
    const mod={}
    new Function('exports','require',source)(mod,id=>id.startsWith('@aws-sdk/')?sdk:native(id))
    return mod.handler
  }
}
const http=(fn,rawPath,input,token)=>fn({version:'2.0',rawPath,requestContext:{http:{method:input?'POST':'GET'}},
  headers:token?{authorization:'Bearer '+token}:{},body:input?JSON.stringify(input):''})
const body=res=>JSON.parse(res.body)

test('site, deep links and static assets use the same HTTPS endpoint',async()=>{
  const handler=database()()
  const home=await http(handler,'/')
  for(const route of ['/login','/rider','/organizer','/dispatcher','/admin'])assert.deepEqual(await http(handler,route),home)
  const paths=[...home.body.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m=>m[1])
  assert.ok(paths.some(p=>p.endsWith('.css')) && paths.some(p=>p.endsWith('.js')))
  for(const path of paths){
    const file=await http(handler,path)
    assert.equal(file.statusCode,200)
    assert.equal(file.body,readFileSync(new URL('../frontend/dist'+path,import.meta.url),'utf8'))
  }
  assert.equal((await http(handler,'/assets/missing.js')).statusCode,404)
  assert.equal((await http(handler,'/backend/data.mjs')).statusCode,404)
})
test('concurrent initialization, persistent sign-in, private credentials and all five roles',async()=>{
  const start=database(), a=start(), b=start()
  const [health,trips]=await Promise.all([http(a,'/api/health'),http(b,'/api/trips')])
  assert.equal(body(health).hosted,true)
  assert.equal(body(trips).trips.length,6)
  for(const [kind,n] of [['venues',10],['events',8],['announcements',3]])
    assert.equal(body(await http(a,'/api/'+kind))[kind].length,n)
  assert.deepEqual(body(await http(a,'/api/auth/demo-accounts')),{enabled:false,accounts:[]})
  assert.equal((await http(a,'/api/auth/login',{email:'admin@afterfest.demo',password:'Admin@2026'})).statusCode,401)
  const direct={action:'initial-logins'}
  assert.equal((await http(a,'/api/initial-logins',direct)).statusCode,404)
  assert.equal((await http(a,'/api/admin/users')).statusCode,401)
  const accounts=await a(direct)
  assert.equal(new Set(accounts.map(it=>it.password)).size,5)
  assert.deepEqual(await b(direct),accounts)
  const c=start()
  for(const account of accounts){
    const result=await http(a,'/api/auth/login',account)
    assert.equal(result.statusCode,200)
    const {token,user}=body(result)
    assert.equal(user.role,account.role)
    assert.equal(user.passwordHash,undefined)
    assert.equal(body(await http(c,'/api/auth/me',null,token)).user.role,user.role)
    assert.equal((await http(c,'/api/admin/users',null,token)).statusCode,user.role==='admin'?200:403)
    assert.equal((await http(a,'/api/auth/logout',{},token)).statusCode,200)
    assert.equal((await http(c,'/api/auth/me',null,token)).statusCode,401)
  }
})

test('edge controls, request size and shared registration rate window',async()=>{
 const start=database(), a=start(), b=start()
 for(const path of ['/login','/api/health','/not-found']){
  const {headers}=await http(a,path)
  assert.match(headers['content-security-policy'],/frame-ancestors 'none'/)
  assert.match(headers['strict-transport-security'],/max-age=/)
  assert.equal(headers['x-frame-options'],'DENY')
  assert.equal(headers['x-content-type-options'],'nosniff')
  assert.equal(headers['access-control-allow-origin'],undefined)
 }
 const event={rawPath:'/api/auth/register',requestContext:{http:{sourceIp:'192.0.2.8',method:'POST'}},body:'{}'}
 assert.equal((await a({...event,body:'x'.repeat(16385)})).statusCode,413)
 for(let i=0;i<12;i++)assert.equal((await a(event)).statusCode,400)
 assert.equal((await b(event)).statusCode,429)
})
test('the release scopes its permissions and caps gateway traffic',()=>{
 const resources=stack.Resources
 assert.equal(resources.Stage.Properties.DefaultRouteSettings.ThrottlingRateLimit,15)
 assert.equal(resources.Stage.Properties.DefaultRouteSettings.ThrottlingBurstLimit,40)
 assert.equal(resources.Permission.Properties.Principal,'apigateway.amazonaws.com')
 assert.match(resources.Permission.Properties.SourceArn['Fn::Sub'],/\$\{AWS::AccountId\}:\$\{Api\}/)
 const statements=resources.ExecutionRole.Properties.Policies[0].PolicyDocument.Statement
 assert.deepEqual(statements.map(x=>x.Resource['Fn::GetAtt'][0]),['Board','Logs'])
 assert.ok(statements.every(x=>x.Action.every(a=>!a.includes('*'))))
 assert.equal(resources.Logs.Properties.RetentionInDays,7)
})
