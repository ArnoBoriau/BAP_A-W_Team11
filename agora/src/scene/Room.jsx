// Renders the house from data: the designer's model (useHouseModel), a list
// of surfaces, each surface's finish ({ surfaceId: materialId }, null = not
// filled in yet) and the glass (same shape). Everything else in the model is
// scenery. Suspends while the model loads.
// Stateless on purpose, so several houses can later be rendered side by side.

import { materialOf } from '../config/materials'
import { visibleIn } from '../config/room'
import { Surface } from './Surface'
import { Scenery } from './Scenery'
import { useHouseModel } from './useHouseModel'

const NO_GLAZING = {}

export function Room({
  surfaces,
  config,
  glazing = NO_GLAZING,
  selectedId,
  onSelect,
  canSelect = () => true,
  focusRoomId,
  ...groupProps
}) {
  const model = useHouseModel()
  return (
    <group {...groupProps}>
      {surfaces.map((surface) => (
        <Surface
          key={surface.id}
          surface={surface}
          geometries={geometriesOf(model, surface, 'meshes')}
          attached={geometriesOf(model, surface, 'attached')}
          definition={materialOf(glazing[surface.id] ?? config[surface.id])}
          visible={visibleIn(surface.level, focusRoomId)}
          selected={surface.id === selectedId}
          onSelect={canSelect(surface) ? onSelect : undefined}
          focusRoomId={focusRoomId}
        />
      ))}
      <Scenery geometries={model} focusRoomId={focusRoomId} />
    </group>
  )
}

// A stable array per surface, so Surface's memos hold.
// which: 'meshes' (the surface itself) or 'attached' (scenery that goes with it)
const byModel = new WeakMap()
function geometriesOf(model, surface, which) {
  let cache = byModel.get(model)
  if (!cache) byModel.set(model, (cache = new Map()))
  const key = `${which}|${surface.id}`
  if (!cache.has(key)) cache.set(key, (surface[which] ?? []).map((name) => model.get(name)).filter(Boolean))
  return cache.get(key)
}
