import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'

interface Props {
  open: boolean
  title: string
  url: string
  subtitle?: string
  onClose: () => void
}

export function ShareModal({ open, title, url, subtitle, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      setCopied(false)
      dialog.showModal()
      QRCode.toDataURL(url, { width: 240, margin: 2, color: { dark: '#172520', light: '#fffaf0' } })
        .then(setQr)
        .catch(() => setQr(''))
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open, url])

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="qr-dialog-title">
      <button className="close" type="button" onClick={onClose} aria-label="Close">×</button>
      <h2 id="qr-dialog-title">{title}</h2>
      {subtitle && <p className="muted-sm">{subtitle}</p>}
      {qr && <img src={qr} alt={`QR code for ${title}`} width={220} height={220} className="qr-img" />}
      <p className="qr-url">{url}</p>
      <button
        className="primary"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url)
            setCopied(true)
          } catch {
            setCopied(false)
          }
        }}
      >
        {copied ? 'Copied to clipboard' : 'Copy link'}
      </button>
    </dialog>
  )
}
