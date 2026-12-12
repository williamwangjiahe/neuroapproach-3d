import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ANATOMY_CATALOG, ANATOMY_LAYERS } from '../../data/anatomyCatalog'
import { subpartsById, subpartsByParentId } from '../../data/neurovascularSubparts'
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
import {
  getBackPassOpacityFactor,
  getTransparentRenderOrders,
  isDualPassShellLayer,
  isNeurovascularLayer,
} from '../../utils/clippingPlane'

const layerDefaults = new Map(ANATOMY_LAYERS.map(({ id, defaultOpacity }) => [id, defaultOpacity]))
const focusColor = new THREE.Color('#F5F1E8')
const selectedFocusColor = new THREE.Color('#C9A46A')
const riskColor = new THREE.Color('#F08A3C')
const hoverColor = new THREE.Color('#C9A46A')

type AtlasMaterial = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial

function style({ id, layer }: AnatomyStructureMeta): { params: THREE.MeshStandardMaterialParameters } {
  const params = { roughness: 0.58, metalness: 0 }
  if (id === 'skin_head_neck') return {
    params: { ...params, color: '#D5B5A0', roughness: 0.68, side: THREE.FrontSide },
  }
  if (id === 'cervical_spine') return {
    params: { ...params, roughness: 0.80, side: THREE.FrontSide },
  }
  if (id === 'skull_vault') return {
    params: { ...params, roughness: 0.80, side: THREE.FrontSide },
  }
  if (id === 'skull_base') return {
    params: { ...params, roughness: 0.84, side: THREE.FrontSide },
  }
  if (layer === 'dura') return { params: { ...params, roughness: 0.80, side: THREE.FrontSide } }
  if (layer === 'cortex') return { params: { ...params, roughness: 0.52, side: THREE.FrontSide } }
  if (layer === 'posterior_fossa') return { params: { ...params, side: THREE.FrontSide } }
  if (id === 'ventricles') return { params: { roughness: 0.18, metalness: 0.08 } }
  if (layer === 'arteries') return { params: { roughness: 0.30, metalness: 0.06 } }
  if (layer === 'veins') return { params: { roughness: 0.35, metalness: 0.05 } }
  if (layer === 'cranial_nerves') return { params: { ...params, roughness: 0.48 } }
  return { params }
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

const SPECIMEN_CENTER_VIEW = new THREE.Vector3(0, -0.10, -0.12)

function DepthCueUniformSync({ uniforms, enabled }: { uniforms: SharedDepthCueUniforms; enabled: boolean }) {
  const viewSpaceCenter = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }) => {
    uniforms.uDepthEnabled.value = enabled ? 1 : 0
    viewSpaceCenter.copy(SPECIMEN_CENTER_VIEW).applyMatrix4(camera.matrixWorldInverse)
    const viewDist = Math.max(0.25, -viewSpaceCenter.z)
    const { near, far } = computeDepthCueRange(viewDist)
    uniforms.uDepthNear.value = near
    uniforms.uDepthFar.value = far
  })
  return null
}

function AtlasStructure({
  meta, model, focused, risk, attenuated, focusedTarget, hiddenTargets, multiSelectedTargets,
  anyIsolated, isolationLevel, surgeon, reducedMotion, performanceMode, dualPassShells, activeMvd, opening, drillingOpening, worldToSpecimen, sharedDepthUniforms, sharedClipPlane, shouldClip,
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
  dualPassShells: boolean
  activeMvd: { subtype: MvdSubtype; side: MvdSide } | null
  opening: BoneOpening | null
  drillingOpening: BoneOpening | null
  worldToSpecimen: THREE.Matrix4
  sharedDepthUniforms: SharedDepthCueUniforms
  sharedClipPlane: THREE.Plane
  shouldClip: boolean
}) {
  const { layer, id } = meta
  const visible = useAppStore((state) => state.layerVisibility[layer])
  const opacity = useAppStore((state) => state.layerOpacity[layer])
  const hoveredTarget = useAppStore((state) => state.hoveredTarget)
  const setHoveredTarget = useAppStore((state) => state.setHoveredTarget)
  const setFocusedTarget = useAppStore((state) => state.setFocusedTarget)
  const hideTarget = useAppStore((state) => state.hideTarget)
  const toggleMultiSelectTarget = useAppStore((state) => state.toggleMultiSelectTarget)
  const { params } = useMemo(() => style(meta), [meta])
  const hasSubparts = subpartsByParentId.has(id)
  const transparentOrders = useMemo(() => getTransparentRenderOrders(id, layer), [id, layer])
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
          const partId = hasSubparts ? (node.userData.partId as string | undefined) : undefined
          const subpartColor = partId ? subpartsById.get(partId)?.color : undefined
          applyOrganicSulcalShading(node.geometry, id, subpartColor ?? meta.defaultColor)
        }
        meshes.push(node)
      }
    })
    return meshes
  }, [model, id, meta.defaultColor, performanceMode, hasSubparts])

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
  const canDualPass = dualPassShells && !performanceMode && isDualPassShellLayer(layer)
  const backOpacityFactor = useMemo(() => getBackPassOpacityFactor(layer), [layer])

  const { materials, backMaterials } = useMemo(() => {
    const frontMap = new Map<string, AtlasMaterial>()
    const backMap = new Map<string, AtlasMaterial>()
    const { roughness, metalness, ...styleParams } = params
    for (const part of parts) {
      const vertexColors = !performanceMode && part.geometry.hasAttribute('color')
      const partKey = hasSubparts ? (part.userData.partId as string | undefined) ?? '' : ''
      const key = makeMaterialKey(partKey, vertexColors)
      if (frontMap.has(key)) continue
      const subpartColor = hasSubparts && partKey ? subpartsById.get(partKey)?.color : undefined
      const common = {
        color: vertexColors ? '#FFFFFF' : (subpartColor ?? meta.defaultColor),
        ...styleParams,
        vertexColors,
        opacity: baseAlpha,
        transparent: baseAlpha < 0.99,
        depthWrite: baseAlpha >= 0.99,
      }
      const material = performanceMode
        ? new THREE.MeshLambertMaterial(common)
        : new THREE.MeshStandardMaterial({ ...common, roughness, metalness })
      attachAtlasMaterialShader(material, { layer, sharedDepthUniforms, boneCutawayCompile: compileCutaway })
      frontMap.set(key, material)
      if (canDualPass) {
        const backMat = new THREE.MeshStandardMaterial({
          ...common,
          roughness,
          metalness,
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
          opacity: baseAlpha * backOpacityFactor,
        })
        attachAtlasMaterialShader(backMat, {
          layer,
          sharedDepthUniforms,
          boneCutawayCompile: compileCutaway,
          isBackPass: true,
        })
        backMap.set(key, backMat)
      }
    }
    return { materials: frontMap, backMaterials: backMap }
    // Visual states (alpha, emissive, depthWrite) update existing material instances before the next frame.
  }, [parts, params, meta.defaultColor, performanceMode, compileCutaway, hasSubparts, layer, sharedDepthUniforms, canDualPass, backOpacityFactor])

  useEffect(() => () => {
    for (const material of materials.values()) material.dispose()
    for (const material of backMaterials.values()) material.dispose()
  }, [materials, backMaterials])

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
      const rawAlpha = hidden
        ? 0
        : isolatedTarget
          ? 1
          : !visible
            ? 0
            : baseAlpha * (anyIsolated ? ghostScale : 1)
      const opaque = rawAlpha >= 0.99
      const alpha = opaque ? 1 : rawAlpha
      const transparent = !opaque
      const depthWrite = rawAlpha >= 0.72
      const pulsing = !hidden && visible && risk && !hovered && !reducedMotion && !performanceMode && !anyIsolated
      const mvdHighlight = !hidden && mvdParts !== null && (partKey === mvdParts.culpritPartId || partKey === mvdParts.nervePartId)
      entries.set(partKey, { partKey, hidden, isolatedTarget, hovered, pulsing, mvdHighlight, alpha, transparent, depthWrite })
    }
    return entries
  }, [parts, hasSubparts, hiddenTargets, multiSelectedTargets, focusedTarget, hoveredTarget, id, baseAlpha, anyIsolated, ghostScale, risk, reducedMotion, performanceMode, mvdParts, visible])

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

  const drawn = [...partStates.values()].some((state) => (visible || state.isolatedTarget) && state.alpha > 0.015)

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
      const backMat = backMaterials.get(key)
      if (backMat) {
        if (color) backMat.emissive.copy(color)
        else backMat.emissive.set(0)
        backMat.emissiveIntensity = intensity * 0.75
      }
    }
  }, [materials, backMaterials, partStates, risk, focused, structuralOuter, hasSubparts])

  useLayoutEffect(() => {
    for (const [key, material] of materials) {
      const partKey = key.slice(0, key.lastIndexOf('|'))
      const state = partStates.get(partKey)
      if (!state) continue
      material.opacity = state.alpha
      material.depthWrite = state.depthWrite
      const prevClipped = Boolean(material.clippingPlanes?.length)
      if (prevClipped !== shouldClip) {
        material.clippingPlanes = shouldClip ? [sharedClipPlane] : []
        material.needsUpdate = true
      }
      if (material.transparent !== state.transparent) {
        material.transparent = state.transparent
        material.needsUpdate = true
      }
      const backMat = backMaterials.get(key)
      if (backMat) {
        backMat.opacity = state.alpha * backOpacityFactor
        backMat.depthWrite = false
        backMat.transparent = true
        const prevBackClipped = Boolean(backMat.clippingPlanes?.length)
        if (prevBackClipped !== shouldClip) {
          backMat.clippingPlanes = shouldClip ? [sharedClipPlane] : []
          backMat.needsUpdate = true
        }
      }
    }
    if (!drawn && useAppStore.getState().hoveredTarget?.structureId === id) setHoveredTarget(null)
  }, [drawn, id, materials, backMaterials, partStates, setHoveredTarget, shouldClip, sharedClipPlane, backOpacityFactor])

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
      {parts.flatMap((part) => {
        const useVertex = !performanceMode && part.geometry.hasAttribute('color')
        const partKey = hasSubparts ? (part.userData.partId as string | undefined) ?? '' : ''
        const state = partStates.get(partKey)
        const alpha = state?.alpha ?? baseAlpha
        if (alpha <= 0.015) return []
        const isolatedTarget = state?.isolatedTarget ?? false
        const matKey = makeMaterialKey(partKey, useVertex)
        const transparent = state?.transparent ?? alpha < 0.99
        const depthWrite = state?.depthWrite ?? alpha >= 0.72
        const frontOrder = transparent ? transparentOrders.frontOrder : 0
        const backOrder = transparentOrders.backOrder
        const backMaterial = canDualPass && transparent && !depthWrite ? backMaterials.get(matKey) : undefined
        const ghostBias = anyIsolated && !isolatedTarget && alpha < 0.30 ? 0.35 : 0
        const layerBias = alpha < 0.7
          ? (layer === 'skin' ? 1.2 : layer === 'skull' || layer === 'cervical_spine' ? 1.0 : layer === 'dura' ? 0.85 : layer === 'cortex' ? 0.45 : 0)
          : 0
        const nodes = []
        if (backMaterial) {
          nodes.push(
            <mesh key={`${part.uuid}-back`} name={`${id}-back`}
              geometry={part.geometry} material={backMaterial}
              raycast={() => null}
              matrix={part.matrixWorld} matrixAutoUpdate={false} dispose={null}
              renderOrder={backOrder} />,
          )
        }
        nodes.push(
          <mesh key={part.uuid} name={hasSubparts && partKey ? partKey : id}
            geometry={part.geometry} material={materials.get(matKey)}
            userData={{
              ...part.userData,
              pickBias: layerBias + ghostBias,
              clipPlane: shouldClip ? sharedClipPlane : null,
              boneCutaway: layer === 'skull' && (opening || drillingOpening)
                ? { opening, drillingOpening, worldToSpecimen } : null,
            }}
            matrix={part.matrixWorld} matrixAutoUpdate={false} dispose={null}
            renderOrder={frontOrder} />,
        )
        return nodes
      })}
    </group>
  )
}

export function AtlasMeshes({ step, reflected, surgeon, reducedMotion, performanceMode, opening, drillingOpening, worldToSpecimen, sharedClipPlane }: {
  step: CorridorStep | undefined
  reflected: boolean
  surgeon: boolean
  reducedMotion: boolean
  performanceMode: boolean
  opening: BoneOpening | null
  drillingOpening: BoneOpening | null
  worldToSpecimen: THREE.Matrix4
  sharedClipPlane: THREE.Plane
}) {
  const { models } = useAtlasLoadState(true)
  const focusedTarget = useAppStore((state) => state.focusedTarget)
  const hiddenTargets = useAppStore((state) => state.hiddenTargets)
  const multiSelectedTargets = useAppStore((state) => state.multiSelectedTargets)
  const isolationLevel = useAppStore((state) => state.isolationLevel)
  const mode = useAppStore((state) => state.mode)
  const selectedScenarioId = useAppStore((state) => state.selectedScenarioId)
  const selectedApproachId = useAppStore((state) => state.selectedApproachId)
  const selfTestSubmitted = useAppStore((state) => state.selfTest.submitted)
  const mvdSubtype = useAppStore((state) => state.mvdSubtype)
  const depthCueEnabled = useAppStore((state) => state.depthCueEnabled)
  const dualPassShells = useAppStore((state) => state.dualPassShells)
  const clipPlaneMode = useAppStore((state) => state.clipPlaneMode)
  const clipKeepNeurovascular = useAppStore((state) => state.clipKeepNeurovascular)
  const sharedDepthUniforms = useMemo(() => createSharedDepthCueUniforms(), [])
  const activeMvd = useMemo<{ subtype: MvdSubtype; side: MvdSide } | null>(
    () => (selectedScenarioId === 'mvd-tn-hfs' && (mode === 'study' || (mode === 'selftest' && selfTestSubmitted))
      ? { subtype: selectedApproachId === 'far-lateral' ? 'hfs' : mvdSubtype, side: reflected ? 'left' : 'right' }
      : null),
    [mode, selectedScenarioId, selectedApproachId, selfTestSubmitted, mvdSubtype, reflected],
  )
  const focus = useMemo(() => new Set(step?.visibleStructures ?? []), [step])
  const risks = useMemo(() => new Set(step?.structuresAtRisk ?? []), [step])
  const hasFocus = focus.size > 0 || risks.size > 0
  const anyIsolated = (focusedTarget !== null && models.has(focusedTarget.structureId))
    || multiSelectedTargets.some((target) => models.has(target.structureId))
  return (
    <group>
      <DepthCueUniformSync uniforms={sharedDepthUniforms} enabled={depthCueEnabled} />
      {ANATOMY_CATALOG.map((meta) => {
        const model = models.get(meta.id)
        const shouldClip = clipPlaneMode !== 'off'
          && !(clipPlaneMode === 'corridor' && mode === 'selftest' && !selfTestSubmitted)
          && !(clipKeepNeurovascular && isNeurovascularLayer(meta.layer))
        return model && <AtlasStructure key={meta.id} meta={meta} model={model} surgeon={surgeon}
          focused={focus.has(meta.id)} risk={risks.has(meta.id)} attenuated={hasFocus && !focus.has(meta.id) && !risks.has(meta.id)}
          focusedTarget={focusedTarget} hiddenTargets={hiddenTargets} multiSelectedTargets={multiSelectedTargets}
          anyIsolated={anyIsolated} isolationLevel={isolationLevel} activeMvd={activeMvd} sharedDepthUniforms={sharedDepthUniforms}
          dualPassShells={dualPassShells} sharedClipPlane={sharedClipPlane} shouldClip={shouldClip}
          {...{ reducedMotion, performanceMode, opening, drillingOpening, worldToSpecimen }} />
      })}
    </group>
  )
}
