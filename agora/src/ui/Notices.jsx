// Short messages in the middle of the screen that don't stop the game:
//
//   the other hall left            → "The computer takes over"
//   someone stepped up over there  → "Hall B has joined!"
//   the materials arrived (placer) → the material itself, framed, and
//                                    "Material received" (Received, below)
// Just the one line, except for the material.
//
// The first two come from GameState (`notice`), the last one from this turn.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useGame } from '../state/GameState'
import { MATERIALS_BY_ID } from '../config/materials'
import { swatchStyle } from './swatch'

const ARRIVED_MS = 5500

export function Notices({ placing }) {
  const { game, notice } = useGame()

  // "Materials have arrived": when this turn's materials reach the placer.
  const [arrived, setArrived] = useState(false)
  const was = useRef(placing)
  useEffect(() => {
    if (placing && !was.current) setArrived(true)
    was.current = placing
  }, [placing])
  useEffect(() => {
    if (!arrived) return
    const timer = setTimeout(() => setArrived(false), ARRIVED_MS)
    return () => clearTimeout(timer)
  }, [arrived])

  let title
  if (notice === 'left') title = 'They stepped away, so the computer takes over'
  else if (notice === 'joined') title = 'Someone just joined you'
  else if (arrived && placing) return <Received materialIds={game.materialIds} />
  else return null

  return (
    <div className="notice" role="status" key={title}>
      <strong>{title}</strong>
    </div>
  )
}

// The material that just came in (Figma, BAP - Design, "4. Materials arrived
// DESIGN - animation"), animated with GSAP: the house dims, four blue lines
// draw in from left to right behind a bright head, and keep breathing (their swells rise, fall and drift
// sideways, each at its own pace), a soft blue glow breathes with them, and the material's
// texture settles in the middle while its four corners close in around it.
// "Material received" rises under it. At the end the lines draw away the way
// they came (left to right, behind a head), and the rest fades out.
// Several materials: side by side in one frame.

// The lines, as in the design: [y, swell, width, opacity] in a 1920-wide
// strip; each is two waves, the swell of each half breathing on its own.
const LINES = [
  [110, 50, 3, 0.9],
  [120, 34, 2, 0.6],
  [100, 64, 2, 0.5],
  [115, 20, 1.5, 0.8],
]
// shift: how far the swells have drifted sideways (px).
const wavePath = (y, left, right, shift = 0) =>
  `M-100 ${y}C${300 + shift} ${y - left} ${600 + shift} ${y + left} 960 ${y}C${1320 + shift} ${y - right} ${1620 + shift} ${y - right} 2020 ${y}`

function Received({ materialIds }) {
  const one = materialIds.length === 1
  const root = useRef(null)

  useLayoutEffect(() => {
    const ctx = gsap.context((self) => {
      const q = self.selector
      const tl = gsap.timeline()
      tl.from(root.current, { opacity: 0, duration: 0.4, ease: 'power1.out' })
        .from(q('.received__glow'), { opacity: 0, scale: 0.6, duration: 1.2, ease: 'power2.out' }, 0)
        .from(q('.received__swatch'), { opacity: 0, scale: 0.85, duration: 0.7, ease: 'power3.out', stagger: 0.08 }, 0.35)
        .from(q('.received__corner'), { opacity: 0, x: (i) => (i % 2 ? 14 : -14), y: (i) => (i < 2 ? -14 : 14), duration: 0.6, ease: 'power3.out' }, 0.55)
        .from(q('.received__title'), { opacity: 0, y: 16, duration: 0.6, ease: 'power2.out' }, 0.7)
        .to(q('.received__body'), { opacity: 0, y: -8, duration: 0.6, ease: 'power1.in' }, ARRIVED_MS / 1000 - 1.1)
        .to(root.current, { opacity: 0, duration: 0.5, ease: 'power1.in' }, ARRIVED_MS / 1000 - 0.5)

      // Breathing: each line's two swells rise and fall and drift, out of step.
      q('.received__line').forEach((path, i) => {
        const [y, swell] = LINES[i]
        const wave = { left: swell, right: swell, shift: -60 }
        const draw = () => path.setAttribute('d', wavePath(y, wave.left, wave.right, wave.shift))
        gsap.to(wave, { left: swell * 1.5, duration: 1.6 + i * 0.3, ease: 'sine.inOut', yoyo: true, repeat: -1, onUpdate: draw })
        gsap.to(wave, { right: swell * 0.4, duration: 2 + i * 0.25, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 0.3 * i })
        gsap.to(wave, { shift: 60, duration: 2.6 + i * 0.4, ease: 'sine.inOut', yoyo: true, repeat: -1 })
      })
      // Drawing in, like a motion path: a bright head runs along each line
      // from left to right and the line appears behind it. The head reads the
      // live path every frame, so it rides the breathing wave.
      const heads = q('.received__head')
      q('.received__line').forEach((path, i) => {
        const head = heads[i]
        const run = { p: 0 }
        gsap.set(path, { strokeDashoffset: 1 })
        tl.to(
          run,
          {
            p: 1,
            duration: 2,
            ease: 'sine.inOut',
            onUpdate: () => {
              path.style.strokeDashoffset = 1 - run.p
              const at = path.getPointAtLength(run.p * path.getTotalLength())
              head.setAttribute('cx', at.x)
              head.setAttribute('cy', at.y)
            },
          },
          0.15 + i * 0.18,
        )
        tl.fromTo(head, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0.15 + i * 0.18)
        tl.to(head, { opacity: 0, duration: 0.4 }, 0.15 + i * 0.18 + 1.7)

        // Drawing away, the same way: the head comes back at the line's tail
        // and runs on to the right, wiping the line away behind it.
        const leave = { p: 0 }
        const out = ARRIVED_MS / 1000 - 2.4 + i * 0.18
        tl.to(
          leave,
          {
            p: 1,
            duration: 1.6,
            ease: 'sine.inOut',
            onUpdate: () => {
              path.style.strokeDashoffset = -leave.p
              const at = path.getPointAtLength(leave.p * path.getTotalLength())
              head.setAttribute('cx', at.x)
              head.setAttribute('cy', at.y)
            },
          },
          out,
        )
        tl.to(head, { opacity: 1, duration: 0.3 }, out)
        tl.to(head, { opacity: 0, duration: 0.3 }, out + 1.3)
      })

      gsap.to(q('.received__glow'), { scale: 1.08, opacity: 0.75, duration: 1.8, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 1.2 })
    }, root)
    return () => ctx.revert()
  }, [])

  return (
    <div className="received" role="status" ref={root}>
      <span className="received__glow" />
      <svg className="received__waves" viewBox="0 0 1920 220" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="received-line" x1="-100" y1="0" x2="2020" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#3aa0e8" stopOpacity="0" />
            <stop offset="0.5" stopColor="#9ed8ff" />
            <stop offset="1" stopColor="#3aa0e8" stopOpacity="0" />
          </linearGradient>
        </defs>
        {LINES.map(([y, swell, width, opacity]) => (
          <path
            key={y}
            className="received__line"
            d={wavePath(y, swell, swell, -60)}
            pathLength="1"
            strokeDasharray="1"
            stroke="url(#received-line)"
            strokeWidth={width}
            opacity={opacity}
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {LINES.map(([y, , width]) => (
          <circle key={y} className="received__head" r={width + 2} cx="-100" cy={y} opacity="0" />
        ))}
      </svg>
      <div className="received__body">
        <div className="received__frame">
          {materialIds.map((id) => (
            <span key={id} className="received__swatch" style={swatchStyle(MATERIALS_BY_ID[id])} title={MATERIALS_BY_ID[id].label} />
          ))}
          {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => (
            <span key={corner} className={`received__corner received__corner--${corner}`} />
          ))}
        </div>
        <strong className="received__title">{one ? 'Material received' : 'Materials received'}</strong>
      </div>
    </div>
  )
}
