import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeApi} from './api.mjs'
import {memory} from './data.mjs'

function createClient(options={}){
 const api=makeApi(memory(),{jwtSecret:'test-secret-key-with-length-over-24-chars',...options})
 const call=async(method,path,input,token)=>{
  const headers=token?{authorization:`Bearer ${token}`}:{}
  const body=input!==undefined?JSON.stringify(input):''
  const out=await api(method,path,headers,body)
  return {status:out.statusCode,...JSON.parse(out.body)}
 }
 const login=async(email,password)=>{
  const res=await call('POST','/api/auth/login',{email,password})
  assert.equal(res.status,200,`Expected login ok for ${email}`)
  return res.token
 }
 return {call,login}
}

test('single last seat race, idempotency replay, and atomic cancellation',async()=>{
 const {call,login}=createClient()
 const stuToken=await login('student@afterfest.demo','Student@2026')
 const attToken=await login('attendee@afterfest.demo','Attendee@2026')

 const list=await call('GET','/api/trips')
 assert.equal(list.status,200)
 assert.ok(list.trips.length>=3)
 const metro=list.trips.find(t=>t.id==='metro-2040')
 assert.equal(metro.seats,1)

 const pair=await Promise.all([
  call('POST','/api/reservations',{tripId:'metro-2040',requestId:'req-student-1'},stuToken),
  call('POST','/api/reservations',{tripId:'metro-2040',requestId:'req-attendee-1'},attToken)
 ])
 assert.deepEqual(pair.map(x=>x.status).sort(),[200,409])

 const winner=pair.find(x=>x.status===200)
 const winnerToken=winner.reservation.userRole==='student'?stuToken:attToken
 const winnerReqId=winner.reservation.id

 // Retry with same request ID returns same pass without taking another seat
 const replay=await call('POST','/api/reservations',{tripId:'metro-2040',requestId:winnerReqId},winnerToken)
 assert.equal(replay.status,200)
 assert.equal(replay.reservation.id,winnerReqId)

 // Reusing same request ID for another trip is rejected
 assert.equal((await call('POST','/api/reservations',{tripId:'metro-2105',requestId:winnerReqId},winnerToken)).status,409)

 // A replay is only valid for the original rider.
 const otherToken=winnerToken===stuToken?attToken:stuToken
 const stolen=await call('POST','/api/reservations',{tripId:'metro-2040',requestId:winnerReqId},otherToken)
 assert.equal(stolen.status,409)
 assert.equal(stolen.reservation,undefined)

 // Seats dropped to 0
 const afterBook=await call('GET','/api/trips')
 assert.equal(afterBook.trips.find(t=>t.id==='metro-2040').seats,0)

 // Cancelling restores the seat
 const cancelled=await call('DELETE',`/api/reservations/${winnerReqId}`,undefined,winnerToken)
 assert.equal(cancelled.status,200)
 assert.equal(cancelled.reservation.status,'cancelled')
 const afterCancel=await call('GET','/api/trips')
 assert.equal(afterCancel.trips.find(t=>t.id==='metro-2040').seats,1)
})

test('auth registration blocks privilege escalation and logout revokes token',async()=>{
 const {call}=createClient()
 assert.equal((await call('POST','/api/auth/login',{email:'student@afterfest.demo',password:'wrong'})).status,401)
 assert.equal((await call('POST','/api/auth/register',{name:'Hacker',email:'h@fest.demo',password:'Secret12345',role:'admin'})).status,403)
 assert.equal((await call('POST','/api/auth/register',{name:'Sneaky',email:'s@fest.demo',password:'Secret12345',role:'dispatcher'})).status,403)

 const reg=await call('POST','/api/auth/register',{name:'Neha Patel',email:'neha@college.edu',password:'NehaPass@26',role:'student',organization:'ECE'})
 assert.equal(reg.status,201)
 assert.equal(reg.user.role,'student')
 assert.equal((await call('GET','/api/auth/me',undefined,reg.token)).status,200)

 await call('POST','/api/auth/logout',undefined,reg.token)
 assert.equal((await call('GET','/api/auth/me',undefined,reg.token)).status,401)
})

test('strict RBAC separation between student, organizer, dispatcher, and admin',async()=>{
 const {call,login}=createClient()
 const stu=await login('student@afterfest.demo','Student@2026')
 const org=await login('organizer@afterfest.demo','Organizer@2026')
 const dsp=await login('dispatcher@afterfest.demo','Dispatch@2026')
 const adm=await login('admin@afterfest.demo','Admin@2026')

 // Student cannot dispatch trips, create events, or view admin users
 assert.equal((await call('PATCH','/api/trips/metro-2040',{gate:'Gate 1'},stu)).status,403)
 assert.equal((await call('POST','/api/events',{title:'Fake',startTime:'20:00',endTime:'21:00',venueId:'main-auditorium'},stu)).status,403)
 assert.equal((await call('GET','/api/admin/users',undefined,stu)).status,403)

 // Organizer can create event & surge request, CANNOT mutate trips or read IAM users
 const ev=await call('POST','/api/events',{title:'AI Agents Workshop',track:'AI & Cloud',speaker:'Dr. Rao',venueId:'tech-lab-a',startTime:'21:00',endTime:'22:00',capacity:50},org)
 assert.equal(ev.status,201)
 const surge=await call('POST','/api/surges',{eventId:ev.event.id,eventTitle:ev.event.title,gate:'Gate 3',destination:'Metro Station',requestedSeats:18,neededBy:'22:05',reason:'Workshop overflow'},org)
 assert.equal(surge.status,201)
 assert.equal((await call('PATCH','/api/trips/metro-2040',{gate:'Gate 1'},org)).status,403)
 assert.equal((await call('GET','/api/admin/users',undefined,org)).status,403)

 // Dispatcher can approve surge and auto-deploy extra shuttle, CANNOT edit events or read audit log
 const approved=await call('PATCH',`/api/surges/${surge.surge.id}`,{status:'approved',deployShuttle:true},dsp)
 assert.equal(approved.status,200)
 assert.ok(approved.trip?.id)
 assert.equal((await call('PATCH',`/api/events/${ev.event.id}`,{title:'Hijacked'},dsp)).status,403)
 assert.equal((await call('GET','/api/admin/audit',undefined,dsp)).status,403)

 // Dispatcher updates gate with previousGate diff
 const patched=await call('PATCH','/api/trips/metro-2040',{gate:'Gate 1',status:'boarding'},dsp)
 assert.equal(patched.status,200)
 assert.equal(patched.trip.gate,'Gate 1')
 assert.equal(patched.trip.previousGate,'Gate 2')

 // Admin can issue new dispatcher credentials and read audit log
 const issued=await call('POST','/api/admin/users',{name:'New Ops Lead',email:'ops2@afterfest.demo',role:'dispatcher',organization:'Night Shift'},adm)
 assert.equal(issued.status,201)
 assert.ok(issued.temporaryPassword.length>=12)
 const newOpsToken=await login('ops2@afterfest.demo',issued.temporaryPassword)
 assert.equal((await call('GET','/api/reservations',undefined,newOpsToken)).status,200)

 // Admin suspends new dispatcher -> token immediately denied
 assert.equal((await call('PATCH',`/api/admin/users/${issued.user.id}`,{active:false},adm)).status,200)
 assert.equal((await call('GET','/api/auth/me',undefined,newOpsToken)).status,401)

 // Audit log contains history
 const audit=await call('GET','/api/admin/audit',undefined,adm)
 assert.equal(audit.status,200)
 assert.ok(audit.audit.length>=5)
})

test('organizer event RSVP check-in and dispatcher boarding pass check-in',async()=>{
 const {call,login}=createClient()
 const stu=await login('student@afterfest.demo','Student@2026')
 const org=await login('organizer@afterfest.demo','Organizer@2026')
 const dsp=await login('dispatcher@afterfest.demo','Dispatch@2026')

 // Student RSVPs to event & Organizer checks in student pass
 const rsvp=await call('POST','/api/events/ev-awards/rsvp',undefined,stu)
 assert.equal(rsvp.status,200)
 assert.equal(rsvp.rsvped,true)
 const evCheck=await call('POST','/api/events/ev-awards/checkin',{passId:'AF-STU-2042'},org)
 assert.equal(evCheck.status,200)
 assert.equal(evCheck.rsvp.checkedIn,true)
 assert.equal((await call('POST','/api/events/ev-awards/checkin',{passId:'AF-STU-2042'},org)).status,409)

 // Student reserves shuttle & Dispatcher boards passenger & prevents double boarding
 const res=await call('POST','/api/reservations',{tripId:'metro-2105',requestId:'board-req-1'},stu)
 assert.equal(res.status,200)
 const board=await call('POST','/api/reservations/checkin',{passCode:res.reservation.passCode},dsp)
 assert.equal(board.status,200)
 assert.equal(board.reservation.status,'boarded')
 assert.equal((await call('POST','/api/reservations/checkin',{passCode:res.reservation.passCode},dsp)).status,409)
})

test('two devices, cancellation, rebooking, dispatch updates, QR payload and repeat boarding',async()=>{
 const {call,login}=createClient({hosted:true})
 const rider=await login('student@afterfest.demo','Student@2026')
 const other=await login('attendee@afterfest.demo','Attendee@2026')
 const dispatch=await login('dispatcher@afterfest.demo','Dispatch@2026')
 const reserve=(tripId,requestId)=>call('POST','/api/reservations',{tripId,requestId},rider)
 const seats=async id=>(await call('GET','/api/board')).trips.find(t=>t.id===id).seats
 const id='metro-2105',initial=await seats(id)
 const first=await reserve(id,'first-device')
 assert.equal(first.status,200)
 assert.equal((await reserve('metro-2040','second-device')).status,409)
 assert.equal(await seats(id),initial-1)
 const cancel='/api/reservations/'+first.reservation.id
 assert.equal((await call('DELETE',cancel,null,other)).status,403)
 for(let i=0;i<2;i++)assert.equal((await call('DELETE',cancel,null,rider)).status,200)
 assert.equal(await seats(id),initial)
 const next=await reserve(id,'third-device')
 assert.equal(next.status,200)
 assert.equal((await call('PATCH','/api/trips/'+id,{seats:initial+100},dispatch)).status,400)
 assert.equal((await call('PATCH','/api/trips/'+id,{seats:initial-2,expectedSeats:initial},dispatch)).status,409)
 assert.equal((await call('PATCH','/api/trips/'+id,{gate:'Gate 4'},dispatch)).status,200)
 assert.equal(await seats(id),initial-1)
 const scan=trip=>call('POST','/api/reservations/checkin',{passCode:'AFTERFEST-PASS:'+next.reservation.passCode+':'+trip},dispatch)
 assert.equal((await scan('metro-2040')).status,409)
 assert.equal((await scan(id)).status,200)
 assert.equal((await scan(id)).status,409)
 assert.equal((await call('DELETE','/api/reservations/third-device',null,rider)).status,409)
 assert.equal(await seats(id),initial-1)
})

test('public board only returns public collections and no active sessions or sign-in data',async()=>{
 const {call}=createClient({hosted:true})
 const board=await call('GET','/api/board')
 assert.deepEqual(Object.keys(board).sort(),['announcements','events','status','trips','venues'])
 assert.doesNotMatch(JSON.stringify(board),/passwordHash|userEmail|passCode|@afterfest.demo/)
 assert.equal((await call('GET','/api/admin/audit')).status,401)
 assert.equal((await call('GET','/api/reservations')).status,401)
 assert.equal((await call('GET','/api/auth/demo-accounts')).enabled,false)
})
