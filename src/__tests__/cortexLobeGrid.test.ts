// @vitest-environment node
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { splitCortexIntoLobes } from '../components/viewport/cortexLobeSplitter'
import { CORTEX_LOBE_KEYS, CORTEX_LOBE_GRID_SPEC, getCortexLobeGrid, lookupCortexLobeIndex } from '../data/cortexLobeGrid'
import { rasToThree } from '../utils/coordinates'

describe('cortexLobeGrid and runtime cortical lobe splitting', () => {
  it('decodes the RLE grid to exact voxel dimensions and valid lobe indices', () => {
    const grid = getCortexLobeGrid()
    const [nx, ny, nz] = CORTEX_LOBE_GRID_SPEC.dims
    expect(grid.length).toBe(nx * ny * nz)
    for (let i = 0; i < grid.length; i += 97) {
      expect(grid[i]).toBeGreaterThanOrEqual(0)
      expect(grid[i]).toBeLessThan(CORTEX_LOBE_KEYS.length)
    }
  })

  it('maps representative MNI152 RAS coordinates to all six anatomical lobes', () => {
    expect(CORTEX_LOBE_KEYS[lookupCortexLobeIndex([26, 48, 22])]).toBe('frontal')
    expect(CORTEX_LOBE_KEYS[lookupCortexLobeIndex([36, -40, 48])]).toBe('parietal')
    expect(CORTEX_LOBE_KEYS[lookupCortexLobeIndex([55, -20, -16])]).toBe('temporal')
    expect(CORTEX_LOBE_KEYS[lookupCortexLobeIndex([24, -84, 10])]).toBe('occipital')
    expect(CORTEX_LOBE_KEYS[lookupCortexLobeIndex([38, 4, 2])]).toBe('insular')
    expect(CORTEX_LOBE_KEYS[lookupCortexLobeIndex([8, -18, 28])]).toBe('limbic')
  })

  it('splits a hemisphere mesh into 6 named lobe submeshes while preserving total triangle count', () => {
    const sampleRas: [number, number, number][] = [
      [26, 48, 22], [28, 49, 22], [26, 50, 24],
      [36, -40, 48], [38, -39, 48], [36, -38, 50],
      [55, -20, -16], [56, -19, -16], [55, -18, -14],
      [24, -84, 10], [26, -83, 10], [24, -82, 12],
      [38, 4, 2], [39, 5, 2], [38, 6, 4],
      [8, -18, 28], [9, -17, 28], [8, -16, 30],
    ]
    const positions = new Float32Array(sampleRas.length * 3)
    const normals = new Float32Array(sampleRas.length * 3)
    const indices: number[] = []
    sampleRas.forEach((ras, i) => {
      const [x, y, z] = rasToThree(ras)
      positions[i * 3] = x
      positions[i * 3 + 1] = y
      positions[i * 3 + 2] = z
      normals[i * 3 + 2] = 1
      if (i % 3 === 0) indices.push(i, i + 1, i + 2)
    })

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    geo.setIndex(indices)

    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial())
    mesh.name = 'Right pial cortex'
    const scene = new THREE.Group()
    scene.add(mesh)

    splitCortexIntoLobes('cortex_right', scene)

    const outMeshes: THREE.Mesh[] = []
    let outTris = 0
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        outMeshes.push(node)
        outTris += (node.geometry.getIndex()?.count ?? 0) / 3
      }
    })
    expect(outMeshes.map((m) => m.name).sort()).toEqual([
      'Right Frontal lobe',
      'Right Insular lobe',
      'Right Limbic lobe',
      'Right Occipital lobe',
      'Right Parietal lobe',
      'Right Temporal lobe',
    ])
    expect(outTris).toBe(6)
    outMeshes.forEach((m) => expect(m.geometry.hasAttribute('color')).toBe(true))
  })
})
