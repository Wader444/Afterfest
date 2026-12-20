import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {memory} from './data.mjs'
import {makeApi} from './api.mjs'

const origin=process.env.FRONTEND_ORIGIN
const showDemoAccounts=process.env.SHOW_DEMO_ACCOUNTS!=='false'
const port=Number(process.env.PORT||8787)
const host=process.env.HOST||'127.0.0.1'

const handler=makeApi(memory(),{
 jwtSecret:process.env.JWT_SECRET||'afterfest-local-dev-secret-change-in-prod-2026',
 dispatcherCode:process.env.DISPATCHER_CODE||'dispatch-demo',
 riderCode:process.env.RIDER_CODE,
 hosted:false,
 showDemoAccounts
})

const MIME={
 '.html':'text/html; charset=utf-8',
 '.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8',
 '.svg':'image/svg+xml',
 '.png':'image/png',
 '.jpg':'image/jpeg',
 '.ico':'image/x-icon',
 '.json':'application/json; charset=utf-8',
 '.woff2':'font/woff2'
}

http.createServer(async(req,res)=>{
 try{
  if(origin){
   res.setHeader('access-control-allow-origin',origin)
   res.setHeader('access-control-allow-headers','content-type, authorization')
   res.setHeader('access-control-allow-methods','GET, POST, PATCH, DELETE, OPTIONS')
  }
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
  const path=new URL(req.url,'http://localhost').pathname

  // API routes
  if(path.startsWith('/api/')){
   let body=''
   for await(const chunk of req){
    body+=chunk
    if(body.length>16384){
     res.writeHead(413,{'content-type':'application/json'})
     return res.end(JSON.stringify({error:'Request payload too large.'}))
    }
   }
   const out=await handler(req.method,path,req.headers,body)
   res.writeHead(out.statusCode,out.headers)
   return res.end(out.body)
  }

  // Static assets & SPA fallback
  if(req.method==='GET'||req.method==='HEAD'){
   const isAsset=/^\/assets\/[a-zA-Z0-9_.-]+\.(js|css|svg|png|jpg|woff2)$/.test(path)
   const file=isAsset?path.slice(1):'index.html'
   try{
    const bytes=await readFile(new URL('../frontend/dist/'+file,import.meta.url))
    const type=MIME[extname(file)]||'application/octet-stream'
    res.writeHead(200,{
     'content-type':type,
     'x-content-type-options':'nosniff',
     'cache-control':isAsset?'public, max-age=86400':'no-store'
    })
    return res.end(req.method==='HEAD'?undefined:bytes)
   }catch(e){
    if(e.code!=='ENOENT')throw e
   }
  }

  res.writeHead(404,{'content-type':'application/json'})
  res.end(JSON.stringify({error:'Not found.'}))
 }catch{
  if(!res.headersSent)res.writeHead(400)
  res.end()
 }
}).listen(port,host,()=>{
 console.log(`AfterFest Enterprise local server: http://${host}:${port}`)
 console.log('Role portals: /login  |  /rider  |  /organizer  |  /dispatcher  |  /admin')
 if(showDemoAccounts){
  console.log('Seeded demo logins: student/attendee/organizer/dispatcher/admin @afterfest.demo')
 }
})
