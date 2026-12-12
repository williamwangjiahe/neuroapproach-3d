// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppStore } from '../store/useAppStore'

afterEach(() => {
  vi.unstubAllGlobals()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

describe('application store', () => {
  it('locks self-test to the question side and opens corridor clipping only after submission', () => {
    const store = useAppStore.getState()
    store.setMirrorSide(true)
    store.setClipPlaneMode('corridor')
    store.setMode('selftest')
    expect(useAppStore.getState()).toMatchObject({ mirrorSide: false, clipPlaneMode: 'off' })

    store.setMirrorSide(true)
    store.setClipPlaneMode('axial')
    store.setClipPlaneMode('corridor')
    expect(useAppStore.getState()).toMatchObject({ mirrorSide: false, clipPlaneMode: 'axial' })

    store.pickSelfTestApproach('pterional')
    store.submitSelfTest(true)
    store.setClipPlaneMode('corridor')
    expect(useAppStore.getState().clipPlaneMode).toBe('corridor')
    store.selectScenario('sellar-tuberculum')
    expect(useAppStore.getState()).toMatchObject({ clipPlaneMode: 'off', selfTest: { submitted: false } })
  })

  it('unhides focused targets and migrates bilateral focus across mirror changes', () => {
    const store = useAppStore.getState()
    const right = { kind: 'part', structureId: 'cortex_right', partId: 'cortex_right::right-temporal-lobe' } as const
    const left = { kind: 'part', structureId: 'cortex_left', partId: 'cortex_left::left-temporal-lobe' } as const
    const rightCortex = { kind: 'structure', structureId: 'cortex_right' } as const
    const unrelated = { kind: 'structure', structureId: 'brainstem' } as const

    store.hideTarget(rightCortex)
    store.hideTarget(left)
    store.hideTarget(unrelated)
    store.setFocusedTarget(right)
    store.setIsolationLevel(1)
    expect(useAppStore.getState()).toMatchObject({ focusedTarget: right, hiddenTargets: [left, unrelated] })
    store.setMirrorSide(true)
    expect(useAppStore.getState()).toMatchObject({
      focusedTarget: left, focusedStructureId: left.structureId, hiddenTargets: [unrelated], isolationLevel: 1,
    })
    store.setMirrorSide(true)
    expect(useAppStore.getState().focusedTarget).toEqual(left)

    const leftThalamus = { kind: 'structure', structureId: 'thalamus_left' } as const
    const rightThalamus = { kind: 'structure', structureId: 'thalamus_right' } as const
    store.hideTarget(rightThalamus)
    store.setFocusedTarget(leftThalamus)
    store.setMirrorSide(false)
    expect(useAppStore.getState()).toMatchObject({
      focusedTarget: rightThalamus, focusedStructureId: rightThalamus.structureId, hiddenTargets: [unrelated],
    })
  })

  it('tracks selections and depth without browser storage', () => {
    expect(useAppStore.getState()).toMatchObject({
      mode: 'study', showBilingual: true, selectedScenarioId: 'acoma-aneurysm',
      selectedApproachId: 'pterional', depthStepIndex: 0,
      craniotomyOpen: false, showIncision: false, showLandmarks: false, showCorridor: false,
      showGuideLines: false,
      selectedIncisionVariantId: 'pterional-standard', showReachEnvelope: false, compareApproachId: null,
    })
    useAppStore.getState().setShowGuideLines(true)
    expect(useAppStore.getState().showGuideLines).toBe(true)
    useAppStore.getState().setDepthStepIndex(2)
    expect(useAppStore.getState().depthRatio).toBe(0.7)
    useAppStore.getState().setDepthRatio(3)
    expect(useAppStore.getState()).toMatchObject({ depthStepIndex: 3, depthRatio: 1 })
    useAppStore.getState().selectScenario('sellar-tuberculum')
    expect(useAppStore.getState()).toMatchObject({ selectedApproachId: 'endoscopic-endonasal', depthStepIndex: 0 })
    useAppStore.getState().setVerified('pterional', true)
    expect(useAppStore.getState().verifiedIds).toEqual(['pterional'])
  })

  it('keeps variant selection scoped to the active approach and tracks reach comparison', () => {
    const store = useAppStore.getState()
    store.setSelectedIncisionVariantId('pterional-mini')
    store.setSelectedIncisionVariantId('trauma-extended-rqm')
    expect(useAppStore.getState().selectedIncisionVariantId).toBe('pterional-mini')
    store.selectApproach('pterional')
    expect(useAppStore.getState().selectedIncisionVariantId).toBe('pterional-mini')
    store.selectApproach('trauma-hemispheric-flap')
    expect(useAppStore.getState().selectedIncisionVariantId).toBe('trauma-rqm')
    store.setSelectedIncisionVariantId('trauma-extended-rqm')
    expect(useAppStore.getState().selectedIncisionVariantId).toBe('trauma-extended-rqm')

    store.selectScenario('trigeminal-schwannoma')
    store.setShowReachEnvelope(true)
    store.setCompareApproachId('subtemporal')
    store.setCompareApproachId('invalid')
    expect(useAppStore.getState()).toMatchObject({
      selectedApproachId: 'modified-subtemporal', selectedIncisionVariantId: 'mod-subtemporal-ext-qmark',
      showReachEnvelope: true, compareApproachId: 'subtemporal',
    })
    store.setCompareApproachId(null)
    store.setShowReachEnvelope(false)
    expect(useAppStore.getState()).toMatchObject({ showReachEnvelope: false, compareApproachId: null })
  })

  it('merges pose adjustments, resets them on selection, and toggles positioning and corridor independently', () => {
    const store = useAppStore.getState()
    const zero = { turnDeg: 0, extensionDeg: 0, tiltDeg: 0 }
    expect(store).toMatchObject({
      positioningMode: 'anatomical', poseAdjust: zero, showCorridor: false,
      layerVisibility: { skin: true, cervical_spine: true }, layerOpacity: { skin: 0.30, cervical_spine: 0.90 },
    })
    store.setPoseAdjust({ turnDeg: 25, extensionDeg: -10 })
    store.setPoseAdjust({ tiltDeg: 5 })
    store.setShowCorridor(true)
    expect(useAppStore.getState()).toMatchObject({
      positioningMode: 'surgical', poseAdjust: { turnDeg: 25, extensionDeg: -10, tiltDeg: 5 }, showCorridor: true,
    })
    store.selectApproach('orbitozygomatic')
    expect(useAppStore.getState()).toMatchObject({ positioningMode: 'surgical', poseAdjust: zero, showCorridor: true })
    store.setPoseAdjust({ tiltDeg: 5 })
    store.selectScenario('sellar-tuberculum')
    expect(useAppStore.getState().poseAdjust).toEqual(zero)
    store.setPoseAdjust({ turnDeg: 7 })
    store.setPositioningMode('anatomical')
    expect(useAppStore.getState().poseAdjust.turnDeg).toBe(7)
    store.resetPoseAdjust()
    expect(useAppStore.getState()).toMatchObject({ positioningMode: 'anatomical', poseAdjust: zero })
  })

  it('tracks neurovascular subpart focus/hover targets and clears selectedLandmarkId when hiding landmarks', () => {
    const store = useAppStore.getState()
    const opticLeft = { kind: 'part', structureId: 'cn2_optic', partId: 'cn2_optic::left-cn-ii-optic-nerve' } as const
    const opticGroup = { kind: 'structure', structureId: 'cn2_optic' } as const

    store.setHoveredTarget(opticLeft)
    expect(useAppStore.getState()).toMatchObject({ hoveredTarget: opticLeft, hoveredStructureId: 'cn2_optic' })

    store.setFocusedTarget(opticLeft)
    expect(useAppStore.getState()).toMatchObject({ focusedTarget: opticLeft, focusedStructureId: 'cn2_optic' })

    store.setFocusedTarget(opticGroup)
    expect(useAppStore.getState()).toMatchObject({ focusedTarget: opticGroup, focusedStructureId: 'cn2_optic' })

    store.setFocusedTarget(null)
    store.setHoveredTarget(null)
    expect(useAppStore.getState()).toMatchObject({
      focusedTarget: null, focusedStructureId: null, hoveredTarget: null, hoveredStructureId: null,
    })

    store.setShowLandmarks(true)
    store.setSelectedLandmarkId('pterion')
    expect(useAppStore.getState()).toMatchObject({ showLandmarks: true, selectedLandmarkId: 'pterion' })
    store.setShowLandmarks(false)
    expect(useAppStore.getState()).toMatchObject({ showLandmarks: false, selectedLandmarkId: null })
  })

  it('persists only validated verification IDs and handles corrupted or blocked storage', async () => {
    const key = 'neuroapproach-verification'
    const storage = new Map<string, string>()
    vi.stubGlobal('window', { localStorage: {
      getItem: (name: string) => storage.get(name) ?? null,
      setItem: (name: string, raw: string) => storage.set(name, raw),
    } })
    storage.set(key, JSON.stringify({ state: { verifiedIds: ['pterional', 7, 'pterional', 'invalid'] }, version: 0 }))
    await useAppStore.persist.rehydrate()
    expect(useAppStore.getState().verifiedIds).toEqual(['pterional'])
    useAppStore.getState().setVerified('acoma-aneurysm', true)
    useAppStore.getState().setMode('free')
    expect(JSON.parse(storage.get(key)!)).toEqual({
      state: { verifiedIds: ['pterional', 'acoma-aneurysm'] }, version: 0,
    })

    storage.set(key, '{ invalid json')
    await expect(useAppStore.persist.rehydrate()).resolves.toBeUndefined()
    vi.stubGlobal('window', { get localStorage() { throw new Error('storage blocked') } })
    useAppStore.getState().setVerified('pterional', false)
    expect(useAppStore.getState().verifiedIds).toEqual(['acoma-aneurysm'])
  })

  it('counts a self-test submission once and clears picks for the next question', () => {
    const store = useAppStore.getState()
    store.pickSelfTestApproach('pterional')
    store.toggleSelfTestRisk('cn2_optic')
    store.submitSelfTest(true)
    store.submitSelfTest(false)
    expect(useAppStore.getState().selfTest).toEqual({
      pickedApproachId: 'pterional', pickedRiskIds: ['cn2_optic'], submitted: true, completedCount: 1, correctCount: 1,
    })
    store.resetSelfTestQuestion()
    expect(useAppStore.getState().selfTest).toEqual({
      pickedApproachId: null, pickedRiskIds: [], submitted: false, completedCount: 1, correctCount: 1,
    })
  })

  it('manages interactionMode, click-to-hide stripping, and multi-select comparison state', () => {
    const store = useAppStore.getState()
    const optic = { kind: 'structure', structureId: 'cn2_optic' } as const
    const opticLeft = { kind: 'part', structureId: 'cn2_optic', partId: 'cn2_optic::left-cn-ii-optic-nerve' } as const
    const icaC6Right = { kind: 'part', structureId: 'arteries_willis_anterior', partId: 'arteries_willis_anterior::right-ica-c6-ophthalmic' } as const
    const achaRight = { kind: 'part', structureId: 'arteries_willis_anterior', partId: 'arteries_willis_anterior::right-anterior-choroidal-artery' } as const

    expect(store.interactionMode).toBe('focus')
    store.setInteractionMode('hide')
    expect(useAppStore.getState().interactionMode).toBe('hide')

    store.setFocusedTarget(opticLeft)
    store.setHoveredTarget(opticLeft)
    store.hideTarget(opticLeft)
    expect(useAppStore.getState()).toMatchObject({
      hiddenTargets: [opticLeft],
      focusedTarget: null,
      hoveredTarget: null,
    })

    // Hiding parent collapses child parts and ignores invalid targets
    store.hideTarget(optic)
    store.hideTarget({ kind: 'structure', structureId: 'nonexistent_structure' })
    expect(useAppStore.getState().hiddenTargets).toEqual([optic])

    store.unhideTarget(optic)
    expect(useAppStore.getState().hiddenTargets).toEqual([])

    store.setInteractionMode('multi')
    store.toggleMultiSelectTarget(icaC6Right)
    store.toggleMultiSelectTarget(achaRight)
    expect(useAppStore.getState().multiSelectedTargets).toEqual([icaC6Right, achaRight])
    expect(useAppStore.getState().isolationLevel).toBeGreaterThan(0)

    store.setMultiSelectAnchor(achaRight)
    expect(useAppStore.getState().multiSelectedTargets).toEqual([achaRight, icaC6Right])

    expect(useAppStore.getState().depthCueEnabled).toBe(true)
    store.setDepthCueEnabled(false)
    expect(useAppStore.getState().depthCueEnabled).toBe(false)

    expect(useAppStore.getState().showMultiSelectRulers).toBe(true)
    store.setShowMultiSelectRulers(false)
    expect(useAppStore.getState().showMultiSelectRulers).toBe(false)

    expect(useAppStore.getState()).toMatchObject({
      dualPassShells: true,
      clipPlaneMode: 'off',
      clipPlanePosition: 0.5,
      clipPlaneFlipped: false,
      clipKeepNeurovascular: true,
    })
    store.setClipPlaneMode('corridor')
    store.setClipPlanePosition(0.25)
    store.setClipPlaneFlipped(true)
    store.setClipKeepNeurovascular(false)
    store.setDualPassShells(false)
    expect(useAppStore.getState()).toMatchObject({
      dualPassShells: false,
      clipPlaneMode: 'corridor',
      clipPlanePosition: 0.25,
      clipPlaneFlipped: true,
      clipKeepNeurovascular: false,
    })
    store.resetClipPlane()
    expect(useAppStore.getState()).toMatchObject({
      clipPlaneMode: 'off',
      clipPlanePosition: 0.5,
      clipPlaneFlipped: false,
    })

    store.removeMultiSelectTarget(icaC6Right)
    expect(useAppStore.getState().multiSelectedTargets).toEqual([achaRight])

    store.clearMultiSelectTargets()
    expect(useAppStore.getState()).toMatchObject({ multiSelectedTargets: [], isolationLevel: 0 })

    store.selectMultiTargets([icaC6Right, achaRight, icaC6Right])
    expect(useAppStore.getState().multiSelectedTargets).toEqual([icaC6Right, achaRight])
    expect(useAppStore.getState().isolationLevel).toBe(0.55)
    store.clearMultiSelectTargets()

    store.hideTarget(icaC6Right)
    store.hideTarget(achaRight)
    store.unhideAllTargets()
    expect(useAppStore.getState().hiddenTargets).toEqual([])
  })
})
