// The archive: the houses people built together at ARCHITECT@WORK, to look
// back on afterwards.
//
//   #/     all houses, with the newest one turning next to the list
//   #/7    visiting house 7 (a link to keep or share)

import { useEffect, useState, useSyncExternalStore } from 'react'
import { loadHouses } from './data/houses'
import { HouseList } from './ui/HouseList'
import { Visit } from './ui/Visit'

const subscribe = (fn) => {
  window.addEventListener('hashchange', fn)
  return () => window.removeEventListener('hashchange', fn)
}
const readNumber = () => Number(location.hash.match(/^#\/(\d+)$/)?.[1] ?? 0)

export default function App() {
  const [houses, setHouses] = useState(null)
  const [failed, setFailed] = useState(false)
  const number = useSyncExternalStore(subscribe, readNumber)

  useEffect(() => {
    loadHouses()
      .then(setHouses)
      .catch((error) => {
        console.error(error)
        setFailed(true)
      })
  }, [])

  useEffect(() => {
    document.title = number ? `House ${number}, agora.` : 'agora. The archive'
  }, [number])

  if (failed) return <Message title="The houses can't be reached right now." retry />
  if (!houses) return <Message title="Opening the archive…" />
  if (!houses.length) return <Message title="The first house is still being built." />

  const index = houses.findIndex((h) => h.number === number)
  if (number && index < 0) return <Message title={`There is no house ${number}.`} back />
  if (!number) return <HouseList houses={houses} />
  // Houses are newest first: the next one is before it in the list.
  return <Visit key={number} house={houses[index]} previous={houses[index + 1]} next={houses[index - 1]} />
}

function Message({ title, retry, back }) {
  return (
    <main className="message">
      <h1>{title}</h1>
      {retry && (
        <button type="button" className="quiet" onClick={() => location.reload()}>
          Try again
        </button>
      )}
      {back && (
        <a className="quiet" href="#/">
          All houses
        </a>
      )}
    </main>
  )
}
