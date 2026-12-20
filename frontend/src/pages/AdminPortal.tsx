import { FormEvent, useState } from 'react'
import { api, ApiError, formatIST } from '../api'
import { Analytics, AuditEntry, Role, User, roleLabel } from '../types'
import { Icon } from '../components/Icons'
import { RoleBadge } from '../components/StatusBadge'

interface Props {
  user: User
  analytics: Analytics | null
  users: User[]
  audit: AuditEntry[]
  onRefresh: () => void
}

type Tab = 'overview' | 'users' | 'audit'

export function AdminPortal({ user, analytics, users, audit, onRefresh }: Props) {
  const [tab, setTab] = useState<Tab>('overview')
  const [notice, setNotice] = useState<{ text: string; problem?: boolean } | null>(null)
  const [issuedCreds, setIssuedCreds] = useState<{ email: string; role: string; password: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function issueUser(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const form = ev.currentTarget
    const fd = new FormData(form)
    setBusy(true); setNotice(null); setIssuedCreds(null)
    try {
      const passwordInput = String(fd.get('password') || '').trim()
      const res = await api<{ user: User; temporaryPassword: string }>('/api/admin/users', 'POST', {
        name: fd.get('name'),
        email: fd.get('email'),
        role: fd.get('role'),
        organization: fd.get('organization'),
        ...(passwordInput ? { password: passwordInput } : {})
      })
      setIssuedCreds({ email: res.user.email, role: res.user.role, password: res.temporaryPassword })
      setNotice({ text: `Credentials issued for ${res.user.name} (${roleLabel(res.user.role)}). Copy the password below before closing.` })
      form.reset()
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Could not issue account.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  async function toggleActive(target: User) {
    setBusy(true); setNotice(null)
    try {
      await api(`/api/admin/users/${target.id}`, 'PATCH', { active: !target.active })
      setNotice({ text: `${target.email} is now ${!target.active ? 'active' : 'suspended'}.` })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Update failed.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  async function resetPassword(target: User) {
    setBusy(true); setNotice(null)
    try {
      const res = await api<{ temporaryPassword: string }>(`/api/admin/users/${target.id}`, 'PATCH', { resetPassword: true })
      setIssuedCreds({ email: target.email, role: target.role, password: res.temporaryPassword })
      setNotice({ text: `Temporary password generated for ${target.email}.` })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Reset failed.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="portal-page">
      <section className="mast compact">
        <div className="eyebrow">
          <Icon name="shield" size={15} /> COMMAND CENTER <span></span> {user.name.toUpperCase()}
        </div>
        <h1>Enterprise <em>control.</em></h1>
        <p>Live campus telemetry, role-based credential issuance (IAM), and immutable audit history.</p>
        <div className="track-lines" aria-hidden="true"><b /><b /><b /><i /><i /></div>
      </section>

      <div className="subnav">
        <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}><Icon name="chart" size={16} /> Analytics &amp; Gates</button>
        <button className={tab === 'users' ? 'active' : ''} onClick={() => setTab('users')}><Icon name="users" size={16} /> Credentials &amp; IAM ({users.length})</button>
        <button className={tab === 'audit' ? 'active' : ''} onClick={() => setTab('audit')}><Icon name="shield" size={16} /> Audit Log ({audit.length})</button>
      </div>

      {notice && <p className={'alert ' + (notice.problem ? '' : 'good')} role="status">{notice.text}</p>}

      {issuedCreds && (
        <aside className="cred-reveal">
          <div>
            <strong>One-time generated credentials ({roleLabel(issuedCreds.role)})</strong>
            <p>Email: <code>{issuedCreds.email}</code> · Temp password: <code>{issuedCreds.password}</code></p>
          </div>
          <button
            className="row-button"
            onClick={() => navigator.clipboard?.writeText(`Portal: /login\nRole: ${issuedCreds.role}\nEmail: ${issuedCreds.email}\nPassword: ${issuedCreds.password}`)}
          >
            <Icon name="copy" size={15} /> Copy credentials
          </button>
        </aside>
      )}

      {tab === 'overview' && analytics && (
        <section className="section-stack">
          <div className="kpi-grid">
            <div className="kpi-card">
              <span>Fleet utilization</span>
              <strong>{analytics.kpis.utilizationPct}%</strong>
              <small>{analytics.kpis.seatsRemaining} / {analytics.kpis.totalCapacity} seats open</small>
            </div>
            <div className="kpi-card">
              <span>Active passes</span>
              <strong>{analytics.kpis.activeReservations}</strong>
              <small>{analytics.kpis.boardedCount} boarded · {analytics.kpis.cancelledCount} released</small>
            </div>
            <div className="kpi-card">
              <span>Event RSVPs</span>
              <strong>{analytics.kpis.totalEventRsvps}</strong>
              <small>{analytics.kpis.liveEvents} live / {analytics.kpis.totalEvents} total events</small>
            </div>
            <div className="kpi-card">
              <span>Pending surges</span>
              <strong>{analytics.kpis.pendingSurges}</strong>
              <small>{analytics.kpis.activeUsers} active credentialed accounts</small>
            </div>
          </div>

          <div className="two-col">
            <section className="card-panel">
              <h3>Gate crowd pressure vs shuttle supply</h3>
              <div className="gate-bars">
                {analytics.gateLoad.map(g => {
                  const ratio = g.seatsLeft > 0 ? Math.min(100, Math.round((g.expectedCrowd / (g.seatsLeft * 10)) * 100)) : 100
                  return (
                    <div key={g.gate} className="gate-bar-row">
                      <div className="gate-bar-head">
                        <strong>{g.gate}</strong>
                        <span>{g.expectedCrowd} RSVPs · {g.activeTrips} shuttles · {g.seatsLeft} seats left</span>
                      </div>
                      <div className="bar-lg">
                        <span style={{ width: `${ratio}%` }} className={ratio > 80 ? 'hot' : ''} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            <section className="card-panel">
              <h3>Provisioned credentials by role</h3>
              <div className="role-breakdown">
                {(['student', 'attendee', 'organizer', 'dispatcher', 'admin'] as Role[]).map(r => (
                  <div key={r} className="role-stat">
                    <RoleBadge role={r} />
                    <strong>{analytics.roleBreakdown[r] || 0}</strong>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </section>
      )}

      {tab === 'users' && (
        <div className="two-col wide-right">
          <section className="card-panel">
            <h3>Issue new role credentials</h3>
            <p className="muted-sm">Leave password blank to auto-generate a strong 12-character temporary password.</p>
            <form className="stack-form" onSubmit={issueUser}>
              <label>Full name<input name="name" required placeholder="e.g. Siddharth Rao" /></label>
              <label>Email address<input name="email" type="email" required placeholder="siddharth@afterfest.demo" /></label>
              <label>Role
                <select name="role" defaultValue="organizer">
                  <option value="student">Student</option>
                  <option value="attendee">Attendee</option>
                  <option value="organizer">Organizer (Events &amp; Venues)</option>
                  <option value="dispatcher">Dispatcher (Fleet &amp; Gates)</option>
                  <option value="admin">Admin Ops (Command Center)</option>
                </select>
              </label>
              <label>Team / Organization<input name="organization" placeholder="e.g. Night Shift Transport" /></label>
              <label>Password (optional)<input name="password" type="password" minLength={6} placeholder="Auto-generate if empty" /></label>
              <button className="primary" disabled={busy}><Icon name="plus" size={16} /> Issue credentials</button>
            </form>
          </section>

          <section className="card-panel">
            <h3>Directory &amp; access control</h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Pass ID</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id}>
                      <td><strong>{u.name}</strong><br /><small className="muted-sm">{u.email}</small></td>
                      <td><RoleBadge role={u.role} /></td>
                      <td><code>{u.passId}</code></td>
                      <td><span className={'tag ' + (u.active ? 'boarding' : 'cancelled')}><i />{u.active ? 'Active' : 'Suspended'}</span></td>
                      <td>
                        <div className="inline-actions">
                          <button className="row-button" disabled={busy} onClick={() => resetPassword(u)}>Reset pw</button>
                          {u.id !== user.id && (
                            <button className={`row-button ${u.active ? 'danger' : ''}`} disabled={busy} onClick={() => toggleActive(u)}>
                              {u.active ? 'Suspend' : 'Restore'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {tab === 'audit' && (
        <section className="card-panel">
          <div className="panel-head">
            <h3>Immutable audit trail</h3>
            <span className="muted-sm">Every login, gate move, reservation, event edit, and IAM action</span>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time (IST)</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Target</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {audit.map(entry => (
                  <tr key={entry.id}>
                    <td className="nowrap">{formatIST(entry.createdAt)}</td>
                    <td><code>{entry.action}</code></td>
                    <td><strong>{entry.actorName}</strong><br /><RoleBadge role={entry.actorRole} /></td>
                    <td><code>{entry.target}</code></td>
                    <td>{entry.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
