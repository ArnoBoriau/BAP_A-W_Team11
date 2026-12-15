// Renders the house from data: the designer's model (useHouseModel), a list
// of surfaces, each surface's finish ({ surfaceId: materialId }, null = not
// filled in yet) and the glass (same shape). Everything else in the model is
// scenery. Suspends while the model loads.
// Stateless on purpose, so several houses can later be rendered side by side.

import { useEffect } from 'react'
import { materialOf } from '../config/materials'
import { Surface } from './Surface'
import { Scenery } from './Scenery'
import { useHouseModel } from './useHouseModel'
import { markShadows } from './shadows'

const NO_GLAZING = {}

export function Room({
  surfaces,
  config,
  glazing = NO_GLAZING,
  selectedId,
  onSelect,
  canSelect = () => true,
  hint = false,
  focusRoomId,
  ...groupProps
}) {
  const model = useHouseModel()
  // The model arrived, a material went on, another storey is in focus: new
  // shadows (scene/shadows.js). Folding walls mark their own.
  useEffect(() => markShadows(), [model, config, glazing, focusRoomId])
  return (
    <group {...groupProps}>
      {surfaces.map((surface) => (
        <Surface
          key={surface.id}
          surface={surface}
          parts={partsOf(model, surface)}
          definition={materialOf(glazing[surface.id] ?? config[surface.id])}
          selected={surface.id === selectedId}
          onSelect={canSelect(surface) ? onSelect : undefined}
          hint={hint && !config[surface.id] && !glazing[surface.id] && canSelect(surface)}
          focusRoomId={focusRoomId}
        />
      ))}
      <Scenery geometries={model} focusRoomId={focusRoomId} />
    </group>
  )
}

// A surface's parts with their geometries, stable per surface so Surface's
// memos hold: [{ geometry, level, fold, attached: [geometry] }].
const byModel = new WeakMap()
function partsOf(model, surface) {
  let cache = byModel.get(model)
  if (!cache) byModel.set(model, (cache = new Map()))
  if (!cache.has(surface.id)) {
    const parts = surface.parts
      .filter((part) => model.has(part.mesh))
      .map((part) => ({
        geometry: model.get(part.mesh),
        level: part.level,
        fold: part.fold,
        attached: part.attached.map((name) => model.get(name)).filter(Boolean),
        attachedNames: part.attached.filter((name) => model.get(name)),
      }))
    cache.set(surface.id, parts)
  }
  return cache.get(surface.id)
}
