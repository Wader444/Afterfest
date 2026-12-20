import {randomUUID} from 'node:crypto'
import {hashPassword} from './auth.mjs'

export const TRIP_STATUSES=['scheduled','boarding','delayed','departed','cancelled']
export const EVENT_STATUSES=['scheduled','live','delayed','completed','cancelled']
export const GATES=['Gate 1','Gate 2','Gate 3','Gate 4']
export const EVENT_TRACKS=['Keynote','AI & Cloud','Systems','Security','Robotics','Hackathon','Networking']

export const bookable=t=>['scheduled','boarding','delayed'].includes(t.status)&&t.seats>0
export function fault(status,message){return Object.assign(new Error(message),{status})}

export const DEMO_ACCOUNTS=[
 {role:'student',email:'student@afterfest.demo',password:'Student@2026',name:'Diya Sharma',organization:'CSE · Year 3'},
 {role:'attendee',email:'attendee@afterfest.demo',password:'Attendee@2026',name:'Aarav Mehta',organization:'External Delegate'},
 {role:'organizer',email:'organizer@afterfest.demo',password:'Organizer@2026',name:'Kabir Nair',organization:'Tech Fest Program Team'},
 {role:'dispatcher',email:'dispatcher@afterfest.demo',password:'Dispatch@2026',name:'Meera Krishnan',organization:'Fleet & Gate Operations'},
 {role:'admin',email:'admin@afterfest.demo',password:'Admin@2026',name:'Rohan Verma',organization:'Operations Command'}
]

export function seedVenues(){
 return [
  {id:'main-auditorium',name:'Main Auditorium',building:'Block A',floor:'Ground Floor',nearestGate:'Gate 2',walkMinutes:2,capacity:250,x:28,y:40,kind:'venue',description:'Primary keynote hall with indoor waiting lounge near Gate 2.'},
  {id:'innovation-hub',name:'Innovation Hub',building:'Block C',floor:'Level 2',nearestGate:'Gate 3',walkMinutes:3,capacity:180,x:64,y:34,kind:'venue',description:'Hackathon demo floor and robotics arena.'},
  {id:'tech-lab-a',name:'Tech Lab A',building:'Block D',floor:'Level 1',nearestGate:'Gate 3',walkMinutes:2,capacity:60,x:76,y:56,kind:'venue',description:'Hands-on cloud and security workshop studio.'},
  {id:'tech-lab-b',name:'Tech Lab B',building:'Block D',floor:'Level 3',nearestGate:'Gate 3',walkMinutes:3,capacity:70,x:76,y:72,kind:'venue',description:'Systems engineering track room.'},
  {id:'food-court',name:'Food Court & Lawn',building:'Central Plaza',floor:'Ground',nearestGate:'Gate 1',walkMinutes:4,capacity:300,x:48,y:54,kind:'venue',description:'Evening dining pavilion, bonfire, and networking lawn.'},
  {id:'hostel-complex',name:'Hostel Complex',building:'South Quad',floor:'All Blocks',nearestGate:'Gate 4',walkMinutes:1,capacity:400,x:46,y:84,kind:'venue',description:'On-campus student residence loop stop.'},
  {id:'gate-1',name:'Gate 1',building:'North Plaza',floor:'Exterior Bay A',nearestGate:'Gate 1',walkMinutes:0,capacity:120,x:48,y:14,kind:'gate',description:'Metro Express, Airport Express & North Rail shuttles.'},
  {id:'gate-2',name:'Gate 2',building:'Auditorium Bay',floor:'Exterior Bay B',nearestGate:'Gate 2',walkMinutes:0,capacity:100,x:14,y:46,kind:'gate',description:'Fastest exit from Main Auditorium after keynotes.'},
  {id:'gate-3',name:'Gate 3',building:'Tech Park East',floor:'Exterior Bay C',nearestGate:'Gate 3',walkMinutes:0,capacity:90,x:89,y:44,kind:'gate',description:'Direct pickup for Innovation Hub and Tech Labs.'},
  {id:'gate-4',name:'Gate 4',building:'Hostel Loop Bay',floor:'Exterior Bay D',nearestGate:'Gate 4',walkMinutes:0,capacity:110,x:24,y:82,kind:'gate',description:'Continuous night loop for South Quad hostels.'}
 ]
}

export function seed(){
 const now=new Date().toISOString()
 return [
  {id:'metro-2040',time:'20:40',destination:'Metro Station',gate:'Gate 2',seats:1,capacity:24,vehicle:'AF-04',driver:'Suresh K.',notes:'Last express shuttle from Auditorium Bay.'},
  {id:'techpark-2055',time:'20:55',destination:'Tech Park Loop',gate:'Gate 3',seats:6,capacity:20,vehicle:'AF-07',driver:'Vikram P.',notes:'Stops at Innovation Hub and East Metro.'},
  {id:'metro-2105',time:'21:05',destination:'Metro Station',gate:'Gate 1',seats:8,capacity:24,vehicle:'AF-02',driver:'Anita R.',notes:'North Plaza bay — indoor shelter available.'},
  {id:'hostel-2115',time:'21:15',destination:'Hostel Loop',gate:'Gate 4',seats:6,capacity:30,vehicle:'AF-09',driver:'Farhan M.',notes:'Drops at Hostels H1, H2, and H3.'},
  {id:'airport-2130',time:'21:30',destination:'Airport Express',gate:'Gate 1',seats:14,capacity:28,vehicle:'AF-01',driver:'Prakash D.',notes:'Luggage bay open 15 minutes before boarding.'},
  {id:'north-2145',time:'21:45',destination:'Metro Station',gate:'Gate 1',seats:18,capacity:24,vehicle:'AF-05',driver:'Neha S.',notes:'Final sweep shuttle after Closing Ceremony.'}
 ].map(t=>({...t,status:'scheduled',updatedAt:now}))
}

export function seedEvents(){
 const now=new Date().toISOString()
 return [
  {id:'ev-keynote-ai',title:'Keynote: Autonomous Systems in 2027',track:'Keynote',speaker:'Dr. Maya Iyer',venueId:'main-auditorium',venueName:'Main Auditorium',building:'Block A · Ground',nearestGate:'Gate 2',startTime:'19:30',endTime:'20:30',capacity:250,rsvpCount:218,status:'live',description:'Live architecture deep dive on multi-agent systems and real-world deployment.'},
  {id:'ev-hack-demo',title:'24-Hour Hackathon Final Demos',track:'Hackathon',speaker:'Top 12 Finalist Teams',venueId:'innovation-hub',venueName:'Innovation Hub',building:'Block C · Level 2',nearestGate:'Gate 3',startTime:'18:00',endTime:'20:15',capacity:180,rsvpCount:154,status:'live',description:'Jury pitches and live hardware/software demos across cloud, AI, and IoT.'},
  {id:'ev-cloud-sec',title:'Zero-Trust Cloud Architecture Lab',track:'Security',speaker:'Arjun Sen',venueId:'tech-lab-a',venueName:'Tech Lab A',building:'Block D · Level 1',nearestGate:'Gate 3',startTime:'19:00',endTime:'20:30',capacity:60,rsvpCount:52,status:'live',description:'Hands-on workshop covering IAM boundaries, short-lived tokens, and audit trails.'},
  {id:'ev-robotics',title:'Swarm Robotics Arena Finals',track:'Robotics',speaker:'Campus Robotics Guild',venueId:'innovation-hub',venueName:'Innovation Hub',building:'Block C · Level 2',nearestGate:'Gate 3',startTime:'20:00',endTime:'21:00',capacity:120,rsvpCount:98,status:'scheduled',description:'Autonomous line-and-beacon navigation heats in the Innovation Hub.'},
  {id:'ev-gala-dinner',title:'Winter Fest Dinner & Networking',track:'Networking',speaker:'Open Entry with Pass',venueId:'food-court',venueName:'Food Court & Lawn',building:'Central Plaza',nearestGate:'Gate 1',startTime:'20:00',endTime:'21:30',capacity:300,rsvpCount:190,status:'scheduled',description:'Hot meals, warm beverages, and sponsor booths under heated canopies.'},
  {id:'ev-awards',title:'Closing Ceremony & Prize Distribution',track:'Keynote',speaker:'Fest Chairs & Judges',venueId:'main-auditorium',venueName:'Main Auditorium',building:'Block A · Ground',nearestGate:'Gate 2',startTime:'20:30',endTime:'21:00',capacity:250,rsvpCount:230,status:'scheduled',description:'Awards for Hackathon, Robotics, and Security CTF winners. Expect Gate 2 surge after.'},
  {id:'ev-systems',title:'Distributed Databases Under Load',track:'Systems',speaker:'Priya Raman',venueId:'tech-lab-b',venueName:'Tech Lab B',building:'Block D · Level 3',nearestGate:'Gate 3',startTime:'18:30',endTime:'19:45',capacity:70,rsvpCount:61,status:'completed',description:'Conditional writes, idempotency keys, and handling flash-crowd spikes.'},
  {id:'ev-afterparty',title:'Acoustic Night & Bonfire',track:'Networking',speaker:'Campus Music Collective',venueId:'food-court',venueName:'Food Court & Lawn',building:'Central Plaza',nearestGate:'Gate 4',startTime:'21:00',endTime:'22:15',capacity:200,rsvpCount:142,status:'scheduled',description:'Unwind after awards before catching the final Hostel Loop or North Gate shuttle.'}
 ].map(e=>({...e,updatedAt:now}))
}

export function seedAnnouncements(){
 const now=Date.now()
 return [
  {id:'ann-1',title:'Main Auditorium exiting at 20:30 — use Gate 2',message:'Keynote and Closing Ceremony crowds should exit via Block A South doors directly to Gate 2 for the 20:40 Metro shuttle.',severity:'info',audience:'all',authorName:'Kabir Nair',authorRole:'organizer',createdAt:new Date(now-1000*60*22).toISOString()},
  {id:'ann-2',title:'Last seat remaining on 20:40 Metro Express',message:'Reserve your boarding pass before leaving the hall. If full, use the 21:05 Metro Station shuttle at Gate 1.',severity:'warning',audience:'all',authorName:'Meera Krishnan',authorRole:'dispatcher',createdAt:new Date(now-1000*60*9).toISOString()},
  {id:'ann-3',title:'Airport Express luggage loading open at Gate 1',message:'The 21:30 Airport Express bus AF-01 opens luggage bays at 21:15 inside North Plaza.',severity:'info',audience:'all',authorName:'Meera Krishnan',authorRole:'dispatcher',createdAt:new Date(now-1000*60*4).toISOString()}
 ]
}

export function seedSurgeRequests(){
 const now=new Date().toISOString()
 return [
  {id:'surge-101',eventId:'ev-awards',eventTitle:'Closing Ceremony & Prize Distribution',gate:'Gate 2',destination:'Metro Station',requestedSeats:20,neededBy:'21:00',reason:'230 RSVPs exiting Main Auditorium together when prizes conclude.',status:'pending',requestedBy:'Kabir Nair',requestedByEmail:'organizer@afterfest.demo',createdAt:now,updatedAt:now}
 ]
}

export function seedUsers(passwordFor=account=>account.password){
 const now=new Date().toISOString()
 const passIds={
  'student@afterfest.demo':'AF-STU-2042',
  'attendee@afterfest.demo':'AF-ATT-1001',
  'organizer@afterfest.demo':'AF-ORG-0101',
  'dispatcher@afterfest.demo':'AF-DSP-0201',
  'admin@afterfest.demo':'AF-ADM-0001'
 }
 return DEMO_ACCOUNTS.map((a,i)=>({
  id:`usr-${a.role}-${i+1}`,
  email:a.email,
  name:a.name,
  role:a.role,
  organization:a.organization,
  passId:passIds[a.email],
  active:true,
  passwordHash:hashPassword(passwordFor(a)),
  createdAt:now
 }))
}

export function seedAudit(){
 const now=Date.now()
 return [
  {id:'aud-1',action:'SYSTEM_BOOT',actorName:'System',actorRole:'admin',actorEmail:'system@afterfest.demo',target:'platform',detail:'Initialized AfterFest Enterprise campus transit & event dataset.',createdAt:new Date(now-1000*60*45).toISOString()},
  {id:'aud-2',action:'ANNOUNCEMENT_POSTED',actorName:'Kabir Nair',actorRole:'organizer',actorEmail:'organizer@afterfest.demo',target:'ann-1',detail:'Posted exit guidance for Main Auditorium Keynote -> Gate 2.',createdAt:new Date(now-1000*60*22).toISOString()},
  {id:'aud-3',action:'SURGE_REQUESTED',actorName:'Kabir Nair',actorRole:'organizer',actorEmail:'organizer@afterfest.demo',target:'surge-101',detail:'Requested +20 seats from Gate 2 to Metro Station for 21:00.',createdAt:new Date(now-1000*60*12).toISOString()}
 ]
}

export function memory(){
 const users=new Map(seedUsers().map(u=>[u.id,u]))
 const emailIndex=new Map([...users.values()].map(u=>[u.email.toLowerCase(),u.id]))
 const trips=new Map(seed().map(t=>[t.id,t]))
 const venues=new Map(seedVenues().map(v=>[v.id,v]))
 const events=new Map(seedEvents().map(e=>[e.id,e]))
 const reservations=new Map()
 const rsvps=new Map()
 const announcements=new Map(seedAnnouncements().map(a=>[a.id,a]))
 const surges=new Map(seedSurgeRequests().map(s=>[s.id,s]))
 const audit=seedAudit()

 const replay=(prior,tripId,user)=>{
  if(prior.userId!==(user?.id||'guest')||prior.tripId!==tripId)throw fault(409,'Request ID already used.')
  return {...prior}
 }

 return {
  // Users
  listUsers:async()=>[...users.values()].map(u=>({...u})),
  getUserById:async id=>users.get(id)?{...users.get(id)}:null,
  getUserByEmail:async email=>{
   const id=emailIndex.get(String(email||'').toLowerCase())
   return id&&users.get(id)?{...users.get(id)}:null
  },
  async createUser(user){
   const key=user.email.toLowerCase()
   if(emailIndex.has(key))throw fault(409,'An account with that email already exists.')
   const record={...user,email:key}
   users.set(record.id,record)
   emailIndex.set(key,record.id)
   return {...record}
  },
  async updateUser(id,change){
   const u=users.get(id);if(!u)throw fault(404,'User not found.')
   Object.assign(u,change,{updatedAt:new Date().toISOString()})
   return {...u}
  },

  // Venues
  listVenues:async()=>[...venues.values()],

  // Trips
  list:async()=>[...trips.values()].map(t=>({...t})),
  listTrips:async()=>[...trips.values()].map(t=>({...t})),
  getTrip:async id=>trips.get(id)?{...trips.get(id)}:null,
  async createTrip(trip){
   if(trips.has(trip.id))throw fault(409,'A trip with that ID already exists.')
   const record={...trip,updatedAt:new Date().toISOString()}
   trips.set(record.id,record)
   return {...record}
  },
  async patch(id,change){
   const t=trips.get(id);if(!t)throw fault(404,'Departure not found.')
   if(change.expectedSeats!==undefined&&change.expectedSeats!==t.seats)throw fault(409,'Seat count changed.')
   delete change.expectedSeats
   if(change.gate&&change.gate!==t.gate)t.previousGate=t.gate
   Object.assign(t,change,{updatedAt:new Date().toISOString()})
   return {...t}
  },

  // Reservations
  async reserve(tripId,id,user=null){
   const prior=reservations.get(id)
   if(prior)return replay(prior,tripId,user)
   const t=trips.get(tripId)
   if(!t)throw fault(404,'Departure not found.')
   if(!bookable(t))throw fault(409,'No seats remain on this departure.')
   if(user){
    const existingActive=[...reservations.values()].find(r=>r.userId===user.id&&r.status==='reserved')
    if(existingActive)throw fault(409,'Release your current seat before reserving another.')
   }
   t.seats--
   const r={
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
   reservations.set(id,r)
   return {...r}
  },
  async cancelReservation(id,actor){
   const r=reservations.get(id)
   if(!r)throw fault(404,'Reservation not found.')
   if(actor&&actor.role!=='admin'&&actor.role!=='dispatcher'&&r.userId!==actor.id)throw fault(403,'Cannot cancel another user’s reservation.')
   if(r.status==='cancelled')return {...r}
   if(r.status==='boarded')throw fault(409,'Boarded passengers cannot cancel a pass.')
   r.status='cancelled'
   r.cancelledAt=new Date().toISOString()
   const t=trips.get(r.tripId)
   if(t)t.seats=Math.min((t.capacity||t.seats+1),t.seats+1)
   return {...r}
  },
  listReservations:async()=>[...reservations.values()].map(r=>({...r})),
  listUserReservations:async userId=>[...reservations.values()].filter(r=>r.userId===userId).map(r=>({...r})),
  getReservation:async id=>reservations.get(id)?{...reservations.get(id)}:null,
  async checkInReservation(codeOrId,actor,expectedTrip){
   const needle=String(codeOrId||'').trim().toUpperCase()
   const r=[...reservations.values()].find(item=>item.id.toUpperCase()===needle||item.passCode.toUpperCase()===needle)
   if(!r)throw fault(404,'Boarding pass not found.')
   if(expectedTrip&&r.tripId!==expectedTrip)throw fault(409,'This pass belongs to another departure.')
   if(r.status==='cancelled')throw fault(409,'This boarding pass was cancelled.')
   if(r.status==='boarded')throw fault(409,'Passenger already boarded at '+r.boardedAt)
   r.status='boarded'
   r.boardedAt=new Date().toISOString()
   r.boardedBy=actor?.name||'Dispatcher'
   return {...r}
  },
  async reassignReservation(id,toTripId){
   const r=reservations.get(id);if(!r)throw fault(404,'Reservation not found.')
   if(r.status!=='reserved')throw fault(409,'Only active reservations can be reassigned.')
   if(r.tripId===toTripId)return {...r}
   const oldTrip=trips.get(r.tripId)
   const newTrip=trips.get(toTripId)
   if(!newTrip)throw fault(404,'Destination trip not found.')
   if(!bookable(newTrip))throw fault(409,'Target shuttle has no available seats.')
   if(oldTrip)oldTrip.seats=Math.min(oldTrip.capacity||oldTrip.seats+1,oldTrip.seats+1)
   newTrip.seats--
   r.previousTripId=r.tripId
   r.tripId=toTripId
   r.reassignedAt=new Date().toISOString()
   return {...r}
  },

  // Events & RSVPs
  listEvents:async()=>[...events.values()].map(e=>({...e})),
  getEvent:async id=>events.get(id)?{...events.get(id)}:null,
  async createEvent(event){
   const record={...event,rsvpCount:event.rsvpCount||0,updatedAt:new Date().toISOString()}
   events.set(record.id,record)
   return {...record}
  },
  async patchEvent(id,change){
   const e=events.get(id);if(!e)throw fault(404,'Event not found.')
   Object.assign(e,change,{updatedAt:new Date().toISOString()})
   return {...e}
  },
  async deleteEvent(id){
   if(!events.has(id))throw fault(404,'Event not found.')
   events.delete(id)
   return {deleted:true,id}
  },
  async toggleRsvp(eventId,user){
   const e=events.get(eventId);if(!e)throw fault(404,'Event not found.')
   const key=`${eventId}#${user.id}`
   const existing=rsvps.get(key)
   if(existing){
    rsvps.delete(key)
    e.rsvpCount=Math.max(0,(e.rsvpCount||0)-1)
    return {eventId,rsvped:false,rsvpCount:e.rsvpCount}
   }
   if(e.status==='cancelled'||e.status==='completed')throw fault(409,'RSVP is closed for this event.')
   const record={id:key,eventId,userId:user.id,userName:user.name,userEmail:user.email,userPassId:user.passId,checkedIn:false,createdAt:new Date().toISOString()}
   rsvps.set(key,record)
   e.rsvpCount=(e.rsvpCount||0)+1
   return {eventId,rsvped:true,rsvpCount:e.rsvpCount,rsvp:record}
  },
  listUserRsvps:async userId=>[...rsvps.values()].filter(r=>r.userId===userId).map(r=>({...r})),
  listEventRsvps:async eventId=>[...rsvps.values()].filter(r=>r.eventId===eventId).map(r=>({...r})),
  async checkInEventPass(eventId,passId){
   const e=events.get(eventId);if(!e)throw fault(404,'Event not found.')
   const needle=String(passId||'').trim().toUpperCase()
   const user=[...users.values()].find(u=>(u.passId||'').toUpperCase()===needle||u.email.toUpperCase()===needle)
   if(!user)throw fault(404,'No registered attendee matches that pass ID or email.')
   const key=`${eventId}#${user.id}`
   let record=rsvps.get(key)
   if(!record){
    record={id:key,eventId,userId:user.id,userName:user.name,userEmail:user.email,userPassId:user.passId,checkedIn:false,createdAt:new Date().toISOString()}
    rsvps.set(key,record)
    e.rsvpCount=(e.rsvpCount||0)+1
   }
   if(record.checkedIn)throw fault(409,`${user.name} already checked in to this event.`)
   record.checkedIn=true
   record.checkedInAt=new Date().toISOString()
   return {...record}
  },

  // Announcements
  listAnnouncements:async()=>[...announcements.values()].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),
  async createAnnouncement(ann){
   const record={...ann,id:ann.id||'ann-'+randomUUID().slice(0,8),createdAt:new Date().toISOString()}
   announcements.set(record.id,record)
   return {...record}
  },
  async deleteAnnouncement(id){
   if(!announcements.has(id))throw fault(404,'Announcement not found.')
   announcements.delete(id)
   return {deleted:true,id}
  },

  // Surge requests (Organizer -> Dispatcher handoff)
  listSurgeRequests:async()=>[...surges.values()].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),
  async createSurgeRequest(req){
   const record={...req,id:req.id||'surge-'+randomUUID().slice(0,6),status:'pending',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}
   surges.set(record.id,record)
   return {...record}
  },
  async resolveSurgeRequest(id,resolution){
   const s=surges.get(id);if(!s)throw fault(404,'Surge request not found.')
   if(s.status!=='pending')throw fault(409,'Surge request was already handled.')
   Object.assign(s,resolution,{updatedAt:new Date().toISOString()})
   return {...s}
  },

  // Audit
  async appendAudit(entry){
   const record={id:'aud-'+randomUUID().slice(0,8),...entry,createdAt:new Date().toISOString()}
   audit.unshift(record)
   if(audit.length>250)audit.length=250
   return record
  },
  listAudit:async(limit=100)=>audit.slice(0,limit)
 }
}
