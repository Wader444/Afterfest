import { FormEvent, useState } from 'react'
import { api, ApiError, formatIST, isBookable, titleCase } from '../api'
import { GATES, Reservation, SurgeRequest, TRIP_STATUSES, Trip, User } from '../types'
import { Icon } from '../components/Icons'
import { TripStatusBadge } from '../components/StatusBadge'

interface Props {
  user: User
  trips: Trip[]
  reservations: Reservation[]
  surges: SurgeRequest[]
  fresh: boolean
  onRefresh: () => void
}

type Tab = 'fleet' | 'gates' | 'checkin' | 'manifest' | 'surges'

export function DispatcherPortal({ user, trips, reservations, surges, fresh, onRefresh }: Props) {
  const [tab, setTab] = useState<Tab>('fleet')
  const [editorId, setEditorId] = useState('')
  const [showAddTrip, setShowAddTrip] = useState(false)
  const [passCode, setPassCode] = useState('')
  const [notice, setNotice] = useState<{ text: string; problem?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [reassignTarget, setReassignTarget] = useState<Record<string, string>>({})

  const pendingSurges = surges.filter(s => s.status === 'pending')

  async function updateTrip(ev: FormEvent<HTMLFormElement>, trip: Trip) {
    ev.preventDefault()
    if (!fresh) return
    const form = ev.currentTarget
    const fd = new FormData(form)
    setBusy(true); setNotice(null)
    try {
      await api(`/api/trips/${encodeURIComponent(trip.id)}`, 'PATCH', {
        time: fd.get('time'),
        gate: fd.get('gate'),
        status: fd.get('status'),
        ...(Number(fd.get('seats')) !== Number(fd.get('originalSeats')) ? { seats: Number(fd.get('seats')), expectedSeats: Number(fd.get('originalSeats')) } : {}),
        vehicle: fd.get('vehicle'),
        driver: fd.get('driver')
      })
      setEditorId('')
      setNotice({ text: `Published update for ${trip.destination}. Student & attendee passes refreshed automatically.` })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Update failed.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  async function addTrip(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const form = ev.currentTarget
    const fd = new FormData(form)
    setBusy(true); setNotice(null)
    try {
      await api('/api/trips', 'POST', {
        destination: fd.get('destination'),
        time: fd.get('time'),
        gate: fd.get('gate'),
        capacity: Number(fd.get('capacity')),
        seats: Number(fd.get('capacity')),
        vehicle: fd.get('vehicle'),
        driver: fd.get('driver'),
        notes: fd.get('notes')
      })
      setShowAddTrip(false)
      form.reset()
      setNotice({ text: 'New shuttle added and published to rider boards.' })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Could not create trip.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  async function boardPass(ev: FormEvent) {
    ev.preventDefault()
    setBusy(true); setNotice(null)
    try {
      const res = await api<{ reservation: Reservation }>('/api/reservations/checkin', 'POST', { passCode })
      setPassCode('')
      setNotice({ text: `Boarded ${res.reservation.userName} (${res.reservation.passCode || res.reservation.id.slice(-6).toUpperCase()}) on ${res.reservation.tripId}.` })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Boarding check-in failed.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  async function reassign(res: Reservation) {
    const target = reassignTarget[res.id]
    if (!target) return
    setBusy(true); setNotice(null)
    try {
      await api(`/api/reservations/${res.id}/reassign`, 'POST', { toTripId: target })
      setNotice({ text: `Moved ${res.userName} to ${target}.` })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Reassignment failed.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  async function resolveSurge(s: SurgeRequest, status: 'approved' | 'declined', deployShuttle: boolean) {
    setBusy(true); setNotice(null)
    try {
      const out = await api<{ trip?: Trip }>(`/api/surges/${s.id}`, 'PATCH', {
        status,
        deployShuttle,
        resolutionNote: status === 'approved'
          ? (deployShuttle ? `Extra ${s.requestedSeats}-seat shuttle deployed at ${s.gate} for ${s.neededBy}.` : 'Approved — redirecting existing fleet.')
          : 'No standby bus available at this window.'
      })
      setNotice({
        text: out.trip
          ? `Approved & deployed ${out.trip.time} ${out.trip.destination} (${out.trip.gate}, ${out.trip.seats} seats)!`
          : `Surge request marked ${status}.`
      })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Failed to resolve surge request.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="portal-page">
      <section className="mast compact">
        <div className="eyebrow">
          <Icon name="bus" size={15} /> DISPATCH DESK <span></span> {user.organization || 'FLEET & GATE OPS'}
        </div>
        <h1>Fleet <em>control.</em></h1>
        <p>Allot seats, move pickup gates, scan boarding passes, and respond to Organizer crowd surge requests.</p>
        <div className="track-lines" aria-hidden="true"><b /><b /><b /><i /><i /></div>
      </section>

      <div className="subnav">
        <button className={tab === 'fleet' ? 'active' : ''} onClick={() => setTab('fleet')}><Icon name="bus" size={16} /> Departures ({trips.length})</button>
        <button className={tab === 'gates' ? 'active' : ''} onClick={() => setTab('gates')}><Icon name="pin" size={16} /> Gate Board</button>
        <button className={tab === 'checkin' ? 'active' : ''} onClick={() => setTab('checkin')}><Icon name="qr" size={16} /> Boarding Scanner</button>
        <button className={tab === 'manifest' ? 'active' : ''} onClick={() => setTab('manifest')}><Icon name="users" size={16} /> Manifest ({reservations.length})</button>
        <button className={tab === 'surges' ? 'active' : ''} onClick={() => setTab('surges')}>
          <Icon name="zap" size={16} /> Surge Queue {pendingSurges.length > 0 && <span className="count-dot">{pendingSurges.length}</span>}
        </button>
      </div>

      {notice && <p className={'alert ' + (notice.problem ? '' : 'good')} role="status">{notice.text}</p>}

      {tab === 'fleet' && (
        <section className="card-panel">
          <div className="panel-head">
            <div>
              <h3>Live shuttle fleet &amp; seat allotments</h3>
              <p className="muted-sm">Changes to gates or status push straight to every rider boarding pass.</p>
            </div>
            <button className="primary sm" onClick={() => setShowAddTrip(v => !v)}>
              <Icon name="plus" size={15} /> {showAddTrip ? 'Close' : 'Add shuttle'}
            </button>
          </div>

          {showAddTrip && (
            <form className="grid-form" onSubmit={addTrip}>
              <label>Destination<input name="destination" required placeholder="Metro Station" /></label>
              <label>Departure (IST)<input type="time" name="time" required defaultValue="21:20" /></label>
              <label>Gate<select name="gate">{GATES.map(g => <option key={g}>{g}</option>)}</select></label>
              <label>Seat allotment<input type="number" name="capacity" required min="1" max="80" defaultValue="24" /></label>
              <label>Vehicle ID<input name="vehicle" defaultValue="AF-12" /></label>
              <label>Driver<input name="driver" defaultValue="Standby Driver" /></label>
              <label className="span-2">Notes<input name="notes" placeholder="e.g. Added for closing ceremony crowd" /></label>
              <button className="primary" type="submit" disabled={busy}>Deploy shuttle</button>
            </form>
          )}

          <div className="trip-list">
            {trips.map(t => (
              <article key={t.id} className="dispatch-item">
                <div className="trip-row">
                  <strong className="time-lg">{t.time}</strong>
                  <div className="trip-info">
                    <b>{t.destination}</b>
                    <small>
                      {t.previousGate ? `${t.previousGate} → ` : ''}{t.gate} · {t.seats}/{t.capacity || t.seats} seats · Bus {t.vehicle || 'AF'} · {t.driver || 'TBA'}
                    </small>
                  </div>
                  <TripStatusBadge status={t.status} seats={t.seats} />
                  <div className="row-actions">
                    <button className="row-button" onClick={() => setEditorId(editorId === t.id ? '' : t.id)}>
                      {editorId === t.id ? 'Close' : 'Edit'}
                    </button>
                  </div>
                </div>
                {editorId === t.id && (
                  <form className="inline-edit" onSubmit={e => updateTrip(e, t)}>
                    <label>Time (IST)<input type="time" name="time" defaultValue={t.time} required /></label>
                    <label>Gate
                      <select name="gate" defaultValue={t.gate}>{GATES.map(g => <option key={g}>{g}</option>)}</select>
                    </label>
                    <label>Status
                      <select name="status" defaultValue={t.status}>
                        {TRIP_STATUSES.map(s => <option key={s} value={s}>{titleCase(s)}</option>)}
                      </select>
                    </label>
                    <input type="hidden" name="originalSeats" value={t.seats} readOnly /><label>Seats left<input key={t.seats} type="number" name="seats" min="0" max={t.seats} defaultValue={t.seats} required /></label>
                    <label>Vehicle<input name="vehicle" defaultValue={t.vehicle || ''} /></label>
                    <label>Driver<input name="driver" defaultValue={t.driver || ''} /></label>
                    <button className="primary sm" disabled={!fresh || busy}>Publish update</button>
                  </form>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {tab === 'gates' && (
        <div className="cards-grid">
          {GATES.map(gate => {
            const gateTrips = trips.filter(t => t.gate === gate)
            const openSeats = gateTrips.filter(isBookable).reduce((s, t) => s + t.seats, 0)
            return (
              <article key={gate} className="card-panel">
                <div className="panel-head">
                  <h3>{gate}</h3>
                  <span className="pill-subtle">{openSeats} seats open</span>
                </div>
                {gateTrips.length === 0 ? (
                  <p className="muted-sm">No shuttles currently assigned.</p>
                ) : (
                  <div className="trip-list">
                    {gateTrips.map(t => (
                      <div key={t.id} className="mini-row">
                        <strong>{t.time}</strong>
                        <span>{t.destination} ({t.seats} left)</span>
                        <TripStatusBadge status={t.status} seats={t.seats} />
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {tab === 'checkin' && (
        <section className="card-panel narrow">
          <h3>Boarding pass scanner / check-in</h3>
          <p className="muted-sm">Type the pass code or paste the text from a QR reader. A pass can only be used once.</p>
          <form className="stack-form" onSubmit={boardPass}>
            <label>Pass code or request ID
              <input
                required
                placeholder="e.g. A3F92C71"
                value={passCode}
                onChange={e => setPassCode(e.target.value)}
                autoComplete="off"
              />
            </label>
            <button className="primary" disabled={busy}><Icon name="check" size={16} /> Verify &amp; board passenger</button>
          </form>
        </section>
      )}

      {tab === 'manifest' && (
        <section className="card-panel">
          <div className="panel-head">
            <h3>Passenger manifest</h3>
            <span className="muted-sm">{reservations.length} reservation records</span>
          </div>
          {reservations.length === 0 ? (
            <p className="muted-sm">No shuttle passes have been reserved yet. Have a student or attendee book a seat to populate the manifest.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Pass</th>
                    <th>Passenger</th>
                    <th>Trip</th>
                    <th>Status</th>
                    <th>Issued</th>
                    <th>Reassign</th>
                  </tr>
                </thead>
                <tbody>
                  {reservations.map(r => (
                    <tr key={r.id}>
                      <td><code>{r.passCode || r.id.slice(-6).toUpperCase()}</code></td>
                      <td><strong>{r.userName}</strong><br /><small className="muted-sm">{r.userEmail}</small></td>
                      <td>{r.tripId}{r.previousTripId && <small className="muted-sm"> (from {r.previousTripId})</small>}</td>
                      <td><span className={'tag ' + (r.status === 'boarded' ? 'boarding' : r.status === 'cancelled' ? 'cancelled' : 'scheduled')}><i />{titleCase(r.status)}</span></td>
                      <td>{formatIST(r.createdAt)} IST</td>
                      <td>
                        {r.status === 'reserved' ? (
                          <div className="inline-actions">
                            <select
                              value={reassignTarget[r.id] || ''}
                              onChange={e => setReassignTarget(prev => ({ ...prev, [r.id]: e.target.value }))}
                            >
                              <option value="">Move to…</option>
                              {trips.filter(t => t.id !== r.tripId && isBookable(t)).map(t => (
                                <option key={t.id} value={t.id}>{t.time} {t.destination} ({t.seats})</option>
                              ))}
                            </select>
                            <button className="row-button" disabled={!reassignTarget[r.id] || busy} onClick={() => reassign(r)}>Move</button>
                          </div>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'surges' && (
        <section className="card-panel">
          <div className="panel-head">
            <h3>Organizer crowd-surge requests</h3>
            <span className="muted-sm">Cross-team handoff from Event Organizers</span>
          </div>
          {surges.length === 0 ? (
            <p className="muted-sm">No surge requests right now.</p>
          ) : (
            <div className="alert-feed">
              {surges.map(s => (
                <article key={s.id} className="feed-item warning">
                  <div className="feed-top">
                    <strong>{s.eventTitle}</strong>
                    <span className={'tag ' + (s.status === 'approved' ? 'boarding' : s.status === 'declined' ? 'cancelled' : 'delayed')}>
                      <i />{titleCase(s.status)}
                    </span>
                  </div>
                  <p><strong>{s.requestedSeats} seats</strong> needed at <strong>{s.gate}</strong> → {s.destination} by <strong>{s.neededBy} IST</strong></p>
                  <small>Requested by {s.requestedBy}: {s.reason}</small>
                  {s.status === 'pending' && (
                    <div className="btn-group mt-sm">
                      <button className="primary sm" disabled={busy} onClick={() => resolveSurge(s, 'approved', true)}>
                        <Icon name="zap" size={14} /> Approve &amp; Deploy Shuttle
                      </button>
                      <button className="row-button" disabled={busy} onClick={() => resolveSurge(s, 'approved', false)}>
                        Approve (existing fleet)
                      </button>
                      <button className="row-button danger" disabled={busy} onClick={() => resolveSurge(s, 'declined', false)}>
                        Decline
                      </button>
                    </div>
                  )}
                  {s.resolutionNote && <p className="resolution-note">Resolution: {s.resolutionNote}</p>}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
