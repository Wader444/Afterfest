import assert from 'node:assert/strict'
const base=new URL(process.argv[2]).origin
const read=async path=>{
  const r=await fetch(new URL(path,base),{signal:AbortSignal.timeout(25000)})
  assert.equal(r.status,200,path+' HTTP '+r.status)
  return r
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
for(let i=0;i<6;i++){
  try {
    const health=await (await read('/api/health')).json()
    assert.equal(health.hosted,true)
    assert.equal(health.status,'ok')
    break
  } catch(e) { if(i===5)throw e; await delay(3000) }
}
const html=await (await read('/login')).text()
assert.match(html,/AfterFest/)
const paths=[...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m=>m[1])
assert.ok(paths.length>=2)
for(const p of [...paths,'/rider','/organizer','/dispatcher','/admin'])await read(p)
for(const [kind,n] of [['trips',6],['venues',10],['events',8]]){
  const result=await (await read('/api/'+kind)).json()
  assert.equal(result[kind].length,n)
}
assert.deepEqual(await (await read('/api/auth/demo-accounts')).json(),{enabled:false,accounts:[]})
assert.equal((await fetch(base+'/api/admin/users')).status,401)
console.log('Verified site, portal routes, assets, hosted API, seeded data and admin login requirement.')
