// Turns a material definition (config/materials.js) into a Three.js material
// sized for one surface, so texture scale stays consistent in real-world metres.

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { getPatternTexture } from '../textures/patterns'
import { createPlasterMaterial } from './plasterMaterial'
import { CLIPPED } from './foldMotion'

// `overrides` are extra material parameters (e.g. transparency for a fade);
// pass a stable object, it is part of the memo key.
// `clip`: a clipping plane (foldMotion.js makeClip) for a surface that slides down.
export function useSurfaceMaterial(definition, [width, height], overrides, clip) {
  const material = useMemo(() => {
    if (definition.blank) return createPlasterMaterial(clip ? { ...overrides, ...CLIPPED, clippingPlanes: clip } : overrides) // not filled in yet: white plaster
    const MaterialClass = definition.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial
    const material = new MaterialClass({ envMapIntensity: 0.9, ...definition.props, ...overrides })
    if (clip) Object.assign(material, CLIPPED, { clippingPlanes: clip })

    if (definition.pattern) {
      const texture = getPatternTexture(definition).clone()
      texture.repeat.set(width / definition.tileSize, height / definition.tileSize)
      texture.needsUpdate = true
      material.map = texture
      if (definition.bump) {
        material.bumpMap = texture
        material.bumpScale = definition.bump
      }
    }
    return material
  }, [definition, width, height, overrides, clip])

  useEffect(
    () => () => {
      material.map?.dispose()
      material.dispose()
    },
    [material],
  )

  return material
}
