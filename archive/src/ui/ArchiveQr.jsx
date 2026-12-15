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

  return <img className="archive-qr" src={qr} alt="QR code to this website" data-shown={shown} data-hallway={hallway} aria-hidden={!shown} />
}
