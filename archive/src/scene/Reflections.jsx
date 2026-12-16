import { Environment, Lightformer } from '@react-three/drei'

// The light panels that shiny materials reflect.
export function Reflections() {
  return (
    <Environment resolution={256}>
      <Lightformer form="rect" intensity={2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
      <Lightformer form="rect" intensity={1.2} position={[-8, 2, 4]} rotation-y={Math.PI / 2} scale={[10, 4, 1]} />
      <Lightformer form="rect" intensity={0.8} position={[8, 2, -4]} rotation-y={-Math.PI / 2} scale={[10, 4, 1]} />
      <Lightformer form="ring" color="#fff4e6" intensity={1.5} position={[4, 5, 8]} scale={3} />
    </Environment>
  )
}
