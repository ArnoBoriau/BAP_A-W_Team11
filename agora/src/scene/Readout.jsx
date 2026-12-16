import { useFrame } from '@react-three/fiber'

const pad = (n) => Math.abs(n).toFixed(1).padStart(5, '0')

export function Readout() {
  useFrame(({ camera }) => {
    const element = document.querySelector('.fx__readout')
    if (!element) return
    const { x, y, z } = camera.position
    const azimuth = ((Math.atan2(x, z) * 180) / Math.PI + 360) % 360
    const text = `X ${pad(azimuth)} • Y ${pad(Math.hypot(x, z))} • Z ${pad(y)}`
    if (element.textContent !== text) element.textContent = text
  })
  return null
}
