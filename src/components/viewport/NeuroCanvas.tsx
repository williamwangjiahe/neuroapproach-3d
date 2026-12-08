import { Canvas, events } from '@react-three/fiber'
import type { ComponentProps, ReactNode } from 'react'
import { ACESFilmicToneMapping } from 'three'
import { useAppStore } from '../../store/useAppStore'
import { NeuroScene } from './NeuroScene'

const atlasEvents: NonNullable<ComponentProps<typeof Canvas>['events']> = (store) => ({
  ...events(store),
  filter: (hits) => hits.sort((a, b) => (
    a.distance + (a.object.userData.pickThrough ? 0.68 : 0)
    - (b.distance + (b.object.userData.pickThrough ? 0.68 : 0))
  )),
})

export default function NeuroCanvas({ fallback, ...sceneProps }: ComponentProps<typeof NeuroScene> & { fallback: ReactNode }) {
  return (
    <Canvas dpr={[1, 2]} events={atlasEvents} camera={{ fov: 39, near: 0.025, far: 28, position: [-2.65, 1.88, 3] }}
      gl={{ antialias: true, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      fallback={fallback} onPointerMissed={() => useAppStore.getState().setHoveredStructureId(null)}>
      <NeuroScene {...sceneProps} />
    </Canvas>
  )
}
