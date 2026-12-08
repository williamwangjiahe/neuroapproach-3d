import { Html, Line } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { CRANIOMETRIC_LANDMARKS, HAIRLINE_CONTOUR_RAS } from '../../data/anatomyCatalog'
import type { CustomLesion, RasPoint3D, ReachRegionPrimitive, SurgicalApproach } from '../../types/neuro'
import { reflectRas } from '../labData'
import { Term } from '../Term'
import { getReachRegionMatrix, type getSurgicalGeometry, world } from './surgicalGeometry'

const brass = '#C9A46A'
const terracotta = '#C96D43'
const incisionColor = '#7B4BC9'
const corridorColor = '#5FB3B3'
const order = 10
const up = new THREE.Vector3(0, 1, 0)
const forward = new THREE.Vector3(0, 0, 1)
const burrHoleDisc = new THREE.CircleGeometry(0.04, 30)
const burrHoleRim = new THREE.RingGeometry(0.033, 0.04, 30)
const incisionEndpoint = new THREE.SphereGeometry(0.02, 16, 12)
const landmarkMarker = new THREE.SphereGeometry(0.015, 12, 12)

function Tube({ points, radius, color, closed = false, emissive = 0 }: {
  points: THREE.Vector3[]
  radius: number
  color: string
  closed?: boolean
  emissive?: number
}) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(points, closed, 'centripetal'), [closed, points])
  if (points.length < 2) return null
  return (
    <mesh renderOrder={order}>
      <tubeGeometry args={[curve, Math.max(24, points.length * 8), radius, 8, closed]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={emissive} roughness={0.58} />
    </mesh>
  )
}

function IncisionLimb({ points }: { points: THREE.Vector3[] }) {
  if (points.length < 2) return null
  return (
    <>
      <Tube points={points} radius={0.012} color={incisionColor} emissive={0.35} />
      {[points[0], points[points.length - 1]].map((point, index) => (
        <mesh position={point} geometry={incisionEndpoint} renderOrder={order} key={index}>
          <meshStandardMaterial color={incisionColor} emissive={incisionColor} emissiveIntensity={0.35} />
        </mesh>
      ))}
    </>
  )
}

function DrillingZone({ geometry, open, showLandmarks }: {
  geometry: ReturnType<typeof getSurgicalGeometry>
  open: boolean
  showLandmarks: boolean
}) {
  const { drillingZone, drillingOpening, drillingLabel } = geometry
  const outline = useMemo(() => [...drillingZone, ...drillingZone.slice(0, 1)], [drillingZone])
  const patch = useMemo(() => drillingOpening && {
    positions: new Float32Array(drillingZone.flatMap((point) => point.toArray())),
    indices: new Uint16Array(THREE.ShapeUtils.triangulateShape([...drillingOpening.vertices], []).flat()),
  }, [drillingOpening, drillingZone])
  if (!drillingOpening || !patch) return null
  return (
    <>
      {open ? (
        <>
          <Tube points={drillingZone} radius={0.010} color={terracotta} closed />
          <mesh renderOrder={order}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[patch.positions, 3]} />
              <bufferAttribute attach="index" args={[patch.indices, 1]} />
            </bufferGeometry>
            <meshBasicMaterial color={terracotta} opacity={0.24} transparent depthWrite={false}
              side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        </>
      ) : (
        <Line points={outline} color={terracotta} dashed dashSize={0.025} gapSize={0.018}
          lineWidth={1.25} transparent opacity={0.75} depthWrite={false} renderOrder={order} />
      )}
      {showLandmarks && drillingLabel && (
        <Html position={drillingOpening.origin} zIndexRange={[8, 7]} style={{ pointerEvents: 'none' }}>
          <span className="landmark-label"><Term text={drillingLabel} /></span>
        </Html>
      )}
    </>
  )
}

function SurgicalSurface({ geometry, approach, reflected, showIncision, open, showLandmarks }: {
  geometry: ReturnType<typeof getSurgicalGeometry>
  approach: SurgicalApproach
  reflected: boolean
  showIncision: boolean
  open: boolean
  showLandmarks: boolean
}) {
  const { flap, incision, secondaryIncision, burrHoles, opening } = geometry
  const dashed = useMemo(() => flap.length > 2 ? [...flap, flap[0]] : [], [flap])
  const landmarkIds = approach.craniotomy.landmarkIds
  const landmarks = CRANIOMETRIC_LANDMARKS.filter(({ id }) => landmarkIds.includes(id))
  const drillQuaternion = opening ? new THREE.Quaternion().setFromUnitVectors(forward, opening.normal) : undefined

  return (
    <group>
      {showIncision && (
        <>
          <IncisionLimb points={incision} />
          <IncisionLimb points={secondaryIncision} />
        </>
      )}
      {flap.length > 2 && (open
        ? <Tube points={flap} radius={0.014} color="#B9A57E" closed />
        : <Line points={dashed} color={brass} dashed dashSize={0.025} gapSize={0.018} lineWidth={1.4} renderOrder={order} />)}
      <DrillingZone {...{ geometry, open, showLandmarks }} />
      {open && burrHoles.map((point, index) => (
        <group position={point} quaternion={drillQuaternion} key={index}>
          <mesh geometry={burrHoleDisc} renderOrder={order}>
            <meshBasicMaterial color="#2A2420" side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
          <mesh geometry={burrHoleRim} renderOrder={order}>
            <meshStandardMaterial color="#E9E1CF" side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-3} />
          </mesh>
        </group>
      ))}
      {showLandmarks && landmarks.map((landmark) => (
        <group key={landmark.id} position={world(reflectRas([...landmark.ras], reflected))}>
          <mesh geometry={landmarkMarker} renderOrder={order}>
            <meshBasicMaterial color={brass} depthTest={false} depthWrite={false} transparent />
          </mesh>
          <Html position={[0, 0.026, 0]} zIndexRange={[8, 7]} style={{ pointerEvents: 'none' }}>
            <span className="landmark-label"><Term text={landmark.name} /></span>
          </Html>
        </group>
      ))}
    </group>
  )
}

const ringSegments = 64
const ringPoints = Array.from({ length: ringSegments }, (_, index) => {
  const angle = index * Math.PI * 2 / ringSegments
  return [Math.cos(angle), Math.sin(angle)]
})
const regionRingPositions = new Float32Array(ringPoints.flatMap(([x, y], index) => {
  const [nextX, nextY] = ringPoints[(index + 1) % ringPoints.length]
  // Draw three orthogonal great circles on the unit sphere.
  return [
    x, y, 0, nextX, nextY, 0,
    0, x, y, 0, nextX, nextY,
    x, 0, y, nextX, 0, nextY,
  ]
}))

function ReachRegion({ region, reflected, color, opacity }: {
  region: ReachRegionPrimitive
  reflected: boolean
  color: string
  opacity: number
}) {
  const matrix = useMemo(() => getReachRegionMatrix(region, reflected), [region, reflected])
  return (
    <group matrix={matrix} matrixAutoUpdate={false}>
      <mesh renderOrder={6}>
        <sphereGeometry args={[1, 40, 24]} />
        <meshBasicMaterial color={color} opacity={opacity} transparent depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <lineSegments renderOrder={7}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[regionRingPositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color={color} opacity={opacity * 2} transparent depthWrite={false} toneMapped={false} />
      </lineSegments>
    </group>
  )
}

export function ReachEnvelopeOverlay({ approach, compareApproach, reflected }: {
  approach: SurgicalApproach
  compareApproach: SurgicalApproach | null
  reflected: boolean
}) {
  const envelopes = compareApproach
    ? [
        { approach, coreColor: corridorColor, coreOpacity: 0.16, extendedColor: corridorColor, extendedOpacity: 0.06 },
        { approach: compareApproach, coreColor: brass, coreOpacity: 0.15, extendedColor: brass, extendedOpacity: 0.06 },
      ]
    : [{ approach, coreColor: '#7FB59A', coreOpacity: 0.15, extendedColor: '#D9A441', extendedOpacity: 0.07 }]

  return (
    <>
      {envelopes.map(({ approach: route, coreColor, coreOpacity, extendedColor, extendedOpacity }) => (
        <group key={route.id}>
          {route.reachEnvelope.coreRegions.map((region, index) => (
            <ReachRegion key={'core-' + index} {...{ region, reflected }} color={coreColor} opacity={coreOpacity} />
          ))}
          {route.reachEnvelope.extendedRegions.map((region, index) => (
            <ReachRegion key={'extended-' + index} {...{ region, reflected }} color={extendedColor} opacity={extendedOpacity} />
          ))}
        </group>
      ))}
    </>
  )
}

export function LesionMesh({ lesion }: { lesion: CustomLesion }) {
  const position = world(lesion.centerRas)
  const radius = lesion.radiusMm * 0.01
  const outward = position.clone().sub(new THREE.Vector3(0, 0, -0.18)).normalize()
  const orientation = new THREE.Quaternion().setFromUnitVectors(forward, outward.lengthSq() ? outward : forward)
  const distorted = useMemo(() => {
    if (lesion.category !== 'trauma' && lesion.category !== 'hemorrhage') return undefined
    const geometry = new THREE.SphereGeometry(1, 36, 24)
    const vertices = geometry.attributes.position
    for (let index = 0; index < vertices.count; index++) {
      const x = vertices.getX(index)
      const y = vertices.getY(index)
      const z = vertices.getZ(index)
      if (lesion.category === 'trauma') {
        vertices.setXYZ(index, x, y * 0.8, z * 0.20 + (1 - x * x - y * y * 0.55) * 0.37)
      } else {
        const bump = 1 + 0.13 * Math.sin(x * 10 + y * 3) * Math.cos(z * 8) + 0.06 * Math.sin(y * 15 - z * 8)
        vertices.setXYZ(index, x * bump, y * bump * 0.82, z * bump * 0.9)
      }
    }
    geometry.computeVertexNormals()
    return geometry
  }, [lesion.category])
  useEffect(() => () => distorted?.dispose(), [distorted])
  const nidus = useMemo(() => Array.from({ length: 5 }, (_, index) => (
    Array.from({ length: 25 }, (_, sample) => {
      const angle = sample / 25 * Math.PI * 2
      const wobble = 0.54 + 0.21 * Math.sin(angle * 3 + index)
      return new THREE.Vector3(Math.cos(angle) * wobble, Math.sin(angle) * wobble, 0.27 * Math.sin(angle * 2 + index))
        .applyEuler(new THREE.Euler(index * 0.61, index * 0.88, index * 0.4))
    })
  )), [])
  const draining = useMemo(() => [
    new THREE.Vector3(0.15, 0.2, -0.2), new THREE.Vector3(0.55, 0.47, -0.1),
    new THREE.Vector3(0.92, 0.35, -0.15), new THREE.Vector3(1.33, 0.54, -0.38),
  ], [])
  if (!radius) return null

  return (
    <group position={position} scale={radius} quaternion={orientation}>
      {lesion.category === 'tumor' && (
        <>
          {[[0, 0, 0, 0.77], [-0.42, 0.23, 0.16, 0.48], [0.22, 0.36, -0.27, 0.52], [0.39, -0.25, 0.19, 0.47]].map(
            ([x, y, z, scale], index) => (
              <mesh position={[x, y, z]} scale={scale} renderOrder={order} key={index}>
                <sphereGeometry args={[1, 30, 24]} />
                <meshStandardMaterial color="#B49AC7" roughness={0.45} opacity={0.9} transparent depthWrite={false} />
              </mesh>
            ),
          )}
        </>
      )}
      {lesion.category === 'hemorrhage' && (
        <mesh geometry={distorted} renderOrder={order}><meshStandardMaterial color="#4A1414" roughness={0.9} /></mesh>
      )}
      {lesion.category === 'aneurysm' && (
        <>
          <mesh position={[0, 0, 0.17]} scale={[0.91, 0.84, 0.83]} renderOrder={order}>
            <sphereGeometry args={[1, 32, 24]} />
            <meshStandardMaterial color="#C8302E" roughness={0.28} opacity={0.85} transparent depthWrite={false} />
          </mesh>
          <mesh position={[0, 0, -0.58]} renderOrder={order}>
            <torusGeometry args={[0.37, 0.033, 10, 40]} />
            <meshBasicMaterial color="#F5F1E8" />
          </mesh>
        </>
      )}
      {lesion.category === 'avm' && (
        <>
          {nidus.map((points, index) => <Tube key={index} points={points} radius={0.095} color="#A8325E" closed />)}
          <Tube points={draining} radius={0.105} color="#3B5BA9" />
        </>
      )}
      {lesion.category === 'trauma' && (
        <>
          <mesh geometry={distorted} renderOrder={order}><meshStandardMaterial color="#5A1A16" roughness={0.8} /></mesh>
          <mesh scale={[1, 0.8, 1]} position={[0, 0, 0.06]} renderOrder={order}>
            <torusGeometry args={[0.99, 0.018, 8, 50]} />
            <meshBasicMaterial color="#98615A" />
          </mesh>
        </>
      )}
      {lesion.category === 'functional' && (
        <mesh renderOrder={order}>
          <torusGeometry args={[0.77, 0.15, 14, 40]} />
          <meshStandardMaterial color="#F08A3C" emissive="#F08A3C" emissiveIntensity={0.25} roughness={0.42} />
        </mesh>
      )}
    </group>
  )
}

function Corridor({ start, target, ratio, lesionRadius, surgeon }: {
  start: RasPoint3D
  target: RasPoint3D
  ratio: number
  lesionRadius: number
  surgeon: boolean
}) {
  const from = world(start)
  const to = world(target)
  const axis = to.clone().sub(from)
  const length = axis.length()
  if (length < 0.001) return null
  const direction = axis.normalize()
  const midpoint = from.clone().lerp(to, 0.5)
  const depthPosition = from.clone().lerp(to, ratio)
  const endRadius = THREE.MathUtils.clamp(lesionRadius * 0.008, 0.055, 0.14)
  const startRadius = endRadius + 0.105
  const depthRadius = THREE.MathUtils.lerp(startRadius, endRadius, ratio)
  const cylinderRotation = new THREE.Quaternion().setFromUnitVectors(up, direction)
  const ringRotation = new THREE.Quaternion().setFromUnitVectors(forward, direction)

  return (
    <>
      <mesh position={midpoint} quaternion={cylinderRotation} renderOrder={order}>
        <cylinderGeometry args={[endRadius, startRadius, length, 48, 1, true]} />
        <meshBasicMaterial color={corridorColor} transparent opacity={0.12} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {[{ point: from, radius: startRadius }, { point: to, radius: endRadius }].map(({ point, radius }, index) => (
        <mesh position={point} quaternion={ringRotation} renderOrder={order} key={index}>
          <torusGeometry args={[radius, 0.004, 8, 48]} />
          <meshBasicMaterial color={corridorColor} transparent opacity={0.5} depthWrite={false} />
        </mesh>
      ))}
      <mesh position={depthPosition} quaternion={ringRotation} renderOrder={order}>
        <torusGeometry args={[depthRadius, surgeon ? 0.004 : 0.007, 10, 48]} />
        <meshBasicMaterial color={corridorColor} transparent opacity={surgeon ? 0.32 : 0.92} depthWrite={false} />
      </mesh>
      {!surgeon && (
        <Html position={depthPosition.clone().add(new THREE.Vector3(0, depthRadius + 0.025, 0))}
          zIndexRange={[9, 8]} style={{ pointerEvents: 'none' }}>
          <span className="landmark-label depth-label">D {Math.round(length * ratio * 100)} mm</span>
        </Html>
      )}
    </>
  )
}

export function SurgicalOverlay({
  approach, geometry, lesion, entry, reflected, depthRatio, showIncision, showCorridor, surgeon, open, showLandmarks, showHairline,
}: {
  approach: SurgicalApproach
  geometry: ReturnType<typeof getSurgicalGeometry>
  lesion: CustomLesion
  entry: RasPoint3D
  reflected: boolean
  depthRatio: number
  showIncision: boolean
  showCorridor: boolean
  surgeon: boolean
  open: boolean
  showLandmarks: boolean
  showHairline: boolean
}) {
  const hairlinePoints = useMemo(() => {
    const points = HAIRLINE_CONTOUR_RAS.map((point) => world(reflectRas(point, reflected)))
    if (points.length >= 2) points.push(points[0])
    return points
  }, [reflected])

  return (
    <group renderOrder={order}>
      {showHairline && hairlinePoints.length > 0 && (
        <Line points={hairlinePoints} color="#9E8B78" dashed dashSize={0.032} gapSize={0.022}
          lineWidth={1.2} transparent opacity={0.72} depthWrite={false} renderOrder={9} />
      )}
      <SurgicalSurface {...{ approach, geometry, reflected, showIncision, open, showLandmarks }} />
      {showCorridor && <Corridor start={entry} target={lesion.centerRas} ratio={depthRatio} lesionRadius={lesion.radiusMm} surgeon={surgeon} />}
    </group>
  )
}
