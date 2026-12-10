import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ANATOMY_CATALOG, ANATOMY_LAYERS } from '../../data/anatomyCatalog'
import { subpartsByParentId } from '../../data/neurovascularSubparts'
import {
  isTargetHidden, isTargetMultiSelected, sameSelectionTarget, useAppStore,
} from '../../store/useAppStore'
import type { AnatomyStructureMeta, CorridorStep, SelectionTarget } from '../../types/neuro'
import type { BoneOpening } from './surgicalGeometry'
import { useAtlasLoadState } from './atlasLoader'
import { applyOrganicSulcalShading } from './meshShading'
import { attachAtlasMaterialShader, computeDepthCueRange, createSharedDepthCueUniforms } from './depthCueShader'
import type { SharedDepthCueUniforms } from './depthCueShader'
import { applyMvdDeformationToGeometry, getMvdPartIds } from './mvdDeformation'
import type { MvdSide, MvdSubtype } from './mvdDeformation'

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

function RiskPulse({ materials }: { materials: readonly AtlasMaterial[] }) {
  useFrame(({ clock }) => {
    const intensity = 0.65 + 0.25 * Math.sin(clock.elapsedTime * Math.PI * 2 / 1.6)
    for (const material of materials) material.emissiveIntensity = intensity
  })
  return null
}

function makeMaterialKey(partKey: string, vertexColors: boolean): string {
  return `${partKey}|${vertexColors ? 1 : 0}`
}

function MvdDeformationDriver({
  parts,
  activeMvd,
  reducedMotion,
}: {
  parts: readonly THREE.Mesh[]
  activeMvd: { subtype: MvdSubtype; side: MvdSide } | null
  reducedMotion: boolean
}) {
  const blendRef = useRef(activeMvd ? 1 : 0)
  const lastSignatureRef = useRef<string>('')

  useEffect(() => {
    if (reducedMotion || !activeMvd) {
      blendRef.current = activeMvd ? 1 : 0
      const signature = activeMvd ? `${activeMvd.subtype}:${activeMvd.side}:1.000` : 'rest'
      if (lastSignatureRef.current !== signature) {
        for (const part of parts) {
          const partId = part.userData.partId as string | undefined
          if (partId) {
            applyMvdDeformationToGeometry(part.geometry, part.matrixWorld, partId, activeMvd, blendRef.current)
          }
        }
        lastSignatureRef.current = signature
      }
    }
  }, [parts, activeMvd, reducedMotion])

  useFrame((_, delta) => {
    const target = activeMvd ? 1 : 0
    if (reducedMotion) {
      blendRef.current = target
    } else if (Math.abs(blendRef.current - target) > 1e-3) {
      const step = Math.min(1, delta * 3.5)
      blendRef.current = blendRef.current + (target - blendRef.current) * step
      if (Math.abs(blendRef.current - target) <= 1e-3) blendRef.current = target
    }
    const signature = activeMvd
      ? `${activeMvd.subtype}:${activeMvd.side}:${blendRef.current.toFixed(3)}`
      : blendRef.current > 1e-3
        ? `closing:${blendRef.current.toFixed(3)}`
        : 'rest'
    if (lastSignatureRef.current === signature) return
    for (const part of parts) {
      const partId = part.userData.partId as string | undefined
      if (partId) {
        applyMvdDeformationToGeometry(part.geometry, part.matrixWorld, partId, activeMvd, blendRef.current)
      }
    }
    lastSignatureRef.current = signature
  })

  return null
}

function DepthCueUniformSync({ uniforms, enabled }: { uniforms: SharedDepthCueUniforms; enabled: boolean }) {
  useFrame(({ camera }) => {
    uniforms.uDepthEnabled.value = enabled ? 1 : 0
    const { near, far } = computeDepthCueRange(camera.position.length())
    uniforms.uDepthNear.value = near
    uniforms.uDepthFar.value = far
  })
  return null
}

function AtlasStructure({
  meta, model, focused, risk, attenuated, focusedTarget, hiddenTargets, multiSelectedTargets,
  anyIsolated, isolationLevel, surgeon, reducedMotion, performanceMode, activeMvd, opening, drillingOpening, worldToSpecimen, sharedDepthUniforms,
}: {
  meta: AnatomyStructureMeta
  model: THREE.Object3D
  focused: boolean
  risk: boolean
  attenuated: boolean
  focusedTarget: SelectionTarget | null
  hiddenTargets: readonly SelectionTarget[]
  multiSelectedTargets: readonly SelectionTarget[]
  anyIsolated: boolean
  isolationLevel: number
  surgeon: boolean
  reducedMotion: boolean
  performanceMode: boolean
  activeMvd: { subtype: MvdSubtype; side: MvdSide } | null
  opening: BoneOpening | null
  drillingOpening: BoneOpening | null
  worldToSpecimen: THREE.Matrix4
  sharedDepthUniforms: SharedDepthCueUniforms
}) {
  const { layer, id } = meta
  const visible = useAppStore((state) => state.layerVisibility[layer])
  const opacity = useAppStore((state) => state.layerOpacity[layer])
  const hoveredTarget = useAppStore((state) => state.hoveredTarget)
  const setHoveredTarget = useAppStore((state) => state.setHoveredTarget)
  const setFocusedTarget = useAppStore((state) => state.setFocusedTarget)
  const hideTarget = useAppStore((state) => state.hideTarget)
  const toggleMultiSelectTarget = useAppStore((state) => state.toggleMultiSelectTarget)
  const { params, order } = useMemo(() => style(meta), [meta])
  const hasSubparts = subpartsByParentId.has(id)
  const mvdHost = id === 'arteries_posterior' || id === 'cn5_trigeminal' || id === 'cn7_8_cpa'
  const mvdParts = useMemo(
    () => (activeMvd && mvdHost ? getMvdPartIds(activeMvd.subtype, activeMvd.side) : null),
    [activeMvd, mvdHost],
  )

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
  else if (surgeon && !focused && !risk && focusedTarget?.structureId !== id) {
    ocularAttenuation = layer === 'skull' || layer === 'dura' || layer === 'cortex' ? 0.36 : 0.82
  }
  const structureHovered = hoveredTarget?.structureId === id
  const baseAlpha = getOpacity(opacity, layerDefaults.get(layer)!, meta.defaultOpacity)
    * (attenuated && !structureHovered && !anyIsolated ? 0.83 : 1) * ocularAttenuation
  const ghostScale = isolationLevel >= 0.99 ? 0 : THREE.MathUtils.lerp(0.26, 0.04, isolationLevel)
  const structuralOuter = layer === 'skull' || layer === 'skin' || layer === 'dura' || layer === 'cervical_spine'
  const compileCutaway = useBoneCutaway(layer === 'skull', opening, drillingOpening, worldToSpecimen)

  const materials = useMemo(() => {
    const map = new Map<string, AtlasMaterial>()
    const { roughness, metalness, ...styleParams } = params
    for (const part of parts) {
      const vertexColors = !performanceMode && part.geometry.hasAttribute('color')
      const partKey = hasSubparts ? (part.userData.partId as string | undefined) ?? '' : ''
      const key = makeMaterialKey(partKey, vertexColors)
      if (map.has(key)) continue
      const common = { color: vertexColors ? '#FFFFFF' : meta.defaultColor, ...styleParams, vertexColors, opacity: baseAlpha, transparent: baseAlpha < 1, depthWrite: true }
      const material = performanceMode
        ? new THREE.MeshLambertMaterial(common)
        : new THREE.MeshStandardMaterial({ ...common, roughness, metalness })
      attachAtlasMaterialShader(material, { layer, sharedDepthUniforms, boneCutawayCompile: compileCutaway })
      map.set(key, material)
    }
    return map
    // Visual states (alpha, emissive, depthWrite) update existing material instances before the next frame.
  }, [parts, params, meta.defaultColor, performanceMode, compileCutaway, hasSubparts, layer, sharedDepthUniforms])

  useEffect(() => () => {
    for (const material of materials.values()) material.dispose()
  }, [materials])

  const partStates = useMemo(() => {
    const entries = new Map<string, {
      partKey: string
      hidden: boolean
      isolatedTarget: boolean
      hovered: boolean
      pulsing: boolean
      mvdHighlight: boolean
      alpha: number
      transparent: boolean
      depthWrite: boolean
    }>()
    const isParentFocused = focusedTarget?.kind === 'structure' && focusedTarget.structureId === id
    const partKeys = hasSubparts
      ? new Set(parts.map((p) => (p.userData.partId as string | undefined) ?? ''))
      : new Set([''])

    for (const partKey of partKeys) {
      const hidden = isTargetHidden(hiddenTargets, id, hasSubparts && partKey ? partKey : undefined)
      const multiSelected = isTargetMultiSelected(multiSelectedTargets, id, hasSubparts && partKey ? partKey : undefined)
      const isolatedTarget = !hidden && (
        isParentFocused
        || (focusedTarget?.kind === 'part' && focusedTarget.structureId === id && focusedTarget.partId === partKey)
        || multiSelected
      )
      const hovered = !hidden && hoveredTarget?.structureId === id && (
        hoveredTarget.kind === 'structure' || (hasSubparts && hoveredTarget.partId === partKey)
      )
      const alpha = hidden ? 0 : isolatedTarget ? 1 : baseAlpha * (anyIsolated ? ghostScale : 1)
      const transparent = alpha < 1
      const depthWrite = params.depthWrite !== false && (alpha >= 0.88 || id === 'ventricles' || isolatedTarget)
      const pulsing = !hidden && risk && !hovered && !reducedMotion && !performanceMode && !anyIsolated
      const mvdHighlight = !hidden && mvdParts !== null && (partKey === mvdParts.culpritPartId || partKey === mvdParts.nervePartId)
      entries.set(partKey, { partKey, hidden, isolatedTarget, hovered, pulsing, mvdHighlight, alpha, transparent, depthWrite })
    }
    return entries
  }, [parts, hasSubparts, hiddenTargets, multiSelectedTargets, focusedTarget, hoveredTarget, id, baseAlpha, anyIsolated, ghostScale, params.depthWrite, risk, reducedMotion, performanceMode, mvdParts])

  const pulsingMaterials = useMemo(() => {
    const list: AtlasMaterial[] = []
    for (const part of parts) {
      const partKey = hasSubparts ? (part.userData.partId as string | undefined) ?? '' : ''
      const state = partStates.get(partKey)
      if (!state?.pulsing) continue
      const vertexColors = !performanceMode && part.geometry.hasAttribute('color')
      const mat = materials.get(makeMaterialKey(partKey, vertexColors))
      if (mat && !list.includes(mat)) list.push(mat)
    }
    return list
  }, [parts, hasSubparts, partStates, performanceMode, materials])

  const drawn = visible && [...partStates.values()].some((state) => state.alpha > 0.015)

  useEffect(() => {
    for (const [key, material] of materials) {
      const partKey = key.slice(0, key.lastIndexOf('|'))
      const state = partStates.get(partKey)
      if (!state) continue
      const color = state.isolatedTarget
        ? selectedFocusColor
        : state.hovered
          ? hoverColor
          : state.mvdHighlight
            ? riskColor
            : risk ? riskColor : (focused && !structuralOuter) ? focusColor : null
      const intensity = state.isolatedTarget
        ? (hasSubparts ? 0.28 : 0.24)
        : state.hovered
          ? 0.16
          : state.mvdHighlight
            ? 0.34
            : risk ? 0.7 : 0.18
      if (color) material.emissive.copy(color)
      else material.emissive.set(0)
      material.emissiveIntensity = intensity
    }
  }, [materials, partStates, risk, focused, structuralOuter, hasSubparts])

  useLayoutEffect(() => {
    for (const [key, material] of materials) {
      const partKey = key.slice(0, key.lastIndexOf('|'))
      const state = partStates.get(partKey)
      if (!state) continue
      material.opacity = state.alpha
      material.depthWrite = state.depthWrite
      if (material.transparent !== state.transparent) {
        material.transparent = state.transparent
        material.needsUpdate = true
      }
    }
    if (!drawn && useAppStore.getState().hoveredTarget?.structureId === id) setHoveredTarget(null)
  }, [drawn, id, materials, partStates, setHoveredTarget])

  if (!drawn) {
    return mvdHost ? <MvdDeformationDriver parts={parts} activeMvd={activeMvd} reducedMotion={reducedMotion} /> : null
  }
  return (
    <group
      onPointerOver={(event) => {
        event.stopPropagation()
        if (event.delta >= 3) return
        const partId = event.object.userData?.partId as string | undefined
        setHoveredTarget(hasSubparts && partId
          ? { kind: 'part', structureId: id, partId }
          : { kind: 'structure', structureId: id })
      }}
      onPointerOut={(event) => {
        const leftPartId = event.object.userData?.partId as string | undefined
        const current = useAppStore.getState().hoveredTarget
        if (!current || current.structureId !== id) return
        if (hasSubparts && leftPartId && current.kind === 'part' && current.partId !== leftPartId) return
        setHoveredTarget(null)
      }}
      onClick={(event) => {
        event.stopPropagation()
        if (event.delta > 4) return
        const partId = event.object.userData?.partId as string | undefined
        const next: SelectionTarget = hasSubparts && partId
          ? { kind: 'part', structureId: id, partId }
          : { kind: 'structure', structureId: id }
        const currentMode = useAppStore.getState().interactionMode
        if (event.shiftKey || event.ctrlKey || event.metaKey || currentMode === 'multi') {
          toggleMultiSelectTarget(next)
          return
        }
        if (currentMode === 'hide') {
          hideTarget(next)
          return
        }
        const current = useAppStore.getState().focusedTarget
        setFocusedTarget(sameSelectionTarget(current, next) ? null : next)
      }}
    >
      {mvdHost && <MvdDeformationDriver parts={parts} activeMvd={activeMvd} reducedMotion={reducedMotion} />}
      {pulsingMaterials.length > 0 && <RiskPulse materials={pulsingMaterials} />}
      {parts.map((part) => {
        const useVertex = !performanceMode && part.geometry.hasAttribute('color')
        const partKey = hasSubparts ? (part.userData.partId as string | undefined) ?? '' : ''
        const state = partStates.get(partKey)
        const alpha = state?.alpha ?? baseAlpha
        if (alpha <= 0.015) return null
        const isolatedTarget = state?.isolatedTarget ?? false
        return (
          <mesh key={part.uuid} name={hasSubparts && partKey ? partKey : id}
            geometry={part.geometry} material={materials.get(makeMaterialKey(partKey, useVertex))}
            userData={{ ...part.userData, pickThrough: order > 0 && alpha < 0.7 }}
            matrix={part.matrixWorld} matrixAutoUpdate={false} dispose={null}
            renderOrder={isolatedTarget ? 0 : order} />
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
  const focusedTarget = useAppStore((state) => state.focusedTarget)
  const hiddenTargets = useAppStore((state) => state.hiddenTargets)
  const multiSelectedTargets = useAppStore((state) => state.multiSelectedTargets)
  const isolationLevel = useAppStore((state) => state.isolationLevel)
  const mode = useAppStore((state) => state.mode)
  const selectedScenarioId = useAppStore((state) => state.selectedScenarioId)
  const mvdSubtype = useAppStore((state) => state.mvdSubtype)
  const depthCueEnabled = useAppStore((state) => state.depthCueEnabled)
  const sharedDepthUniforms = useMemo(() => createSharedDepthCueUniforms(), [])
  const activeMvd = useMemo<{ subtype: MvdSubtype; side: MvdSide } | null>(
    () => (mode === 'study' && selectedScenarioId === 'mvd-tn-hfs'
      ? { subtype: mvdSubtype, side: reflected ? 'left' : 'right' }
      : null),
    [mode, selectedScenarioId, mvdSubtype, reflected],
  )
  const focus = useMemo(() => new Set((step?.visibleStructures ?? []).map((id) => mirrorCatalogId(id, reflected))), [step, reflected])
  const risks = useMemo(() => new Set((step?.structuresAtRisk ?? []).map((id) => mirrorCatalogId(id, reflected))), [step, reflected])
  const hasFocus = focus.size > 0 || risks.size > 0
  const anyIsolated = (focusedTarget !== null && models.has(focusedTarget.structureId))
    || multiSelectedTargets.some((target) => models.has(target.structureId))
  return (
    <group>
      <DepthCueUniformSync uniforms={sharedDepthUniforms} enabled={depthCueEnabled} />
      {ANATOMY_CATALOG.map((meta) => {
        const model = models.get(meta.id)
        return model && <AtlasStructure key={meta.id} meta={meta} model={model} surgeon={surgeon}
          focused={focus.has(meta.id)} risk={risks.has(meta.id)} attenuated={hasFocus && !focus.has(meta.id) && !risks.has(meta.id)}
          focusedTarget={focusedTarget} hiddenTargets={hiddenTargets} multiSelectedTargets={multiSelectedTargets}
          anyIsolated={anyIsolated} isolationLevel={isolationLevel} activeMvd={activeMvd} sharedDepthUniforms={sharedDepthUniforms}
          {...{ reducedMotion, performanceMode, opening, drillingOpening, worldToSpecimen }} />
      })}
    </group>
  )
}
