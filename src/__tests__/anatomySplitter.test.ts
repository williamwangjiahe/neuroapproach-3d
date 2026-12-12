import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { splitBrainstemMedulla, splitCervicalSpine, splitThalamusRegions } from '../components/viewport/anatomySplitter'
import { rasToThree } from '../utils/coordinates'

function boxAtRas(cx: number, cy: number, cz: number, sizeMm = 4): THREE.BufferGeometry {
  const geom = new THREE.BoxGeometry(sizeMm * 0.01, sizeMm * 0.01, sizeMm * 0.01)
  const [tx, ty, tz] = rasToThree([cx, cy, cz])
  geom.translate(tx, ty, tz)
  return geom
}

describe('runtime anatomy splitters', () => {
  it('splits cervical_spine connected components superior-to-inferior into 7 named structures', () => {
    const zs = [-105, -123, -133, -144, -151, -161, -170]
    const positions: number[] = []
    const normals: number[] = []
    const indices: number[] = []
    let offset = 0
    for (const z of [...zs].reverse()) {
      const box = boxAtRas(0, -30, z)
      const p = box.getAttribute('position')
      const n = box.getAttribute('normal')
      const idx = box.getIndex()!
      for (let i = 0; i < p.count; i++) {
        positions.push(p.getX(i), p.getY(i), p.getZ(i))
        normals.push(n.getX(i), n.getY(i), n.getZ(i))
      }
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + offset)
      offset += p.count
      box.dispose()
    }
    const merged = new THREE.BufferGeometry()
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    merged.setIndex(indices)

    const scene = new THREE.Group()
    scene.add(new THREE.Mesh(merged))
    splitCervicalSpine(scene)

    const names: string[] = []
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) names.push(node.name)
    })
    expect(names).toEqual([
      'C1 atlas',
      'C2 axis',
      'C2-C3 intervertebral disc',
      'C3 vertebra',
      'C3-C4 intervertebral disc',
      'C4 vertebra',
      'C4-C5 intervertebral disc',
    ])
  })

  it('splits brainstem Medulla at foramen magnum z = -70 mm into Medulla and Upper cervical spinal cord', () => {
    const scene = new THREE.Group()
    const pons = new THREE.Mesh(boxAtRas(0, -24, -28))
    pons.name = 'Pons'
    const cranialMedulla = boxAtRas(0, -34, -52)
    const cervicalCord = boxAtRas(0, -38, -86)
    const p1 = cranialMedulla.getAttribute('position')
    const p2 = cervicalCord.getAttribute('position')
    const i1 = cranialMedulla.getIndex()!
    const i2 = cervicalCord.getIndex()!
    const pos = new Float32Array((p1.count + p2.count) * 3)
    pos.set(p1.array as Float32Array, 0)
    pos.set(p2.array as Float32Array, p1.count * 3)
    const idx = [...Array.from(i1.array), ...Array.from(i2.array).map((v) => v + p1.count)]
    const medGeo = new THREE.BufferGeometry()
    medGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    medGeo.setIndex(idx)
    const medulla = new THREE.Mesh(medGeo)
    medulla.name = 'Medulla'
    scene.add(pons, medulla)

    splitBrainstemMedulla(scene)

    const names: string[] = []
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) names.push(node.name)
    })
    expect(names).toEqual(['Pons', 'Medulla', 'Upper cervical spinal cord'])
  })

  it('splits unilateral thalamus into Pulvinar, Dorsomedial/central, and Anterior regions', () => {
    const scene = new THREE.Group()
    const geom = new THREE.BoxGeometry(0.14, 0.14, 0.36, 4, 4, 12)
    const [tx, ty, tz] = rasToThree([12, -18, 6])
    geom.translate(tx, ty, tz)
    scene.add(new THREE.Mesh(geom))

    splitThalamusRegions('thalamus_right', scene)

    const names = new Set<string>()
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) names.add(node.name)
    })
    expect(names).toEqual(new Set(['Pulvinar', 'Dorsomedial and central thalamus', 'Anterior thalamus']))
  })
})
