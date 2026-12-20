import {spawnSync} from 'node:child_process'
import {seed,seedVenues,seedEvents,seedAnnouncements,seedSurgeRequests,seedUsers,seedAudit} from './data.mjs'

const [table,region]=process.argv.slice(2)
if(!table||!region){
 console.error('Usage: node seed-aws.mjs TABLE_NAME REGION')
 process.exit(2)
}

function toAttr(v){
 if(typeof v==='number')return {N:String(v)}
 if(typeof v==='boolean')return {BOOL:v}
 return {S:String(v)}
}

function putIfMissing(pk,record,label){
 const item=Object.fromEntries(Object.entries({...record,pk}).map(([k,v])=>[k,toAttr(v)]))
 const r=spawnSync('aws',[
  'dynamodb','put-item',
  '--table-name',table,
  '--region',region,
  '--item',JSON.stringify(item),
  '--condition-expression','attribute_not_exists(pk)'
 ],{encoding:'utf8'})
 if(r.error)throw r.error
 if(r.status===0)console.log(`Seeded ${label}`)
 else if(r.stderr.includes('ConditionalCheckFailedException'))console.log(`Exists: ${label}`)
 else{
  console.error(`Failed ${label}:`,r.stderr)
  process.exit(1)
 }
}

for(const v of seedVenues())putIfMissing(`venue#${v.id}`,v,`venue:${v.id}`)
for(const t of seed())putIfMissing(`trip#${t.id}`,t,`trip:${t.id}`)
for(const e of seedEvents())putIfMissing(`event#${e.id}`,e,`event:${e.id}`)
for(const a of seedAnnouncements())putIfMissing(`announcement#${a.id}`,a,`announcement:${a.id}`)
for(const s of seedSurgeRequests())putIfMissing(`surge#${s.id}`,s,`surge:${s.id}`)
for(const u of seedUsers()){
 putIfMissing(`user#${u.id}`,u,`user:${u.email}`)
 putIfMissing(`email#${u.email.toLowerCase()}`,{userId:u.id},`email:${u.email}`)
}
for(const log of seedAudit())putIfMissing(`audit#${log.id}`,log,`audit:${log.id}`)

console.log('Done seeding AfterFest Enterprise table.')
