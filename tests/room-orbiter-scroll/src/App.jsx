import { RoomStateProvider } from './state/RoomState'
import { RoomScene } from './scene/RoomScene'
import { ControlPanel } from './ui/ControlPanel'
import { HandInput } from './hands/HandInput'

export default function App() {
  return (
    <RoomStateProvider>
      <main className="app">
        <div className="viewport">
          <RoomScene />
        </div>
        <ControlPanel />
        <p className="hint">Pinch to choose · Drag to orbit · Fist to move · Lean in to zoom</p>
        <HandInput />
      </main>
    </RoomStateProvider>
  )
}
