// Start page. Pick how the two players are connected:
//   One computer  → opens both windows here (split screen), BroadcastChannel
//   Two computers → player A here, player B on the other computer, WebSocket relay
//                   (choosing it opens the dev server to the Wi-Fi if it isn't yet: relay.js)
// Either way, add particles screens: one more window each, for hall A or hall B,
// showing what that player's choices do (as many as there are screens to fill).
// Restarting the game happens here too, never on a player's screen, and so does
// deleting every saved house. Below it,
// dev mode: the house on its own, to test the surfaces (ui/DevScreen.jsx).
// Typing "dev" here (and only here) opens the database console (ui/DbConsole.jsx).

import { useEffect, useState } from 'react'
import { GAME_CHANNEL, PLAYERS, newHouseId, newSeed } from '../state/game'
import { createTransport } from '../net/transport'
import { DbConsole } from './DbConsole'

const STORAGE_KEY = 'poc2-room:net'

function savedMode() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'network' ? 'network' : 'local'
  } catch {
    return 'local'
  }
}

export function Launcher() {
  const [mode, setMode] = useState(savedMode)
  const [db, setDb] = useState(false)
  useTyped('dev', () => setDb(true))

  const choose = (m) => {
    setMode(m)
    try {
      localStorage.setItem(STORAGE_KEY, m)
    } catch {
      // private window: just don't remember
    }
  }

  return (
    <main className="launcher">
      <h1>Room, together</h1>
      <p>
        Two players, two different screens. One picks a material for the other; the other gets it and
        chooses where it goes in the room. Then the roles swap. Each hall gets particles screens that answer
        its player's choices.
      </p>

      <div className="segmented" role="radiogroup" aria-label="Where are the players?">
        <button type="button" role="radio" aria-checked={mode === 'local'} onClick={() => choose('local')}>
          One computer
        </button>
        <button type="button" role="radio" aria-checked={mode === 'network'} onClick={() => choose('network')}>
          Two computers
        </button>
      </div>

      {mode === 'local' ? <LocalSetup /> : <NetworkSetup />}

      <RestartGame mode={mode} />
      <ClearHouses mode={mode} />
      <DevMode />
      {db && <DbConsole onClose={() => setDb(false)} />}
    </main>
  )
}

// Calls `then` when `word` is typed, outside a text field.
function useTyped(word, then) {
  useEffect(() => {
    let typed = ''
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1 || e.target.closest?.('input, textarea, select')) return
      typed = (typed + e.key.toLowerCase()).slice(-word.length)
      if (typed === word) {
        typed = ''
        then()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [word, then])
}

// Restart the game in the player windows: a `reset` on the game channel, with
// the seed for the new game so both windows deal the same (state/GameState.jsx).
// The channel opens for the click and closes again once it's sent.
function sendReset(mode, onSent) {
  const ch = createTransport(
    GAME_CHANNEL,
    {
      onMessage: () => {},
      onStatus: (status) => {
        if (status !== 'open') return
        ch.send({ from: 'launcher', type: 'reset', seed: newSeed(), houseId: newHouseId() })
        setTimeout(() => ch.close(), 500)
        onSent?.()
      },
    },
    mode,
  )
}

function RestartGame({ mode }) {
  const [done, setDone] = useState(false)
  const restart = () =>
    sendReset(mode, () => {
      setDone(true)
      setTimeout(() => setDone(false), 2000)
    })
  return (
    <div className="launcher__restart">
      <button type="button" className="secondary" onClick={restart}>
        {done ? 'Restarted' : 'Restart game'}
      </button>
    </div>
  )
}

// Restart the game and delete every saved house (house-store.js), so the archive
// is empty. It can't be undone, so it asks twice; the second time the buttons
// have swapped places, so clicking on in the same spot cancels.
const CLEAR_ERRORS = {
  403: 'Only the computer that runs the game can do this.',
  503: 'There are no Supabase keys in agora/.env.local.',
}

function ClearHouses({ mode }) {
  const [step, setStep] = useState('idle') // idle | sure | really | busy | done
  const [error, setError] = useState(null)

  const clear = async () => {
    setStep('busy')
    try {
      const { ok, status } = await fetch('/api/houses', { method: 'DELETE' })
      if (!ok) throw new Error(CLEAR_ERRORS[status] ?? 'Supabase refused or is offline: see the terminal.')
      sendReset(mode)
      setStep('done')
      setTimeout(() => setStep('idle'), 2000)
    } catch (e) {
      setError(`Nothing was restarted. ${e.message}`)
      setStep('idle')
    }
  }

  if (step === 'sure' || step === 'really') {
    const cancel = (
      <button key="cancel" type="button" className="secondary" onClick={() => setStep('idle')}>
        Cancel
      </button>
    )
    return (
      <div className="launcher__clear" role="group" aria-label="Confirm">
        <p>
          {step === 'sure'
            ? 'Restart the game and delete every house in the archive?'
            : 'Are you really sure? The houses are gone for good.'}
        </p>
        {step === 'sure' ? (
          <>
            {cancel}
            <button key="sure" type="button" className="secondary" onClick={() => setStep('really')}>
              Yes, delete
            </button>
          </>
        ) : (
          <>
            <button key="really" type="button" className="secondary danger" onClick={clear}>
              Delete all houses
            </button>
            {cancel}
          </>
        )}
      </div>
    )
  }

  const start = () => {
    setError(null)
    setStep('sure')
  }
  return (
    <div className="launcher__dev">
      <button type="button" className="secondary" onClick={start} disabled={step !== 'idle'}>
        {{ idle: 'Restart and clear archive', busy: 'Deleting…', done: 'Cleared and restarted' }[step]}
      </button>
      {error && (
        <p className="note" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

// Dev mode in its own window: rapid-fire materials on the house.
function DevMode() {
  const open = () => window.open('?screen=dev', 'dev', 'popup,left=120,top=80,width=1280,height=800')
  return (
    <div className="launcher__dev">
      <button type="button" className="secondary" onClick={open}>
        Dev mode
      </button>
    </div>
  )
}

// A new particles window every click: one per screen to fill.
let particlesCount = 0
function openParticles(side, net) {
  particlesCount += 1
  const query = `?screen=particles&side=${side}${net === 'network' ? '&net=network' : ''}`
  const offset = 160 + particlesCount * 40
  window.open(query, `particles-${Date.now()}`, `popup,left=${offset},top=${offset},width=960,height=600`)
}

function LocalSetup() {
  const openBoth = () => {
    PLAYERS.forEach((p, i) => {
      window.open(`?player=${p}`, `player-${p}`, `popup,left=${i * 80},top=${i * 80},width=1100,height=720`)
    })
  }

  return (
    <>
      <div className="launcher__links">
        {PLAYERS.map((p) => (
          <a key={p} href={`?player=${p}`} target={`player-${p}`}>
            Player {p}
          </a>
        ))}
      </div>
      <button type="button" className="primary" onClick={openBoth}>
        Open both windows
      </button>
      <ParticleButtons net="local" />
      <p className="note">
        Both windows talk directly, no server. Put them side by side (split screen) or drag each to its own
        screen, and press <kbd>F</kbd> for fullscreen. Allow pop-ups if only one window opens.
      </p>
    </>
  )
}

// Whether the server is open to the Wi-Fi, and where (relay.js, /api/lan).
// Plain `npm run dev` opens to the Wi-Fi when it starts; if that failed, this
// asks it to try again (POST), so "Two computers" works without a restart.
// null while asking.
function useLan() {
  const [lan, setLan] = useState(null)
  useEffect(() => {
    let live = true
    const ask = (method) => fetch('/api/lan', { method }).then((res) => res.json())
    ask('GET')
      .then((data) => (!data.lan && data.canOpen ? ask('POST') : data))
      .then(
        (data) => live && setLan(data),
        () => live && setLan({ lan: false, addresses: [], port: null }),
      )
    return () => {
      live = false
    }
  }, [])
  return lan
}

function NetworkSetup() {
  const lan = useLan()
  if (!lan) return <p className="note">Opening to the network…</p>
  if (!lan.lan) {
    return (
      <div className="steps">
        <p>This server couldn't open to the network on its own. Stop it and start it for the network:</p>
        <pre>npm run dev:lan</pre>
        <p className="note">Then open the https link it prints and come back here.</p>
      </div>
    )
  }

  // The https port: on the computer running it, this page may come through plain
  // http on another one (scripts/serve.mjs).
  const port = lan.port ? `:${lan.port}` : ''
  const urls = lan.addresses.map((ip) => `https://${ip}${port}/?player=B`)
  const particleUrls = lan.addresses.flatMap((ip) =>
    PLAYERS.map((p) => `https://${ip}${port}/?screen=particles&side=${p}`),
  )

  return (
    <div className="steps">
      <ol>
        <li>
          <span>Both computers on the same Wi-Fi.</span>
        </li>
        <li>
          <span>On this computer:</span>
          <a className="primary" href="?player=A&net=network">
            Open player A
          </a>
        </li>
        <li>
          <span>On the other computer, open:</span>
          {urls.length ? (
            urls.map((url) => <CopyLink key={url} url={url} />)
          ) : (
            <span className="note">No network found. Is this computer on Wi-Fi?</span>
          )}
        </li>
        <li>
          <span>Particles screens, as many as you like: on this computer,</span>
          <ParticleButtons net="network" />
          {particleUrls.length > 0 && <span className="note">or on any other computer, open:</span>}
          {particleUrls.map((url) => (
            <CopyLink key={url} url={url} />
          ))}
        </li>
      </ol>
      <p className="note">
        The browser warns that the connection isn't private (it's a self-signed certificate for testing). Choose{' '}
        <em>Advanced → Proceed</em> in Chrome, or <em>Show details → visit this website</em> in Safari. https is
        needed for the camera.
      </p>
    </div>
  )
}

// One button per hall: each click adds a window.
function ParticleButtons({ net }) {
  return (
    <div className="launcher__particles">
      {PLAYERS.map((p) => (
        <button key={p} type="button" className="secondary" onClick={() => openParticles(p, net)}>
          + Particles hall {p}
        </button>
      ))}
    </div>
  )
}

function CopyLink({ url }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard blocked: the link is still selectable
    }
  }
  return (
    <span className="copy">
      <code>{url}</code>
      <button type="button" className="link" onClick={copy}>
        {copied ? 'Copied' : 'Copy'}
      </button>
    </span>
  )
}
