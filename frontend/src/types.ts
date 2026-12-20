export type Role = 'attendee' | 'student' | 'organizer' | 'dispatcher' | 'admin'
export type TripStatus = 'scheduled' | 'boarding' | 'delayed' | 'departed' | 'cancelled'
export type EventStatus = 'scheduled' | 'live' | 'delayed' | 'completed' | 'cancelled'

export const TRIP_STATUSES: TripStatus[] = ['scheduled', 'boarding', 'delayed', 'departed', 'cancelled']
export const EVENT_STATUSES: EventStatus[] = ['scheduled', 'live', 'delayed', 'completed', 'cancelled']
export const GATES = ['Gate 1', 'Gate 2', 'Gate 3', 'Gate 4'] as const
export const TRACKS = ['Keynote', 'AI & Cloud', 'Systems', 'Security', 'Robotics', 'Hackathon', 'Networking'] as const

export interface User {
  id: string
  email: string
  name: string
  role: Role
  organization?: string
  passId: string
  active: boolean
  createdAt?: string
}

export interface DemoAccount {
  role: Role
  email: string
  password: string
  name: string
  organization: string
}

export interface Trip {
  id: string
  time: string
  destination: string
  gate: string
  previousGate?: string
  seats: number
  capacity?: number
  vehicle?: string
  driver?: string
  notes?: string
  status: TripStatus
  updatedAt: string
}

export interface Venue {
  id: string
  name: string
  building: string
  floor: string
  nearestGate: string
  walkMinutes: number
  capacity: number
  x: number
  y: number
  kind: 'venue' | 'gate'
  description: string
}

export interface FestEvent {
  id: string
  title: string
  track: string
  speaker: string
  venueId: string
  venueName: string
  building: string
  nearestGate: string
  startTime: string
  endTime: string
  capacity: number
  rsvpCount: number
  status: EventStatus
  description: string
  updatedAt: string
}

export interface Reservation {
  id: string
  tripId: string
  passCode?: string
  status: 'reserved' | 'boarded' | 'cancelled'
  userId: string
  userName: string
  userEmail: string
  userRole: string
  previousTripId?: string
  boardedAt?: string
  boardedBy?: string
  cancelledAt?: string
  createdAt: string
}

export interface EventRsvp {
  id: string
  eventId: string
  userId: string
  userName: string
  userEmail: string
  userPassId: string
  checkedIn: boolean
  checkedInAt?: string
  createdAt: string
}

export interface Announcement {
  id: string
  title: string
  message: string
  severity: 'info' | 'warning' | 'urgent'
  audience: string
  authorName: string
  authorRole: string
  createdAt: string
}

export interface SurgeRequest {
  id: string
  eventId?: string
  eventTitle: string
  gate: string
  destination: string
  requestedSeats: number
  neededBy: string
  reason: string
  status: 'pending' | 'approved' | 'declined'
  requestedBy: string
  requestedByEmail: string
  resolvedBy?: string
  resolutionNote?: string
  createdTripId?: string
  createdAt: string
  updatedAt: string
}

export interface AuditEntry {
  id: string
  action: string
  actorName: string
  actorRole: string
  actorEmail: string
  target: string
  detail: string
  createdAt: string
}

export interface Analytics {
  kpis: {
    totalTrips: number
    activeTrips: number
    totalCapacity: number
    seatsRemaining: number
    utilizationPct: number
    activeReservations: number
    boardedCount: number
    cancelledCount: number
    totalEvents: number
    liveEvents: number
    totalEventRsvps: number
    totalEventCapacity: number
    pendingSurges: number
    totalUsers: number
    activeUsers: number
  }
  gateLoad: Array<{
    gate: string
    activeTrips: number
    seatsLeft: number
    expectedCrowd: number
  }>
  roleBreakdown: Record<Role, number>
}

export const homeRouteForRole = (role: Role): string => {
  switch (role) {
    case 'organizer':
      return '/organizer'
    case 'dispatcher':
      return '/dispatcher'
    case 'admin':
      return '/admin'
    default:
      return '/rider'
  }
}

export const roleLabel = (role: Role | string): string => {
  const labels: Record<string, string> = {
    student: 'Student',
    attendee: 'Attendee',
    organizer: 'Organizer',
    dispatcher: 'Dispatcher',
    admin: 'Admin Ops'
  }
  return labels[role] || role
}
