import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, clearStoredSession, formatIST, getStoredToken, getStoredUser } from './api'
import {
  Analytics,
  Announcement,
  AuditEntry,
  EventRsvp,
  FestEvent,
  Reservation,
  Role,
  SurgeRequest,
  Trip,
  User,
  Venue,
  homeRouteForRole
} from './types'
import { Icon } from './components/Icons'
import { RoleBadge } from './components/StatusBadge'
import { ShareModal } from './components/ShareModal'
import { LoginPage } from './pages/LoginPage'
import { RiderPortal } from './pages/RiderPortal'
import { OrganizerPortal } from './pages/OrganizerPortal'
import { DispatcherPortal } from './pages/DispatcherPortal'
import { AdminPortal } from './pages/AdminPortal'

function normalizePath(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/') return '/rider'
  return clean
}

export function App() {
  const [path, setPath] = useState<string>(() => {
    const p = normalizePath(location.pathname)
    // Legacy query-param compatibility
    if (new URLSearchParams(location.search).get('view') === 'dispatch') return '/dispatcher'
    return p
  })
  const [user, setUser] = useState<User | null>(() => getStoredUser<User>())
  const [authReady, setAuthReady] = useState(false)

  const [trips, setTrips] = useState<Trip[]>([])
  const [events, setEvents] = useState<FestEvent[]>([])
  const [venues, setVenues] = useState<Venue[]>([])
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [myReservations, setMyReservations] = useState<Reservation[]>([])
  const [myRsvps, setMyRsvps] = useState<EventRsvp[]>([])
  const [allReservations, setAllReservations] = useState<Reservation[]>([])
  const [surges, setSurges] = useState<SurgeRequest[]>([])
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [adminUsers, setAdminUsers] = useState<User[]>([])
  const [audit, setAudit] = useState<AuditEntry[]>([])

  const [lastSync, setLastSync] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [offline, setOffline] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const inFlight = useRef(false)

  const navigate = useCallback((nextPath: string, replace = false) => {
    const normalized = normalizePath(nextPath.split('?')[0])
    if (replace) history.replaceState(null, '', nextPath)
    else history.pushState(null, '', nextPath)
    setPath(normalized)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    const onPop = () => setPath(normalizePath(location.pathname))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // Validate stored JWT on initial load
  useEffect(() => {
    const token = getStoredToken()
    if (!token) {
      setUser(null)
      setAuthReady(true)
      return
    }
    api<{ user: User }>('/api/auth/me')
      .then(res => setUser(res.user))
      .catch(() => {
        clearStoredSession()
        setUser(null)
      })
      .finally(() => setAuthReady(true))
  }, [])

  const refresh = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const board = await api<{trips:Trip[], events:FestEvent[], venues:Venue[], announcements:Announcement[]}>('/api/board', 'GET', undefined, '')
      setTrips(board.trips)
      setEvents(board.events)
      setVenues(board.venues)
      setAnnouncements(board.announcements)

      const token = getStoredToken()
      if (token && user) {
        const my = await api<{ reservations: Reservation[]; rsvps: EventRsvp[] }>('/api/my/overview')
        setMyReservations(my.reservations)
        setMyRsvps(my.rsvps)

        if (['organizer', 'dispatcher', 'admin'].includes(user.role)) {
          const s = await api<{ surges: SurgeRequest[] }>('/api/surges')
          setSurges(s.surges)
        }
        if (['dispatcher', 'admin'].includes(user.role)) {
          const m = await api<{ reservations: Reservation[] }>('/api/reservations')
          setAllReservations(m.reservations)
        }
        if (user.role === 'admin') {
          const [a, u, log] = await Promise.all([
            api<Analytics>('/api/analytics'),
            api<{ users: User[] }>('/api/admin/users'),
            api<{ audit: AuditEntry[] }>('/api/admin/audit')
          ])
          setAnalytics(a)
          setAdminUsers(u.users)
          setAudit(log.audit)
        }
      }

      const stamp = Date.now()
      setLastSync(stamp)
      setNow(stamp)
      setOffline(false)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        clearStoredSession()
        setUser(null)
      } else {
        setOffline(true)
      }
    } finally {
      inFlight.current = false
    }
  }, [user])

  useEffect(() => {
    void refresh()
    const onVisibility = () => { if (!document.hidden) void refresh() }
    const poll = setInterval(onVisibility, 5000)
    document.addEventListener('visibilitychange', onVisibility)
    const tick = setInterval(() => setNow(Date.now()), 1000)
    const onNet = (e: Event) => {
      if (e.type === 'offline') setOffline(true)
      else void refresh()
    }
    window.addEventListener('offline', onNet)
    window.addEventListener('online', onNet)
    return () => {
      clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisibility)
      clearInterval(tick)
      window.removeEventListener('offline', onNet)
      window.removeEventListener('online', onNet)
    }
  }, [refresh])

  async function handleLogout() {
    try {
      await api('/api/auth/logout', 'POST')
    } catch { /* ignore */ }
    clearStoredSession()
    setUser(null)
    setMyReservations([])
    setMyRsvps([])
    setAllReservations([])
    setSurges([])
    setAnalytics(null)
    setAdminUsers([])
    setAudit([])
    navigate('/login')
  }

  const fresh = !!lastSync && !offline && now - lastSync < 18000
  const requested = new URLSearchParams(location.search).get('role')
  const initialRoleParam = (requested && ['student','attendee','organizer','dispatcher','admin'].includes(requested) ? requested : 'student') as Role

  // Strict route guard for staff portals
  if (path === '/login' && authReady) {
    return (
      <LoginPage
        initialRole={initialRoleParam}
        onAuthenticated={(u, _t, target) => {
          setUser(u)
          navigate(target, true)
        }}
        onViewPublicBoard={() => navigate('/rider')}
      />
    )
  }

  const needsStaffLogin =
    (path === '/organizer' && (!user || !['organizer', 'admin'].includes(user.role))) ||
    (path === '/dispatcher' && (!user || !['dispatcher', 'admin'].includes(user.role))) ||
    (path === '/admin' && (!user || user.role !== 'admin'))

  if (needsStaffLogin && authReady) {
    const requestedRole: Role =
      path === '/organizer' ? 'organizer' : path === '/dispatcher' ? 'dispatcher' : 'admin'
    return (
      <LoginPage
        initialRole={requestedRole}
        onAuthenticated={(u, _t, target) => {
          setUser(u)
          navigate(target, true)
        }}
        onViewPublicBoard={() => navigate('/rider')}
      />
    )
  }

  const canSeeOrganizer = user && ['organizer', 'admin'].includes(user.role)
  const canSeeDispatcher = user && ['dispatcher', 'admin'].includes(user.role)
  const canSeeAdmin = user && user.role === 'admin'

  return (
    <div className="app-shell">
      <header>
        <div className="top shell">
          <a
            href={user ? homeRouteForRole(user.role) : '/rider'}
            className="brand"
            onClick={e => {
              e.preventDefault()
              navigate(user ? homeRouteForRole(user.role) : '/rider')
            }}
          >
            <span className="brand-icon"><Icon name="bus" size={19} /></span>
            <span>
              AfterFest
              <small>WINTER FESTIVAL</small>
            </span>
          </a>

          <nav aria-label="Primary portals">
            <button className={path === '/rider' ? 'selected' : ''} onClick={() => navigate('/rider')}>
              Rider Board
            </button>
            {canSeeOrganizer && (
              <button className={path === '/organizer' ? 'selected' : ''} onClick={() => navigate('/organizer')}>
                Organizer
              </button>
            )}
            {canSeeDispatcher && (
              <button className={path === '/dispatcher' ? 'selected' : ''} onClick={() => navigate('/dispatcher')}>
                Dispatcher
              </button>
            )}
            {canSeeAdmin && (
              <button className={path === '/admin' ? 'selected' : ''} onClick={() => navigate('/admin')}>
                Admin
              </button>
            )}
          </nav>

          <div className="header-right">
            <div className="sync-chip" title={lastSync ? `Last checked ${formatIST(new Date(lastSync).toISOString())} IST` : 'Connecting'}>
              <span className={fresh ? 'on' : ''} />
              <small>{fresh ? 'Live' : offline ? 'Offline' : 'Syncing'}</small>
            </div>
            <button className="share-btn" aria-label="Share board QR" onClick={() => setShareOpen(true)}>
              <Icon name="qr" size={16} />
            </button>
            {user ? (
              <div className="user-pill">
                <RoleBadge role={user.role} />
                <button className="logout-btn" onClick={handleLogout} aria-label="Sign out" title="Sign out">
                  <Icon name="logout" size={16} />
                </button>
              </div>
            ) : (
              <button className="login-nav-btn" onClick={() => navigate('/login')}>
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="shell">
        {!fresh && (
          <div className="offline-bar" role="status">
            {offline || lastSync
              ? 'Connection paused — displaying last synced campus state. Reservations & dispatch writes are temporarily disabled.'
              : 'Connecting to AfterFest live telemetry…'}
            <button className="icon-btn" onClick={refresh} aria-label="Retry sync">
              <Icon name="refresh" size={14} />
            </button>
          </div>
        )}

        {path === '/organizer' && user && canSeeOrganizer ? (
          <OrganizerPortal
            user={user}
            events={events}
            venues={venues}
            announcements={announcements}
            surges={surges}
            onRefresh={refresh}
          />
        ) : path === '/dispatcher' && user && canSeeDispatcher ? (
          <DispatcherPortal
            user={user}
            trips={trips}
            reservations={allReservations}
            surges={surges}
            fresh={fresh}
            onRefresh={refresh}
          />
        ) : path === '/admin' && user && canSeeAdmin ? (
          <AdminPortal
            user={user}
            analytics={analytics}
            users={adminUsers}
            audit={audit}
            onRefresh={refresh}
          />
        ) : (
          <RiderPortal
            user={user}
            trips={trips}
            events={events}
            venues={venues}
            announcements={announcements}
            reservations={myReservations}
            rsvps={myRsvps}
            fresh={fresh}
            onRefresh={refresh}
            onRequireLogin={() => navigate('/login?role=student')}
          />
        )}

        <footer>
          <span><Icon name="bus" size={15} /> AfterFest</span>
          <p>
            Role portals: <a href="/login?role=student" onClick={e => { e.preventDefault(); navigate('/login?role=student') }}>Student</a> ·{' '}
            <a href="/login?role=organizer" onClick={e => { e.preventDefault(); navigate('/organizer') }}>Organizer</a> ·{' '}
            <a href="/login?role=dispatcher" onClick={e => { e.preventDefault(); navigate('/dispatcher') }}>Dispatcher</a> ·{' '}
            <a href="/login?role=admin" onClick={e => { e.preventDefault(); navigate('/admin') }}>Admin</a>
          </p>
        </footer>
      </main>

      <ShareModal
        open={shareOpen}
        title="Share AfterFest Live Board"
        subtitle="Scan on any phone to view live campus gates and departures."
        url={`${location.origin}/rider`}
        onClose={() => setShareOpen(false)}
      />
    </div>
  )
}
