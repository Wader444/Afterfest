import { titleCase } from '../api'
import { Role, roleLabel } from '../types'

export function TripStatusBadge({ status, seats }: { status: string; seats?: number }) {
  const s = seats === 0 && !['departed', 'cancelled'].includes(status) ? 'full' : status
  return (
    <span className={'tag ' + s}>
      <i />
      {titleCase(s)}
    </span>
  )
}

export function RoleBadge({ role }: { role: Role | string }) {
  return <span className={'role-pill ' + role}>{roleLabel(role)}</span>
}

export function SeverityBadge({ severity }: { severity: string }) {
  return <span className={'sev-pill ' + severity}>{titleCase(severity)}</span>
}
