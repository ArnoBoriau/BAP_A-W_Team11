// The archive: the houses people built together at ARCHITECT@WORK, to look
// back on afterwards.
//
//   #/        the hallway screen: one finished house at a time
//   #/street  the website the QR code opens: walk through every house yourself

import { useEffect, useState, useSyncExternalStore } from 'react'
import { loadHouses, refreshHouses } from './data/houses'
import { opened, reached } from './loading'
import { Hallway } from './hallway/Hallway'

const REFRESH_MS = 15000 // how often the street looks for new houses

const subscribe = (fn) => {
  window.addEventListener('hashchange', fn)
  return () => window.removeEventListener('hashchange', fn)
}
const readStreet = () => location.hash === '#/street'

export default function App() {
  const [houses, setHouses] = useState(null)
  const [failed, setFailed] = useState(false)
  const street = useSyncExternalStore(subscribe, readStreet)

  useEffect(() => {
    loadHouses()
      .then((loaded) => {
        reached(0.9)
        setHouses(loaded)
      })
      .catch((error) => {
        console.error(error)
        setFailed(true)
      })
  }, [])

  // On the street, new houses come in by themselves.
  useEffect(() => {
    if (!houses) return
    let gone = false
    const timer = setInterval(() => {
      if (document.hidden) return
      refreshHouses(houses)
        .then((next) => !gone && setHouses(next))
        .catch(() => {}) // no internet for a moment: next time
    }, REFRESH_MS)
    return () => {
      gone = true
      clearInterval(timer)
    }
  }, [houses])

  useEffect(() => {
    document.title = 'agora. The archive'
  }, [])

  if (failed) return <Message title="The houses can't be reached right now." retry />
  if (!houses) return null // the loading screen is still there
  if (!houses.length) return <Message title="The first house is still being built." />

  return <Hallway houses={houses} site={street} />
}

function Message({ title, retry }) {
  useEffect(opened, [])
  return (
    <main className="message">
      <h1>{title}</h1>
      {retry && (
        <button type="button" className="quiet" onClick={() => location.reload()}>
          Try again
        </button>
      )}
    </main>
  )
}
