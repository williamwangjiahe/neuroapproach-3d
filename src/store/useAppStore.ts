import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { PersistStorage } from 'zustand/middleware'
import { ANATOMY_CATALOG, ANATOMY_LAYERS } from '../data/anatomyCatalog'
import { SURGICAL_APPROACHES } from '../data/approaches'
import { subpartsById } from '../data/neurovascularSubparts'
import { CORRIDOR_DEPTH_RATIOS, LESION_SCENARIOS } from '../data/scenarios'
import type { AnatomyLayerId, AppMode, CameraPreset, CustomLesion, PoseAdjust, PositioningMode, RasPoint3D, SelectionTarget } from '../types/neuro'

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
    isolationLevel: 0,
    mirrorSide: false,
    showSulcalKeypoints: false,
    selectedLandmarkId: null,
    mvdSubtype: 'tn',
    annotateMode: false,
    cameraFocusTarget: null,
    selfTest: { ...initialQuestion, completedCount: 0, correctCount: 0 },
    verifiedIds: [],

    setMode: (mode) => set({ mode }),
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
      if (sameSelectionTarget(get().focusedTarget, target)) return
      set((state) => ({
        focusedTarget: target,
        focusedStructureId: target?.structureId ?? null,
        isolationLevel: target === null ? 0 : state.isolationLevel,
      }))
    },
    setHoveredStructureId: (id) => {
      get().setHoveredTarget(id === null ? null : { kind: 'structure', structureId: id })
    },
    setFocusedStructureId: (id) => {
      get().setFocusedTarget(id === null ? null : { kind: 'structure', structureId: id })
    },
    setIsolationLevel: (level) => {
      if (Number.isFinite(level)) set({ isolationLevel: clampUnit(level) })
    },
    setMirrorSide: (mirrorSide) => set({ mirrorSide }),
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
    resetSelfTestQuestion: () => set(({ selfTest }) => ({ selfTest: { ...selfTest, ...initialQuestion } })),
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
