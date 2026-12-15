// The archive: the houses people built together at ARCHITECT@WORK, to look
// back on afterwards.
//
//   #/     the hallway screen: one finished house at a time (#/street: the street, every house, it grows while you watch)
//   #/7    visiting house 7 (a link to keep or share)

import { useEffect, useState, useSyncExternalStore } from 'react'
import { loadHouses, refreshHouses } from './data/houses'
import { opened, reached } from './loading'
import { place } from './street/layout'
import { Hallway } from './hallway/Hallway'
import { Street } from './street/Street'
import { Visit } from './ui/Visit'

const REFRESH_MS = 15000 // how often the street looks for new houses

const subscribe = (fn) => {
  window.addEventListener('hashchange', fn)
  return () => window.removeEventListener('hashchange', fn)
}
const readStreet = () => location.hash === '#/street'
const readNumber = () => Number(location.hash.match(/^#\/(\d+)$/)?.[1] ?? 0)

export default function App() {
  const [houses, setHouses] = useState(null)
  const [failed, setFailed] = useState(false)
  const number = useSyncExternalStore(subscribe, readNumber)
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
    if (!houses || number) return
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
  }, [houses, number])

  useEffect(() => {
    if (number) place.number = number
  }, [number])

  const shown = houses?.find((h) => h.number === number)?.shown
  useEffect(() => {
    document.title = shown ? `House ${shown}, agora.` : 'agora. The archive'
  }, [shown])

  if (failed) return <Message title="The houses can't be reached right now." retry />
  if (!houses) return null // the loading screen is still there
  if (!houses.length) return <Message title="The first house is still being built." />

  const index = houses.findIndex((h) => h.number === number)
  if (number && index < 0) return <Message title={`There is no house ${number}.`} back />
  if (!number) return street ? <Street houses={houses} /> : <Hallway houses={houses} />
  return <Visit key={number} house={houses[index]} previous={houses[index - 1]} next={houses[index + 1]} />
}

function Message({ title, retry, back }) {
  useEffect(opened, [])
  return (
    <main className="message">
      <h1>{title}</h1>
      {retry && (
        <button type="button" className="quiet" onClick={() => location.reload()}>
          Try again
        </button>
      )}
      {back && (
        <a className="quiet" href="#/street">
          The street
        </a>
      )}
    </main>
  )
}
