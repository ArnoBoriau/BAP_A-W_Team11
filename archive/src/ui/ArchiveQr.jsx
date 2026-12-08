// The QR code to this website, bottom right, for people who see it on a big
// screen: they take it home on their phone. T shows and hides it, on every page.
// The site moved? Replace src/assets/archive-qr.png.

import { useEffect, useState } from 'react'
import qr from '../assets/archive-qr.png'

export function ArchiveQr() {
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key.toLowerCase() === 't') setShown((s) => !s)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return <img className="archive-qr" src={qr} alt="QR code to this website" data-shown={shown} aria-hidden={!shown} />
}
