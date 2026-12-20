// Self-contained functional load test. No configurable host or production traffic.
import {createServer} from 'node:http'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {randomBytes} from 'node:crypto'
import {memory} from './data.mjs'
import {makeApi} from './api.mjs'
import {signToken} from './auth.mjs'

const store=memory()
const jwtSecret=randomBytes(32).toString('hex')
const route=makeApi(store,{hosted:true,jwtSecret})
const server=createServer(async(req,res)=>{
 let body=''
 for await(const part of req)body+=part
 const result=await route(req.method,req.url,req.headers,body)
 res.writeHead(result.statusCode,result.headers)
 res.end(result.body)
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
async function batch(count,width,fn){
 const start=performance.now(),ms=[],results=[]
 let cursor=0
 await Promise.all(Array.from({length:width},async()=>{
  while(cursor<count){
   const n=cursor++,t=performance.now()
   const r=await fn(n)
   results[n]={status:r.status,...await r.json()}
   ms.push(performance.now()-t)
  }
 }))
 ms.sort((a,b)=>a-b)
 const duration=performance.now()-start
 console.log(JSON.stringify({count,width,elapsedMs:Math.round(duration),rps:Math.round(count*1000/duration),p50ms:+ms[Math.ceil(count*.5)-1].toFixed(1),p95ms:+ms[Math.ceil(count*.95)-1].toFixed(1),responses:results.reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{})}))
 return results
}
try{
 const tokens=[]
 for(let i=0;i<50;i++){
  const id='fixture-'+i
  await store.createUser({id,role:'student',email:id+'@example.invalid',name:id,active:true})
  tokens.push(signToken({sub:id},jwtSecret).token)
 }
 const reads=await batch(1000,20,()=>fetch(base+'/api/board'))
 assert.ok(reads.every(x=>x.trips.length===6&&x.events.length===8&&x.venues.length===10))
 for(const [tripId,seats] of [['metro-2040',1],['metro-2105',8]]){
  const bookings=await batch(50,50,i=>fetch(base+'/api/reservations',{method:'POST',headers:{authorization:'Bearer '+tokens[i],'content-type':'application/json'},body:JSON.stringify({tripId,requestId:tripId+'-'+i})}))
  assert.equal(bookings.filter(x=>x.status===200).length,seats)
  assert.equal(bookings.filter(x=>x.status===409).length,50-seats)
  assert.equal((await store.getTrip(tripId)).seats,0)
  for(const [i,b] of bookings.entries())if(b.status===200){
   const cancel=await fetch(base+'/api/reservations/'+b.reservation.id,{method:'DELETE',headers:{authorization:'Bearer '+tokens[i]}})
   assert.equal(cancel.status,200)
   await cancel.text()
  }
  assert.equal((await store.getTrip(tripId)).seats,seats)
  console.log(tripId,'restored',seats)
 }
}finally{server.close();server.closeAllConnections()}
