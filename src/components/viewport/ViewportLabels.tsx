import { useFrame, useThree } from '@react-three/fiber'
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import * as THREE from 'three'

interface LabelEntry {
  id: string
  getObject: () => THREE.Object3D | null
  render: () => ReactNode
  pointerEvents: boolean
  zIndex: number
  domEl: HTMLDivElement | null
}

export class LabelRegistry {
  private entries = new Map<string, LabelEntry>()
  private listeners = new Set<() => void>()
  private vec = new THREE.Vector3()
  private camPos = new THREE.Vector3()
  private camDir = new THREE.Vector3()
  private snapshot: LabelEntry[] = []

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit() {
    this.snapshot = [...this.entries.values()]
    for (const listener of this.listeners) listener()
  }

  upsert(entry: Omit<LabelEntry, 'domEl'>) {
    const prev = this.entries.get(entry.id)
    this.entries.set(entry.id, { ...entry, domEl: prev?.domEl ?? null })
    this.emit()
  }

  remove(id: string) {
    if (this.entries.delete(id)) this.emit()
  }

  bindDom(id: string, domEl: HTMLDivElement | null) {
    const entry = this.entries.get(id)
    if (entry) entry.domEl = domEl
  }

  getEntries() {
    return this.snapshot
  }

  projectAll(camera: THREE.Camera, width: number, height: number) {
    if (!width || !height || this.entries.size === 0) return
    camera.updateMatrixWorld()
    this.camPos.setFromMatrixPosition(camera.matrixWorld)
    camera.getWorldDirection(this.camDir)

    const halfW = width / 2
    const halfH = height / 2
    for (const entry of this.entries.values()) {
      const obj = entry.getObject()
      const el = entry.domEl
      if (!obj || !el) continue
      obj.updateWorldMatrix(true, false)
      this.vec.setFromMatrixPosition(obj.matrixWorld)
      const deltaX = this.vec.x - this.camPos.x
      const deltaY = this.vec.y - this.camPos.y
      const deltaZ = this.vec.z - this.camPos.z
      const dot = deltaX * this.camDir.x + deltaY * this.camDir.y + deltaZ * this.camDir.z
      if (dot <= 0.02) {
        el.style.display = 'none'
        continue
      }
      this.vec.project(camera)
      if (this.vec.z < -1 || this.vec.z > 1) {
        el.style.display = 'none'
        continue
      }
      const x = this.vec.x * halfW + halfW
      const y = -this.vec.y * halfH + halfH
      el.style.display = 'block'
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
    }
  }
}

export const LabelRegistryContext = createContext<LabelRegistry | null>(null)

export function ViewportLabelProjector({ registry }: { registry: LabelRegistry }) {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  useFrame(() => {
    registry.projectAll(camera, size.width, size.height)
  }, 0)
  return null
}

export function ProjectedLabel({
  position,
  pointerEvents = false,
  zIndex = 8,
  children,
}: {
  position: THREE.Vector3 | [number, number, number]
  pointerEvents?: boolean
  zIndex?: number
  children: ReactNode
}) {
  const registry = useContext(LabelRegistryContext)
  const id = useId()
  const groupRef = useRef<THREE.Group>(null)
  const childrenRef = useRef(children)
  childrenRef.current = children

  const posArray = useMemo<[number, number, number]>(
    () => (Array.isArray(position) ? position : [position.x, position.y, position.z]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [Array.isArray(position) ? position[0] : position.x, Array.isArray(position) ? position[1] : position.y, Array.isArray(position) ? position[2] : position.z],
  )

  useEffect(() => {
    if (!registry) return
    registry.upsert({
      id,
      getObject: () => groupRef.current,
      render: () => childrenRef.current,
      pointerEvents,
      zIndex,
    })
  }, [registry, id, pointerEvents, zIndex, children])

  useEffect(() => () => {
    registry?.remove(id)
  }, [registry, id])

  return <group ref={groupRef} position={posArray} />
}

export function ViewportLabelLayer({ registry }: { registry: LabelRegistry }) {
  const [, setVersion] = useState(0)

  useEffect(() => registry.subscribe(() => setVersion((v) => v + 1)), [registry])

  const entries = registry.getEntries()
  return (
    <div className="viewport-labels" aria-hidden="false">
      {entries.map((entry) => (
        <div
          key={entry.id}
          ref={(el) => registry.bindDom(entry.id, el)}
          className="projected-label"
          style={{ zIndex: entry.zIndex, pointerEvents: entry.pointerEvents ? 'auto' : 'none' }}
        >
          {entry.render()}
        </div>
      ))}
    </div>
  )
}
