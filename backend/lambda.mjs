import {makeApi} from './api.mjs'
import {awsStore} from './aws-store.mjs'

const route=makeApi(awsStore,{
 hosted:true,
 jwtSecret:process.env.JWT_SECRET,
 riderCode:process.env.RIDER_CODE,
 dispatcherCode:process.env.DISPATCHER_CODE,
 showDemoAccounts:process.env.SHOW_DEMO_ACCOUNTS==='true'
})

export async function handler(event){
 const headers=Object.fromEntries(Object.entries(event.headers??{}).map(([k,v])=>[k.toLowerCase(),v]))
 const body=event.isBase64Encoded?Buffer.from(event.body??'','base64').toString('utf8'):(event.body??'')
 return route(event.requestContext.http.method,event.rawPath,headers,body)
}
