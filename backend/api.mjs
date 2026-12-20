import {randomUUID,timingSafeEqual} from 'node:crypto'
import {hashPassword,verifyPassword,signToken,verifyToken,generateTempPassword,publicUser,ROLES,RIDER_ROLES} from './auth.mjs'
import {fault,TRIP_STATUSES,EVENT_STATUSES,GATES,DEMO_ACCOUNTS} from './data.mjs'

const identifier=/^[a-zA-Z0-9_-]{1,90}$/
const timeRegex=/^([01]\d|2[0-3]):[0-5]\d$/
const emailRegex=/^[^\s@]+@[^\s@]+\.[^\s@]+$/

const matchBearer=(headers,code)=>{
 if(!code)return false
 const actual=Buffer.from(headers.authorization??'')
 const expected=Buffer.from('Bearer '+code)
 return actual.length===expected.length&&timingSafeEqual(actual,expected)
}

export const makeApi=(store,{
 jwtSecret='afterfest-local-dev-secret-change-in-prod-2026',
 riderCode,
 dispatcherCode,
 hosted=false,
 showDemoAccounts=!hosted
}={})=>{
 const revokedJtis=new Set()

 const json=(statusCode,body)=>({
  statusCode,
  headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'},
  body:JSON.stringify(body)
 })

 const extractToken=headers=>{
  const h=headers.authorization??headers.Authorization??''
  if(!h.startsWith('Bearer '))return ''
  return h.slice(7).trim()
 }

 async function authenticate(headers){
  const token=extractToken(headers)
  if(!token)throw fault(401,'Sign in required. Please log in with your credentials.')
  const claims=verifyToken(token,jwtSecret)
  if(!claims||revokedJtis.has(claims.jti)||await store.isRevoked?.(claims.jti))throw fault(401,'Session expired or invalid. Please sign in again.')
  const user=await store.getUserById(claims.sub)
  if(!user||!user.active)throw fault(401,'Account is inactive or no longer exists.')
  return {user,claims}
 }

 async function requireRoles(headers,allowedRoles,{legacyCode}={}){
  if(legacyCode&&matchBearer(headers,legacyCode)){
   return {user:{id:'legacy',name:'Legacy Token',email:'legacy@afterfest.demo',role:allowedRoles[0],active:true},claims:null}
  }
  const session=await authenticate(headers)
  if(!allowedRoles.includes(session.user.role)){
   throw fault(403,`Access restricted. This action requires ${allowedRoles.join(' or ')} credentials.`)
  }
  return session
 }

 const audit=async(actor,action,target,detail)=>{
  try{
   await store.appendAudit({
    action,
    actorName:actor.name,
    actorRole:actor.role,
    actorEmail:actor.email,
    target,
    detail
   })
  }catch(err){
   console.error('Audit write failed:',err.name)
  }
 }

 const parseBody=input=>{
  if(typeof input!=='string'||input.length>16384)throw fault(400,'Invalid request body.')
  let v;try{v=JSON.parse(input)}catch{throw fault(400,'Invalid JSON payload.')}
  if(!v||Array.isArray(v)||typeof v!=='object')throw fault(400,'Expected a JSON object.')
  return v
 }

 return async(method,path,headers={},input='')=>{
  try{
   const h=Object.fromEntries(Object.entries(headers||{}).map(([k,v])=>[k.toLowerCase(),v]))

   // Health check
   if(method==='GET'&&path==='/api/health'){
    return json(200,{status:'ok',service:'afterfest-enterprise',hosted,time:new Date().toISOString()})
   }

   // Demo credentials hint (local/sandbox only)
   if(method==='GET'&&path==='/api/auth/demo-accounts'){
    return json(200,{enabled:!!showDemoAccounts,accounts:showDemoAccounts?DEMO_ACCOUNTS:[]})
   }

   // Authentication
   if(method==='POST'&&path==='/api/auth/login'){
    const {email,password}=parseBody(input)
    if(typeof email!=='string'||typeof password!=='string')throw fault(400,'Email and password are required.')
    const user=await store.getUserByEmail(email.trim().toLowerCase())
    if(!user||!verifyPassword(password,user.passwordHash))throw fault(401,'Invalid email or password.')
    if(!user.active)throw fault(403,'This account has been suspended by an administrator.')
    const {token,expiresAt}=signToken({sub:user.id,role:user.role,email:user.email,name:user.name},jwtSecret)
    await audit(user,'AUTH_LOGIN',user.email,`Signed in to ${user.role} portal.`)
    return json(200,{token,expiresAt,user:publicUser(user)})
   }

   if(method==='POST'&&path==='/api/auth/register'){
    const {name,email,password,role='attendee',organization=''}=parseBody(input)
    if(typeof name!=='string'||name.trim().length<2)throw fault(400,'Enter your full name (at least 2 characters).')
    if(typeof email!=='string'||!emailRegex.test(email.trim()))throw fault(400,'Enter a valid email address.')
    if(typeof password!=='string'||password.length<10||password.length>128)throw fault(400,'Use a password with 10 to 128 characters.')
    if(!RIDER_ROLES.includes(role))throw fault(403,'Self-registration is available only for Attendee and Student accounts. Contact an Admin for staff credentials.')
    const prefix=role==='student'?'STU':'ATT'
    const passId=`AF-${prefix}-${randomUUID().slice(0,4).toUpperCase()}`
    const user=await store.createUser({
     id:`usr-${role}-${randomUUID().slice(0,8)}`,
     email:email.trim().toLowerCase(),
     name:name.trim(),
     role,
     organization:typeof organization==='string'?organization.trim().slice(0,80):(role==='student'?'Campus Student':'Guest Attendee'),
     passId,
     active:true,
     passwordHash:hashPassword(password),
     createdAt:new Date().toISOString()
    })
    const {token,expiresAt}=signToken({sub:user.id,role:user.role,email:user.email,name:user.name},jwtSecret)
    await audit(user,'AUTH_REGISTER',user.email,`Self-registered as ${role} (${passId}).`)
    return json(201,{token,expiresAt,user:publicUser(user)})
   }

   if(method==='GET'&&path==='/api/auth/me'){
    const {user}=await authenticate(h)
    return json(200,{user:publicUser(user)})
   }

   if(method==='POST'&&path==='/api/auth/logout'){
    const claims=verifyToken(extractToken(h),jwtSecret)
    if(claims?.jti){
     if(store.revoke)await store.revoke(claims.jti,claims.exp)
     else revokedJtis.add(claims.jti)
    }
    return json(200,{ok:true})
   }

   // Public Discovery Reads (no PII exposed)
   if(method==='GET'&&path==='/api/board'){
    const [trips,events,venues,announcements]=await Promise.all([
     store.list(),store.listEvents(),store.listVenues(),store.listAnnouncements()
    ])
    return json(200,{trips:trips.sort((a,b)=>a.time.localeCompare(b.time)),
     events:events.sort((a,b)=>a.startTime.localeCompare(b.startTime)),venues,announcements})
   }
   if(method==='GET'&&path==='/api/trips'){
    const trips=(await store.list()).sort((a,b)=>a.time.localeCompare(b.time))
    return json(200,{trips})
   }
   if(method==='GET'&&path==='/api/venues'){
    return json(200,{venues:await store.listVenues()})
   }
   if(method==='GET'&&path==='/api/events'){
    const events=(await store.listEvents()).sort((a,b)=>a.startTime.localeCompare(b.startTime))
    return json(200,{events})
   }
   if(method==='GET'&&path==='/api/announcements'){
    return json(200,{announcements:await store.listAnnouncements()})
   }

   // Authenticated Personal Overview
   if(method==='GET'&&path==='/api/my/overview'){
    const {user}=await authenticate(h)
    const [reservations,rsvps]=await Promise.all([
     store.listUserReservations(user.id),
     store.listUserRsvps(user.id)
    ])
    return json(200,{
     user:publicUser(user),
     reservations:reservations.sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||'')),
     rsvps
    })
   }

   // Reservations (Rider / Student / Admin, plus optional legacy code compatibility)
   if(method==='POST'&&path==='/api/reservations'){
    let actor=null
    const token=extractToken(h)
    if(token&&token.includes('.')){
     const session=await authenticate(h)
     if(!['attendee','student','admin'].includes(session.user.role)){
      throw fault(403,'Only attendee or student accounts can reserve shuttle seats. Use your personal rider account.')
     }
     actor=session.user
    }else if(hosted||riderCode){
     if(!matchBearer(h,riderCode))throw fault(401,'Sign in as a student or attendee to reserve a seat.')
     actor={id:'legacy',name:'Demo Rider',email:'rider@afterfest.demo',role:'attendee'}
    }
    const {tripId,requestId}=parseBody(input)
    if(typeof tripId!=='string'||typeof requestId!=='string'||!identifier.test(tripId)||!identifier.test(requestId)){
     throw fault(400,'Valid trip ID and request ID are required.')
    }
    const reservation=await store.reserve(tripId,requestId,actor)
    if(actor)await audit(actor,'SEAT_RESERVED',tripId,`Reserved pass ${reservation.passCode||reservation.id.slice(-6).toUpperCase()} on ${tripId}.`)
    return json(200,{reservation})
   }

   const resMatch=path.match(/^\/api\/reservations\/([a-zA-Z0-9_-]+)$/)
   if(method==='DELETE'&&resMatch){
    const {user}=await authenticate(h)
    const reservation=await store.cancelReservation(resMatch[1],user)
    await audit(user,'SEAT_CANCELLED',reservation.tripId,`Released pass ${reservation.passCode||reservation.id.slice(-6).toUpperCase()}.`)
    return json(200,{reservation})
   }

   // Dispatcher Manifest & Check-In
   if(method==='GET'&&path==='/api/reservations'){
    await requireRoles(h,['dispatcher','admin'])
    const reservations=(await store.listReservations()).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''))
    return json(200,{reservations})
   }

   if(method==='POST'&&path==='/api/reservations/checkin'){
    const {user}=await requireRoles(h,['dispatcher','admin'])
    const {passCode}=parseBody(input)
    if(typeof passCode!=='string'||!passCode.trim())throw fault(400,'Enter a boarding pass code or ID.')
    const scanned=passCode.trim().match(/^AFTERFEST-PASS:([a-zA-Z0-9_-]+):([a-zA-Z0-9_-]+)$/)
    const reservation=await store.checkInReservation(scanned?.[1]||passCode.trim(),user,scanned?.[2])
    await audit(user,'PASS_BOARDED',reservation.tripId,`Boarded ${reservation.userName} (${reservation.passCode||reservation.id.slice(-6).toUpperCase()}).`)
    return json(200,{reservation})
   }

   const reassignMatch=path.match(/^\/api\/reservations\/([a-zA-Z0-9_-]+)\/reassign$/)
   if(method==='POST'&&reassignMatch){
    const {user}=await requireRoles(h,['dispatcher','admin'])
    const {toTripId}=parseBody(input)
    if(typeof toTripId!=='string'||!identifier.test(toTripId))throw fault(400,'Select a valid target shuttle.')
    const reservation=await store.reassignReservation(reassignMatch[1],toTripId)
    await audit(user,'PASS_REASSIGNED',toTripId,`Moved ${reservation.userName} from ${reservation.previousTripId} to ${toTripId}.`)
    return json(200,{reservation})
   }

   // Trips (Dispatcher / Admin)
   if(method==='POST'&&path==='/api/trips'){
    const {user}=await requireRoles(h,['dispatcher','admin'])
    const p=parseBody(input)
    if(typeof p.destination!=='string'||!p.destination.trim())throw fault(400,'Destination is required.')
    if(typeof p.time!=='string'||!timeRegex.test(p.time))throw fault(400,'Use 24-hour HH:MM departure time.')
    if(!GATES.includes(p.gate))throw fault(400,`Choose one of: ${GATES.join(', ')}.`)
    const capacity=Number(p.capacity??p.seats??20)
    const seats=Number(p.seats??capacity)
    if(!Number.isInteger(capacity)||capacity<1||capacity>120)throw fault(400,'Capacity must be between 1 and 120.')
    if(!Number.isInteger(seats)||seats<0||seats>capacity)throw fault(400,'Available seats must be between 0 and capacity.')
    const slug=p.destination.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,18)
    const id=typeof p.id==='string'&&identifier.test(p.id)?p.id:`${slug}-${p.time.replace(':','')}-${randomUUID().slice(0,4)}`
    const trip=await store.createTrip({
     id,
     time:p.time,
     destination:p.destination.trim(),
     gate:p.gate,
     seats,
     capacity,
     vehicle:typeof p.vehicle==='string'?p.vehicle.trim()||'AF-EX':'AF-EX',
     driver:typeof p.driver==='string'?p.driver.trim()||'On-call Driver':'On-call Driver',
     notes:typeof p.notes==='string'?p.notes.trim().slice(0,160):'Added by Dispatch Desk.',
     status:TRIP_STATUSES.includes(p.status)?p.status:'scheduled'
    })
    await audit(user,'TRIP_CREATED',trip.id,`Added ${trip.time} ${trip.destination} (${trip.gate}, ${trip.seats} seats).`)
    return json(201,{trip})
   }

   const tripMatch=path.match(/^\/api\/trips\/([a-zA-Z0-9_-]+)$/)
   if(method==='PATCH'&&tripMatch){
    const {user}=await requireRoles(h,['dispatcher','admin'],{legacyCode:dispatcherCode})
    const p=parseBody(input), change={}
    if('gate'in p){if(!GATES.includes(p.gate))throw fault(400,`Choose one of: ${GATES.join(', ')}.`);change.gate=p.gate}
    if('time'in p){if(typeof p.time!=='string'||!timeRegex.test(p.time))throw fault(400,'Use 24-hour HH:MM.');change.time=p.time}
    if('status'in p){if(!TRIP_STATUSES.includes(p.status))throw fault(400,'Invalid trip status.');change.status=p.status}
    if('destination'in p){if(typeof p.destination!=='string'||!p.destination.trim())throw fault(400,'Invalid destination.');change.destination=p.destination.trim()}
    if('vehicle'in p&&typeof p.vehicle==='string')change.vehicle=p.vehicle.trim().slice(0,24)
    if('driver'in p&&typeof p.driver==='string')change.driver=p.driver.trim().slice(0,48)
    if('notes'in p&&typeof p.notes==='string')change.notes=p.notes.trim().slice(0,160)
    if('seats'in p){
     const s=Number(p.seats)
     if(!Number.isInteger(s)||s<0||s>120)throw fault(400,'Seats must be an integer between 0 and 120.')
     change.seats=s
    }
    if('capacity'in p){
     const c=Number(p.capacity)
     if(!Number.isInteger(c)||c<1||c>120)throw fault(400,'Capacity must be between 1 and 120.')
     change.capacity=c
    }
    if(!Object.keys(change).length)throw fault(400,'No dispatch changes supplied.')
    if('seats' in change||'capacity' in change){
     const current=await store.getTrip(tripMatch[1])
     if(!current)throw fault(404,'Departure not found.')
     if((change.seats??current.seats)>(change.capacity??current.capacity))throw fault(400,'Seats cannot exceed bus capacity.')
     if((change.seats??current.seats)>current.seats+(change.capacity??current.capacity)-current.capacity)
      throw fault(409,'Add capacity before increasing available seats.')
     if(p.expectedSeats!==undefined&&p.expectedSeats!==current.seats)throw fault(409,'Seat count changed. Reopen the editor.')
     change.expectedSeats=current.seats
    }
    const trip=await store.patch(tripMatch[1],change)
    await audit(user,'TRIP_UPDATED',trip.id,`Updated ${Object.keys(change).join(', ')} -> ${JSON.stringify(change)}`)
    return json(200,{trip})
   }

   // Events & RSVPs
   const rsvpMatch=path.match(/^\/api\/events\/([a-zA-Z0-9_-]+)\/rsvp$/)
   if(method==='POST'&&rsvpMatch){
    const {user}=await requireRoles(h,['attendee','student','admin'])
    const result=await store.toggleRsvp(rsvpMatch[1],user)
    await audit(user,result.rsvped?'EVENT_RSVP':'EVENT_UNRSVP',rsvpMatch[1],`${result.rsvped?'Saved':'Removed'} seat interest for ${rsvpMatch[1]}.`)
    return json(200,result)
   }

   const eventRsvpsMatch=path.match(/^\/api\/events\/([a-zA-Z0-9_-]+)\/rsvps$/)
   if(method==='GET'&&eventRsvpsMatch){
    await requireRoles(h,['organizer','admin'])
    return json(200,{rsvps:await store.listEventRsvps(eventRsvpsMatch[1])})
   }

   const eventCheckinMatch=path.match(/^\/api\/events\/([a-zA-Z0-9_-]+)\/checkin$/)
   if(method==='POST'&&eventCheckinMatch){
    const {user}=await requireRoles(h,['organizer','admin'])
    const {passId}=parseBody(input)
    if(typeof passId!=='string'||!passId.trim())throw fault(400,'Enter attendee pass ID or email.')
    const rsvp=await store.checkInEventPass(eventCheckinMatch[1],passId.trim())
    await audit(user,'EVENT_CHECKIN',eventCheckinMatch[1],`Checked in ${rsvp.userName} (${rsvp.userPassId}).`)
    return json(200,{rsvp})
   }

   if(method==='POST'&&path==='/api/events'){
    const {user}=await requireRoles(h,['organizer','admin'])
    const p=parseBody(input)
    if(typeof p.title!=='string'||p.title.trim().length<3)throw fault(400,'Event title must be at least 3 characters.')
    if(typeof p.startTime!=='string'||!timeRegex.test(p.startTime))throw fault(400,'Use 24-hour HH:MM start time.')
    if(typeof p.endTime!=='string'||!timeRegex.test(p.endTime))throw fault(400,'Use 24-hour HH:MM end time.')
    const venues=await store.listVenues()
    const venue=venues.find(v=>v.id===p.venueId)||venues[0]
    const capacity=Number(p.capacity??venue.capacity??100)
    if(!Number.isInteger(capacity)||capacity<5||capacity>2000)throw fault(400,'Capacity must be between 5 and 2000.')
    const event=await store.createEvent({
     id:`ev-${randomUUID().slice(0,8)}`,
     title:p.title.trim(),
     track:typeof p.track==='string'&&p.track.trim()?p.track.trim():'AI & Cloud',
     speaker:typeof p.speaker==='string'&&p.speaker.trim()?p.speaker.trim():'TBA',
     venueId:venue.id,
     venueName:venue.name,
     building:`${venue.building} · ${venue.floor}`,
     nearestGate:GATES.includes(p.nearestGate)?p.nearestGate:venue.nearestGate,
     startTime:p.startTime,
     endTime:p.endTime,
     capacity,
     rsvpCount:0,
     status:EVENT_STATUSES.includes(p.status)?p.status:'scheduled',
     description:typeof p.description==='string'?p.description.trim().slice(0,240):''
    })
    await audit(user,'EVENT_CREATED',event.id,`Created "${event.title}" at ${event.venueName} (${event.startTime}–${event.endTime}).`)
    return json(201,{event})
   }

   const eventMatch=path.match(/^\/api\/events\/([a-zA-Z0-9_-]+)$/)
   if(method==='PATCH'&&eventMatch){
    const {user}=await requireRoles(h,['organizer','admin'])
    const p=parseBody(input),change={}
    if('title'in p&&typeof p.title==='string'&&p.title.trim())change.title=p.title.trim()
    if('track'in p&&typeof p.track==='string'&&p.track.trim())change.track=p.track.trim()
    if('speaker'in p&&typeof p.speaker==='string')change.speaker=p.speaker.trim()
    if('description'in p&&typeof p.description==='string')change.description=p.description.trim().slice(0,240)
    if('startTime'in p){if(!timeRegex.test(p.startTime))throw fault(400,'Invalid startTime.');change.startTime=p.startTime}
    if('endTime'in p){if(!timeRegex.test(p.endTime))throw fault(400,'Invalid endTime.');change.endTime=p.endTime}
    if('status'in p){if(!EVENT_STATUSES.includes(p.status))throw fault(400,'Invalid event status.');change.status=p.status}
    if('nearestGate'in p){if(!GATES.includes(p.nearestGate))throw fault(400,'Invalid gate.');change.nearestGate=p.nearestGate}
    if('capacity'in p){const c=Number(p.capacity);if(!Number.isInteger(c)||c<5||c>2000)throw fault(400,'Invalid capacity.');change.capacity=c}
    if('venueId'in p){
     const venues=await store.listVenues()
     const venue=venues.find(v=>v.id===p.venueId)
     if(!venue)throw fault(400,'Unknown venue.')
     change.venueId=venue.id;change.venueName=venue.name;change.building=`${venue.building} · ${venue.floor}`
     if(!('nearestGate'in change))change.nearestGate=venue.nearestGate
    }
    if(!Object.keys(change).length)throw fault(400,'No event changes supplied.')
    const event=await store.patchEvent(eventMatch[1],change)
    await audit(user,'EVENT_UPDATED',event.id,`Updated "${event.title}": ${Object.keys(change).join(', ')}.`)
    return json(200,{event})
   }

   if(method==='DELETE'&&eventMatch){
    const {user}=await requireRoles(h,['organizer','admin'])
    const out=await store.deleteEvent(eventMatch[1])
    await audit(user,'EVENT_DELETED',eventMatch[1],`Removed event ${eventMatch[1]}.`)
    return json(200,out)
   }

   // Announcements (Organizer / Dispatcher / Admin)
   if(method==='POST'&&path==='/api/announcements'){
    const {user}=await requireRoles(h,['organizer','dispatcher','admin'])
    const p=parseBody(input)
    if(typeof p.title!=='string'||p.title.trim().length<3)throw fault(400,'Announcement title is required.')
    if(typeof p.message!=='string'||p.message.trim().length<3)throw fault(400,'Announcement message is required.')
    const severity=['info','warning','urgent'].includes(p.severity)?p.severity:'info'
    const ann=await store.createAnnouncement({
     title:p.title.trim().slice(0,120),
     message:p.message.trim().slice(0,320),
     severity,
     audience:typeof p.audience==='string'?p.audience:'all',
     authorName:user.name,
     authorRole:user.role
    })
    await audit(user,'ANNOUNCEMENT_POSTED',ann.id,`[${severity.toUpperCase()}] ${ann.title}`)
    return json(201,{announcement:ann})
   }

   const annMatch=path.match(/^\/api\/announcements\/([a-zA-Z0-9_-]+)$/)
   if(method==='DELETE'&&annMatch){
    const {user}=await requireRoles(h,['organizer','dispatcher','admin'])
    const out=await store.deleteAnnouncement(annMatch[1])
    await audit(user,'ANNOUNCEMENT_DELETED',annMatch[1],`Deleted broadcast ${annMatch[1]}.`)
    return json(200,out)
   }

   // Surge Requests (Organizer -> Dispatcher handoff)
   if(method==='GET'&&path==='/api/surges'){
    await requireRoles(h,['organizer','dispatcher','admin'])
    return json(200,{surges:await store.listSurgeRequests()})
   }

   if(method==='POST'&&path==='/api/surges'){
    const {user}=await requireRoles(h,['organizer','admin'])
    const p=parseBody(input)
    if(!GATES.includes(p.gate))throw fault(400,'Select a valid pickup gate.')
    if(typeof p.destination!=='string'||!p.destination.trim())throw fault(400,'Destination is required.')
    if(typeof p.neededBy!=='string'||!timeRegex.test(p.neededBy))throw fault(400,'Use 24-hour HH:MM needed-by time.')
    const requestedSeats=Number(p.requestedSeats)
    if(!Number.isInteger(requestedSeats)||requestedSeats<1||requestedSeats>120)throw fault(400,'Requested seats must be between 1 and 120.')
    const surge=await store.createSurgeRequest({
     eventId:typeof p.eventId==='string'?p.eventId:'',
     eventTitle:typeof p.eventTitle==='string'?p.eventTitle.trim():'General crowd surge',
     gate:p.gate,
     destination:p.destination.trim(),
     requestedSeats,
     neededBy:p.neededBy,
     reason:typeof p.reason==='string'?p.reason.trim().slice(0,220):'',
     requestedBy:user.name,
     requestedByEmail:user.email
    })
    await audit(user,'SURGE_REQUESTED',surge.id,`Requested ${surge.requestedSeats} seats from ${surge.gate} -> ${surge.destination} by ${surge.neededBy}.`)
    return json(201,{surge})
   }

   const surgeMatch=path.match(/^\/api\/surges\/([a-zA-Z0-9_-]+)$/)
   if(method==='PATCH'&&surgeMatch){
    const {user}=await requireRoles(h,['dispatcher','admin'])
    const p=parseBody(input)
    if(!['approved','declined'].includes(p.status))throw fault(400,'Status must be approved or declined.')
    const surges=await store.listSurgeRequests()
    const target=surges.find(s=>s.id===surgeMatch[1])
    if(!target)throw fault(404,'Surge request not found.')
    let createdTrip=null
    if(p.status==='approved'&&p.deployShuttle){
     const cap=Math.min(60,Math.max(10,target.requestedSeats))
     createdTrip=await store.createTrip({
      id:`surge-${target.neededBy.replace(':','')}-${randomUUID().slice(0,4)}`,
      time:target.neededBy,
      destination:target.destination,
      gate:target.gate,
      seats:cap,
      capacity:cap,
      vehicle:'AF-EX',
      driver:'Standby Crew',
      notes:`Extra surge shuttle for ${target.eventTitle}.`,
      status:'scheduled'
     })
    }
    const surge=await store.resolveSurgeRequest(surgeMatch[1],{
     status:p.status,
     resolvedBy:user.name,
     resolutionNote:typeof p.resolutionNote==='string'?p.resolutionNote.trim().slice(0,200):(createdTrip?`Deployed shuttle ${createdTrip.id} (${createdTrip.capacity} seats).`:''),
     createdTripId:createdTrip?.id
    })
    await audit(user,`SURGE_${p.status.toUpperCase()}`,surge.id,createdTrip?`Approved and deployed extra shuttle ${createdTrip.id}.`:`${p.status} surge request ${surge.id}.`)
    return json(200,{surge,trip:createdTrip})
   }

   // Analytics (Organizer / Dispatcher / Admin)
   if(method==='GET'&&path==='/api/analytics'){
    await requireRoles(h,['organizer','dispatcher','admin'])
    const [trips,events,reservations,surges,users]=await Promise.all([
     store.list(),
     store.listEvents(),
     store.listReservations(),
     store.listSurgeRequests(),
     store.listUsers()
    ])
    const totalCapacity=trips.reduce((sum,t)=>sum+(t.capacity||t.seats),0)
    const seatsRemaining=trips.reduce((sum,t)=>sum+Math.max(0,t.seats),0)
    const activeReservations=reservations.filter(r=>r.status==='reserved').length
    const boardedCount=reservations.filter(r=>r.status==='boarded').length
    const cancelledCount=reservations.filter(r=>r.status==='cancelled').length
    const totalEventRsvps=events.reduce((sum,e)=>sum+(e.rsvpCount||0),0)
    const totalEventCapacity=events.reduce((sum,e)=>sum+(e.capacity||0),0)
    const gateLoad=GATES.map(g=>{
     const gateTrips=trips.filter(t=>t.gate===g&&!['cancelled','departed'].includes(t.status))
     const gateEvents=events.filter(e=>e.nearestGate===g&&!['cancelled','completed'].includes(e.status))
     return {
      gate:g,
      activeTrips:gateTrips.length,
      seatsLeft:gateTrips.reduce((s,t)=>s+t.seats,0),
      expectedCrowd:gateEvents.reduce((s,e)=>s+(e.rsvpCount||0),0)
     }
    })
    const roleBreakdown=ROLES.reduce((acc,r)=>{acc[r]=users.filter(u=>u.role===r).length;return acc},{})
    return json(200,{
     kpis:{
      totalTrips:trips.length,
      activeTrips:trips.filter(t=>!['cancelled','departed'].includes(t.status)).length,
      totalCapacity,
      seatsRemaining,
      utilizationPct:totalCapacity?Math.round(((totalCapacity-seatsRemaining)/totalCapacity)*100):0,
      activeReservations,
      boardedCount,
      cancelledCount,
      totalEvents:events.length,
      liveEvents:events.filter(e=>e.status==='live').length,
      totalEventRsvps,
      totalEventCapacity,
      pendingSurges:surges.filter(s=>s.status==='pending').length,
      totalUsers:users.length,
      activeUsers:users.filter(u=>u.active).length
     },
     gateLoad,
     roleBreakdown
    })
   }

   // Admin IAM & Audit
   if(method==='GET'&&path==='/api/admin/users'){
    await requireRoles(h,['admin'])
    const users=(await store.listUsers()).map(publicUser).sort((a,b)=>(a.role+a.email).localeCompare(b.role+b.email))
    return json(200,{users})
   }

   if(method==='POST'&&path==='/api/admin/users'){
    const {user:admin}=await requireRoles(h,['admin'])
    const p=parseBody(input)
    if(typeof p.name!=='string'||p.name.trim().length<2)throw fault(400,'Name is required.')
    if(typeof p.email!=='string'||!emailRegex.test(p.email.trim()))throw fault(400,'Valid email is required.')
    if(!ROLES.includes(p.role))throw fault(400,`Role must be one of: ${ROLES.join(', ')}.`)
    const issuedPassword=(typeof p.password==='string'&&p.password.length>=6)?p.password:generateTempPassword(12)
    const prefix={attendee:'ATT',student:'STU',organizer:'ORG',dispatcher:'DSP',admin:'ADM'}[p.role]
    const passId=`AF-${prefix}-${randomUUID().slice(0,4).toUpperCase()}`
    const created=await store.createUser({
     id:`usr-${p.role}-${randomUUID().slice(0,8)}`,
     email:p.email.trim().toLowerCase(),
     name:p.name.trim(),
     role:p.role,
     organization:typeof p.organization==='string'&&p.organization.trim()?p.organization.trim():p.role.toUpperCase()+' Team',
     passId,
     active:true,
     passwordHash:hashPassword(issuedPassword),
     createdAt:new Date().toISOString()
    })
    await audit(admin,'USER_ISSUED',created.email,`Issued ${created.role} credentials (${created.passId}).`)
    return json(201,{user:publicUser(created),temporaryPassword:issuedPassword})
   }

   const adminUserMatch=path.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)$/)
   if(method==='PATCH'&&adminUserMatch){
    const {user:admin}=await requireRoles(h,['admin'])
    const p=parseBody(input),change={}
    let resetPassword=null
    if('active'in p)change.active=Boolean(p.active)
    if('role'in p){if(!ROLES.includes(p.role))throw fault(400,'Invalid role.');change.role=p.role}
    if('organization'in p&&typeof p.organization==='string')change.organization=p.organization.trim().slice(0,80)
    if('resetPassword'in p&&p.resetPassword){
     resetPassword=typeof p.newPassword==='string'&&p.newPassword.length>=6?p.newPassword:generateTempPassword(12)
     change.passwordHash=hashPassword(resetPassword)
    }
    if(!Object.keys(change).length)throw fault(400,'No user changes supplied.')
    const updated=await store.updateUser(adminUserMatch[1],change)
    await audit(admin,'USER_UPDATED',updated.email,`Updated ${Object.keys(change).filter(k=>k!=='passwordHash').join(', ')}${resetPassword?' (password reset)':''}.`)
    return json(200,{user:publicUser(updated),...(resetPassword?{temporaryPassword:resetPassword}:{})})
   }

   if(method==='GET'&&path==='/api/admin/audit'){
    await requireRoles(h,['admin'])
    return json(200,{audit:await store.listAudit(150)})
   }

   return json(404,{error:'Endpoint not found.'})
  }catch(e){
   if(['TransactionCanceledException','ConditionalCheckFailedException','TransactionConflictException'].includes(e.name))return json(409,{error:'The record changed. Refresh and try again.'})
   if(!e.status)console.error(e.name||'Request failed')
   return json(e.status||500,{error:e.status?e.message:'Service temporarily unavailable. Try again.'})
  }
 }
}
