import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { ANATOMY_CATALOG, ANATOMY_LAYERS } from '../../data/anatomyCatalog'
import { useAppStore } from '../../store/useAppStore'
import type { AnatomyStructureMeta, CorridorStep } from '../../types/neuro'
import type { BoneOpening } from './surgicalGeometry'
import { useAtlasLoadState } from './atlasLoader'
import { applyOrganicSulcalShading } from './meshShading'

const layerDefaults = new Map(ANATOMY_LAYERS.map(({ id, defaultOpacity }) => [id, defaultOpacity]))
const focusColor = new THREE.Color('#F5F1E8')
const selectedFocusColor = new THREE.Color('#C9A46A')
const riskColor = new THREE.Color('#F08A3C')
const hoverColor = new THREE.Color('#C9A46A')

type AtlasMaterial = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial

function style({ id, layer }: AnatomyStructureMeta): { params: THREE.MeshStandardMaterialParameters; order: number } {
  const params = { roughness: 0.58, metalness: 0 }
  if (id === 'skin_head_neck') return {
    params: { ...params, color: '#D5B5A0', roughness: 0.68, side: THREE.FrontSide, depthWrite: false },
    order: 5,
  }
  if (id === 'cervical_spine') return {
    params: { ...params, roughness: 0.80 }, order: 3,
  }
  if (id === 'skull_vault') return {
    params: { ...params, roughness: 0.80, side: THREE.FrontSide }, order: 4,
  }
  if (id === 'skull_base') return {
    params: { ...params, roughness: 0.84, side: THREE.FrontSide }, order: 3,
  }
  if (layer === 'dura') return { params: { ...params, roughness: 0.80 }, order: 2 }
  if (layer === 'cortex') return { params: { ...params, roughness: 0.52 }, order: 1 }
  if (id === 'ventricles') return { params: { roughness: 0.18, metalness: 0.08 }, order: 0 }
  if (layer === 'arteries') return { params: { roughness: 0.30, metalness: 0.06 }, order: 0 }
  if (layer === 'veins') return { params: { roughness: 0.35, metalness: 0.05 }, order: 0 }
  if (layer === 'cranial_nerves') return { params: { ...params, roughness: 0.48 }, order: 0 }
  return { params, order: 0 }
}

const vertexLimit = 48
const drillVertexLimit = 36

function cutawayUniforms(limit: number) {
  return {
    count: { value: 0 },
    origin: { value: new THREE.Vector3() },
    u: { value: new THREE.Vector3() },
    v: { value: new THREE.Vector3() },
    normal: { value: new THREE.Vector3() },
    vertices: { value: Array.from({ length: limit }, () => new THREE.Vector2()) },
  }
}

function updateCutaway(uniforms: ReturnType<typeof cutawayUniforms>, opening: BoneOpening | null) {
  uniforms.count.value = opening && opening.vertices.length <= uniforms.vertices.value.length ? opening.vertices.length : 0
  if (!opening || !uniforms.count.value) return
  uniforms.origin.value.copy(opening.origin)
  uniforms.u.value.copy(opening.axisU)
  uniforms.v.value.copy(opening.axisV)
  uniforms.normal.value.copy(opening.normal)
  opening.vertices.forEach((vertex, index) => uniforms.vertices.value[index].copy(vertex))
}

function discardInside(prefix: 'bone' | 'drill', limit: number, depth: string) {
  return `
    if (${prefix}Count >= 3) {
      vec3 q = vBoneSpecimen - ${prefix}Origin;
      vec2 p = vec2(dot(q, ${prefix}U), dot(q, ${prefix}V));
      if (abs(dot(q, ${prefix}Normal)) < ${depth}) {
        bool inside = false;
        vec2 a = ${prefix}Vertices[0];
        for (int j = 1; j <= ${limit}; j++) {
          if (j > ${prefix}Count) break;
          vec2 b = ${prefix}Vertices[j == ${prefix}Count ? 0 : j];
          if ((a.y > p.y) != (b.y > p.y)) {
            if (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
          }
          a = b;
        }
        if (inside) discard;
      }
    }`
}

function useBoneCutaway(
  skull: boolean, opening: BoneOpening | null, drillingOpening: BoneOpening | null, worldToSpecimen: THREE.Matrix4,
) {
  const uniforms = useMemo(() => skull ? { bone: cutawayUniforms(vertexLimit), drill: cutawayUniforms(drillVertexLimit) } : null, [skull])

  useLayoutEffect(() => {
    if (uniforms) {
      updateCutaway(uniforms.bone, opening)
      updateCutaway(uniforms.drill, drillingOpening)
    }
  }, [uniforms, opening, drillingOpening])

  return useMemo<AtlasMaterial['onBeforeCompile'] | undefined>(() => {
    if (!uniforms) return undefined
    const { bone, drill } = uniforms
    return (shader) => {
      Object.assign(shader.uniforms, {
        boneCount: bone.count, boneOrigin: bone.origin, boneU: bone.u, boneV: bone.v,
        boneNormal: bone.normal, boneVertices: bone.vertices, boneWorldToSpecimen: { value: worldToSpecimen },
        drillCount: drill.count, drillOrigin: drill.origin, drillU: drill.u, drillV: drill.v,
        drillNormal: drill.normal, drillVertices: drill.vertices,
      })
      // Lambert can omit worldPosition when the scene has no environment map.
      shader.vertexShader = 'uniform mat4 boneWorldToSpecimen;\nvarying vec3 vBoneSpecimen;\n' + shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvBoneSpecimen = (boneWorldToSpecimen * modelMatrix * vec4(transformed, 1.0)).xyz;',
      )
      shader.fragmentShader = [
        'varying vec3 vBoneSpecimen;',
        'uniform int boneCount;',
        'uniform vec3 boneOrigin, boneU, boneV, boneNormal;',
        `uniform vec2 boneVertices[${vertexLimit}];`,
        'uniform int drillCount;',
        'uniform vec3 drillOrigin, drillU, drillV, drillNormal;',
        `uniform vec2 drillVertices[${drillVertexLimit}];`,
        shader.fragmentShader.replace('#include <clipping_planes_fragment>', [
          '#include <clipping_planes_fragment>',
          discardInside('bone', vertexLimit, '0.38'),
          discardInside('drill', drillVertexLimit, '0.20'),
        ].join('\n')),
      ].join('\n')
    }
  }, [uniforms, worldToSpecimen])
}

function getOpacity(layerOpacity: number, layerDefault: number, structureDefault: number): number {
  if (layerOpacity <= layerDefault) return structureDefault * layerOpacity / layerDefault
  return THREE.MathUtils.lerp(structureDefault, 1, (layerOpacity - layerDefault) / (1 - layerDefault))
}

function RiskPulse({ materials }: { materials: ReadonlyMap<boolean, AtlasMaterial> }) {
  useFrame(({ clock }) => {
    const intensity = 0.65 + 0.25 * Math.sin(clock.elapsedTime * Math.PI * 2 / 1.6)
    for (const material of materials.values()) material.emissiveIntensity = intensity
  })
  return null
}

function AtlasStructure({ meta, model, focused, risk, attenuated, isolatedTarget, anyIsolated, isolationLevel, surgeon, reducedMotion, performanceMode, opening, drillingOpening, worldToSpecimen }: {
  meta: AnatomyStructureMeta
  model: THREE.Object3D
  focused: boolean
  risk: boolean
  attenuated: boolean
  isolatedTarget: boolean
  anyIsolated: boolean
  isolationLevel: number
  surgeon: boolean
  reducedMotion: boolean
  performanceMode: boolean
  opening: BoneOpening | null
  drillingOpening: BoneOpening | null
  worldToSpecimen: THREE.Matrix4
}) {
  const { layer, id } = meta
  const visible = useAppStore((state) => state.layerVisibility[layer])
  const opacity = useAppStore((state) => state.layerOpacity[layer])
  const hovered = useAppStore((state) => state.hoveredStructureId === id)
  const setHovered = useAppStore((state) => state.setHoveredStructureId)
  const setFocused = useAppStore((state) => state.setFocusedStructureId)
  const { params, order } = useMemo(() => style(meta), [meta])

  const parts = useMemo(() => {
    const meshes: THREE.Mesh[] = []
    model.updateMatrixWorld(true)
    model.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        if (!performanceMode) {
          applyOrganicSulcalShading(node.geometry, id, meta.defaultColor)
        }
        meshes.push(node)
      }
    })
    return meshes
  }, [model, id, meta.defaultColor, performanceMode])

  let ocularAttenuation = 1
  if (surgeon && layer === 'skin') ocularAttenuation = 0.15
  else if (surgeon && !focused && !risk && !isolatedTarget) {
    ocularAttenuation = layer === 'skull' || layer === 'dura' || layer === 'cortex' ? 0.36 : 0.82
  }
  const baseAlpha = getOpacity(opacity, layerDefaults.get(layer)!, meta.defaultOpacity)
    * (attenuated && !hovered && !anyIsolated ? 0.83 : 1) * ocularAttenuation
  const ghostAttenuation = anyIsolated
    ? (isolatedTarget ? 1 : THREE.MathUtils.lerp(0.26, 0.04, isolationLevel))
    : 1
  const alpha = isolatedTarget ? 1 : baseAlpha * ghostAttenuation
  const transparent = alpha < 1
  const depthWrite = params.depthWrite !== false && (alpha >= 0.88 || id === 'ventricles' || isolatedTarget)
  const drawn = visible && alpha > 0.015
  const structuralOuter = layer === 'skull' || layer === 'skin' || layer === 'dura' || layer === 'cervical_spine'
  const pulsing = risk && !hovered && !reducedMotion && !performanceMode && !anyIsolated
  const compileCutaway = useBoneCutaway(layer === 'skull', opening, drillingOpening, worldToSpecimen)

  const materials = useMemo(() => {
    const byVertexColors = new Map<boolean, AtlasMaterial>()
    const { roughness, metalness, ...styleParams } = params
    for (const part of parts) {
      const vertexColors = !performanceMode && part.geometry.hasAttribute('color')
      if (byVertexColors.has(vertexColors)) continue
      const common = { color: vertexColors ? '#FFFFFF' : meta.defaultColor, ...styleParams, vertexColors, opacity: alpha, transparent, depthWrite }
      const material = performanceMode
        ? new THREE.MeshLambertMaterial(common)
        : new THREE.MeshStandardMaterial({ ...common, roughness, metalness })
      if (compileCutaway) material.onBeforeCompile = compileCutaway
      byVertexColors.set(vertexColors, material)
    }
    return byVertexColors
    // Opacity and depth changes update the existing material before the next frame.
  }, [parts, params, meta.defaultColor, performanceMode, compileCutaway])

  useEffect(() => () => {
    for (const material of materials.values()) material.dispose()
  }, [materials])

  useEffect(() => {
    const color = isolatedTarget
      ? selectedFocusColor
      : hovered ? hoverColor : risk ? riskColor : (focused && !structuralOuter) ? focusColor : null
    const intensity = isolatedTarget ? 0.24 : hovered ? 0.14 : risk ? 0.7 : 0.18
    for (const material of materials.values()) {
      if (color) material.emissive.copy(color)
      else material.emissive.set(0)
      material.emissiveIntensity = intensity
    }
  }, [materials, hovered, risk, focused, isolatedTarget, structuralOuter, pulsing])

  useLayoutEffect(() => {
    for (const material of materials.values()) {
      material.opacity = alpha
      material.depthWrite = depthWrite
      if (material.transparent !== transparent) {
        material.transparent = transparent
        material.needsUpdate = true
      }
    }
    if (!drawn && useAppStore.getState().hoveredStructureId === id) setHovered(null)
  }, [alpha, transparent, depthWrite, drawn, id, materials, setHovered])

  if (!drawn) return null
  return (
    <group
      onPointerOver={(event) => {
        event.stopPropagation()
        if (event.delta < 3) setHovered(id)
      }}
      onPointerOut={() => {
        if (useAppStore.getState().hoveredStructureId === id) setHovered(null)
      }}
      onClick={(event) => {
        event.stopPropagation()
        if (event.delta > 4) return
        const current = useAppStore.getState().focusedStructureId
        setFocused(current === id ? null : id)
      }}
    >
      {pulsing && <RiskPulse materials={materials} />}
      {parts.map((part) => {
        const useVertex = !performanceMode && part.geometry.hasAttribute('color')
        return (
          <mesh key={part.uuid} name={id} geometry={part.geometry} material={materials.get(useVertex)}
            userData={{ pickThrough: order > 0 && alpha < 0.7 }}
            matrix={part.matrixWorld} matrixAutoUpdate={false} dispose={null} renderOrder={isolatedTarget ? 0 : order} />
        )
      })}
    </group>
  )
}

function mirrorCatalogId(id: string, reflected: boolean) {
  if (!reflected) return id
  if (id.endsWith('_right')) return id.slice(0, -6) + '_left'
  if (id.endsWith('_left')) return id.slice(0, -5) + '_right'
  return id
}

export function AtlasMeshes({ step, reflected, surgeon, reducedMotion, performanceMode, opening, drillingOpening, worldToSpecimen }: {
  step: CorridorStep | undefined
  reflected: boolean
  surgeon: boolean
  reducedMotion: boolean
  performanceMode: boolean
  opening: BoneOpening | null
  drillingOpening: BoneOpening | null
  worldToSpecimen: THREE.Matrix4
}) {
  const { models } = useAtlasLoadState(true)
  const focusedStructureId = useAppStore((state) => state.focusedStructureId)
  const isolationLevel = useAppStore((state) => state.isolationLevel)
  const focus = useMemo(() => new Set((step?.visibleStructures ?? []).map((id) => mirrorCatalogId(id, reflected))), [step, reflected])
  const risks = useMemo(() => new Set((step?.structuresAtRisk ?? []).map((id) => mirrorCatalogId(id, reflected))), [step, reflected])
  const hasFocus = focus.size > 0 || risks.size > 0
  const anyIsolated = focusedStructureId !== null && models.has(focusedStructureId)
  return (
    <group>
      {ANATOMY_CATALOG.map((meta) => {
        const model = models.get(meta.id)
        return model && <AtlasStructure key={meta.id} meta={meta} model={model} surgeon={surgeon}
          focused={focus.has(meta.id)} risk={risks.has(meta.id)} attenuated={hasFocus && !focus.has(meta.id) && !risks.has(meta.id)}
          isolatedTarget={focusedStructureId === meta.id} anyIsolated={anyIsolated} isolationLevel={isolationLevel}
          {...{ reducedMotion, performanceMode, opening, drillingOpening, worldToSpecimen }} />
      })}
    </group>
  )
}
