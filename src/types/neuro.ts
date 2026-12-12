export type BilingualText = { zh: string; en: string }

/** MNI152 RAS+ millimeters. Positive axes point right, anterior, and superior. */
export type RasPoint3D = [number, number, number]

export type AnatomyLayerId = 'skin' | 'skull' | 'cervical_spine' | 'dura' | 'cortex' | 'deep'
  | 'posterior_fossa' | 'arteries' | 'veins' | 'cranial_nerves'
export type AnatomySide = 'left' | 'right' | 'midline'
export type LesionCategory = 'tumor' | 'hemorrhage' | 'aneurysm' | 'avm' | 'trauma' | 'functional'
export type CameraPreset = 'overview' | 'anterior' | 'lateral' | 'basal' | 'posterior' | 'surgeon-eye'
export type AppMode = 'study' | 'free' | 'selftest'
export type ReviewStatus = 'draft' | 'surgeon-verified'
export type InteractionMode = 'focus' | 'hide' | 'multi'
export type ClipPlaneMode = 'off' | 'axial' | 'coronal' | 'sagittal' | 'corridor'

export interface NeurovascularSubpartMeta {
  partId: string
  parentId: string
  rawNodeName: string
  side: AnatomySide
  mirrorPartId: string
  name: BilingualText
  clinicalNote: string
  color?: string
}

export type SelectionTarget =
  | { kind: 'structure'; structureId: string }
  | { kind: 'part'; structureId: string; partId: string }

export interface AnatomyStructureMeta {
  id: string
  name: BilingualText
  layer: AnatomyLayerId
  defaultColor: string
  defaultOpacity: number
  clinicalNote: string
  boundsRas: { min: RasPoint3D; max: RasPoint3D }
  centroidRas: RasPoint3D
}

export interface AnatomyLayer {
  id: AnatomyLayerId
  label: BilingualText
  defaultVisible: boolean
  defaultOpacity: number
}

export interface CraniometricLandmark {
  id: string
  name: BilingualText
  ras: RasPoint3D
  description: BilingualText
  clinicalSignificance: string
}

export interface ReferenceCitation {
  source: 'Rhoton' | 'Neurosurgical Atlas' | 'Guideline' | 'Textbook' | 'Journal article'
  title: string
  chapterOrTopic: string
  url?: string
}

export interface SurgicalPose {
  patientPosition: 'supine' | 'lateral' | 'park-bench' | 'prone' | 'semi-sitting'
  positionLabel: BilingualText
  /** Base Euler degrees [pitchX, yawY, rollZ] with ceiling +Y, anterior +Z and patient right -X at rest. */
  baseEulerDeg: [number, number, number]
  headTurnDeg: number
  /** Positive for extension, negative for flexion. */
  headExtensionDeg: number
  /** Positive tilts toward patient right in the unreflected preset. */
  headTiltDeg: number
  summary: string
}

export type PositioningMode = 'anatomical' | 'surgical'
export type PoseAdjust = { turnDeg: number; extensionDeg: number; tiltDeg: number }

export interface IncisionVariant {
  id: string
  name: BilingualText
  shape: 'linear' | 'curvilinear' | 'c-shaped' | 'lazy-s' | 'question-mark' | 'kempe-t'
    | 'eyebrow' | 'bicoronal' | 'horseshoe' | 'hockey-stick' | 'endonasal'
  description: string
  indications: string[]
  advantages: string[]
  limitations: string[]
  protectivePearls: string[]
  pointsRas: RasPoint3D[]
  secondaryPointsRas?: RasPoint3D[]
  craniotomyOverride?: {
    boneFlapRas: RasPoint3D[]
    burrHolesRas: RasPoint3D[]
    boneDrillingRas?: RasPoint3D[]
    boneDrillingLabel?: BilingualText
    sizeDescription: string
  }
  leftSideGeometry?: {
    pointsRas: RasPoint3D[]
    boneFlapRas: RasPoint3D[]
    burrHolesRas: RasPoint3D[]
    boneDrillingRas?: RasPoint3D[]
    defaultEntryRas?: RasPoint3D
  }
  variantCraniotomyPearls?: string[]
  variantDuralOpening?: string
  isDefault?: boolean
}

export interface ReachRegionPrimitive {
  centerRas: RasPoint3D
  radiiRasMm: [number, number, number]
  /** Local-to-RAS rotation in degrees, applied around R, then A, then S. */
  rotationDeg?: [number, number, number]
  label?: BilingualText
}

export interface SurgicalReachEnvelope {
  coreRegions: ReachRegionPrimitive[]
  extendedRegions: ReachRegionPrimitive[]
  anatomicalLimits: { superior: string; inferior: string; medial: string; lateral: string }
  typicalTargets: string[]
  blindSpots: string[]
}

export interface CoverageEvaluation {
  approachId: string
  coreCoveragePct: number
  totalCoveragePct: number
  status: 'full' | 'extended' | 'partial' | 'uncovered'
  uncoveredDirections: string[]
  summary: string
}

export interface ApproachCategoryMeta {
  id: string
  name: BilingualText
  aliases?: string[]
}

export interface SurgicalApproach {
  id: string
  name: BilingualText
  shortName: BilingualText
  aliases?: string[]
  category: string
  indications: string[]
  contraindications: string[]
  advantages: string[]
  limitations: string[]
  surgicalPose: SurgicalPose
  positioning: {
    position: BilingualText
    headRotation: string
    headTilt: string
    mayfieldPins: string[]
    notes: string
  }
  incision: { description: string; pointsRas: RasPoint3D[]; protectivePearls: string[] }
  incisionVariants: IncisionVariant[]
  reachEnvelope: SurgicalReachEnvelope
  craniotomy: {
    burrHolesRas: RasPoint3D[]
    boneFlapRas: RasPoint3D[]
    boneDrillingRas?: RasPoint3D[]
    boneDrillingLabel?: BilingualText
    sizeDescription: string
    landmarkIds: string[]
    pearls: string[]
    duralOpening: string
  }
  defaultEntryRas: RasPoint3D
  defaultCameraUpRas: RasPoint3D
  references: ReferenceCitation[]
  reviewStatus: ReviewStatus
}

export interface CorridorStep {
  stepNumber: number
  depthRatio: number
  phase: BilingualText
  description: string
  visibleStructures: string[]
  structuresAtRisk: string[]
  pearls: string[]
  pitfalls: string[]
}

export interface SulcalKeypoint {
  id: string
  code: string
  name: BilingualText
  ras: RasPoint3D
  skullReference: string
  sulcalRelation: string
  clinicalSignificance: string
}

export interface ApproachRecommendation {
  approachId: string
  rank: 'primary' | 'alternative' | 'conditional'
  score: number
  rationale: string
  prosForScenario: string[]
  consForScenario: string[]
  corridorSteps: CorridorStep[]
  targetOverrideRas?: RasPoint3D
  targetOverrideRadiusMm?: number
  targetOverrideLabel?: BilingualText
  domeDirectionRas?: RasPoint3D
}

export interface LesionScenario {
  id: string
  name: BilingualText
  category: LesionCategory
  region: BilingualText
  lesionCenterRas: RasPoint3D
  lesionRadiusMm: number
  domeDirectionRas?: RasPoint3D
  clinicalVignette: string
  imagingSummary: string
  keyAnatomicalRelations: string[]
  recommendations: ApproachRecommendation[]
  references: ReferenceCitation[]
  reviewStatus: ReviewStatus
}

export interface CustomLesion {
  centerRas: RasPoint3D
  radiusMm: number
  category: LesionCategory
  domeDirectionRas?: RasPoint3D
}

export interface SpatialStructureDistance {
  structureId: string
  name: BilingualText
  /** Distance from the lesion center to the closest representative atlas point. */
  distanceMm: number
  /** Distance to the lesion sphere from that point, floored at zero. */
  edgeDistanceMm: number
  /** Source geometry used for distance calculation. */
  distanceSource?: 'centerline' | 'centroid'
}

export interface SpatialApproachScore {
  approachId: string
  name: BilingualText
  rank: ApproachRecommendation['rank']
  score: number
  entryRas: RasPoint3D
  corridorLengthMm: number
  clearanceMm: { midline: number; brainstem: number; duralSinuses: number; opticChiasm: number }
  rationale: string
}

export interface SpatialEvaluationResult {
  regionId: string
  region: BilingualText
  isOutsideCranium?: boolean
  nearestStructures: SpatialStructureDistance[]
  recommendations: SpatialApproachScore[]
  interpretation: string
}
