import { Line } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import * as THREE from 'three'
import { selectionTargetKey, useAppStore } from '../../store/useAppStore'
import {
  CameraDepthBridge,
  computeCameraDepthDeltaMm,
  computeRelativeSpatialDelta,
  resolveSelectionTargetRasStrict,
} from '../../utils/spatialRelation'
import { useAtlasLoadState } from './atlasLoader'
import { world } from './surgicalGeometry'
import { ProjectedLabel } from './ViewportLabels'

const MAX_COMPARISON_PAIRS = 5
const anchorDotGeometry = new THREE.SphereGeometry(0.016, 14, 10)
const targetDotGeometry = new THREE.SphereGeometry(0.014, 14, 10)

export function MultiSelectSpatialOverlay({
  specimenGroupRef,
  cameraDepthBridge,
}: {
  specimenGroupRef: RefObject<THREE.Group | null>
  cameraDepthBridge: CameraDepthBridge
}) {
  const multiSelectedTargets = useAppStore((state) => state.multiSelectedTargets)
  const showMultiSelectRulers = useAppStore((state) => state.showMultiSelectRulers)
  const { partBounds } = useAtlasLoadState(true)

  const anchorTarget = multiSelectedTargets[0]
  const anchorRas = anchorTarget ? resolveSelectionTargetRasStrict(anchorTarget, partBounds).ras : null
  const anchorLocal = useMemo(() => (anchorRas ? world(anchorRas) : null), [anchorRas])

  const pairs = useMemo(() => {
    if (!anchorTarget || !anchorRas || multiSelectedTargets.length < 2) return []
    const anchorKey = selectionTargetKey(anchorTarget)
    return multiSelectedTargets.slice(1).flatMap((target) => {
      const { ras: targetRas } = resolveSelectionTargetRasStrict(target, partBounds)
      if (!targetRas) return []
      return [{
        pairKey: `${anchorKey}::${selectionTargetKey(target)}`,
        targetLocal: world(targetRas),
        targetRas,
      }]
    })
  }, [anchorTarget, anchorRas, multiSelectedTargets, partBounds])

  const visiblePairs = useMemo(() => {
    if (!showMultiSelectRulers || !anchorRas || !anchorLocal) return []
    return pairs.slice(0, MAX_COMPARISON_PAIRS).map((pair) => ({
      ...pair,
      midpointLocal: anchorLocal.clone().add(pair.targetLocal).multiplyScalar(0.5),
      delta: computeRelativeSpatialDelta(anchorRas, pair.targetRas),
    }))
  }, [anchorRas, anchorLocal, pairs, showMultiSelectRulers])

  useEffect(() => {
    cameraDepthBridge.prune(new Set(pairs.map((pair) => pair.pairKey)))
  }, [cameraDepthBridge, pairs])

  const depthSpanRefs = useRef(new Map<string, HTMLSpanElement | null>())
  const scratch = useMemo(() => ({
    camPos: new THREE.Vector3(),
    camForward: new THREE.Vector3(),
    refWorld: new THREE.Vector3(),
    targetWorld: new THREE.Vector3(),
  }), [])

  useFrame(({ camera }) => {
    if (!anchorLocal || pairs.length === 0) return
    const specimen = specimenGroupRef.current
    if (specimen) specimen.updateWorldMatrix(true, false)
    camera.getWorldPosition(scratch.camPos)
    camera.getWorldDirection(scratch.camForward)
    scratch.refWorld.copy(anchorLocal)
    if (specimen) scratch.refWorld.applyMatrix4(specimen.matrixWorld)

    for (const pair of pairs) {
      scratch.targetWorld.copy(pair.targetLocal)
      if (specimen) scratch.targetWorld.applyMatrix4(specimen.matrixWorld)
      const camDelta = computeCameraDepthDeltaMm(
        scratch.refWorld,
        scratch.targetWorld,
        scratch.camPos,
        scratch.camForward,
      )
      cameraDepthBridge.update(pair.pairKey, camDelta)
      const domEl = depthSpanRefs.current.get(pair.pairKey)
      if (domEl) {
        if (domEl.textContent !== camDelta.label) domEl.textContent = camDelta.label
        if (domEl.dataset.relation !== camDelta.relation) domEl.dataset.relation = camDelta.relation
      }
    }
  })

  if (!anchorLocal || visiblePairs.length === 0) return null

  return (
    <group>
      <mesh position={anchorLocal} geometry={anchorDotGeometry} renderOrder={22}>
        <meshBasicMaterial color="#C9A46A" depthTest={false} toneMapped={false} />
      </mesh>
      {visiblePairs.map((pair) => {
        const currentDepth = cameraDepthBridge.get(pair.pairKey)
        return (
          <group key={pair.pairKey}>
            <mesh position={pair.targetLocal} geometry={targetDotGeometry} renderOrder={22}>
              <meshBasicMaterial color="#5FB3B3" depthTest={false} toneMapped={false} />
            </mesh>
            <Line
              points={[anchorLocal, pair.targetLocal]}
              color="#C9A46A"
              dashed
              dashSize={0.024}
              gapSize={0.016}
              lineWidth={1.35}
              transparent
              opacity={0.85}
              depthTest={false}
              depthWrite={false}
              renderOrder={22}
            />
            <ProjectedLabel position={pair.midpointLocal} zIndex={11}>
              <span className="spatial-3d-label">
                <strong>{pair.delta.summaryText} · 间距 {pair.delta.distanceMm.toFixed(1)} mm</strong>
                <span
                  ref={(el) => {
                    if (el) depthSpanRefs.current.set(pair.pairKey, el)
                    else depthSpanRefs.current.delete(pair.pairKey)
                  }}
                  className="spatial-3d-depth"
                  data-relation={currentDepth?.relation ?? 'coplanar'}
                >
                  {currentDepth?.label ?? '计算景深中'}
                </span>
              </span>
            </ProjectedLabel>
          </group>
        )
      })}
    </group>
  )
}
