import { Canvas, events } from '@react-three/fiber'
import type { ComponentProps, ReactNode } from 'react'
import { ACESFilmicToneMapping } from 'three'
import { useAppStore } from '../../store/useAppStore'
import { isHitClippedOrCutaway } from '../../utils/pickingFilter'
import { isSoftwareOrWeakRenderer } from './gpuProfile'
import { NeuroScene } from './NeuroScene'

const atlasEvents: NonNullable<ComponentProps<typeof Canvas>['events']> = (store) => ({
  ...events(store),
  filter: (hits, { raycaster }) => {
    const visibleHits = hits.filter((hit) => !isHitClippedOrCutaway(hit))
    if (visibleHits.length < hits.length) {
      // Fiber deduplicates the ray hits first. Look for the next visible face of a rejected mesh.
      const visibleObjects = new Set(visibleHits.map(({ object }) => object))
      for (const { object } of hits) {
        if (visibleObjects.has(object)) continue
        visibleObjects.add(object)
        const next = raycaster.intersectObject(object, false).find((hit) => !isHitClippedOrCutaway(hit))
        if (next) visibleHits.push(next)
      }
    }
    return visibleHits.sort((a, b) => (
      a.distance + ((a.object.userData.pickBias as number | undefined) ?? 0)
      - (b.distance + ((b.object.userData.pickBias as number | undefined) ?? 0))
    ))
  },
})
const canvasCamera: ComponentProps<typeof Canvas>['camera'] = { fov: 39, near: 0.025, far: 28, position: [-2.65, 1.88, 3] }

export default function NeuroCanvas({ fallback, ...sceneProps }: ComponentProps<typeof NeuroScene> & { fallback: ReactNode }) {
  const performanceMode = useAppStore((state) => state.performanceMode)
  const setPerformanceMode = useAppStore((state) => state.setPerformanceMode)
  return (
    <Canvas dpr={performanceMode ? 1 : [1, 1.5]} events={atlasEvents} camera={canvasCamera}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true
        if (!useAppStore.getState().performanceModeManual && isSoftwareOrWeakRenderer(gl.getContext())) {
          setPerformanceMode(true, false)
        }
      }}
      fallback={fallback} onPointerMissed={() => useAppStore.getState().setHoveredStructureId(null)}>
      <NeuroScene {...sceneProps} />
    </Canvas>
  )
}
