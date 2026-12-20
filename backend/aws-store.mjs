import {DynamoDBClient} from '@aws-sdk/client-dynamodb'
import {DynamoDBDocumentClient,DeleteCommand,GetCommand,PutCommand,ScanCommand,TransactWriteCommand,UpdateCommand} from '@aws-sdk/lib-dynamodb'
import {randomUUID} from 'node:crypto'
import {fault,bookable} from './data.mjs'

const db=DynamoDBDocumentClient.from(new DynamoDBClient({}),{marshallOptions:{removeUndefinedValues:true}})
const TableName=process.env.TABLE_NAME
const key=(kind,id)=>({pk:`${kind}#${id}`})
const strip=({pk,...rest})=>rest

async function get(kind,id){
 const out=await db.send(new GetCommand({TableName,Key:key(kind,id),ConsistentRead:true}))
 return out.Item||null
}

async function scanPrefix(prefix){
 const items=[];let cursor
 do{
  const page=await db.send(new ScanCommand({
   TableName,
   ExclusiveStartKey:cursor,
   ConsistentRead:true,
   FilterExpression:'begins_with(pk,:p)',
   ExpressionAttributeValues:{':p':prefix}
  }))
  items.push(...(page.Items||[]).map(strip))
  cursor=page.LastEvaluatedKey
 }while(cursor)
 return items
}

async function patchItem(kind,id,change,{trackGate=false}={}){
 for(let attempt=0;attempt<4;attempt++){
  const current=await get(kind,id)
  if(!current)throw fault(404,`${kind} not found.`)
  const {expectedSeats,...edits}=change
  if(expectedSeats!==undefined&&current.seats!==expectedSeats)throw fault(409,'Seat count changed. Refresh the trip.')
  const next={...edits,updatedAt:new Date(Math.max(Date.now(),Date.parse(current.updatedAt||0)+1)).toISOString()}
  if(trackGate&&change.gate&&change.gate!==current.gate)next.previousGate=current.gate
  const entries=Object.entries(next)
  const names=Object.fromEntries(entries.map(([name],i)=>['#k'+i,name]))
  const values={':old':current.updatedAt||'',...Object.fromEntries(entries.map(([,v],i)=>[':v'+i,v]))}
  try{
   const {Attributes}=await db.send(new UpdateCommand({
    TableName,
    Key:key(kind,id),
    UpdateExpression:'SET '+entries.map((_,i)=>`#k${i}=:v${i}`).join(', '),
    ConditionExpression:'attribute_exists(pk) AND (attribute_not_exists(updatedAt) OR updatedAt=:old)'+(expectedSeats===undefined?'':' AND seats=:priorSeats'),
    ExpressionAttributeNames:names,
    ExpressionAttributeValues:expectedSeats===undefined?values:{...values,':priorSeats':expectedSeats},
    ReturnValues:'ALL_NEW'
   }))
   return strip(Attributes)
  }catch(e){
   if(e.name!=='ConditionalCheckFailedException')throw e
  }
 }
 throw fault(409,'Another operator changed this record concurrently. Refresh and try again.')
}

function replay(prior,tripId,user){
 if(prior.userId!==(user?.id||'guest')||prior.tripId!==tripId)throw fault(409,'Request ID already used.')
 return strip(prior)
}

export const awsStore={
 // Keep logout effective across concurrent Lambda instances.
 async isRevoked(id){return !!(await get('revoked',id))},
 async revoke(id,expiresAt){
  await db.send(new PutCommand({TableName,Item:{...key('revoked',id),expiresAt}}))
 },
 // Users
 listUsers:()=>scanPrefix('user#'),
 async getUserById(id){
  const item=await get('user',id)
  return item?strip(item):null
 },
 async getUserByEmail(email){
  const map=await get('email',String(email||'').toLowerCase())
  if(!map?.userId)return null
  const item=await get('user',map.userId)
  return item?strip(item):null
 },
 async createUser(user){
  const email=user.email.toLowerCase()
  const record={...user,email}
  try{
   await db.send(new TransactWriteCommand({
    TransactItems:[
     {Put:{TableName,Item:{...key('email',email),userId:record.id},ConditionExpression:'attribute_not_exists(pk)'}},
     {Put:{TableName,Item:{...key('user',record.id),...record},ConditionExpression:'attribute_not_exists(pk)'}}
    ]
   }))
   return record
  }catch(e){
   if(['TransactionCanceledException','ConditionalCheckFailedException'].includes(e.name)){
    throw fault(409,'An account with that email already exists.')
   }
   throw e
  }
 },
 updateUser:(id,change)=>patchItem('user',id,change),

 // Venues
 listVenues:()=>scanPrefix('venue#'),

 // Trips
 list:()=>scanPrefix('trip#'),
 listTrips:()=>scanPrefix('trip#'),
 async getTrip(id){const t=await get('trip',id);return t?strip(t):null},
 async createTrip(trip){
  const record={...trip,updatedAt:new Date().toISOString()}
  try{
   await db.send(new PutCommand({TableName,Item:{...key('trip',record.id),...record},ConditionExpression:'attribute_not_exists(pk)'}))
   return record
  }catch(e){
   if(e.name==='ConditionalCheckFailedException')throw fault(409,'A trip with that ID already exists.')
   throw e
  }
 },
 patch:(id,change)=>patchItem('trip',id,change,{trackGate:true}),

 // Reservations
 async reserve(tripId,id,user=null){
  for(let attempt=0;attempt<4;attempt++){
   const prior=await get('reservation',id)
   if(prior)return replay(prior,tripId,user)
   if(user&&attempt===0){
    const previous=await awsStore.listUserReservations(user.id)
    const active=previous.find(r=>r.status==='reserved')
    if(active)return replay(active,tripId,user)
   }
   const reservation={
    id,
    tripId,
    passCode:randomUUID().slice(0,8).toUpperCase(),
    status:'reserved',
    userId:user?.id||'guest',
    userName:user?.name||'Demo Rider',
    userEmail:user?.email||'guest@afterfest.demo',
    userRole:user?.role||'attendee',
    createdAt:new Date().toISOString()
   }
   try{
    await db.send(new TransactWriteCommand({
     TransactItems:[
      {Update:{
       TableName,
       Key:key('trip',tripId),
       UpdateExpression:'SET seats = seats - :one',
       ConditionExpression:'seats >= :one AND #status IN (:scheduled,:delayed,:boarding)',
       ExpressionAttributeNames:{'#status':'status'},
       ExpressionAttributeValues:{':one':1,':scheduled':'scheduled',':delayed':'delayed',':boarding':'boarding'}
      }},
      ...(user?[{Put:{TableName,Item:{...key('active',user.id),reservationId:id},ConditionExpression:'attribute_not_exists(pk)'}}]:[]),
      {Put:{TableName,Item:{...key('code',reservation.passCode),reservationId:id},ConditionExpression:'attribute_not_exists(pk)'}},
      {Put:{TableName,Item:{...key('reservation',id),...reservation},ConditionExpression:'attribute_not_exists(pk)'}}
     ]
    }))
    return reservation
   }catch(e){
    if(!['TransactionCanceledException','TransactionConflictException'].includes(e.name))throw e
    const committed=await get('reservation',id)
    if(committed)return replay(committed,tripId,user)
    if(user&&await get('active',user.id))throw fault(409,'Release your current seat before reserving another.')
    const t=await get('trip',tripId)
    if(!t)throw fault(404,'Departure not found.')
    if(!bookable(t))throw fault(409,'No seats remain on this departure.')
    await new Promise(r=>setTimeout(r,30*(attempt+1)))
   }
  }
  throw fault(503,'Board is busy. Retry the reservation.')
 },
 async cancelReservation(id,actor){
  const r=await get('reservation',id)
  if(!r)throw fault(404,'Reservation not found.')
  if(actor&&actor.role!=='admin'&&actor.role!=='dispatcher'&&r.userId!==actor.id)throw fault(403,'Cannot cancel another user’s reservation.')
  if(r.status==='cancelled')return strip(r)
  if(r.status==='boarded')throw fault(409,'Boarded passengers cannot cancel a pass.')
  const cancelledAt=new Date().toISOString()
  await db.send(new TransactWriteCommand({
   TransactItems:[
    {Update:{
     TableName,
     Key:key('reservation',id),
     UpdateExpression:'SET #status = :cancelled, cancelledAt = :now',
     ConditionExpression:'#status = :reserved AND tripId = :trip',
     ExpressionAttributeNames:{'#status':'status'},
     ExpressionAttributeValues:{':trip':r.tripId,':cancelled':'cancelled',':reserved':'reserved',':now':cancelledAt}
    }},
    {Update:{
     TableName,
     Key:key('trip',r.tripId),
     ConditionExpression:'seats < #cap',ExpressionAttributeNames:{'#cap':'capacity'},
     UpdateExpression:'SET seats = seats + :one',
     ExpressionAttributeValues:{':one':1}
    }},
    {Delete:{TableName,Key:key('active',r.userId),ConditionExpression:'attribute_not_exists(pk) OR reservationId=:id',ExpressionAttributeValues:{':id':id}}}
   ]
  }))
  return {...strip(r),status:'cancelled',cancelledAt}
 },
 listReservations:()=>scanPrefix('reservation#'),
 async listUserReservations(userId){
  const all=await scanPrefix('reservation#')
  return all.filter(r=>r.userId===userId)
 },
 async getReservation(id){const r=await get('reservation',id);return r?strip(r):null},
 async checkInReservation(codeOrId,actor,expectedTrip){
  const needle=String(codeOrId||'').trim().toUpperCase()
  const all=await scanPrefix('reservation#')
  const r=all.find(x=>(x.passCode||'').toUpperCase()===needle)||all.find(x=>x.id.toUpperCase()===needle)
  if(expectedTrip&&r&&r.tripId!==expectedTrip)throw fault(409,'This pass belongs to another departure.')
  if(!r)throw fault(404,'Boarding pass not found.')
  if(r.status==='cancelled')throw fault(409,'This boarding pass was cancelled.')
  if(r.status==='boarded')throw fault(409,'Passenger already boarded at '+r.boardedAt)
  const boardedAt=new Date().toISOString()
  const boardedBy=actor?.name||'Dispatcher'
  await db.send(new TransactWriteCommand({TransactItems:[
   {Update:{TableName,Key:key('reservation',r.id),
    UpdateExpression:'SET #status = :b, boardedAt = :at, boardedBy = :by',
    ConditionExpression:'#status = :res AND tripId = :trip',
    ExpressionAttributeNames:{'#status':'status'},
    ExpressionAttributeValues:{':b':'boarded',':res':'reserved',':at':boardedAt,':by':boardedBy,':trip':r.tripId}}},
   {Delete:{TableName,Key:key('active',r.userId),ConditionExpression:'attribute_not_exists(pk) OR reservationId=:id',ExpressionAttributeValues:{':id':r.id}}}
  ]}))
  return {...r,status:'boarded',boardedAt,boardedBy}
 },
 async reassignReservation(id,toTripId){
  const r=await get('reservation',id)
  if(!r)throw fault(404,'Reservation not found.')
  if(r.status!=='reserved')throw fault(409,'Only active reservations can be reassigned.')
  if(r.tripId===toTripId)return strip(r)
  const newTrip=await get('trip',toTripId)
  if(!newTrip)throw fault(404,'Destination trip not found.')
  if(!bookable(newTrip))throw fault(409,'Target shuttle has no available seats.')
  const now=new Date().toISOString()
  await db.send(new TransactWriteCommand({
   TransactItems:[
    {Update:{TableName,Key:key('trip',toTripId),UpdateExpression:'SET seats = seats - :one',ConditionExpression:'seats >= :one AND #status IN (:s,:d,:b)',ExpressionAttributeNames:{'#status':'status'},ExpressionAttributeValues:{':one':1,':s':'scheduled',':d':'delayed',':b':'boarding'}}},
    {Update:{TableName,Key:key('trip',r.tripId),UpdateExpression:'SET seats = seats + :one',ConditionExpression:'seats < #cap',ExpressionAttributeNames:{'#cap':'capacity'},ExpressionAttributeValues:{':one':1}}},
    {Update:{TableName,Key:key('reservation',id),UpdateExpression:'SET previousTripId = :old, tripId = :new, reassignedAt = :now',ConditionExpression:'#status = :res AND tripId = :old',ExpressionAttributeNames:{'#status':'status'},ExpressionAttributeValues:{':old':r.tripId,':new':toTripId,':now':now,':res':'reserved'}}}
   ]
  }))
  return {...strip(r),previousTripId:r.tripId,tripId:toTripId,reassignedAt:now}
 },

 // Events & RSVPs
 listEvents:()=>scanPrefix('event#'),
 async getEvent(id){const e=await get('event',id);return e?strip(e):null},
 async createEvent(event){
  const record={...event,rsvpCount:event.rsvpCount||0,updatedAt:new Date().toISOString()}
  await db.send(new PutCommand({TableName,Item:{...key('event',record.id),...record}}))
  return record
 },
 patchEvent:(id,change)=>patchItem('event',id,change),
 async deleteEvent(id){
  await db.send(new DeleteCommand({TableName,Key:key('event',id)}))
  return {deleted:true,id}
 },
 async toggleRsvp(eventId,user){
  const e=await get('event',eventId)
  if(!e)throw fault(404,'Event not found.')
  const rsvpId=`${eventId}#${user.id}`
  const existing=await get('rsvp',rsvpId)
  if(existing){
   await db.send(new TransactWriteCommand({
    TransactItems:[
     {Delete:{TableName,Key:key('rsvp',rsvpId)}},
     {Update:{TableName,Key:key('event',eventId),UpdateExpression:'SET rsvpCount = rsvpCount - :one',ConditionExpression:'rsvpCount > :zero',ExpressionAttributeValues:{':one':1,':zero':0}}}
    ]
   }))
   return {eventId,rsvped:false,rsvpCount:Math.max(0,(e.rsvpCount||1)-1)}
  }
  if(e.status==='cancelled'||e.status==='completed')throw fault(409,'RSVP is closed for this event.')
  const record={id:rsvpId,eventId,userId:user.id,userName:user.name,userEmail:user.email,userPassId:user.passId,checkedIn:false,createdAt:new Date().toISOString()}
  await db.send(new TransactWriteCommand({
   TransactItems:[
    {Put:{TableName,Item:{...key('rsvp',rsvpId),...record},ConditionExpression:'attribute_not_exists(pk)'}},
    {Update:{TableName,Key:key('event',eventId),UpdateExpression:'SET rsvpCount = if_not_exists(rsvpCount,:zero) + :one',ExpressionAttributeValues:{':one':1,':zero':0}}}
   ]
  }))
  return {eventId,rsvped:true,rsvpCount:(e.rsvpCount||0)+1,rsvp:record}
 },
 async listUserRsvps(userId){
  const all=await scanPrefix('rsvp#')
  return all.filter(r=>r.userId===userId)
 },
 async listEventRsvps(eventId){
  const all=await scanPrefix('rsvp#')
  return all.filter(r=>r.eventId===eventId)
 },
 async checkInEventPass(eventId,passId){
  const e=await get('event',eventId)
  if(!e)throw fault(404,'Event not found.')
  const needle=String(passId||'').trim().toUpperCase()
  const users=await scanPrefix('user#')
  const user=users.find(u=>(u.passId||'').toUpperCase()===needle||u.email.toUpperCase()===needle)
  if(!user)throw fault(404,'No registered attendee matches that pass ID or email.')
  const rsvpId=`${eventId}#${user.id}`
  const existing=await get('rsvp',rsvpId)
  if(existing?.checkedIn)throw fault(409,`${user.name} already checked in to this event.`)
  const now=new Date().toISOString()
  if(!existing){
   const record={id:rsvpId,eventId,userId:user.id,userName:user.name,userEmail:user.email,userPassId:user.passId,checkedIn:true,checkedInAt:now,createdAt:now}
   await db.send(new TransactWriteCommand({
    TransactItems:[
     {Put:{TableName,Item:{...key('rsvp',rsvpId),...record},ConditionExpression:'attribute_not_exists(pk)'}},
     {Update:{TableName,Key:key('event',eventId),UpdateExpression:'SET rsvpCount = if_not_exists(rsvpCount,:zero) + :one',ExpressionAttributeValues:{':one':1,':zero':0}}}
    ]
   }))
   return record
  }
  const {Attributes}=await db.send(new UpdateCommand({
   TableName,
   Key:key('rsvp',rsvpId),
   UpdateExpression:'SET checkedIn = :true, checkedInAt = :now',
   ExpressionAttributeValues:{':true':true,':now':now},
   ReturnValues:'ALL_NEW'
  }))
  return strip(Attributes)
 },

 // Announcements
 async listAnnouncements(){
  const items=await scanPrefix('announcement#')
  return items.sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''))
 },
 async createAnnouncement(ann){
  const record={...ann,id:ann.id||'ann-'+randomUUID().slice(0,8),createdAt:new Date().toISOString()}
  await db.send(new PutCommand({TableName,Item:{...key('announcement',record.id),...record}}))
  return record
 },
 async deleteAnnouncement(id){
  await db.send(new DeleteCommand({TableName,Key:key('announcement',id)}))
  return {deleted:true,id}
 },

 // Surge Requests
 async listSurgeRequests(){
  const items=await scanPrefix('surge#')
  return items.sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''))
 },
 async createSurgeRequest(req){
  const record={...req,id:req.id||'surge-'+randomUUID().slice(0,6),status:'pending',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}
  await db.send(new PutCommand({TableName,Item:{...key('surge',record.id),...record}}))
  return record
 },
 async resolveSurgeRequest(id,resolution){
  const s=await get('surge',id)
  if(!s)throw fault(404,'Surge request not found.')
  if(s.status!=='pending')throw fault(409,'Surge request was already handled.')
  return patchItem('surge',id,resolution)
 },

 // Audit Log
 async appendAudit(entry){
  const ts=Date.now()
  const record={id:`aud-${ts}-${randomUUID().slice(0,6)}`,...entry,createdAt:new Date(ts).toISOString()}
  await db.send(new PutCommand({TableName,Item:{...key('audit',record.id),...record}}))
  return record
 },
 async listAudit(limit=100){
  const items=await scanPrefix('audit#')
  return items.sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||'')).slice(0,limit)
 }
}
