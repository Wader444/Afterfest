const paths = {
  bus: 'M5 17h14M6 17v2m12-2v2M5 13V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7M5 13h14M8 16h.01M16 16h.01M5 13v4h14v-4',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  pin: 'M20 10c0 5-8 10-8 10s-8-5-8-10a8 8 0 1 1 16 0ZM12 10h.01',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3m3-3v6h-6v-3',
  check: 'm5 12 5 5L20 7',
  refresh: 'M20 12a8 8 0 1 1-2-5.3L21 9m0-5v5h-5',
  snow: 'M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3m-6 16 3-3 3 3',
  calendar: 'M3 8h18M8 3v4m8-4v4M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6Zm6-2v14m6-12v14',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9',
  plus: 'M12 5v14M5 12h14',
  trash: 'M3 6h18M8 6V4h8v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
  zap: 'M13 2 3 14h9l-1 8 10-12h-9l1-8Z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-14v4l3 2',
  lock: 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z',
  chart: 'M3 3v18h18M8 17v-5m4 5V8m4 9v-3',
  walk: 'M13 5a1 1 0 1 0-2 0 1 1 0 0 0 2 0Zm-3 16 2-6 3 3v3m-6-9 3-2 3 2 2 1m-4-3-1 5-3 2',
  copy: 'M8 8h10v12H8zM6 16H4V4h10v2'
} as const

export type IconName = keyof typeof paths

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}
