import { renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import manifest from '../../public/assets/atlas/manifest.json'
import { atlasAssetUrl, orderAtlasEntries, useAtlasLoadState } from '../components/viewport/atlasLoader'

it('starts atlas requests in priority order and leaves new structures after the named tiers', () => {
  const fallback = { id: 'new_structure', file: 'new_structure.glb' }
  const ids = orderAtlasEntries([fallback, ...manifest.structures.slice().reverse()]).map(({ id }) => id)
  expect(ids).toEqual([
    'skin_head_neck', 'skull_vault', 'skull_base', 'cortex_right', 'cortex_left',
    'dura_falx_tentorium', 'veins_dural_sinuses', 'arteries_willis_anterior', 'arteries_mca_right', 'arteries_mca_left',
    'arteries_posterior', 'veins_deep_galen', 'cn1_olfactory', 'cn2_optic', 'cn3_4_6_ocular', 'cn5_trigeminal', 'cn7_8_cpa', 'cn9_12_lower',
    'pituitary_sella', 'pineal',
    'cerebellum', 'brainstem', 'ventricles', 'cervical_spine', 'basal_ganglia_right', 'basal_ganglia_left',
    'thalamus_right', 'thalamus_left', 'hippocampus_right', 'hippocampus_left', 'corpus_callosum', fallback.id,
  ])
})

it('returns a stable empty snapshot while loading is disabled', () => {
  const { result, rerender, unmount } = renderHook(() => useAtlasLoadState(false))
  const initial = result.current
  expect(initial).toMatchObject({ loaded: 0, total: manifest.structures.length, failed: 0 })
  expect(initial.models.size).toBe(0)
  initial.retryFailed()
  rerender()
  expect(result.current).toBe(initial)
  unmount()
})

it('appends per-structure content or geometry versions to manifest GLB URLs', () => {
  const posterior = manifest.structures.find(({ id }) => id === 'arteries_posterior')!
  expect(atlasAssetUrl(posterior, '/')).toBe(`/assets/atlas/${posterior.file}?v=${posterior.sha256}`)
  expect(atlasAssetUrl({ id: 'fallback', file: 'fallback.glb', vertices: 10, faces: 12, centroidRas: [1, -2.04, 3.06] }, '/')).toBe(
    '/assets/atlas/fallback.glb?v=10-12-10_-20_31',
  )
  expect(atlasAssetUrl({ id: 'custom', file: 'custom.glb' }, './')).toBe('./assets/atlas/custom.glb')
})
