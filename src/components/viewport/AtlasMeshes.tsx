import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { ANATOMY_CATALOG, ANATOMY_LAYERS } from '../../data/anatomyCatalog'
import { useAppStore } from '../../store/useAppStore'
import type { AnatomyStructureMeta, CorridorStep } from '../../types/neuro'
import type { BoneOpening } from './surgicalGeometry'
import manifest from '../../../public/assets/atlas/manifest.json'

const atlasUrls = manifest.structures.map(({ file }) => import.meta.env.BASE_URL + 'assets/atlas/' + file)
const layerDefaults = new Map(ANATOMY_LAYERS.map(({ id, defaultOpacity }) => [id, defaultOpacity]))
const focusColor = new THREE.Color('#F5F1E8')
const riskColor = new THREE.Color('#F08A3C')
const hoverColor = new THREE.Color('#C9A46A')

function style({ id, layer }: AnatomyStructureMeta): { params: THREE.MeshPhysicalMaterialParameters; order: number } {
  const params: THREE.MeshPhysicalMaterialParameters = { roughness: 0.6, metalness: 0, clearcoat: 0.1 }
  if (id === 'skin_head_neck') return {
    params: {
      ...params, color: '#D5B5A0', roughness: 0.68, clearcoat: 0.08, sheen: 0.25,
      sheenColor: '#EACBB8', side: THREE.FrontSide, depthWrite: false,
    },
    order: 5,
  }
  if (id === 'cervical_spine') return {
    params: { ...params, roughness: 0.80, clearcoat: 0.02 }, order: 3,
  }
  if (id === 'skull_vault') return {
    params: { ...params, roughness: 0.80, clearcoat: 0.02, side: THREE.FrontSide }, order: 4,
  }
  if (id === 'skull_base') return {
    params: { ...params, roughness: 0.84, clearcoat: 0.02, side: THREE.FrontSide }, order: 3,
  }
  if (layer === 'dura') return { params: { ...params, roughness: 0.8, clearcoat: 0 }, order: 2 }
  if (layer === 'cortex') return {
    params: { ...params, roughness: 0.55, clearcoat: 0.25, sheen: 0.3, sheenColor: '#F2D3C9' }, order: 1,
  }
  if (id === 'ventricles') return {
    params: { ...params, roughness: 0.2, clearcoat: 0.3, transmission: 0.4, ior: 1.33 }, order: 0,
  }
  if (layer === 'arteries') return { params: { ...params, roughness: 0.35, clearcoat: 0.6 }, order: 0 }
  if (layer === 'veins') return { params: { ...params, roughness: 0.4, clearcoat: 0.5 }, order: 0 }
  if (layer === 'cranial_nerves') return {
    params: { ...params, roughness: 0.5, clearcoat: 0.2, sheen: 0.4, sheenColor: '#FFF6D8' }, order: 0,
  }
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
  materials: Map<boolean, THREE.MeshPhysicalMaterial>, skull: boolean, opening: BoneOpening | null,
  drillingOpening: BoneOpening | null, worldToSpecimen: THREE.Matrix4,
) {
  const bone = useMemo(() => cutawayUniforms(vertexLimit), [])
  const drill = useMemo(() => cutawayUniforms(drillVertexLimit), [])

  useEffect(() => {
    if (!skull) return
    const compileCutaway: THREE.MeshPhysicalMaterial['onBeforeCompile'] = (shader) => {
      Object.assign(shader.uniforms, {
        boneCount: bone.count, boneOrigin: bone.origin, boneU: bone.u, boneV: bone.v,
        boneNormal: bone.normal, boneVertices: bone.vertices, boneWorldToSpecimen: { value: worldToSpecimen },
        drillCount: drill.count, drillOrigin: drill.origin, drillU: drill.u, drillV: drill.v,
        drillNormal: drill.normal, drillVertices: drill.vertices,
      })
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
    for (const material of materials.values()) {
      material.onBeforeCompile = compileCutaway
      material.needsUpdate = true
    }
  }, [materials, skull, bone, drill, worldToSpecimen])

  useEffect(() => {
    if (skull) {
      updateCutaway(bone, opening)
      updateCutaway(drill, drillingOpening)
    }
  }, [bone, drill, opening, drillingOpening, skull])
}

function getOpacity(layerOpacity: number, layerDefault: number, structureDefault: number): number {
  if (layerOpacity <= layerDefault) return structureDefault * layerOpacity / layerDefault
  return THREE.MathUtils.lerp(structureDefault, 1, (layerOpacity - layerDefault) / (1 - layerDefault))
}

function AtlasStructure({ meta, model, focused, risk, attenuated, surgeon, reducedMotion, opening, drillingOpening, worldToSpecimen }: {
  meta: AnatomyStructureMeta
  model: THREE.Object3D
  focused: boolean
  risk: boolean
  attenuated: boolean
  surgeon: boolean
  reducedMotion: boolean
  opening: BoneOpening | null
  drillingOpening: BoneOpening | null
  worldToSpecimen: THREE.Matrix4
}) {
  const { layer, id } = meta
  const visible = useAppStore((state) => state.layerVisibility[layer])
  const opacity = useAppStore((state) => state.layerOpacity[layer])
  const hovered = useAppStore((state) => state.hoveredStructureId === id)
  const setHovered = useAppStore((state) => state.setHoveredStructureId)
  const { params, order } = useMemo(() => style(meta), [meta])

  const parts = useMemo(() => {
    const meshes: THREE.Mesh[] = []
    model.updateMatrixWorld(true)
    model.traverse((node) => {
      if (node instanceof THREE.Mesh) meshes.push(node)
    })
    return meshes
  }, [model])

  const materials = useMemo(() => {
    const byVertexColors = new Map<boolean, THREE.MeshPhysicalMaterial>()
    for (const part of parts) {
      const vertexColors = part.geometry.hasAttribute('color')
      if (!byVertexColors.has(vertexColors)) {
        byVertexColors.set(vertexColors, new THREE.MeshPhysicalMaterial({ color: meta.defaultColor, ...params, vertexColors }))
      }
    }
    return byVertexColors
  }, [parts, params, meta.defaultColor])
  useEffect(() => () => {
    for (const material of materials.values()) material.dispose()
  }, [materials])
  useBoneCutaway(materials, layer === 'skull', opening, drillingOpening, worldToSpecimen)

  let ocularAttenuation = 1
  if (surgeon && layer === 'skin') ocularAttenuation = 0.15
  else if (surgeon && !focused && !risk) {
    ocularAttenuation = layer === 'skull' || layer === 'dura' || layer === 'cortex' ? 0.36 : 0.82
  }
  const alpha = getOpacity(opacity, layerDefaults.get(layer)!, meta.defaultOpacity)
    * (attenuated && !hovered ? 0.83 : 1) * ocularAttenuation
  const depthWrite = alpha >= 0.88 || (params.depthWrite !== false && layer !== 'skull' && layer !== 'dura' && id === 'ventricles')
  const drawn = visible && alpha > 0
  const highlighted = useRef(false)
  const structuralOuter = layer === 'skull' || layer === 'skin' || layer === 'dura' || layer === 'cervical_spine'

  useFrame(({ clock }) => {
    const color = hovered ? hoverColor : risk ? riskColor : (focused && !structuralOuter) ? focusColor : null
    if (color) {
      const intensity = !hovered && risk
        ? (reducedMotion ? 0.7 : 0.65 + 0.25 * Math.sin(clock.elapsedTime * Math.PI * 2 / 1.6))
        : hovered ? 0.14 : 0.18
      for (const material of materials.values()) {
        material.emissive.copy(color)
        material.emissiveIntensity = intensity
      }
    } else if (highlighted.current) {
      for (const material of materials.values()) material.emissive.set(0)
    }
    highlighted.current = !!color
  })

  useEffect(() => {
    const transparent = alpha < 1
    for (const material of materials.values()) {
      material.opacity = alpha
      material.depthWrite = depthWrite
      if (material.transparent !== transparent) {
        material.transparent = transparent
        material.needsUpdate = true
      }
    }
    if (!drawn && useAppStore.getState().hoveredStructureId === id) setHovered(null)
  }, [alpha, depthWrite, drawn, id, materials, setHovered])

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
    >
      {parts.map((part) => (
        <mesh key={part.uuid} name={id} geometry={part.geometry} material={materials.get(part.geometry.hasAttribute('color'))}
          userData={{ pickThrough: order > 0 && alpha < 0.7 }}
          matrix={part.matrixWorld} matrixAutoUpdate={false} dispose={null} renderOrder={order} />
      ))}
    </group>
  )
}

export function AtlasMeshes({ step, surgeon, reducedMotion, opening, drillingOpening, worldToSpecimen }: {
  step: CorridorStep | undefined
  surgeon: boolean
  reducedMotion: boolean
  opening: BoneOpening | null
  drillingOpening: BoneOpening | null
  worldToSpecimen: THREE.Matrix4
}) {
  const models = useGLTF(atlasUrls, false, false)
  const focus = new Set(step?.visibleStructures)
  const risks = new Set(step?.structuresAtRisk)
  const hasFocus = focus.size > 0 || risks.size > 0
  return (
    <group>
      {ANATOMY_CATALOG.map((meta, index) => (
        <AtlasStructure key={meta.id} meta={meta} model={models[index].scene} surgeon={surgeon}
          focused={focus.has(meta.id)} risk={risks.has(meta.id)} attenuated={hasFocus && !focus.has(meta.id) && !risks.has(meta.id)}
          {...{ reducedMotion, opening, drillingOpening, worldToSpecimen }} />
      ))}
    </group>
  )
}
