import { FormEvent, useEffect, useState } from 'react'
import { api, ApiError, setStoredSession } from '../api'
import { DemoAccount, Role, User, homeRouteForRole, roleLabel } from '../types'
import { Icon } from '../components/Icons'

interface Props {
  initialRole?: Role
  onAuthenticated: (user: User, token: string, targetRoute: string) => void
  onViewPublicBoard: () => void
}

const PORTAL_META: Record<Role, { title: string; subtitle: string; badge: string }> = {
  student: {
    title: 'Student Portal',
    subtitle: 'Campus shuttle passes, hostel loops, and session wayfinding.',
    badge: 'Campus Rider'
  },
  attendee: {
    title: 'Attendee Portal',
    subtitle: 'Event schedule, venue directions, and instant boarding passes.',
    badge: 'Guest Delegate'
  },
  organizer: {
    title: 'Organizer Console',
    subtitle: 'Run sessions, monitor venue crowds, check in passes, and request shuttles.',
    badge: 'Event Team'
  },
  dispatcher: {
    title: 'Dispatch Desk',
    subtitle: 'Control fleet departures, pickup gates, seat allotments, and boarding.',
    badge: 'Transport Ops'
  },
  admin: {
    title: 'Command Center',
    subtitle: 'Issue role credentials, inspect live KPIs, and audit every action.',
    badge: 'Enterprise Admin'
  }
}

export function LoginPage({ initialRole = 'student', onAuthenticated, onViewPublicBoard }: Props) {
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [selectedRole, setSelectedRole] = useState<Role>(initialRole)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [organization, setOrganization] = useState('')
  const [registerRole, setRegisterRole] = useState<'student' | 'attendee'>('student')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([])

  useEffect(() => {
    api<{ enabled: boolean; accounts: DemoAccount[] }>('/api/auth/demo-accounts', 'GET', undefined, '')
      .then(data => {
        if (data.enabled) setDemoAccounts(data.accounts)
      })
      .catch(() => {})
  }, [])

  function fillDemo(acc: DemoAccount) {
    setTab('login')
    setSelectedRole(acc.role)
    setEmail(acc.email)
    setPassword(acc.password)
    setError('')
  }

  async function handleLogin(ev: FormEvent) {
    ev.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await api<{ token: string; user: User }>('/api/auth/login', 'POST', { email, password }, '')
      setStoredSession(res.token, res.user)
      onAuthenticated(res.user, res.token, homeRouteForRole(res.user.role))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Unable to sign in. Check connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRegister(ev: FormEvent) {
    ev.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await api<{ token: string; user: User }>(
        '/api/auth/register',
        'POST',
        { name, email, password, role: registerRole, organization },
        ''
      )
      setStoredSession(res.token, res.user)
      onAuthenticated(res.user, res.token, homeRouteForRole(res.user.role))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create account.')
    } finally {
      setBusy(false)
    }
  }

  const meta = PORTAL_META[selectedRole]

  return (
    <div className="login-shell">
      <div className="login-hero">
        <div className="login-brand">
          <span className="brand-icon"><Icon name="bus" size={20} /></span>
          <div>
            <strong>AfterFest</strong>
            <small>ENTERPRISE LOGISTICS OS</small>
          </div>
        </div>

        <div className="login-copy">
          <div className="eyebrow"><Icon name="snow" size={15} /> WINTER TECH FEST <span></span> MULTI-ROLE PLATFORM</div>
          <h1>One campus.<br /><em>Zero confusion.</em></h1>
          <p>
            Every student, attendee, organizer, and dispatcher signs in to their dedicated workspace.
            Events, gate assignments, seat allotments, and live crowd wayfinding stay synchronized across campus.
          </p>
        </div>

        <div className="portal-features">
          <div><Icon name="shield" size={17} /><span>Strict role-based JWT portals &amp; immutable audit logs</span></div>
          <div><Icon name="zap" size={17} /><span>Atomic last-seat reservations (DynamoDB transactions)</span></div>
          <div><Icon name="map" size={17} /><span>Live campus map linking events to nearest pickup gates</span></div>
          <div><Icon name="bus" size={17} /><span>Organizer → Dispatcher surge handoff in real time</span></div>
        </div>

        <button className="ghost-light" type="button" onClick={onViewPublicBoard}>
          View live public departure board <Icon name="arrow" size={16} />
        </button>
      </div>

      <div className="login-card-wrap">
        <div className="login-card">
          <div className="role-switcher" role="tablist" aria-label="Select portal">
            {(['student', 'attendee', 'organizer', 'dispatcher', 'admin'] as Role[]).map(r => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={selectedRole === r}
                className={selectedRole === r ? 'active' : ''}
                onClick={() => {
                  setSelectedRole(r)
                  setError('')
                  const match = demoAccounts.find(d => d.role === r)
                  if (match && tab === 'login' && !email) {
                    setEmail(match.email)
                  }
                }}
              >
                {roleLabel(r)}
              </button>
            ))}
          </div>

          <div className="login-header">
            <span className="pill-subtle">{meta.badge}</span>
            <h2>{tab === 'login' ? meta.title : 'Create Rider Account'}</h2>
            <p className="muted-sm">{tab === 'login' ? meta.subtitle : 'Self-register as a Student or Attendee. Staff credentials are issued by an Admin.'}</p>
          </div>

          <div className="auth-tabs">
            <button type="button" className={tab === 'login' ? 'active' : ''} onClick={() => { setTab('login'); setError('') }}>
              Sign in with credentials
            </button>
            <button type="button" className={tab === 'register' ? 'active' : ''} onClick={() => { setTab('register'); setError('') }}>
              New Student / Attendee
            </button>
          </div>

          {error && <p className="alert" role="alert">{error}</p>}

          {tab === 'login' ? (
            <form onSubmit={handleLogin} className="stack-form">
              <label>
                Email address
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@afterfest.demo"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </label>
              <button className="primary full-btn" type="submit" disabled={busy}>
                <Icon name="lock" size={16} />
                {busy ? 'Authenticating…' : `Sign in to ${meta.title}`}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="stack-form">
              <label>
                Full name
                <input
                  type="text"
                  required
                  placeholder="e.g. Priya Nair"
                  value={name}
                  onChange={e => setName(e.target.value)}
                />
              </label>
              <label>
                Account type
                <select value={registerRole} onChange={e => setRegisterRole(e.target.value as 'student' | 'attendee')}>
                  <option value="student">Student (Campus ID)</option>
                  <option value="attendee">Attendee / External Delegate</option>
                </select>
              </label>
              <label>
                Department / Organization
                <input
                  type="text"
                  placeholder={registerRole === 'student' ? 'e.g. CSE · Year 3' : 'e.g. Tech Corp'}
                  value={organization}
                  onChange={e => setOrganization(e.target.value)}
                />
              </label>
              <label>
                Email address
                <input
                  type="email"
                  required
                  placeholder="you@university.edu"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </label>
              <label>
                Password (min 6 chars)
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Create a strong password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </label>
              <button className="primary full-btn" type="submit" disabled={busy}>
                {busy ? 'Creating account…' : 'Create account & enter portal'}
              </button>
            </form>
          )}

          {demoAccounts.length > 0 && (
            <div className="demo-creds">
              <div className="demo-creds-head">
                <strong>Sandbox demo credentials</strong>
                <span>Click to autofill any role</span>
              </div>
              <div className="demo-grid">
                {demoAccounts.map(acc => (
                  <button
                    key={acc.role}
                    type="button"
                    className={`demo-chip ${selectedRole === acc.role ? 'selected' : ''}`}
                    onClick={() => fillDemo(acc)}
                  >
                    <strong>{roleLabel(acc.role)}</strong>
                    <small>{acc.email}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
