import { Environment, Lightformer } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import * as THREE from 'three'
import { TrackballControls } from 'three/examples/jsm/controls/TrackballControls.js'
import { selectIncisionVariantId, useAppStore } from '../../store/useAppStore'
import type { CameraPreset, CorridorStep, CustomLesion, RasPoint3D, SurgicalApproach } from '../../types/neuro'
import { computeSpecimenQuaternion, computeSurgeonCameraPose } from '../../utils/cameraCoordinates'
import { reflectRas } from '../labData'
import { AtlasMeshes } from './AtlasMeshes'
import { ClippingPlaneGuide } from './ClippingPlaneGuide'
import { MultiSelectSpatialOverlay } from './MultiSelectSpatialOverlay'
import { LesionMesh, ReachEnvelopeOverlay, SurgicalOverlay } from './SurgicalOverlay'
import type { CameraDepthBridge } from '../../utils/spatialRelation'
import { getCorridorWaypointsRas, getSurgicalGeometry, world } from './surgicalGeometry'
import { LabelRegistry, LabelRegistryContext, ProjectedLabel, ViewportLabelProjector } from './ViewportLabels'

const normalViews: Record<Exclude<CameraPreset, 'surgeon-eye'>, { camera: RasPoint3D; target: RasPoint3D; up: RasPoint3D }> = {
  overview: { camera: [265, 300, 188], target: [0, -19, 3], up: [0, 0, 1] },
  anterior: { camera: [0, 390, 14], target: [0, -19, 8], up: [0, 0, 1] },
  lateral: { camera: [408, -18, 16], target: [0, -19, 8], up: [0, 0, 1] },
  basal: { camera: [0, 4, -398], target: [0, -19, -10], up: [0, 1, 0] },
  posterior: { camera: [93, -390, -46], target: [0, -36, -20], up: [0, 0, 1] },
}

function normalPose(preset: Exclude<CameraPreset, 'surgeon-eye'>, reflected: boolean) {
  const view = normalViews[preset]
  const mirrorCam = reflected && (preset === 'lateral' || preset === 'overview' || preset === 'posterior')
  return {
    positionThree: world(reflectRas(view.camera, mirrorCam)).toArray(),
    targetThree: world(view.target).toArray(),
    upThree: world(view.up).normalize().toArray(),
  }
}

interface CameraFrame {
  orientation: THREE.Quaternion
  target: THREE.Vector3
  distance: number
  fov: number
}

const cameraUp = new THREE.Vector3(0, 1, 0)
const cameraBack = new THREE.Vector3(0, 0, 1)

function cameraFrame(position: THREE.Vector3, target: THREE.Vector3, up: THREE.Vector3, fov: number): CameraFrame {
  return {
    orientation: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(position, target, up)),
    target,
    distance: position.distanceTo(target),
    fov,
  }
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
}

function makeTrackball(camera: THREE.Camera, canvas: HTMLCanvasElement) {
  const controller = new TrackballControls(camera, canvas)
  Object.assign(controller, {
    rotateSpeed: 2.6, zoomSpeed: 1.2, panSpeed: 0.85, dynamicDampingFactor: 0.14,
    minDistance: 0.35, maxDistance: 12, noRotate: false, noPan: true, noZoom: false,
    keys: [],
  })
  controller.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: -1 as unknown as THREE.MOUSE,
    RIGHT: -1 as unknown as THREE.MOUSE,
  }
  controller.handleResize()
  return controller
}

function CameraRig({
  preset, entry, lesion, upRas, reflected, ratio, cameraRevision, reducedMotion, performanceMode, specimenGroupRef, rollNonce, rollDeltaRef, captureRef,
}: {
  preset: CameraPreset
  entry: RasPoint3D
  lesion: CustomLesion
  upRas: RasPoint3D
  reflected: boolean
  ratio: number
  cameraRevision: number
  reducedMotion: boolean
  performanceMode: boolean
  specimenGroupRef: RefObject<THREE.Group | null>
  rollNonce: number
  rollDeltaRef: RefObject<number>
  captureRef?: RefObject<(() => string | null) | null>
}) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const canvas = gl.domElement
  const size = useThree((state) => state.size)
  const cameraFocusTarget = useAppStore((state) => state.cameraFocusTarget)
  const controls = useRef<TrackballControls | null>(null)
  const spot = useRef<THREE.SpotLight>(null)
  const spotTarget = useMemo(() => new THREE.Object3D(), [])
  const from = useRef<CameraFrame | null>(null)
  const elapsed = useRef(0)
  const initialized = useRef(false)
  const previousRotation = useRef(new THREE.Quaternion())
  const appliedRoll = useRef(0)
  const lastFocusNonce = useRef(0)
  const focusGoal = useRef<CameraFrame | null>(null)
  const scratch = useMemo(() => ({
    rotation: new THREE.Quaternion(),
    orientation: new THREE.Quaternion(),
    deltaRotation: new THREE.Quaternion(),
    forward: new THREE.Vector3(),
  }), [])
  const ocular = preset === 'surgeon-eye'
  const lightScale = performanceMode ? (ocular ? 1.1 : 1.22) : 1
  const [x, y, z] = lesion.centerRas
  const [entryX, entryY, entryZ] = entry
  const [upX, upY, upZ] = upRas
  const ocularPose = useMemo(() => ocular
    ? computeSurgeonCameraPose([entryX, entryY, entryZ], [x, y, z], [upX, upY, upZ], ratio, lesion.radiusMm)
    : null, [ocular, entryX, entryY, entryZ, x, y, z, upX, upY, upZ, ratio, lesion.radiusMm])
  const destination = useMemo(() => {
    const pose = ocularPose ?? normalPose(preset === 'surgeon-eye' ? 'overview' : preset, reflected)
    return cameraFrame(new THREE.Vector3(...pose.positionThree), new THREE.Vector3(...pose.targetThree),
      new THREE.Vector3(...pose.upThree), ocular ? 33 : 39)
  }, [preset, ocular, ocularPose, reflected])

  useLayoutEffect(() => {
    if (!captureRef) return
    captureRef.current = () => {
      gl.render(scene, camera)
      return gl.domElement.toDataURL('image/png')
    }
    return () => { captureRef.current = null }
  }, [captureRef, gl, scene, camera])

  useLayoutEffect(() => {
    controls.current = makeTrackball(camera, canvas)
    const panVectors = {
      forward: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      delta: new THREE.Vector3(),
    }
    let panPointerId: number | null = null
    let lastX = 0
    let lastY = 0

    const stopPan = () => {
      if (panPointerId === null) return
      if (canvas.hasPointerCapture?.(panPointerId)) {
        canvas.releasePointerCapture(panPointerId)
      }
      panPointerId = null
      canvas.classList.remove('is-panning')
    }

    const onPointerDown = (event: PointerEvent) => {
      controls.current?.handleResize()
      if (event.button !== 1) return
      if (from.current) return
      event.preventDefault()
      event.stopPropagation()
      panPointerId = event.pointerId
      lastX = event.clientX
      lastY = event.clientY
      canvas.setPointerCapture?.(event.pointerId)
      canvas.classList.add('is-panning')
    }

    const onMouseDown = (event: MouseEvent) => {
      if (event.button === 1) event.preventDefault()
    }

    const onAuxClick = (event: MouseEvent) => {
      if (event.button === 1) event.preventDefault()
    }

    const onPointerMove = (event: PointerEvent) => {
      if (panPointerId !== event.pointerId) return
      const controller = controls.current
      if (!controller || from.current) return
      const dx = event.clientX - lastX
      const dy = event.clientY - lastY
      lastX = event.clientX
      lastY = event.clientY
      if (!dx && !dy) return

      const height = Math.max(1, canvas.clientHeight)
      const distance = camera.position.distanceTo(controller.target)
      const worldPerPixel = (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / height
      panVectors.forward.subVectors(controller.target, camera.position).normalize()
      panVectors.right.crossVectors(panVectors.forward, camera.up).normalize()
      panVectors.up.crossVectors(panVectors.right, panVectors.forward).normalize()
      panVectors.delta
        .copy(panVectors.right)
        .multiplyScalar(-dx * worldPerPixel)
        .addScaledVector(panVectors.up, dy * worldPerPixel)

      camera.position.add(panVectors.delta)
      controller.target.add(panVectors.delta)
      controller.update()
    }

    const onPointerUp = (event: PointerEvent) => {
      if (panPointerId === event.pointerId) stopPan()
    }

    canvas.addEventListener('pointerdown', onPointerDown, { capture: true })
    canvas.addEventListener('mousedown', onMouseDown, { capture: true })
    canvas.addEventListener('auxclick', onAuxClick)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerUp)

    return () => {
      stopPan()
      canvas.removeEventListener('pointerdown', onPointerDown, { capture: true })
      canvas.removeEventListener('mousedown', onMouseDown, { capture: true })
      canvas.removeEventListener('auxclick', onAuxClick)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      controls.current?.dispose()
      controls.current = null
      initialized.current = false
    }
  }, [camera, canvas])

  useLayoutEffect(() => controls.current?.handleResize(), [size])

  useLayoutEffect(() => {
    let controller = controls.current
    if (!controller) return
    if (initialized.current) {
      // A new preset starts without drag inertia from the previous view.
      const target = controller.target.clone()
      controller.dispose()
      controller = makeTrackball(camera, canvas)
      controller.target.copy(target)
      camera.lookAt(target)
      controls.current = controller
    }
    const rotation = scratch.rotation.identity()
    if (ocular && specimenGroupRef.current) rotation.copy(specimenGroupRef.current.quaternion)
    previousRotation.current.copy(rotation)
    if (!initialized.current || reducedMotion) {
      const orientation = scratch.orientation.copy(destination.orientation).premultiply(rotation)
      controller.target.copy(destination.target).applyQuaternion(rotation)
      camera.position.copy(cameraBack).applyQuaternion(orientation).multiplyScalar(destination.distance).add(controller.target)
      camera.up.copy(cameraUp).applyQuaternion(orientation)
      camera.fov = destination.fov
      camera.updateProjectionMatrix()
      camera.lookAt(controller.target)
      from.current = null
      controller.enabled = true
      initialized.current = true
      return
    }
    const inverse = scratch.deltaRotation.copy(rotation).invert()
    from.current = cameraFrame(camera.position.clone().applyQuaternion(inverse),
      controller.target.clone().applyQuaternion(inverse), camera.up.clone().applyQuaternion(inverse), camera.fov)
    focusGoal.current = null
    elapsed.current = 0
    controller.enabled = false
  }, [camera, canvas, cameraRevision, destination, ocular, reducedMotion, scratch, specimenGroupRef])

  useLayoutEffect(() => {
    const controller = controls.current
    if (!cameraFocusTarget) {
      lastFocusNonce.current = 0
      return
    }
    if (!controller || cameraFocusTarget.nonce === lastFocusNonce.current) return
    lastFocusNonce.current = cameraFocusTarget.nonce
    const targetLocal = world(cameraFocusTarget.ras)
    const dir = targetLocal.clone().sub(new THREE.Vector3(0, 0, -0.18))
    if (dir.lengthSq() < 1e-4) dir.set(0.3, 0.25, 1)
    dir.normalize()
    const standOff = (cameraFocusTarget.distanceMm ?? 195) * 0.01
    const posLocal = targetLocal.clone().addScaledVector(dir, standOff)
    const upLocal = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)
    const goal = cameraFrame(posLocal, targetLocal, upLocal, 37)
    const rotation = scratch.rotation.identity()
    if (specimenGroupRef.current) rotation.copy(specimenGroupRef.current.quaternion)

    if (reducedMotion) {
      const orientation = scratch.orientation.copy(goal.orientation).premultiply(rotation)
      controller.target.copy(goal.target).applyQuaternion(rotation)
      camera.position.copy(cameraBack).applyQuaternion(orientation).multiplyScalar(goal.distance).add(controller.target)
      camera.up.copy(cameraUp).applyQuaternion(orientation)
      camera.fov = goal.fov
      camera.updateProjectionMatrix()
      camera.lookAt(controller.target)
      focusGoal.current = null
      from.current = null
      controller.enabled = true
      return
    }
    const inverse = scratch.deltaRotation.copy(rotation).invert()
    from.current = cameraFrame(camera.position.clone().applyQuaternion(inverse),
      controller.target.clone().applyQuaternion(inverse), camera.up.clone().applyQuaternion(inverse), camera.fov)
    focusGoal.current = goal
    elapsed.current = 0
    controller.enabled = false
  }, [cameraFocusTarget, camera, reducedMotion, scratch, specimenGroupRef])

  useFrame((_, delta) => {
    const controller = controls.current
    if (!controller) return
    const rotation = scratch.rotation.identity()
    if ((ocular || focusGoal.current) && specimenGroupRef.current) rotation.copy(specimenGroupRef.current.quaternion)
    const start = from.current
    const targetGoal = focusGoal.current ?? destination
    if (start) {
      elapsed.current += delta
      const fraction = Math.min(1, elapsed.current / 0.75)
      const t = easeInOutCubic(fraction)
      const orientation = scratch.orientation.slerpQuaternions(start.orientation, targetGoal.orientation, t).premultiply(rotation)
      const distance = THREE.MathUtils.lerp(start.distance, targetGoal.distance, t)
      controller.target.lerpVectors(start.target, targetGoal.target, t).applyQuaternion(rotation)
      camera.position.copy(cameraBack).applyQuaternion(orientation).multiplyScalar(distance).add(controller.target)
      camera.up.copy(cameraUp).applyQuaternion(orientation)
      camera.fov = THREE.MathUtils.lerp(start.fov, targetGoal.fov, t)
      camera.updateProjectionMatrix()
      camera.lookAt(controller.target)
      if (fraction === 1) {
        from.current = null
        focusGoal.current = null
        controller.enabled = true
      }
    } else if (ocular && !rotation.equals(previousRotation.current)) {
      // Follow the displayed specimen while preserving the surgeon's manual orbit and pan.
      const change = scratch.deltaRotation.copy(previousRotation.current).invert().premultiply(rotation)
      camera.position.applyQuaternion(change)
      camera.up.applyQuaternion(change)
      controller.target.applyQuaternion(change)
    }
    previousRotation.current.copy(rotation)
    if (!from.current) {
      if (appliedRoll.current !== rollNonce) {
        const forward = scratch.forward.subVectors(controller.target, camera.position).normalize()
        camera.up.applyAxisAngle(forward, THREE.MathUtils.degToRad(rollDeltaRef.current))
        rollDeltaRef.current = 0
        appliedRoll.current = rollNonce
      }
      controller.update()
    }
    if (ocular && spot.current) {
      spot.current.position.copy(camera.position)
      spotTarget.position.copy(destination.target).applyQuaternion(rotation)
      spotTarget.updateMatrixWorld()
    }
  }, -1)

  return (
    <>
      <hemisphereLight args={['#F4F1EA', '#2A2420']} intensity={(ocular ? 0.15 : 0.42) * lightScale} />
      <directionalLight position={[2.5, 3, 2.5]} color="#FFF4E6" intensity={(ocular ? 0.2 : 1.65) * lightScale} />
      <directionalLight position={[-3, 1, 1]} color="#DCE6F2" intensity={(ocular ? 0.2 : 0.48) * lightScale} />
      <directionalLight position={[0, 2, -3]} color="#FFFFFF" intensity={(ocular ? 0.12 : 0.95) * lightScale} />
      <primitive object={spotTarget} />
      <spotLight ref={spot} target={spotTarget} angle={0.32} penumbra={0.6}
        intensity={ocular ? 6 : 0} color="#FFF1DC" decay={1.5} />
    </>
  )
}

function OperatingTable() {
  return (
    <>
      <gridHelper position={[0, -1.35, 0]} args={[3.6, 12, '#2A2E33', '#2A2E33']}
        material-transparent material-opacity={0.65} material-depthWrite={false} />
      <mesh position={[0, -1.35, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.76, 1.78, 96]} />
        <meshBasicMaterial color="#2A2E33" side={THREE.DoubleSide} transparent opacity={0.65} depthWrite={false} />
      </mesh>
      <group position={[-1.68, -0.8, 0]}>
        <mesh position={[0, -0.14, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 0.28, 8]} />
          <meshBasicMaterial color="#71767D" />
        </mesh>
        <mesh position={[0, -0.32, 0]} rotation={[0, 0, Math.PI]}>
          <coneGeometry args={[0.028, 0.09, 12]} />
          <meshBasicMaterial color="#71767D" />
        </mesh>
        <ProjectedLabel position={[0, 0, 0]} zIndex={6}>
          <span className="gravity-label">↓ 重力</span>
        </ProjectedLabel>
      </group>
    </>
  )
}

export function NeuroScene({ approach, compareApproach, lesion, entry, step, reflected, reducedMotion, cameraRevision, rollNonce, rollDeltaRef, captureRef, labelRegistry, cameraDepthBridge }: {
  approach: SurgicalApproach
  compareApproach: SurgicalApproach | null
  lesion: CustomLesion
  entry: RasPoint3D | null
  step?: CorridorStep
  reflected: boolean
  reducedMotion: boolean
  cameraRevision: number
  rollNonce: number
  rollDeltaRef: RefObject<number>
  captureRef?: RefObject<(() => string | null) | null>
  labelRegistry: LabelRegistry
  cameraDepthBridge: CameraDepthBridge
}) {
  const {
    cameraPreset, depthRatio, showLandmarks, showSulcalKeypoints, showIncision, craniotomyOpen, showGuideLines,
    positioningMode, poseAdjust, showCorridor, showReachEnvelope, layerVisibility, layerOpacity, performanceMode,
    focusedTarget, multiSelectedTargets, isolationLevel, clipPlaneMode,
  } = useAppStore()
  const soloHidingClutter = isolationLevel >= 0.99 && (focusedTarget !== null || multiSelectedTargets.length > 0)
  const skinDrawn = layerVisibility.skin && layerOpacity.skin > 0.015
  const skullDrawn = layerVisibility.skull && layerOpacity.skull > 0.015
  const selectedIncisionVariantId = useAppStore(selectIncisionVariantId)
  const preset = entry ? cameraPreset : cameraPreset === 'surgeon-eye' ? 'overview' : cameraPreset
  const ocular = preset === 'surgeon-eye'
  const surgical = !!entry && positioningMode === 'surgical'
  const geometry = useMemo(() => getSurgicalGeometry(approach, reflected, selectedIncisionVariantId),
    [approach, reflected, selectedIncisionVariantId])
  const corridorWaypointsRas = useMemo(() => entry
    ? getCorridorWaypointsRas(approach, entry, lesion.centerRas, reflected) : undefined,
  [approach, entry, lesion.centerRas, reflected])
  const specimenGroupRef = useRef<THREE.Group>(null)
  const poseStart = useRef(new THREE.Quaternion())
  const poseElapsed = useRef(0.65)
  const worldToSpecimen = useMemo(() => new THREE.Matrix4(), [])
  const sharedClipPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, -1, 0), 100), [])
  const inversePose = useMemo(() => new THREE.Quaternion(), [])
  const specimenPose = useMemo(() => new THREE.Quaternion(...computeSpecimenQuaternion(
    surgical ? 'surgical' : 'anatomical', approach.surgicalPose, poseAdjust, reflected,
  )), [surgical, approach.surgicalPose, poseAdjust, reflected])

  useLayoutEffect(() => {
    const specimen = specimenGroupRef.current
    if (!specimen) return
    if (reducedMotion || specimen.quaternion.equals(specimenPose)) {
      specimen.quaternion.copy(specimenPose)
      worldToSpecimen.makeRotationFromQuaternion(inversePose.copy(specimenPose).invert())
      poseElapsed.current = 0.65
    } else {
      poseStart.current.copy(specimen.quaternion)
      poseElapsed.current = 0
    }
  }, [specimenPose, reducedMotion, inversePose, worldToSpecimen])

  useFrame((_, delta) => {
    const specimen = specimenGroupRef.current
    if (!specimen || poseElapsed.current >= 0.65) return
    poseElapsed.current = Math.min(0.65, poseElapsed.current + delta)
    specimen.quaternion.slerpQuaternions(poseStart.current, specimenPose, easeInOutCubic(poseElapsed.current / 0.65))
    worldToSpecimen.makeRotationFromQuaternion(inversePose.copy(specimen.quaternion).invert())
  }, -2)

  return (
    <LabelRegistryContext.Provider value={labelRegistry}>
      <color attach="background" args={['#0E0F11']} />
      <ViewportLabelProjector registry={labelRegistry} />
      <CameraRig preset={preset} entry={entry ?? approach.defaultEntryRas} lesion={lesion}
        upRas={reflectRas(approach.defaultCameraUpRas, reflected)} reflected={reflected}
        ratio={depthRatio} {...{ cameraRevision, reducedMotion, performanceMode, specimenGroupRef, rollNonce, rollDeltaRef, captureRef }} />
      {!performanceMode && (
        <Environment resolution={64} frames={1} environmentIntensity={ocular ? 0.14 : 0.32}>
          <Lightformer form="rect" intensity={2} color="#FFF4E6" position={[0, 4, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[5, 3, 1]} />
          <Lightformer form="rect" intensity={0.6} color="#DCE6F2" position={[-4, 0, 2]} rotation={[0, -Math.PI / 2, 0]} scale={[3, 5, 1]} />
          <Lightformer form="ring" intensity={0.9} color="#FFFFFF" position={[1, 1, -4]} rotation={[0, Math.PI, 0]} scale={3} />
        </Environment>
      )}
      {surgical && <OperatingTable />}
      <group ref={specimenGroupRef}>
        <AtlasMeshes step={step} reflected={reflected} surgeon={ocular} reducedMotion={reducedMotion} performanceMode={performanceMode} worldToSpecimen={worldToSpecimen}
          sharedClipPlane={sharedClipPlane}
          opening={entry && craniotomyOpen && skullDrawn ? geometry.opening : null}
          drillingOpening={entry && craniotomyOpen && skullDrawn ? geometry.drillingOpening : null} />
        {!soloHidingClutter && <LesionMesh lesion={lesion} reflected={reflected} />}
        <MultiSelectSpatialOverlay specimenGroupRef={specimenGroupRef} cameraDepthBridge={cameraDepthBridge} />
        {(entry || clipPlaneMode !== 'corridor') && <ClippingPlaneGuide
          specimenGroupRef={specimenGroupRef}
          sharedClipPlane={sharedClipPlane}
          entryRas={entry ?? reflectRas(approach.defaultEntryRas, reflected)}
          targetRas={lesion.centerRas}
          {...{ corridorWaypointsRas }}
        />}
        {!soloHidingClutter && entry && (showReachEnvelope || compareApproach) && <ReachEnvelopeOverlay {...{ approach, compareApproach, reflected }} />}
        {!soloHidingClutter && entry && (
          <SurgicalOverlay {...{ approach, geometry, lesion, entry, reflected, depthRatio, showCorridor }}
            showIncision={showIncision && (skinDrawn || skullDrawn)}
            showBoneOverlay={skullDrawn}
            showGuideLines={showGuideLines}
            surgeon={ocular} open={craniotomyOpen} showLandmarks={showLandmarks} showSulcalKeypoints={showSulcalKeypoints}
            showHairline={skinDrawn && showIncision && showGuideLines} />
        )}
      </group>
    </LabelRegistryContext.Provider>
  )
}
