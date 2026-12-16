// The QR code to this website, bottom right, for people who see it on a big
// screen: they take it home on their phone. T shows and hides it (on the hallway screen it's there from the start).
// The site moved? Replace src/assets/archive-qr.png.

import { useEffect, useState, useSyncExternalStore } from 'react'
import qr from '../assets/archive-qr.png'

const subscribe = (fn) => {
  window.addEventListener('hashchange', fn)
  return () => window.removeEventListener('hashchange', fn)
}
const readHallway = () => location.hash === '' || location.hash === '#/'

export function ArchiveQr() {
  const [toggled, setToggled] = useState(false)
  const hallway = useSyncExternalStore(subscribe, readHallway)
  const shown = hallway ? !toggled : toggled

  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key.toLowerCase() === 't') setToggled((s) => !s)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="archive-qr" data-shown={shown} data-hallway={hallway} aria-hidden={!shown}>
      <svg className="pop" viewBox="0 0 190 265" preserveAspectRatio="none" aria-hidden="true">
        <path className="pop__ring" d="M-9 12.3 L12.3 -9 H199 V252.7 L177.7 274 H-9 Z" />
        <path className="pop__frame" d="M0 16 L16 0 H190 V249 L174 265 H0 Z" />
      </svg>
      <p className="archive-qr__title">Scan it</p>
      <img src={qr} alt="QR code to this website" />
      <p className="archive-qr__hint">Browse every house</p>
    </div>
  )
}
