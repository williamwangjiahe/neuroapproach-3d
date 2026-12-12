import { Line } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import type { RefObject } from 'react'
import * as THREE from 'three'
import { useAppStore } from '../../store/useAppStore'
import type { RasPoint3D } from '../../types/neuro'
import { applySpecimenMatrixToPlane, computeLocalClipPlane } from '../../utils/clippingPlane'
import { ProjectedLabel } from './ViewportLabels'

const forwardZ = new THREE.Vector3(0, 0, 1)

export function ClippingPlaneGuide({
  specimenGroupRef,
  sharedClipPlane,
  entryRas,
  targetRas,
  corridorWaypointsRas,
}: {
  specimenGroupRef: RefObject<THREE.Group | null>
  sharedClipPlane: THREE.Plane
  entryRas: RasPoint3D
  targetRas: RasPoint3D
  corridorWaypointsRas?: RasPoint3D[]
}) {
  const clipPlaneMode = useAppStore((state) => state.clipPlaneMode)
  const clipPlanePosition = useAppStore((state) => state.clipPlanePosition)
  const clipPlaneFlipped = useAppStore((state) => state.clipPlaneFlipped)

  const spec = useMemo(() => (
    clipPlaneMode === 'off'
      ? null
      : computeLocalClipPlane({
          mode: clipPlaneMode,
          position: clipPlanePosition,
          flipped: clipPlaneFlipped,
          entryRas,
          targetRas,
          corridorWaypointsRas,
        })
  ), [clipPlaneMode, clipPlanePosition, clipPlaneFlipped, entryRas, targetRas, corridorWaypointsRas])

  const orientation = useMemo(() => {
    if (!spec) return null
    return new THREE.Quaternion().setFromUnitVectors(forwardZ, spec.normalLocal)
  }, [spec])

  const borderPoints = useMemo(() => {
    if (!spec) return []
    const h = spec.guideSize / 2
    return [
      new THREE.Vector3(-h, -h, 0),
      new THREE.Vector3(h, -h, 0),
      new THREE.Vector3(h, h, 0),
      new THREE.Vector3(-h, h, 0),
      new THREE.Vector3(-h, -h, 0),
    ]
  }, [spec])

  useFrame(() => {
    if (!spec) return
    const specimen = specimenGroupRef.current
    if (specimen) {
      specimen.updateWorldMatrix(true, false)
      applySpecimenMatrixToPlane(spec.localPlane, specimen.matrixWorld, sharedClipPlane)
    } else {
      sharedClipPlane.copy(spec.localPlane)
    }
  })

  if (!spec || !orientation) return null

  return (
    <group position={spec.centerLocal} quaternion={orientation}>
      <mesh renderOrder={18} raycast={() => null}>
        <planeGeometry args={[spec.guideSize, spec.guideSize]} />
        <meshBasicMaterial
          color="#C9A46A"
          transparent
          opacity={0.055}
          depthWrite={false}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      <Line
        points={borderPoints}
        color="#C9A46A"
        transparent
        opacity={0.72}
        lineWidth={1.2}
        depthWrite={false}
        renderOrder={18}
      />
      <ProjectedLabel position={[0, spec.guideSize * 0.5 + 0.04, 0]} zIndex={10}>
        <span className="clip-plane-3d-label">{spec.label} · {spec.keepSideLabel}</span>
      </ProjectedLabel>
    </group>
  )
}
