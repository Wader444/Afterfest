import { useMemo, useState } from 'react'
import { FestEvent, Trip, Venue } from '../types'
import { Icon } from './Icons'
import { TripStatusBadge } from './StatusBadge'

interface Props {
  venues: Venue[]
  events: FestEvent[]
  trips: Trip[]
  venueId?: string
  highlightGate?: string
  onSelectGate?: (gate: string) => void
}

export function CampusMap({ venueId, venues, events, trips, highlightGate, onSelectGate }: Props) {
  const [selectedId, setSelectedId] = useState<string>(venueId || venues.find(v => v.name === highlightGate)?.id || 'main-auditorium')

  const selected = useMemo(
    () => venues.find(v => v.id === selectedId) || venues[0],
    [venues, selectedId]
  )

  const gateStats = useMemo(() => {
    const map = new Map<string, { trips: Trip[]; seats: number; crowd: number }>()
    for (const gate of ['Gate 1', 'Gate 2', 'Gate 3', 'Gate 4']) {
      const gateTrips = trips.filter(t => t.gate === gate && !['departed', 'cancelled'].includes(t.status))
      const gateEvents = events.filter(e => e.nearestGate === gate && !['completed', 'cancelled'].includes(e.status))
      map.set(gate, {
        trips: gateTrips,
        seats: gateTrips.reduce((s, t) => s + t.seats, 0),
        crowd: gateEvents.reduce((s, e) => s + e.rsvpCount, 0)
      })
    }
    return map
  }, [trips, events])

  const selectedEvents = useMemo(
    () => (selected ? events.filter(e => e.venueId === selected.id || (selected.kind === 'gate' && e.nearestGate === selected.name)) : []),
    [events, selected]
  )

  const selectedTrips = useMemo(
    () => (selected ? trips.filter(t => t.gate === (selected.kind === 'gate' ? selected.name : selected.nearestGate) && !['departed', 'cancelled'].includes(t.status)) : []),
    [trips, selected]
  )

  const venueByName = (name: string) => venues.find(v => v.name === name)

  return (
    <div className="map-layout">
      <div className="map-canvas-card">
        <div className="map-legend">
          <span><i className="dot venue" /> Campus Venue</span>
          <span><i className="dot gate" /> Shuttle Gate</span>
          <span><i className="dot route" /> Walk Path</span>
          <span><i className="dot loop" /> Shuttle Loop</span>
        </div>
        <svg viewBox="0 0 100 100" className="campus-svg" role="img" aria-label="Interactive AfterFest campus wayfinding map">
          <defs>
            <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#dde1d2" strokeWidth="0.3" />
            </pattern>
          </defs>
          <rect width="100" height="100" fill="#f3f1e5" rx="3" />
          <rect width="100" height="100" fill="url(#grid)" rx="3" />

          {/* Perimeter Shuttle Loop */}
          <path
            d="M 14 46 Q 16 14 48 14 Q 88 14 89 44 Q 88 84 46 84 Q 24 84 24 82 Q 12 72 14 46 Z"
            fill="none"
            stroke="#365041"
            strokeWidth="0.8"
            strokeDasharray="2 1.6"
            opacity="0.65"
          />

          {/* Green lawn */}
          <ellipse cx="48" cy="54" rx="14" ry="10" fill="#dce6c6" opacity="0.7" />

          {/* Walk connectors from each venue to nearest gate */}
          {venues.filter(v => v.kind === 'venue').map(v => {
            const g = venueByName(v.nearestGate)
            if (!g) return null
            const isActive = selected?.id === v.id || selected?.id === g.id || highlightGate === v.nearestGate
            return (
              <line
                key={'walk-' + v.id}
                x1={v.x}
                y1={v.y}
                x2={g.x}
                y2={g.y}
                stroke={isActive ? '#8c500e' : '#96a18a'}
                strokeWidth={isActive ? 0.9 : 0.45}
                strokeDasharray="1.1 1.1"
              />
            )
          })}

          {/* Nodes */}
          {venues.map(node => {
            const isSelected = selected?.id === node.id
            const isGate = node.kind === 'gate'
            const isHighlighted = highlightGate === node.name || highlightGate === node.nearestGate
            const stats = isGate ? gateStats.get(node.name) : null
            const crowdHigh = stats && stats.crowd > 180
            return (
              <g
                key={node.id}
                className="map-node" tabIndex={0} role="button" aria-label={node.name}
                onKeyDown={e=>{if (e.key==='Enter'||e.key===' '){e.preventDefault();setSelectedId(node.id)}}}
                transform={`translate(${node.x}, ${node.y})`}
                onClick={() => {
                  setSelectedId(node.id)
                  if (isGate && onSelectGate) onSelectGate(node.name)
                }}
              >
                {(isSelected || isHighlighted) && (
                  <circle r={isGate ? 6.5 : 5.8} fill={isGate ? '#d9ef83' : '#f4cf8c'} opacity="0.55" />
                )}
                {isGate ? (
                  <>
                    <rect
                      x="-5.2"
                      y="-3.3"
                      width="10.4"
                      height="6.6"
                      rx="1.6"
                      fill={isSelected ? '#172520' : crowdHigh ? '#7f3b1e' : '#263a30'}
                      stroke="#d9ef83"
                      strokeWidth={isSelected ? 0.8 : 0.45}
                    />
                    <text
                      textAnchor="middle"
                      y="0.9"
                      fontSize="2.35"
                      fontWeight="700"
                      fill="#f6f3e9"
                      fontFamily="ui-monospace, monospace"
                    >
                      {node.name.replace('Gate ', 'G')}
                    </text>
                    <text
                      textAnchor="middle"
                      y="6.2"
                      fontSize="2.1"
                      fontWeight="700"
                      fill="#172520"
                    >
                      {stats ? `${stats.seats} seats` : ''}
                    </text>
                  </>
                ) : (
                  <>
                    <circle
                      r="3.2"
                      fill={isSelected ? '#172520' : '#ffffff'}
                      stroke={isSelected ? '#d9ef83' : '#2a3d33'}
                      strokeWidth="0.7"
                    />
                    <circle r="1" fill={isSelected ? '#d9ef83' : '#52734b'} />
                    <text
                      textAnchor="middle"
                      y="-4.6"
                      fontSize="2.25"
                      fontWeight="700"
                      fill="#172520"
                    >
                      {node.name.split(' & ')[0]}
                    </text>
                    <text
                      textAnchor="middle"
                      y="5.6"
                      fontSize="1.85"
                      fill="#515b52"
                    >
                      {node.building}
                    </text>
                  </>
                )}
              </g>
            )
          })}
        </svg>
        <p className="map-hint">Click any venue or shuttle gate on the map to inspect walking time, events, and live departures.</p>
      </div>

      {selected && (
        <aside className="map-inspector">
          <div className="eyebrow-dark">
            <Icon name={selected.kind === 'gate' ? 'bus' : 'pin'} size={15} />
            {selected.kind === 'gate' ? 'SHUTTLE PICKUP BAY' : 'CAMPUS VENUE'}
          </div>
          <h3>{selected.name}</h3>
          <p className="muted-sm">{selected.building} · {selected.floor}</p>
          <p className="inspector-desc">{selected.description}</p>

          {selected.kind === 'venue' && (
            <div className="wayfind-box">
              <Icon name="walk" size={18} />
              <div>
                <strong>Nearest pickup: {selected.nearestGate}</strong>
                <span>{selected.walkMinutes} min indoor/covered walk · Capacity {selected.capacity}</span>
              </div>
            </div>
          )}

          {selected.kind === 'gate' && gateStats.get(selected.name) && (
            <div className="wayfind-box">
              <Icon name="users" size={18} />
              <div>
                <strong>Expected crowd: {gateStats.get(selected.name)?.crowd} RSVPs</strong>
                <span>{gateStats.get(selected.name)?.trips.length} active shuttles · {gateStats.get(selected.name)?.seats} seats open</span>
              </div>
            </div>
          )}

          <div className="inspector-section">
            <h4>Live shuttles at {selected.kind === 'gate' ? selected.name : selected.nearestGate}</h4>
            {selectedTrips.length === 0 ? (
              <p className="muted-sm">No active departures currently assigned to this gate.</p>
            ) : (
              selectedTrips.slice(0, 4).map(t => (
                <div key={t.id} className="mini-row">
                  <strong>{t.time}</strong>
                  <span>{t.destination} · {t.seats} left</span>
                  <TripStatusBadge status={t.status} seats={t.seats} />
                </div>
              ))
            )}
          </div>

          <div className="inspector-section">
            <h4>{selected.kind === 'gate' ? 'Events feeding this gate' : 'Sessions at this venue'}</h4>
            {selectedEvents.length === 0 ? (
              <p className="muted-sm">No sessions scheduled here.</p>
            ) : (
              selectedEvents.slice(0, 4).map(ev => (
                <div key={ev.id} className="mini-row">
                  <strong>{ev.startTime}</strong>
                  <span>{ev.title}</span>
                  <span className="pill-subtle">{ev.rsvpCount}/{ev.capacity}</span>
                </div>
              ))
            )}
          </div>
        </aside>
      )}
    </div>
  )
}
