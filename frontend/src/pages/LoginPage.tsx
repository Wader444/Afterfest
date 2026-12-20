import { NightRide } from '../components/NightRide'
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
    subtitle: 'Sign in to reserve a seat and keep your boarding pass handy.',
    badge: 'Rider access'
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
            <small>CAMPUS TRANSIT</small>
          </div>
        </div>

        <div className="login-copy">
          <div className="eyebrow"><Icon name="snow" size={16} /> WINTER TECH FEST <span /> 2026</div>
          <h1>Catch your<br /><em>ride home.</em></h1>
          <p>Find your gate and save a seat on the next shuttle before you leave the venue.</p>
          <button className="ghost-light" type="button" onClick={onViewPublicBoard}>
            View live departures <Icon name="arrow" size={17} />
          </button>
        </div>
        <NightRide />
      </div>

      <div className="login-card-wrap">
        <div className="login-card">
          <div className="login-intro">Choose your role</div>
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
                  if (r === 'student' || r === 'attendee') setRegisterRole(r)
                  else setTab('login')
                  setError('')
                  const match = demoAccounts.find(d => d.role === r)
                  if (match && tab === 'login' && !email) {
                    setEmail(match.email)
                  }
                }}
              >
                {r === 'admin' ? 'Admin' : roleLabel(r)}
              </button>
            ))}
          </div>

          <div className="login-header" key={selectedRole+tab}>
            <span className="auth-kicker">{tab === 'login' ? meta.badge : 'Rider access'}</span>
            <h2>{tab === 'login' ? meta.title : 'Create Rider Account'}</h2>
            <p className="muted-sm">{tab === 'login' ? meta.subtitle : 'Students and visitors can create accounts. Ask your team lead for staff access.'}</p>
          </div>

          <div className="auth-tabs">
            <button type="button" className={tab === 'login' ? 'active' : ''} onClick={() => { setTab('login'); setError('') }}>
              Sign in
            </button>
            <button type="button" className={tab === 'register' ? 'active' : ''} onClick={() => { setTab('register'); setError('') }}>
              Create account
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
                  placeholder="you@university.edu"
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
                  placeholder="Your password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </label>
              <button className="primary full-btn" type="submit" disabled={busy}>
                <Icon name="lock" size={16} />
                {busy ? 'Authenticating…' : 'Sign in'}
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
                Password (10–128 characters)
                <input
                  type="password"
                  required
                  minLength={10} maxLength={128}
                  placeholder="Create a strong password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </label>
              <button className="primary full-btn" type="submit" disabled={busy}>
                {busy ? 'Creating account…' : 'Create account'}
              </button>
            </form>
          )}

          <div className="board-link">Just checking times? <button type="button" onClick={onViewPublicBoard}>Open the board <Icon name="arrow" size={15} /></button></div>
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
