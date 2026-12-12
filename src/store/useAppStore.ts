import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { PersistStorage } from 'zustand/middleware'
import { ANATOMY_CATALOG, ANATOMY_LAYERS } from '../data/anatomyCatalog'
import { SURGICAL_APPROACHES } from '../data/approaches'
import { subpartsById } from '../data/neurovascularSubparts'
import { CORRIDOR_DEPTH_RATIOS, LESION_SCENARIOS } from '../data/scenarios'
import type {
  AnatomyLayerId, AppMode, CameraPreset, ClipPlaneMode, CustomLesion, InteractionMode, PoseAdjust, PositioningMode, RasPoint3D, SelectionTarget,
} from '../types/neuro'

type RightTab = 'comparison' | 'craniotomy' | 'corridor'
type DepthStepIndex = 0 | 1 | 2 | 3

interface SelfTestState {
  pickedApproachId: string | null
  pickedRiskIds: string[]
  submitted: boolean
  completedCount: number
  correctCount: number
}

interface VerificationState {
  verifiedIds: string[]
}

interface AppState extends VerificationState {
  mode: AppMode
  showBilingual: boolean
  performanceMode: boolean
  performanceModeManual: boolean
  selectedScenarioId: string
  selectedApproachId: string
  selectedIncisionVariantId: string
  freeIncisionVariantId: string | null
  showReachEnvelope: boolean
  compareApproachId: string | null
  activeRightTab: RightTab
  depthStepIndex: DepthStepIndex
  depthRatio: number
  craniotomyOpen: boolean
  showIncision: boolean
  showLandmarks: boolean
  showGuideLines: boolean
  positioningMode: PositioningMode
  poseAdjust: PoseAdjust
  showCorridor: boolean
  customLesion: CustomLesion
  layerVisibility: Record<AnatomyLayerId, boolean>
  layerOpacity: Record<AnatomyLayerId, number>
  cameraPreset: CameraPreset
  hoveredStructureId: string | null
  focusedStructureId: string | null
  hoveredTarget: SelectionTarget | null
  focusedTarget: SelectionTarget | null
  interactionMode: InteractionMode
  hiddenTargets: SelectionTarget[]
  multiSelectedTargets: SelectionTarget[]
  depthCueEnabled: boolean
  showMultiSelectRulers: boolean
  dualPassShells: boolean
  clipPlaneMode: ClipPlaneMode
  clipPlanePosition: number
  clipPlaneFlipped: boolean
  clipKeepNeurovascular: boolean
  isolationLevel: number
  mirrorSide: boolean
  showSulcalKeypoints: boolean
  selectedLandmarkId: string | null
  mvdSubtype: 'tn' | 'hfs'
  annotateMode: boolean
  cameraFocusTarget: { ras: RasPoint3D; distanceMm?: number; nonce: number } | null
  selfTest: SelfTestState
  setMode: (mode: AppMode) => void
  setShowBilingual: (enabled: boolean) => void
  setPerformanceMode: (enabled: boolean, manual?: boolean) => void
  selectScenario: (id: string) => void
  selectApproach: (id: string) => void
  setSelectedIncisionVariantId: (id: string, freeApproachId?: string) => void
  setShowReachEnvelope: (visible: boolean) => void
  setCompareApproachId: (id: string | null) => void
  setActiveRightTab: (tab: RightTab) => void
  setDepthStepIndex: (index: DepthStepIndex) => void
  setDepthRatio: (ratio: number) => void
  setCraniotomyOpen: (open: boolean) => void
  setShowIncision: (visible: boolean) => void
  setShowLandmarks: (visible: boolean) => void
  setShowGuideLines: (visible: boolean) => void
  setPositioningMode: (mode: PositioningMode) => void
  setPoseAdjust: (changes: Partial<PoseAdjust>) => void
  resetPoseAdjust: () => void
  setShowCorridor: (visible: boolean) => void
  setCustomLesion: (changes: Partial<CustomLesion>) => void
  setLayerVisibility: (id: AnatomyLayerId, visible: boolean) => void
  setLayerOpacity: (id: AnatomyLayerId, opacity: number) => void
  setCameraPreset: (preset: CameraPreset) => void
  setHoveredStructureId: (id: string | null) => void
  setFocusedStructureId: (id: string | null) => void
  setHoveredTarget: (target: SelectionTarget | null) => void
  setFocusedTarget: (target: SelectionTarget | null) => void
  setInteractionMode: (mode: InteractionMode) => void
  hideTarget: (target: SelectionTarget) => void
  unhideTarget: (target: SelectionTarget) => void
  unhideAllTargets: () => void
  toggleMultiSelectTarget: (target: SelectionTarget) => void
  selectMultiTargets: (targets: SelectionTarget[]) => void
  removeMultiSelectTarget: (target: SelectionTarget) => void
  clearMultiSelectTargets: () => void
  setMultiSelectAnchor: (target: SelectionTarget) => void
  setDepthCueEnabled: (enabled: boolean) => void
  setShowMultiSelectRulers: (visible: boolean) => void
  setDualPassShells: (enabled: boolean) => void
  setClipPlaneMode: (mode: ClipPlaneMode) => void
  setClipPlanePosition: (position: number) => void
  setClipPlaneFlipped: (flipped: boolean) => void
  setClipKeepNeurovascular: (keep: boolean) => void
  resetClipPlane: () => void
  setIsolationLevel: (level: number) => void
  setMirrorSide: (mirrored: boolean) => void
  setShowSulcalKeypoints: (visible: boolean) => void
  setSelectedLandmarkId: (id: string | null) => void
  setMvdSubtype: (subtype: 'tn' | 'hfs') => void
  setAnnotateMode: (enabled: boolean) => void
  focusCameraOn: (ras: RasPoint3D, distanceMm?: number) => void
  pickSelfTestApproach: (id: string | null) => void
  toggleSelfTestRisk: (id: string) => void
  submitSelfTest: (isCorrect: boolean) => void
  resetSelfTestQuestion: () => void
  setVerified: (id: string, verified: boolean) => void
}

const scenarioById = new Map(LESION_SCENARIOS.map((scenario) => [scenario.id, scenario]))
const approachById = new Map(SURGICAL_APPROACHES.map((approach) => [approach.id, approach]))
const approachIds = new Set(approachById.keys())
const structureIds = new Set(ANATOMY_CATALOG.map(({ id }) => id))
const verifiableIds = new Set([...scenarioById.keys(), ...approachIds])
const depthIndices: DepthStepIndex[] = [0, 1, 2, 3]
const defaultScenario = LESION_SCENARIOS[0]
const defaultApproachId = defaultScenario.recommendations[0].approachId
const defaultVariantIds = new Map(SURGICAL_APPROACHES.map(({ id, incisionVariants }) => [
  id, incisionVariants.find(({ isDefault }) => isDefault)!.id,
]))
const initialQuestion = { pickedApproachId: null, pickedRiskIds: [], submitted: false }
const initialDepth = { depthStepIndex: 0, depthRatio: CORRIDOR_DEPTH_RATIOS[0] } as const
const initialPoseAdjust: PoseAdjust = { turnDeg: 0, extensionDeg: 0, tiltDeg: 0 }
const performanceModeKey = 'neuroapproach-performance-mode'

function readPerformanceMode() {
  try {
    const preference = typeof window === 'undefined' ? null : window.localStorage.getItem(performanceModeKey)
    return { performanceMode: preference === 'on', performanceModeManual: preference === 'on' || preference === 'off' }
  } catch {
    return { performanceMode: false, performanceModeManual: false }
  }
}

export function sameSelectionTarget(a: SelectionTarget | null, b: SelectionTarget | null): boolean {
  if (a === b) return true
  if (!a || !b || a.kind !== b.kind || a.structureId !== b.structureId) return false
  return a.kind === 'structure' || (b.kind === 'part' && a.partId === b.partId)
}

export function selectionTargetKey(target: SelectionTarget): string {
  return target.kind === 'part' ? `part:${target.partId}` : `structure:${target.structureId}`
}

export function isTargetHidden(
  hiddenTargets: readonly SelectionTarget[],
  structureId: string,
  partId?: string,
): boolean {
  return hiddenTargets.some((item) =>
    item.structureId === structureId && (item.kind === 'structure' || (partId !== undefined && item.partId === partId)),
  )
}

export function isTargetMultiSelected(
  selectedTargets: readonly SelectionTarget[],
  structureId: string,
  partId?: string,
): boolean {
  return selectedTargets.some((item) =>
    item.structureId === structureId && (item.kind === 'structure' || (partId !== undefined && item.partId === partId)),
  )
}

function targetCovers(parent: SelectionTarget, candidate: SelectionTarget | null): boolean {
  if (!candidate || parent.structureId !== candidate.structureId) return false
  return parent.kind === 'structure' || (candidate.kind === 'part' && parent.partId === candidate.partId)
}

function mirrorFocus(state: AppState): Partial<AppState> {
  const target = state.focusedTarget
  if (!target) return {}
  let mirrored: SelectionTarget
  if (target.kind === 'part') {
    const mirrorPartId = subpartsById.get(target.partId)?.mirrorPartId
    const part = mirrorPartId ? subpartsById.get(mirrorPartId) : undefined
    if (!part || part.partId === target.partId) return {}
    mirrored = { kind: 'part', structureId: part.parentId, partId: part.partId }
  } else {
    const id = target.structureId
    const structureId = id.endsWith('_left') ? `${id.slice(0, -5)}_right`
      : id.endsWith('_right') ? `${id.slice(0, -6)}_left` : id
    if (structureId === id || !structureIds.has(structureId)) return {}
    mirrored = { kind: 'structure', structureId }
  }
  return {
    focusedTarget: mirrored,
    focusedStructureId: mirrored.structureId,
    hiddenTargets: state.hiddenTargets.filter((item) => !targetCovers(item, mirrored)),
  }
}

function isValidSelectionTarget(target: SelectionTarget): boolean {
  if (!structureIds.has(target.structureId)) return false
  if (target.kind === 'structure') return true
  return subpartsById.get(target.partId)?.parentId === target.structureId
}

export function selectIncisionVariantId(state: AppState) {
  return state.mode === 'free' ? state.freeIncisionVariantId : state.selectedIncisionVariantId
}

function layerDefaults<T>(getValue: (layer: (typeof ANATOMY_LAYERS)[number]) => T): Record<AnatomyLayerId, T> {
  return Object.fromEntries(ANATOMY_LAYERS.map((layer) => [layer.id, getValue(layer)])) as Record<AnatomyLayerId, T>
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function nearestDepthStep(ratio: number): DepthStepIndex {
  return depthIndices.reduce((nearest, index) =>
    Math.abs(CORRIDOR_DEPTH_RATIOS[index] - ratio) < Math.abs(CORRIDOR_DEPTH_RATIOS[nearest] - ratio) ? index : nearest,
  )
}

function readVerifiedIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && verifiableIds.has(id)))]
}

const verificationStorage: PersistStorage<VerificationState> = {
  getItem(name) {
    try {
      if (typeof window === 'undefined') return null
      const raw = window.localStorage.getItem(name)
      if (raw === null) return null
      const data = JSON.parse(raw) as { state?: { verifiedIds?: unknown }; version?: unknown } | null
      if (data?.version !== 0) return null
      return { state: { verifiedIds: readVerifiedIds(data.state?.verifiedIds) }, version: 0 }
    } catch {
      return null
    }
  },
  setItem(name, value) {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(name, JSON.stringify(value))
    } catch {
      // The live store still works when storage is disabled or full.
    }
  },
  removeItem(name) {
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem(name)
    } catch {
      // Storage access can be blocked by the browser.
    }
  },
}

export const useAppStore = create<AppState>()(persist(
  (set, get) => ({
    mode: 'study',
    showBilingual: true,
    ...readPerformanceMode(),
    selectedScenarioId: defaultScenario.id,
    selectedApproachId: defaultApproachId,
    selectedIncisionVariantId: defaultVariantIds.get(defaultApproachId)!,
    freeIncisionVariantId: null,
    showReachEnvelope: false,
    compareApproachId: null,
    activeRightTab: 'comparison',
    ...initialDepth,
    craniotomyOpen: false,
    showIncision: false,
    showLandmarks: false,
    showGuideLines: false,
    positioningMode: 'anatomical',
    poseAdjust: initialPoseAdjust,
    showCorridor: false,
    customLesion: {
      centerRas: [...defaultScenario.lesionCenterRas],
      radiusMm: defaultScenario.lesionRadiusMm,
      category: defaultScenario.category,
    },
    layerVisibility: layerDefaults((layer) => layer.defaultVisible),
    layerOpacity: layerDefaults((layer) => layer.defaultOpacity),
    cameraPreset: 'overview',
    hoveredStructureId: null,
    focusedStructureId: null,
    hoveredTarget: null,
    focusedTarget: null,
    interactionMode: 'focus',
    hiddenTargets: [],
    multiSelectedTargets: [],
    depthCueEnabled: true,
    showMultiSelectRulers: true,
    dualPassShells: true,
    clipPlaneMode: 'off',
    clipPlanePosition: 0.5,
    clipPlaneFlipped: false,
    clipKeepNeurovascular: true,
    isolationLevel: 0,
    mirrorSide: false,
    showSulcalKeypoints: false,
    selectedLandmarkId: null,
    mvdSubtype: 'tn',
    annotateMode: false,
    cameraFocusTarget: null,
    selfTest: { ...initialQuestion, completedCount: 0, correctCount: 0 },
    verifiedIds: [],

    setMode: (mode) => set((state) => mode === 'selftest' ? {
      mode,
      ...(state.mirrorSide ? mirrorFocus(state) : {}),
      mirrorSide: false,
      clipPlaneMode: !state.selfTest.submitted && state.clipPlaneMode === 'corridor' ? 'off' : state.clipPlaneMode,
    } : { mode }),
    setShowBilingual: (showBilingual) => set({ showBilingual }),
    setPerformanceMode: (performanceMode, manual = false) => {
      if (!manual && get().performanceModeManual) return
      if (manual) {
        try {
          if (typeof window !== 'undefined') window.localStorage.setItem(performanceModeKey, performanceMode ? 'on' : 'off')
        } catch {
          // The setting still applies when storage is unavailable.
        }
      }
      set({ performanceMode, performanceModeManual: manual })
    },
    selectScenario: (id) => {
      const scenario = scenarioById.get(id)
      if (!scenario || get().selectedScenarioId === id) return
      const selectedApproachId = scenario.recommendations[0].approachId
      set((state) => ({
        ...initialDepth,
        selectedScenarioId: id,
        selectedApproachId,
        selectedIncisionVariantId: selectedApproachId === state.selectedApproachId
          ? state.selectedIncisionVariantId : defaultVariantIds.get(selectedApproachId)!,
        poseAdjust: initialPoseAdjust,
        selectedLandmarkId: null,
        selfTest: { ...state.selfTest, ...initialQuestion },
        clipPlaneMode: state.mode === 'selftest' && state.clipPlaneMode === 'corridor' ? 'off' : state.clipPlaneMode,
      }))
    },
    selectApproach: (id) => {
      const selectedIncisionVariantId = defaultVariantIds.get(id)
      if (!selectedIncisionVariantId) return
      if (get().selectedApproachId === id) set({ poseAdjust: initialPoseAdjust })
      else set({ ...initialDepth, selectedApproachId: id, selectedIncisionVariantId, poseAdjust: initialPoseAdjust })
    },
    setSelectedIncisionVariantId: (selectedIncisionVariantId, freeApproachId) => {
      const { mode, selectedApproachId } = get()
      const approach = approachById.get(mode === 'free' ? freeApproachId ?? selectedApproachId : selectedApproachId)
      if (approach?.incisionVariants.some(({ id }) => id === selectedIncisionVariantId)) {
        set(mode === 'free' ? { freeIncisionVariantId: selectedIncisionVariantId } : { selectedIncisionVariantId })
      }
    },
    setShowReachEnvelope: (showReachEnvelope) => set({ showReachEnvelope }),
    setCompareApproachId: (compareApproachId) => {
      if (compareApproachId === null || approachIds.has(compareApproachId)) set({ compareApproachId })
    },
    setActiveRightTab: (activeRightTab) => set({ activeRightTab }),
    setDepthStepIndex: (depthStepIndex) => set({ depthStepIndex, depthRatio: CORRIDOR_DEPTH_RATIOS[depthStepIndex] }),
    setDepthRatio: (ratio) => {
      if (!Number.isFinite(ratio)) return
      const depthRatio = clampUnit(ratio)
      set({ depthRatio, depthStepIndex: nearestDepthStep(depthRatio) })
    },
    setCraniotomyOpen: (craniotomyOpen) => set({ craniotomyOpen }),
    setShowIncision: (showIncision) => set({ showIncision }),
    setShowLandmarks: (showLandmarks) => set(showLandmarks ? { showLandmarks } : { showLandmarks, selectedLandmarkId: null }),
    setShowGuideLines: (showGuideLines) => set({ showGuideLines }),
    setPositioningMode: (positioningMode) => set({ positioningMode }),
    setPoseAdjust: (changes) => {
      if (Object.values(changes).every(Number.isFinite)) {
        set(({ poseAdjust }) => ({ poseAdjust: { ...poseAdjust, ...changes }, positioningMode: 'surgical' }))
      }
    },
    resetPoseAdjust: () => {
      if (get().poseAdjust !== initialPoseAdjust) set({ poseAdjust: initialPoseAdjust })
    },
    setShowCorridor: (showCorridor) => set({ showCorridor }),
    setCustomLesion: (changes) => {
      const lesion = { ...get().customLesion, ...changes }
      if (!lesion.centerRas.every(Number.isFinite) || !Number.isFinite(lesion.radiusMm) || lesion.radiusMm < 0) return
      set({ customLesion: { ...lesion, centerRas: [...lesion.centerRas] } })
    },
    setLayerVisibility: (id, visible) => set(({ layerVisibility }) => ({ layerVisibility: { ...layerVisibility, [id]: visible } })),
    setLayerOpacity: (id, opacity) => {
      if (Number.isFinite(opacity)) {
        set(({ layerOpacity }) => ({ layerOpacity: { ...layerOpacity, [id]: clampUnit(opacity) } }))
      }
    },
    setCameraPreset: (cameraPreset) => set({ cameraPreset }),
    setHoveredTarget: (target) => {
      if (target !== null && !isValidSelectionTarget(target)) return
      if (sameSelectionTarget(get().hoveredTarget, target)) return
      set({ hoveredTarget: target, hoveredStructureId: target?.structureId ?? null })
    },
    setFocusedTarget: (target) => {
      if (target !== null && !isValidSelectionTarget(target)) return
      set((state) => {
        const hasHiddenFocus = target && state.hiddenTargets.some((item) => targetCovers(item, target))
        if (!hasHiddenFocus && sameSelectionTarget(state.focusedTarget, target)) return state
        return {
          focusedTarget: target,
          focusedStructureId: target?.structureId ?? null,
          hiddenTargets: hasHiddenFocus ? state.hiddenTargets.filter((item) => !targetCovers(item, target)) : state.hiddenTargets,
          isolationLevel: target === null && state.multiSelectedTargets.length === 0 ? 0 : state.isolationLevel,
        }
      })
    },
    setInteractionMode: (interactionMode) => set({ interactionMode }),
    hideTarget: (target) => {
      if (!isValidSelectionTarget(target)) return
      set((state) => {
        if (state.hiddenTargets.some((item) => targetCovers(item, target))) return state
        const nextHidden = target.kind === 'structure'
          ? [...state.hiddenTargets.filter((item) => item.structureId !== target.structureId), target]
          : [...state.hiddenTargets, target]
        const nextMulti = state.multiSelectedTargets.filter((item) => !targetCovers(target, item))
        const clearHover = targetCovers(target, state.hoveredTarget)
        const clearFocus = targetCovers(target, state.focusedTarget)
        return {
          hiddenTargets: nextHidden,
          multiSelectedTargets: nextMulti,
          hoveredTarget: clearHover ? null : state.hoveredTarget,
          hoveredStructureId: clearHover ? null : state.hoveredStructureId,
          focusedTarget: clearFocus ? null : state.focusedTarget,
          focusedStructureId: clearFocus ? null : state.focusedStructureId,
          isolationLevel: (clearFocus ? null : state.focusedTarget) === null && nextMulti.length === 0 ? 0 : state.isolationLevel,
        }
      })
    },
    unhideTarget: (target) => {
      set((state) => ({
        hiddenTargets: state.hiddenTargets.filter((item) => !sameSelectionTarget(item, target)),
      }))
    },
    unhideAllTargets: () => set({ hiddenTargets: [] }),
    toggleMultiSelectTarget: (target) => {
      if (!isValidSelectionTarget(target)) return
      set((state) => {
        const exists = state.multiSelectedTargets.some((item) => sameSelectionTarget(item, target))
        if (exists) {
          const next = state.multiSelectedTargets.filter((item) => !sameSelectionTarget(item, target))
          return {
            multiSelectedTargets: next,
            isolationLevel: state.focusedTarget === null && next.length === 0 ? 0 : state.isolationLevel,
          }
        }
        const filtered = target.kind === 'structure'
          ? state.multiSelectedTargets.filter((item) => item.structureId !== target.structureId)
          : state.multiSelectedTargets
        const nextHidden = state.hiddenTargets.filter((item) => !targetCovers(item, target))
        return {
          multiSelectedTargets: [...filtered, target],
          hiddenTargets: nextHidden,
          isolationLevel: state.isolationLevel === 0 ? 0.55 : state.isolationLevel,
        }
      })
    },
    selectMultiTargets: (targets) => {
      const unique: SelectionTarget[] = []
      for (const target of targets) {
        if (!isValidSelectionTarget(target)) continue
        if (!unique.some((item) => sameSelectionTarget(item, target))) unique.push(target)
      }
      if (unique.length === 0) return
      set((state) => ({
        multiSelectedTargets: unique,
        hiddenTargets: state.hiddenTargets.filter((hiddenItem) => !unique.some((picked) => targetCovers(hiddenItem, picked))),
        isolationLevel: state.isolationLevel < 0.55 ? 0.55 : state.isolationLevel,
      }))
    },
    removeMultiSelectTarget: (target) => {
      set((state) => {
        const next = state.multiSelectedTargets.filter((item) => !sameSelectionTarget(item, target))
        return {
          multiSelectedTargets: next,
          isolationLevel: state.focusedTarget === null && next.length === 0 ? 0 : state.isolationLevel,
        }
      })
    },
    clearMultiSelectTargets: () => {
      set((state) => ({
        multiSelectedTargets: [],
        isolationLevel: state.focusedTarget === null ? 0 : state.isolationLevel,
      }))
    },
    setMultiSelectAnchor: (target) => {
      set((state) => {
        const index = state.multiSelectedTargets.findIndex((item) => sameSelectionTarget(item, target))
        if (index <= 0) return state
        const next = [...state.multiSelectedTargets]
        const [picked] = next.splice(index, 1)
        next.unshift(picked)
        return { multiSelectedTargets: next }
      })
    },
    setDepthCueEnabled: (depthCueEnabled) => set({ depthCueEnabled }),
    setShowMultiSelectRulers: (showMultiSelectRulers) => set({ showMultiSelectRulers }),
    setDualPassShells: (dualPassShells) => set({ dualPassShells }),
    setClipPlaneMode: (clipPlaneMode) => set((state) => (
      clipPlaneMode === 'corridor' && state.mode === 'selftest' && !state.selfTest.submitted ? state : { clipPlaneMode }
    )),
    setClipPlanePosition: (position) => {
      if (Number.isFinite(position)) set({ clipPlanePosition: clampUnit(position) })
    },
    setClipPlaneFlipped: (clipPlaneFlipped) => set({ clipPlaneFlipped }),
    setClipKeepNeurovascular: (clipKeepNeurovascular) => set({ clipKeepNeurovascular }),
    resetClipPlane: () => set({ clipPlaneMode: 'off', clipPlanePosition: 0.5, clipPlaneFlipped: false }),
    setHoveredStructureId: (id) => {
      get().setHoveredTarget(id === null ? null : { kind: 'structure', structureId: id })
    },
    setFocusedStructureId: (id) => {
      get().setFocusedTarget(id === null ? null : { kind: 'structure', structureId: id })
    },
    setIsolationLevel: (level) => {
      if (Number.isFinite(level)) set({ isolationLevel: clampUnit(level) })
    },
    setMirrorSide: (mirrorSide) => set((state) => (
      state.mirrorSide === mirrorSide || (mirrorSide && state.mode === 'selftest')
        ? state : { mirrorSide, ...mirrorFocus(state) }
    )),
    setShowSulcalKeypoints: (showSulcalKeypoints) => set({ showSulcalKeypoints }),
    setSelectedLandmarkId: (selectedLandmarkId) => set({ selectedLandmarkId }),
    setMvdSubtype: (mvdSubtype) => set({ mvdSubtype }),
    setAnnotateMode: (annotateMode) => set({ annotateMode }),
    focusCameraOn: (ras, distanceMm) => {
      if (!ras.every(Number.isFinite)) return
      set((state) => ({
        cameraFocusTarget: {
          ras: [...ras],
          distanceMm,
          nonce: (state.cameraFocusTarget?.nonce ?? 0) + 1,
        },
      }))
    },
    pickSelfTestApproach: (id) => {
      const { selfTest } = get()
      if (!selfTest.submitted && (id === null || approachIds.has(id))) {
        set({ selfTest: { ...selfTest, pickedApproachId: id } })
      }
    },
    toggleSelfTestRisk: (id) => {
      const { selfTest } = get()
      if (selfTest.submitted || !structureIds.has(id)) return
      const pickedRiskIds = selfTest.pickedRiskIds.includes(id)
        ? selfTest.pickedRiskIds.filter((riskId) => riskId !== id)
        : [...selfTest.pickedRiskIds, id]
      set({ selfTest: { ...selfTest, pickedRiskIds } })
    },
    submitSelfTest: (isCorrect) => {
      const { selfTest } = get()
      if (selfTest.submitted || selfTest.pickedApproachId === null) return
      set({ selfTest: {
        ...selfTest,
        submitted: true,
        completedCount: selfTest.completedCount + 1,
        correctCount: selfTest.correctCount + Number(isCorrect),
      } })
    },
    resetSelfTestQuestion: () => set(({ selfTest, mode, clipPlaneMode }) => ({
      selfTest: { ...selfTest, ...initialQuestion },
      clipPlaneMode: mode === 'selftest' && clipPlaneMode === 'corridor' ? 'off' : clipPlaneMode,
    })),
    setVerified: (id, verified) => {
      if (!verifiableIds.has(id)) return
      const { verifiedIds } = get()
      if (verified === verifiedIds.includes(id)) return
      set({ verifiedIds: verified ? [...verifiedIds, id] : verifiedIds.filter((verifiedId) => verifiedId !== id) })
    },
  }),
  {
    name: 'neuroapproach-verification',
    version: 0,
    storage: verificationStorage,
    partialize: ({ verifiedIds }) => ({ verifiedIds }),
  },
))
