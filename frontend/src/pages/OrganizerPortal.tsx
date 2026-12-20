import { FormEvent, useState } from 'react'
import { api, ApiError, formatIST, titleCase } from '../api'
import { Announcement, EVENT_STATUSES, FestEvent, GATES, SurgeRequest, TRACKS, User, Venue } from '../types'
import { Icon } from '../components/Icons'
import { SeverityBadge, TripStatusBadge } from '../components/StatusBadge'

interface Props {
  user: User
  events: FestEvent[]
  venues: Venue[]
  announcements: Announcement[]
  surges: SurgeRequest[]
  onRefresh: () => void
}

type Tab = 'events' | 'surges' | 'broadcasts' | 'checkin'

export function OrganizerPortal({ user, events, venues, announcements, surges, onRefresh }: Props) {
  const [tab, setTab] = useState<Tab>('events')
  const [notice, setNotice] = useState<{ text: string; problem?: boolean } | null>(null)
  const [editingId, setEditingId] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [busy, setBusy] = useState(false)
  const [checkinEventId, setCheckinEventId] = useState(events[0]?.id || 'ev-awards')
  const [checkinPass, setCheckinPass] = useState('')

  const campusVenues = venues.filter(v => v.kind === 'venue')

  async function createEvent(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const form = ev.currentTarget
    const fd = new FormData(form)
    setBusy(true); setNotice(null)
    try {
      await api('/api/events', 'POST', {
        title: fd.get('title'),
        track: fd.get('track'),
        speaker: fd.get('speaker'),
        venueId: fd.get('venueId'),
        startTime: fd.get('startTime'),
        endTime: fd.get('endTime'),
        capacity: Number(fd.get('capacity')),
        description: fd.get('description')
      })
      setShowCreate(false)
      form.reset()
      setNotice({ text: 'Event published to student & attendee schedules.' })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Failed to create event.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  async function updateEvent(ev: FormEvent<HTMLFormElement>, id: string) {
    ev.preventDefault()
    const form = ev.currentTarget
    const fd = new FormData(form)
    setBusy(true); setNotice(null)
    try {
      await api(`/api/events/${id}`, 'PATCH', {
        venueId: fd.get('venueId'),
        nearestGate: fd.get('nearestGate'),
        startTime: fd.get('startTime'),
        endTime: fd.get('endTime'),
        status: fd.get('status')
      })
      setEditingId('')
      setNotice({ text: 'Event updated across campus boards.' })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Update failed.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  async function deleteEvent(id: string) {
    setBusy(true); setNotice(null)
    try {
      await api(`/api/events/${id}`, 'DELETE')
      setNotice({ text: 'Event removed.' })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Delete failed.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  async function submitSurge(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const form = ev.currentTarget
    const fd = new FormData(form)
    const eventId = String(fd.get('eventId') || '')
    const matched = events.find(e => e.id === eventId)
    setBusy(true); setNotice(null)
    try {
      await api('/api/surges', 'POST', {
        eventId,
        eventTitle: matched?.title || 'General Crowd Surge',
        gate: fd.get('gate'),
        destination: fd.get('destination'),
        requestedSeats: Number(fd.get('requestedSeats')),
        neededBy: fd.get('neededBy'),
        reason: fd.get('reason')
      })
      form.reset()
      setNotice({ text: 'Surge request sent to the Dispatcher desk in real time.' })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Could not send surge request.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  async function postAnnouncement(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault()
    const form = ev.currentTarget
    const fd = new FormData(form)
    setBusy(true); setNotice(null)
    try {
      await api('/api/announcements', 'POST', {
        title: fd.get('title'),
        message: fd.get('message'),
        severity: fd.get('severity')
      })
      form.reset()
      setNotice({ text: 'Broadcast pushed live to all rider boards.' })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Failed to post announcement.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  async function deleteAnnouncement(id: string) {
    try {
      await api(`/api/announcements/${id}`, 'DELETE')
      onRefresh()
    } catch { /* ignore */ }
  }

  async function handleEventCheckin(ev: FormEvent) {
    ev.preventDefault()
    setBusy(true); setNotice(null)
    try {
      const res = await api<{ rsvp: { userName: string; userPassId: string } }>(`/api/events/${checkinEventId}/checkin`, 'POST', {
        passId: checkinPass
      })
      setCheckinPass('')
      setNotice({ text: `Checked in ${res.rsvp.userName} (${res.rsvp.userPassId}) successfully.` })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Check-in failed.', problem: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="portal-page">
      <section className="mast compact">
        <div className="eyebrow">
          <Icon name="calendar" size={15} /> ORGANIZER CONSOLE <span></span> {user.organization || 'EVENT TEAM'}
        </div>
        <h1>Event <em>operations.</em></h1>
        <p>Manage sessions, venues, attendance check-ins, and send live shuttle surge requests to Dispatchers.</p>
        <div className="track-lines" aria-hidden="true"><b /><b /><b /><i /><i /></div>
      </section>

      <div className="subnav">
        <button className={tab === 'events' ? 'active' : ''} onClick={() => setTab('events')}><Icon name="calendar" size={16} /> Events &amp; Venues ({events.length})</button>
        <button className={tab === 'surges' ? 'active' : ''} onClick={() => setTab('surges')}><Icon name="zap" size={16} /> Surge Requests ({surges.filter(s => s.status === 'pending').length})</button>
        <button className={tab === 'checkin' ? 'active' : ''} onClick={() => setTab('checkin')}><Icon name="qr" size={16} /> Event Check-In</button>
        <button className={tab === 'broadcasts' ? 'active' : ''} onClick={() => setTab('broadcasts')}><Icon name="bell" size={16} /> Broadcasts</button>
      </div>

      {notice && <p className={'alert ' + (notice.problem ? '' : 'good')} role="status">{notice.text}</p>}

      {tab === 'events' && (
        <section className="section-stack">
          <div className="card-panel">
            <div className="panel-head">
              <div>
                <h3>Program schedule &amp; gate mapping</h3>
                <p className="muted-sm">Note: Shuttle seat allotments are managed separately by Dispatchers.</p>
              </div>
              <button className="primary sm" onClick={() => setShowCreate(v => !v)}>
                <Icon name="plus" size={15} /> {showCreate ? 'Close' : 'New event'}
              </button>
            </div>

            {showCreate && (
              <form className="grid-form" onSubmit={createEvent}>
                <label>Event title<input name="title" required placeholder="e.g. LLM Ops Panel" /></label>
                <label>Track
                  <select name="track">{TRACKS.map(t => <option key={t}>{t}</option>)}</select>
                </label>
                <label>Speaker / Host<input name="speaker" required placeholder="Dr. Ravi Kumar" /></label>
                <label>Venue
                  <select name="venueId">{campusVenues.map(v => <option key={v.id} value={v.id}>{v.name} ({v.nearestGate})</option>)}</select>
                </label>
                <label>Start (IST)<input type="time" name="startTime" required defaultValue="21:00" /></label>
                <label>End (IST)<input type="time" name="endTime" required defaultValue="22:00" /></label>
                <label>Room capacity<input type="number" name="capacity" required min="10" max="1000" defaultValue="100" /></label>
                <label className="span-2">Description<input name="description" placeholder="Brief summary for attendees" /></label>
                <button className="primary" type="submit" disabled={busy}>Publish event</button>
              </form>
            )}

            <div className="trip-list">
              {events.map(ev => (
                <article key={ev.id} className="dispatch-item">
                  <div className="trip-row">
                    <strong className="time-lg">{ev.startTime}</strong>
                    <div className="trip-info">
                      <b>{ev.title}</b>
                      <small>{ev.track} · {ev.venueName} · Nearest {ev.nearestGate} · {ev.rsvpCount}/{ev.capacity} RSVPs</small>
                    </div>
                    <TripStatusBadge status={ev.status} />
                    <div className="row-actions">
                      <button className="row-button" onClick={() => setEditingId(editingId === ev.id ? '' : ev.id)}>
                        {editingId === ev.id ? 'Close' : 'Edit'}
                      </button>
                      <button className="row-button danger" onClick={() => deleteEvent(ev.id)} aria-label="Delete event">
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  </div>
                  {editingId === ev.id && (
                    <form className="inline-edit" onSubmit={e => updateEvent(e, ev.id)}>
                      <label>Venue
                        <select name="venueId" defaultValue={ev.venueId}>
                          {campusVenues.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                        </select>
                      </label>
                      <label>Pickup gate
                        <select name="nearestGate" defaultValue={ev.nearestGate}>
                          {GATES.map(g => <option key={g}>{g}</option>)}
                        </select>
                      </label>
                      <label>Start<input type="time" name="startTime" defaultValue={ev.startTime} required /></label>
                      <label>End<input type="time" name="endTime" defaultValue={ev.endTime} required /></label>
                      <label>Status
                        <select name="status" defaultValue={ev.status}>
                          {EVENT_STATUSES.map(s => <option key={s} value={s}>{titleCase(s)}</option>)}
                        </select>
                      </label>
                      <button className="primary sm" disabled={busy}>Save changes</button>
                    </form>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {tab === 'surges' && (
        <div className="two-col">
          <section className="card-panel">
            <h3>Request extra shuttle capacity</h3>
            <p className="muted-sm">Alerts the Dispatcher desk immediately so they can assign a bus or reallocate gates.</p>
            <form className="stack-form" onSubmit={submitSurge}>
              <label>Source event
                <select name="eventId">
                  {events.map(e => <option key={e.id} value={e.id}>{e.title} ({e.endTime} · {e.rsvpCount} RSVPs)</option>)}
                </select>
              </label>
              <div className="form-row-2">
                <label>Pickup gate
                  <select name="gate" defaultValue="Gate 2">{GATES.map(g => <option key={g}>{g}</option>)}</select>
                </label>
                <label>Destination<input name="destination" required defaultValue="Metro Station" /></label>
              </div>
              <div className="form-row-2">
                <label>Seats needed<input type="number" name="requestedSeats" required min="5" max="100" defaultValue="24" /></label>
                <label>Needed by (IST)<input type="time" name="neededBy" required defaultValue="21:10" /></label>
              </div>
              <label>Operational reason<input name="reason" required placeholder="e.g. Keynote ending 10 mins early with high crowd" /></label>
              <button className="primary" disabled={busy}><Icon name="zap" size={16} /> Send to Dispatch Desk</button>
            </form>
          </section>

          <section className="card-panel">
            <h3>Submitted surge requests</h3>
            <div className="alert-feed">
              {surges.map(s => (
                <article key={s.id} className="feed-item info">
                  <div className="feed-top">
                    <strong>{s.eventTitle}</strong>
                    <span className={'tag ' + (s.status === 'approved' ? 'boarding' : s.status === 'declined' ? 'cancelled' : 'delayed')}>
                      <i />{titleCase(s.status)}
                    </span>
                  </div>
                  <p>{s.requestedSeats} seats · {s.gate} → {s.destination} by <strong>{s.neededBy} IST</strong></p>
                  <small>{s.reason}</small>
                  {s.resolutionNote && <p className="resolution-note">Dispatch reply: {s.resolutionNote}</p>}
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'checkin' && (
        <section className="card-panel narrow">
          <h3>Event attendance check-in</h3>
          <p className="muted-sm">Enter a student or attendee pass ID (e.g. <code>AF-STU-2042</code> or <code>student@afterfest.demo</code>).</p>
          <form className="stack-form" onSubmit={handleEventCheckin}>
            <label>Select event
              <select value={checkinEventId} onChange={e => setCheckinEventId(e.target.value)}>
                {events.map(ev => <option key={ev.id} value={ev.id}>{ev.startTime} · {ev.title} ({ev.venueName})</option>)}
              </select>
            </label>
            <label>Pass ID or email
              <input required value={checkinPass} onChange={e => setCheckinPass(e.target.value)} placeholder="AF-STU-2042" />
            </label>
            <button className="primary" disabled={busy}><Icon name="check" size={16} /> Check in attendee</button>
          </form>
        </section>
      )}

      {tab === 'broadcasts' && (
        <div className="two-col">
          <section className="card-panel">
            <h3>Publish live announcement</h3>
            <form className="stack-form" onSubmit={postAnnouncement}>
              <label>Headline<input name="title" required placeholder="e.g. Robotics Arena doors open" /></label>
              <label>Severity
                <select name="severity" defaultValue="info">
                  <option value="info">Info</option>
                  <option value="warning">Warning / Crowd advisory</option>
                  <option value="urgent">Urgent gate or venue move</option>
                </select>
              </label>
              <label>Message<textarea name="message" rows={3} required placeholder="Include clear room or gate instructions." /></label>
              <button className="primary" disabled={busy}>Broadcast to campus</button>
            </form>
          </section>

          <section className="card-panel">
            <h3>Active announcements</h3>
            <div className="alert-feed">
              {announcements.map(a => (
                <article key={a.id} className={`feed-item ${a.severity}`}>
                  <div className="feed-top">
                    <strong>{a.title}</strong>
                    <div className="row-actions">
                      <SeverityBadge severity={a.severity} />
                      <button className="row-button danger" onClick={() => deleteAnnouncement(a.id)} aria-label="Delete announcement">
                        <Icon name="trash" size={13} />
                      </button>
                    </div>
                  </div>
                  <p>{a.message}</p>
                  <small>{a.authorName} ({a.authorRole}) · {formatIST(a.createdAt)} IST</small>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
