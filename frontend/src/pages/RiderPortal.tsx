import { NightRide } from '../components/NightRide'
import { useMemo, useState } from 'react'
import { api, ApiError, formatIST, isBookable } from '../api'
import { Announcement, EventRsvp, FestEvent, Reservation, Trip, User, Venue } from '../types'
import { Icon } from '../components/Icons'
import { TripStatusBadge } from '../components/StatusBadge'
import { CampusMap } from '../components/CampusMap'
import { ShareModal } from '../components/ShareModal'

interface Props {
  user: User | null
  trips: Trip[]
  events: FestEvent[]
  venues: Venue[]
  announcements: Announcement[]
  reservations: Reservation[]
  rsvps: EventRsvp[]
  fresh: boolean
  onRefresh: () => void
  onRequireLogin: () => void
}

type Tab = 'shuttles' | 'events' | 'map' | 'alerts'

export function RiderPortal({
  user,
  trips,
  events,
  venues,
  announcements,
  reservations,
  rsvps,
  fresh,
  onRefresh,
  onRequireLogin
}: Props) {
  const [tab, setTab] = useState<Tab>('shuttles')
  const [destFilter, setDestFilter] = useState('All routes')
  const [trackFilter, setTrackFilter] = useState('All tracks')
  const [busyId, setBusyId] = useState('')
  const [notice, setNotice] = useState<{ text: string; problem?: boolean } | null>(null)
  const [passQr, setPassQr] = useState<Reservation | null>(null)
  const [venueId, setVenueId] = useState('')
  const [highlightGate, setHighlightGate] = useState<string | undefined>(undefined)

  const routes = useMemo(() => ['All routes', ...new Set(trips.map(t => t.destination))], [trips])
  const tracks = useMemo(() => ['All tracks', ...new Set(events.map(e => e.track))], [events])

  const filteredTrips = useMemo(
    () => trips.filter(t => destFilter === 'All routes' || t.destination === destFilter),
    [trips, destFilter]
  )
  const nextTrip = filteredTrips.find(isBookable)
  const otherTrips = filteredTrips.filter(t => t.id !== nextTrip?.id)

  const activeReservation = reservations.find(r => r.status === 'reserved') || reservations.filter(r => r.status === 'boarded').sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0]
  const bookedTrip = activeReservation ? trips.find(t => t.id === activeReservation.tripId) : undefined
  const rsvpIds = useMemo(() => new Set(rsvps.map(r => r.eventId)), [rsvps])

  async function reserve(trip: Trip) {
    if (!user) {
      onRequireLogin()
      return
    }
    if (!fresh || busyId) return
    const key = `afterfest-req-${user.id}-${trip.id}`
    let reqId = ''
    try {
      reqId = sessionStorage.getItem(key) || ''
      if (!reqId) {
        reqId = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('')
        sessionStorage.setItem(key, reqId)
      }
    } catch {
      reqId = crypto.randomUUID().replace(/-/g, '')
    }
    setBusyId(trip.id)
    setNotice(null)
    try {
      const { reservation } = await api<{ reservation: Reservation }>('/api/reservations', 'POST', {
        tripId: trip.id,
        requestId: reqId
      })
      if (reservation.status === 'cancelled') {
        try { sessionStorage.removeItem(key) } catch {}
        setNotice({ text: 'That pass was released. Tap reserve again for a new seat.', problem: true })
        onRefresh()
        return
      }
      setNotice({
        text: `Seat confirmed! Pass ${reservation.passCode || reservation.id.slice(-6).toUpperCase()} issued for ${trip.time} ${trip.destination} (${trip.gate}).`
      })
      onRefresh()
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        try { sessionStorage.removeItem(key) } catch { /* ignore */ }
      }
      setNotice({
        text: e instanceof ApiError ? e.message : 'Reservation failed. Retry the same shuttle to confirm.',
        problem: true
      })
      onRefresh()
    } finally {
      setBusyId('')
    }
  }

  async function cancelReservation(res: Reservation) {
    if (!fresh || busyId) return
    setBusyId(res.id)
    setNotice(null)
    try {
      await api(`/api/reservations/${res.id}`, 'DELETE')
      try { sessionStorage.removeItem(`afterfest-req-${res.userId}-${res.tripId}`) } catch { /* ignore */ }
      setNotice({ text: 'Reservation released. The seat has been returned to the board.' })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Could not cancel reservation.', problem: true })
    } finally {
      setBusyId('')
    }
  }

  async function toggleRsvp(ev: FestEvent) {
    if (!user) {
      onRequireLogin()
      return
    }
    setBusyId(ev.id)
    setNotice(null)
    try {
      const res = await api<{ rsvped: boolean }>(`/api/events/${ev.id}/rsvp`, 'POST')
      setNotice({ text: res.rsvped ? `Saved "${ev.title}" to your schedule. Nearest gate: ${ev.nearestGate}.` : `Removed "${ev.title}" from your schedule.` })
      onRefresh()
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : 'Could not update RSVP.', problem: true })
    } finally {
      setBusyId('')
    }
  }

  const urgentAlert = announcements.find(a => (a.severity === 'urgent' || a.severity === 'warning') &&
    (a.id !== 'ann-2' || trips.some(t => t.id === 'metro-2040' && t.seats === 1 && t.gate === 'Gate 2' && isBookable(t))))

  return (
    <div className="portal-page">
      <section className="mast compact">
        <div className="eyebrow">
          <Icon name="snow" size={15} /> {user ? `${user.role.toUpperCase()} PASS · ${user.passId}` : 'DEPARTURES'} <span></span> WINTER TECH FEST
        </div>
        <h1>{user ? <>Hey, <em>{user.name.split(' ')[0]}.</em></> : <>Campus <em>shuttles</em></>}</h1>
        <p>
          {user
            ? 'Reserve a seat, find your gate or check the evening schedule.'
            : 'Check times and gates here. Sign in to reserve a seat.'}
        </p>
        <NightRide />
      </section>

      <div className="subnav" role="tablist" aria-label="Rider sections">
        <button className={tab === 'shuttles' ? 'active' : ''} onClick={() => setTab('shuttles')}><Icon name="bus" size={16} /> Shuttles</button>
        <button className={tab === 'events' ? 'active' : ''} onClick={() => setTab('events')}><Icon name="calendar" size={16} /> Events ({events.length})</button>
        <button className={tab === 'map' ? 'active' : ''} onClick={() => setTab('map')}><Icon name="map" size={16} /> Campus Map</button>
        <button className={tab === 'alerts' ? 'active' : ''} onClick={() => setTab('alerts')}><Icon name="bell" size={16} /> Alerts ({announcements.length})</button>
      </div>

      {urgentAlert && tab === 'shuttles' && (
        <div className="banner-strip">
          <Icon name="bell" size={16} />
          <div>
            <strong>{urgentAlert.title}</strong> · {urgentAlert.message}
          </div>
        </div>
      )}

      {notice && (
        <p className={'alert ' + (notice.problem ? '' : 'good')} role="status">{notice.text}</p>
      )}

      {tab === 'shuttles' && (
        <section className="section-stack">
          {activeReservation && (
            <aside className={`ticket-enterprise ${bookedTrip?.status === 'cancelled' ? 'cancelled' : ''}`}>
              <div className="ticket-left">
                <div className="eyebrow-dark">
                  <Icon name="check" size={15} /> {activeReservation.status === 'boarded' ? 'BOARDED' : bookedTrip?.status === 'cancelled' ? 'SHUTTLE CANCELLED' : 'CONFIRMED BOARDING PASS'}
                </div>
                <h3>{bookedTrip ? `${bookedTrip.time} · ${bookedTrip.destination}` : activeReservation.tripId}</h3>
                <p>
                  <Icon name="pin" size={15} /> <strong>{bookedTrip?.gate || 'Syncing…'}</strong>
                  {bookedTrip?.previousGate && <span className="inline-change"> (moved from {bookedTrip.previousGate})</span>}
                  {bookedTrip?.vehicle && <> · Bus {bookedTrip.vehicle}</>}
                  {bookedTrip?.driver && <> · {bookedTrip.driver}</>}
                </p>
                <div className="ticket-meta">
                  <span className="mono-chip">PASS {activeReservation.passCode || activeReservation.id.slice(-6).toUpperCase()}</span>
                  <span className="muted-sm">Holder: {activeReservation.userName}</span>
                </div>
              </div>
              <div className="ticket-actions">
                <button className="row-button" type="button" onClick={() => setPassQr(activeReservation)}>
                  <Icon name="qr" size={16} /> Show QR
                </button>
                {bookedTrip && (
                  <button
                    className="row-button"
                    type="button"
                    onClick={() => {
                      setVenueId('')
                      setHighlightGate(bookedTrip.gate)
                      setTab('map')
                    }}
                  >
                    <Icon name="map" size={16} /> Locate Gate
                  </button>
                )}
                {activeReservation.status === 'reserved' && (
                  <button
                    className="row-button danger"
                    type="button"
                    disabled={busyId === activeReservation.id || !fresh}
                    onClick={() => cancelReservation(activeReservation)}
                  >
                    Release seat
                  </button>
                )}
              </div>
            </aside>
          )}

          <div className="filters" aria-label="Destination filter">
            {routes.map(route => (
              <button key={route} aria-pressed={destFilter === route} onClick={() => setDestFilter(route)}>
                {route}
              </button>
            ))}
          </div>

          {nextTrip && (
            <article className="featured" key={nextTrip.id}>
              <div className="featured-top">
                <span className="kicker"><Icon name="clock" size={15}/> NEXT AVAILABLE</span>
                <TripStatusBadge status={nextTrip.status} seats={nextTrip.seats} />
              </div>
              <div className="dep">
                <strong>{nextTrip.time}</strong>
                <div>
                  <h3>{nextTrip.destination}</h3>
                  <p>
                    <Icon name="pin" size={15} /> {nextTrip.gate}
                    <span>·</span> {nextTrip.seats} {nextTrip.seats === 1 ? 'seat' : 'seats'} left
                    {nextTrip.vehicle && <><span>·</span> Bus {nextTrip.vehicle}</>}
                  </p>
                  {nextTrip.notes && <small className="trip-note">{nextTrip.notes}</small>}
                </div>
              </div>
              {nextTrip.previousGate && (
                <p className="gate-update">
                  Gate updated: {nextTrip.previousGate} → <strong>{nextTrip.gate}</strong>
                  {formatIST(nextTrip.updatedAt) && ` · ${formatIST(nextTrip.updatedAt)} IST`}
                </p>
              )}
              <div className="action">
                <span>
                  {nextTrip.seats === 1
                    ? 'One seat left. Your pass confirms the booking.'
                    : nextTrip.status === 'boarding'
                    ? 'Boarding now. Proceed directly to ' + nextTrip.gate + '.'
                    : 'Use indoor waiting area near ' + nextTrip.gate + '.'}
                </span>
                <div className="btn-group">
                  <button
                    className="row-button"
                    type="button"
                    onClick={() => {
                      setVenueId('')
                      setHighlightGate(nextTrip.gate)
                      setTab('map')
                    }}
                  >
                    <Icon name="walk" size={16} /> Gate map
                  </button>
                  <button
                    className="primary"
                    disabled={!fresh || !!busyId || (!!user && activeReservation?.status === 'reserved')}
                    onClick={() => reserve(nextTrip)}
                  >
                    {!user
                      ? 'Sign in to reserve'
                      : activeReservation?.tripId === nextTrip.id
                      ? 'Pass issued'
                      : activeReservation?.status === 'reserved' ? 'Seat already held'
                      : busyId === nextTrip.id
                      ? 'Reserving…'
                      : 'Reserve one seat'}
                    <Icon name="arrow" size={16} />
                  </button>
                </div>
              </div>
            </article>
          )}

          {otherTrips.length > 0 && (
            <div className="card-panel">
              <div className="panel-head">
                <h3>Other departures</h3>
                <span className="muted-sm">{otherTrips.length} more shuttles</span>
              </div>
              <div className="trip-list">
                {otherTrips.map(t => {
                  const pct = t.capacity ? Math.round(((t.capacity - t.seats) / t.capacity) * 100) : 0
                  return (
                    <div className="trip-row" key={t.id}>
                      <strong className="time-lg">{t.time}</strong>
                      <div className="trip-info">
                        <b>{t.destination}</b>
                        <small>
                          {t.previousGate ? `${t.previousGate} → ` : ''}{t.gate} · {t.seats} left
                          {t.capacity ? ` / ${t.capacity}` : ''} {t.vehicle ? `· ${t.vehicle}` : ''}
                        </small>
                        {t.capacity && (
                          <div className="bar-mini" aria-label={`${pct}% full`}>
                            <span style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
                          </div>
                        )}
                      </div>
                      <TripStatusBadge status={t.status} seats={t.seats} />
                      <div className="row-actions">
                        {isBookable(t) && (
                          <button
                            className="row-button"
                            disabled={!fresh || !!busyId || (!!user && activeReservation?.status === 'reserved')}
                            onClick={() => reserve(t)}
                          >
                            {!user ? 'Sign in' : activeReservation?.tripId === t.id ? 'Booked' : 'Reserve'}
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'events' && (
        <section className="section-stack">
          <div className="filters">
            {tracks.map(tr => (
              <button key={tr} aria-pressed={trackFilter === tr} onClick={() => setTrackFilter(tr)}>
                {tr}
              </button>
            ))}
          </div>
          <div className="cards-grid">
            {events
              .filter(e => trackFilter === 'All tracks' || e.track === trackFilter)
              .map(ev => {
                const isSaved = rsvpIds.has(ev.id)
                const occPct = ev.capacity ? Math.min(100, Math.round((ev.rsvpCount / ev.capacity) * 100)) : 0
                return (
                  <article key={ev.id} className={`event-card ${isSaved ? 'saved' : ''}`}>
                    <div className="event-card-top">
                      <span className="pill-subtle">{ev.track}</span>
                      <TripStatusBadge status={ev.status} />
                    </div>
                    <h3>{ev.title}</h3>
                    <p className="muted-sm">{ev.speaker}</p>
                    <p className="event-desc">{ev.description}</p>
                    <div className="event-meta">
                      <span><Icon name="clock" size={14} /> {ev.startTime}–{ev.endTime} IST</span>
                      <span><Icon name="pin" size={14} /> {ev.venueName} ({ev.building})</span>
                      <span><Icon name="bus" size={14} /> Nearest gate: <strong>{ev.nearestGate}</strong></span>
                    </div>
                    <div className="cap-row">
                      <div className="bar-mini"><span style={{ width: `${occPct}%` }} /></div>
                      <small>{ev.rsvpCount}/{ev.capacity} RSVPs</small>
                    </div>
                    <div className="btn-group spread">
                      <button
                        className="row-button"
                        type="button"
                        onClick={() => {
                          setVenueId(ev.venueId)
                          setHighlightGate(ev.nearestGate)
                          setTab('map')
                        }}
                      >
                        <Icon name="map" size={15} /> Wayfind
                      </button>
                      <button
                        className={isSaved ? 'row-button saved-btn' : 'primary sm'}
                        disabled={busyId === ev.id || ev.status === 'completed' || ev.status === 'cancelled'}
                        onClick={() => toggleRsvp(ev)}
                      >
                        {!user ? 'Sign in to RSVP' : isSaved ? 'Saved ✓' : 'RSVP / Save'}
                      </button>
                    </div>
                  </article>
                )
              })}
          </div>
        </section>
      )}

      {tab === 'map' && (
        <section className="section-stack">
          <CampusMap venueId={venueId} venues={venues} events={events} trips={trips} highlightGate={highlightGate} />
        </section>
      )}

      {tab === 'alerts' && (
        <section className="card-panel">
          <div className="panel-head">
            <h3>Live campus broadcasts</h3>
            <span className="muted-sm">Published by Event Organizers &amp; Transport Dispatch</span>
          </div>
          <div className="alert-feed">
            {announcements.map(a => (
              <article key={a.id} className={`feed-item ${a.severity}`}>
                <div className="feed-top">
                  <strong>{a.title}</strong>
                  <span className={'sev-pill ' + a.severity}>{a.severity.toUpperCase()}</span>
                </div>
                <p>{a.message}</p>
                <small>{a.authorName} ({a.authorRole}) · {formatIST(a.createdAt)} IST</small>
              </article>
            ))}
          </div>
        </section>
      )}

      <ShareModal
        open={!!passQr}
        title="Shuttle Boarding Pass"
        subtitle={passQr && bookedTrip ? `${bookedTrip.time} ${bookedTrip.destination} · ${bookedTrip.gate}` : undefined}
        url={passQr ? `AFTERFEST-PASS:${passQr.passCode || passQr.id.slice(-6).toUpperCase()}:${passQr.tripId}` : ''}
        onClose={() => setPassQr(null)}
      />
    </div>
  )
}
