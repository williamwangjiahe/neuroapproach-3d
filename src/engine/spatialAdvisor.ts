import { getActiveEntryRas, getCorridorLengthMm, sampleCorridorPath } from '../components/viewport/surgicalGeometry'
import { ANATOMY_CATALOG } from '../data/anatomyCatalog'
import { SURGICAL_APPROACHES } from '../data/approaches'
import type {
  BilingualText, LesionCategory, RasPoint3D, SpatialApproachScore, SpatialEvaluationResult,
  SpatialStructureDistance, SurgicalApproach,
} from '../types/neuro'
import { distanceRasMm } from '../utils/coordinates'
import { evaluateApproachCoverage } from './reachEvaluator'

interface Region {
  id: string
  name: BilingualText
  anchors: RasPoint3D[]
  affinity: Record<string, number>
}

const regions: Region[] = [
  { id: 'anterior-willis', name: { zh: '大脑动脉环前部', en: 'Anterior circle of Willis' },
    anchors: [[1, 19, -3], [13, 3, -12], [18, 10, -19]],
    affinity: { pterional: 32, orbitozygomatic: 26, 'lateral-supraorbital': 25, 'modified-lateral-supraorbital': 24, subfrontal: 20, 'anterior-interhemispheric': 6, 'transsylvian-insular': 2 } },
  { id: 'sylvian', name: { zh: '额颞叶与外侧裂', en: 'Frontotemporal and Sylvian region' },
    anchors: [[42, -8, 3], [36, -14, -8], [55, -12, 12]],
    affinity: { 'transsylvian-insular': 31, pterional: 22, 'lateral-supraorbital': 18, 'modified-lateral-supraorbital': 15, 'transcortical-convexity': 16, orbitozygomatic: 10, 'trauma-hemispheric-flap': 6 } },
  { id: 'sellar', name: { zh: '鞍区与鞍上池', en: 'Sellar and suprasellar region' },
    anchors: [[0, 4, -22], [0, 12, -15], [0, 0, -12]],
    affinity: { 'endoscopic-endonasal': 32, subfrontal: 21, pterional: 15, orbitozygomatic: 14, 'lateral-supraorbital': 15, 'modified-lateral-supraorbital': 20 } },
  { id: 'paraclinoid', name: { zh: '前床突与视神经管', en: 'Anterior clinoid and optic canal' },
    anchors: [[17, 13, -21], [22, 26, -20], [21, 14, -27]],
    affinity: { pterional: 28, orbitozygomatic: 22, 'lateral-supraorbital': 23, 'modified-lateral-supraorbital': 30 } },
  { id: 'basal-ganglia', name: { zh: '基底节与内囊邻区', en: 'Basal ganglia and internal capsule region' },
    anchors: [[20, 2, 4], [28, 0, 4], [23, -11, 10]],
    affinity: { 'transsylvian-insular': 30, 'transcortical-convexity': 24, pterional: 13 } },
  { id: 'cerebellar', name: { zh: '小脑半球与后颅窝', en: 'Cerebellar hemispheres and posterior fossa' },
    anchors: [[0, -60, -35], [22, -64, -37], [42, -65, -35]],
    affinity: { 'midline-suboccipital': 31, retrosigmoid: 23, 'supracerebellar-infratentorial': 9, 'far-lateral': 4 } },
  { id: 'cpa', name: { zh: '桥小脑角', en: 'Cerebellopontine angle' },
    anchors: [[34, -36, -39], [22, -36, -40], [40, -34, -39], [15, -34, -35]],
    affinity: { retrosigmoid: 34, 'far-lateral': 16, 'subtemporal-kawase': 12, 'midline-suboccipital': 7 } },
  { id: 'petroclival', name: { zh: '岩斜区', en: 'Petroclival region' },
    anchors: [[19, -20, -28], [10, -21, -32], [25, -26, -27]],
    affinity: { 'subtemporal-kawase': 31, 'modified-subtemporal': 26, retrosigmoid: 23, orbitozygomatic: 11, 'far-lateral': 7 } },
  { id: 'basilar-apex', name: { zh: '基底动脉顶端与脚间池', en: 'Basilar apex and interpeduncular cistern' },
    anchors: [[0, -14, -15], [4, -17, -16]],
    affinity: { 'modified-subtemporal': 33, subtemporal: 28, orbitozygomatic: 23, 'subtemporal-kawase': 10 } },
  { id: 'meckel-cave', name: { zh: '三叉神经腔', en: 'Meckel’s cave' },
    anchors: [[18, -14, -22], [24, -11, -24]],
    affinity: { 'modified-subtemporal': 34, 'subtemporal-kawase': 27, subtemporal: 19, retrosigmoid: 15 } },
  { id: 'foramen-magnum', name: { zh: '枕骨大孔与枕颈交界', en: 'Foramen magnum and craniovertebral junction' },
    anchors: [[0, -43, -68], [8, -35, -66], [15, -41, -72], [5, -26, -64]],
    affinity: { 'far-lateral': 34, 'midline-suboccipital': 21, retrosigmoid: 7 } },
  { id: 'pineal', name: { zh: '松果体区与第三脑室后部', en: 'Pineal region and posterior third ventricle' },
    anchors: [[0, -31, 2], [4, -36, 8], [0, -25, 0]],
    affinity: { 'supracerebellar-infratentorial': 34, 'midline-suboccipital': 19, 'anterior-interhemispheric': 9 } },
  { id: 'parasagittal', name: { zh: '矢状窦旁与大脑镰旁', en: 'Parasagittal and falcine region' },
    anchors: [[5, 28, 66], [5, -8, 73], [6, -43, 59]],
    affinity: { 'anterior-interhemispheric': 32, 'transcortical-convexity': 25, 'trauma-hemispheric-flap': 12 } },
  { id: 'convexity', name: { zh: '大脑凸面', en: 'Cerebral convexity' },
    anchors: [[57, -12, 30], [53, -51, 42], [37, 47, 36], [49, -42, 63], [55, -50, 0]],
    affinity: { 'transcortical-convexity': 32, 'trauma-hemispheric-flap': 23, 'transsylvian-insular': 9, pterional: 7 } },
  { id: 'ventricular', name: { zh: '侧脑室与室间孔', en: 'Lateral ventricle and foramen of Monro' },
    anchors: [[6, -3, 12], [22, -43, 16], [17, -25, 19]],
    affinity: { 'transcortical-convexity': 27, 'anterior-interhemispheric': 25, 'transsylvian-insular': 12 } },
]

type Polyline = RasPoint3D[]
type AtlasStructureDistance = SpatialStructureDistance & { distanceSource: 'centerline' | 'centroid' }

function bilateralLines(...lines: Polyline[]): Polyline[] {
  return [...lines, ...lines.map((line) => line.map(([x, y, z]): RasPoint3D => [-x, y, z]))]
}

const sssPolyline: Polyline = [
  [0, 71, 25], [0, 62, 54], [0, 48, 60], [0, 34, 66], [0, -8, 76], [0, -33, 78],
  [0, -58, 70], [0, -88, 52], [0, -105, 36], [0, -118, 19], [0, -123, 2], [0, -123, -19], [0, -117, -37],
]
const straightSinusPolyline: Polyline = [
  [0, -41, 5], [0, -51, 6], [0, -61, 5], [0, -70, -3], [0, -76, -6], [0, -84, -16], [0, -117, -37],
]
const transverseSigmoidPolylines: Polyline[] = bilateralLines(
  [[0, -117, -37], [28, -118, -39], [42, -103, -40], [52, -88, -40], [66, -67, -43],
    [63, -58, -47], [62, -52, -51], [48, -43, -58], [25, -33, -62]],
  // Vein of Labbé + cavernous sinus drainage reference lines.
  [[66, -67, -43], [69, -52, -27], [72, -39, -10], [67, -26, -2]],
  [[16, 16, -23], [16, 7, -24], [16, -4, -25], [16, -15, -27]],
)
const sinusPolylines: Polyline[] = [sssPolyline, straightSinusPolyline, ...transverseSigmoidPolylines]
const opticChiasm: RasPoint3D = [0, 10, -13]
const brainstemPolyline: Polyline = [[0, -24, -13], [0, -30, -30], [0, -39, -51], [0, -42, -64], [0, -43, -92]]
const structurePolylines: Partial<Record<string, Polyline[]>> = {
  brainstem: [brainstemPolyline],
  ventricles: [[[0, -11, 1], [0, -27, -14], [0, -42, -30]], ...bilateralLines([[8, 16, 14], [14, -15, 16], [22, -45, 13]], [[22, -45, 13], [28, -32, -8], [26, -21, -17]])],
  cerebellum: [[[0, -60, -35]], ...bilateralLines([[12, -58, -34], [29, -59, -34], [45, -55, -35]])],
  veins_dural_sinuses: sinusPolylines,
  veins_deep_galen: [[[0, -41, 5], [0, -34, 8]], ...bilateralLines([[4, 0, 12], [5, -18, 14], [2, -34, 8]], [[20, -11, -8], [21, -29, -4], [4, -34, 8]])],
  cn1_olfactory: [
    [[8, 46, -28.2], [8, 41, -28.5], [8, 37, -27.9], [8.3, 33, -26.55], [8.7, 28, -26.2], [9, 24, -26], [9.4, 20, -24.7], [10.1, 16, -22.5], [11, 12, -19]],
    [[-10, 46, -28.2], [-10, 41, -28.5], [-10, 37, -27.9], [-10.4, 33, -26.4], [-10.5, 28, -25.6], [-11, 24, -24], [-11.9, 20, -21.7], [-13.4, 16, -21.3], [-14.2, 12, -18.9]],
  ],
  cn2_optic: bilateralLines([[0, 10, -13], [4, 10, -13], [15, 19, -16], [22, 32, -20]], [[0, 10, -13], [11.0, 2.0, -10.0], [17.5, -7.0, -9.0], [25, -23, -8]]),
  cn3_4_6_ocular: bilateralLines([[4.2, -18.2, -19.32], [16, 3, -22], [27, 31, -22]], [[4.55, -39.03, -6.58], [19.0, -21.0, -14.0], [27, 31, -21]], [[4.35, -15.13, -40.16], [14.5, -6.5, -26.0], [27, 31, -23]]),
  cn5_trigeminal: bilateralLines([[17.39, -20.83, -29.01], [22.6, -17.6, -37.5], [27.5, -10.0, -39.2], [29.0, 13.0, -47.0]]),
  cn7_8_cpa: bilateralLines([[18.48, -25.02, -37.81], [28.0, -24.5, -38.5], [36.0, -26.5, -38.0], [43.0, -28.0, -37.5]]),
  cn9_12_lower: bilateralLines([[13.5, -24.39, -43.05], [23.5, -30.0, -56.0], [25, -33, -62]], [[6.16, -41.34, -79.54], [15.5, -33.0, -59.0], [27, -34, -64]], [[6.68, -22.42, -47.82], [19.0, -31.0, -65.0]]),
  arteries_willis_anterior: [
    [[0, 19, -3], [13, 6, -9]], [[0, 19, -3], [-13, 6, -9]],
    ...bilateralLines(
      [[26.0, -7.5, -112.0], [25.5, -12.8, -73.5], [18.0, -6.5, -38.0], [13.6, 10.9, -24.0], [13.5, 7.9, -19.4], [13.6, 5.1, -15.4], [13.0, 6.0, -9.0], [1.5, 19.0, -3.0], [3.6, 32.5, 9.5], [4.0, 35.0, 20.0], [5.0, 14.0, 35.0], [5.0, -27.0, 31.0]],
      [[1.55, 20.8, -1.8], [9.0, 15.8, -2.2], [16.2, 8.6, -2.0]],
      [[13.55, 5.25, -14.7], [13.2, -5.5, -15.0], [12.0, -14.0, -13.5]],
      [[13.4, 5.4, -12.6], [19.6, -10.2, -12.8], [25.5, -24.5, -11.5]],
    ),
  ],
  arteries_mca_right: [
    [[13, 6, -9], [22, 3, -9], [33, 0, -7], [47, -9, 9], [67.99, -41.49, 20.5], [54.04, -59.33, 41.66]],
    [[19.5, 3.8, -8.9], [16.5, 4.8, 1.0]],
    [[25.5, 2.0, -8.5], [24.0, 2.5, 3.2]],
  ],
  arteries_mca_left: [
    [[-13, 6, -9], [-22, 3, -9], [-33, 0, -7], [-47, -9, 9], [-66.75, -41.07, 20.37], [-54.34, -59.44, 41.83]],
    [[-19.5, 3.8, -8.9], [-16.5, 4.8, 1.0]],
    [[-25.5, 2.0, -8.5], [-24.0, 2.5, 3.2]],
  ],
  arteries_posterior: [[[0, -14.5, -15.5], [0, -8.2, -27], [0, -9.2, -35], [0, -12.0, -43]], ...bilateralLines([[11.5, -34.5, -67], [13.8, -22.5, -53], [8.0, -14.5, -45.5], [0, -12.0, -43]], [[0, -9.2, -35.0], [9.5, -10.5, -36.0], [18.5, -17.0, -39.2], [27.5, -21.2, -40.5], [36.5, -23.5, -40.8]], [[0, -14.5, -15.5], [19.0, -17.5, -18.5], [23, -37, -9]])],
}

const criticalLayers = new Set(['deep', 'posterior_fossa', 'arteries', 'veins', 'cranial_nerves'])
const criticalStructures = ANATOMY_CATALOG.filter(({ layer }) => criticalLayers.has(layer))

const categoryNames: Record<LesionCategory, BilingualText> = {
  tumor: { zh: '肿瘤', en: 'Tumor' },
  hemorrhage: { zh: '出血', en: 'Hemorrhage' },
  aneurysm: { zh: '动脉瘤', en: 'Aneurysm' },
  avm: { zh: '动静脉畸形', en: 'Arteriovenous malformation' },
  trauma: { zh: '创伤', en: 'Trauma' },
  functional: { zh: '功能性病变', en: 'Functional disorder' },
}

const categoryAffinity: Record<LesionCategory, Partial<Record<string, Partial<Record<string, number>>>>> = {
  aneurysm: {
    'anterior-willis': { pterional: 20, orbitozygomatic: 16, 'lateral-supraorbital': 12, 'modified-lateral-supraorbital': 8, subfrontal: 12, 'endoscopic-endonasal': -28 },
    paraclinoid: { pterional: 16, orbitozygomatic: 12, 'lateral-supraorbital': 8, 'modified-lateral-supraorbital': 13 },
    'basilar-apex': { 'modified-subtemporal': 12, subtemporal: 10, orbitozygomatic: 8 },
    sylvian: { pterional: 18, 'transsylvian-insular': 6, orbitozygomatic: 8, 'lateral-supraorbital': 10, 'modified-lateral-supraorbital': 8 },
  },
  tumor: {
    sellar: { 'endoscopic-endonasal': 16, subfrontal: 11, 'lateral-supraorbital': 4, 'modified-lateral-supraorbital': 9 },
    paraclinoid: { pterional: 12, orbitozygomatic: 10, 'lateral-supraorbital': 5, 'modified-lateral-supraorbital': 14 },
    'meckel-cave': { 'modified-subtemporal': 12, 'subtemporal-kawase': 10 },
    'foramen-magnum': { 'far-lateral': 10 },
    pineal: { 'supracerebellar-infratentorial': 10 },
  },
  hemorrhage: {
    'basal-ganglia': { 'transsylvian-insular': 11, 'transcortical-convexity': 10 },
    cerebellar: { 'midline-suboccipital': 13, retrosigmoid: 6 },
  },
  avm: {
    sylvian: { 'transsylvian-insular': 10, 'transcortical-convexity': 8 },
    convexity: { 'transcortical-convexity': 12 },
  },
  trauma: {
    convexity: { 'trauma-hemispheric-flap': 32 },
    sylvian: { 'trauma-hemispheric-flap': 34 },
    parasagittal: { 'trauma-hemispheric-flap': 18 },
  },
  functional: {
    cpa: { retrosigmoid: 23, 'far-lateral': 6 },
    petroclival: { retrosigmoid: 28, 'subtemporal-kawase': -10, 'modified-subtemporal': -10 },
  },
}

const regionalRationale: Record<string, string> = {
  subtemporal: '经典低位颞窗经颅中窝底接近幕切迹，视角受拉贝静脉与颞叶牵拉限制',
  'modified-subtemporal': '颧弓扩展增加低位工作角，可比较经幕与三叉神经腔硬膜间方向',
  pterional: '低位额颞窗便于观察颈内动脉池和外侧裂近端',
  'lateral-supraorbital': '低位额外侧小骨窗可沿额底观察前交通复合体、视交叉池及近端外侧裂',
  'modified-lateral-supraorbital': '蝶骨翼磨平并按需处理前床突和视神经管，可增加床突旁与颈内动脉眼动脉段的低位视角',
  orbitozygomatic: '眶颧扩展提供更低的额下视线及多方向观察角',
  subfrontal: '额下方向沿前颅底接近中线鞍上或前交通区域',
  'anterior-interhemispheric': '旁正中骨窗利用纵裂观察中线和内侧半球',
  'transsylvian-insular': '外侧裂方向可沿岛叶表面观察外侧深部靶点',
  'transcortical-convexity': '可依据具体功能区和脑沟调整凸面工作窗',
  'subtemporal-kawase': '颞下前岩骨方向有利于观察上岩斜区和幕缘',
  retrosigmoid: '乙状窦后方向可从小脑外侧观察桥小脑角',
  'midline-suboccipital': '后正中枕下方向覆盖内侧小脑和后颅窝背侧',
  'far-lateral': '枕外侧低位方向提供枕骨大孔腹外侧观察角',
  'supracerebellar-infratentorial': '利用幕下与小脑上表面之间的间隙接近四叠体池',
  'endoscopic-endonasal': '经鼻中线方向提供鞍区和鞍结节腹侧视线',
  'trauma-hemispheric-flap': '广泛额颞顶骨窗覆盖半球凸面和低位颞底',
}

const midlineCorridors = new Set([
  'subfrontal', 'anterior-interhemispheric', 'midline-suboccipital', 'far-lateral',
  'supracerebellar-infratentorial', 'endoscopic-endonasal',
])

function closestDistance(point: RasPoint3D, anchors: RasPoint3D[]): number {
  return Math.min(...anchors.map((anchor) => distanceRasMm(point, anchor)))
}

function closestPolylineDistance(point: RasPoint3D, polylines: Polyline[]): number {
  let best = Infinity
  for (const line of polylines) {
    if (line.length === 1) {
      best = Math.min(best, distanceRasMm(point, line[0]))
      continue
    }
    for (let i = 0; i < line.length - 1; i++) {
      best = Math.min(best, segmentDistance(point, line[i], line[i + 1]))
    }
  }
  return best
}

function segmentToSegmentDistance(a0: RasPoint3D, a1: RasPoint3D, b0: RasPoint3D, b1: RasPoint3D): number {
  let minD = Math.min(
    segmentDistance(a0, b0, b1),
    segmentDistance(a1, b0, b1),
    segmentDistance(b0, a0, a1),
    segmentDistance(b1, a0, a1),
  )
  // Sample intermediate points along both segments so skewed near-crossings are caught accurately.
  for (const t of [0.2, 0.4, 0.6, 0.8]) {
    const pt: RasPoint3D = [a0[0] + (a1[0] - a0[0]) * t, a0[1] + (a1[1] - a0[1]) * t, a0[2] + (a1[2] - a0[2]) * t]
    minD = Math.min(minD, segmentDistance(pt, b0, b1))
  }
  return minD
}

function polylineClearance(start: RasPoint3D, end: RasPoint3D, polylines: Polyline[], bufferMm: number): number {
  let minD = Infinity
  for (const line of polylines) {
    if (line.length === 1) {
      minD = Math.min(minD, segmentDistance(line[0], start, end))
      continue
    }
    for (let i = 0; i < line.length - 1; i++) {
      minD = Math.min(minD, segmentToSegmentDistance(start, end, line[i], line[i + 1]))
    }
  }
  return Math.max(0, minD - bufferMm)
}

function isPointOutsideCranium([x, y, z]: RasPoint3D): boolean {
  // Ellipsoid envelope enclosing the intracranial cavity + posterior fossa + skull base in MNI152 RAS+.
  const rx = 74
  const ry = 94
  const rz = 78
  const cy = -16
  const cz = 8
  const norm = (x / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2
  const inPosteriorCaudal = Math.abs(x) <= 45 && y >= -95 && y <= -15 && z >= -78 && z <= 0
  return norm > 1.05 && !inPosteriorCaudal
}

function closestRegion(centerRas: RasPoint3D): Region {
  const point: RasPoint3D = [Math.abs(centerRas[0]), centerRas[1], centerRas[2]]
  return regions.reduce((nearest, candidate) => (
    closestDistance(point, candidate.anchors) < closestDistance(point, nearest.anchors) ? candidate : nearest
  ))
}

function segmentDistance(point: RasPoint3D, start: RasPoint3D, end: RasPoint3D): number {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const dz = end[2] - start[2]
  const squaredLength = dx * dx + dy * dy + dz * dz
  if (squaredLength === 0) return distanceRasMm(point, start)
  const projection = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy + (point[2] - start[2]) * dz) / squaredLength
  const fraction = Math.min(1, Math.max(0, projection))
  return distanceRasMm(point, [start[0] + fraction * dx, start[1] + fraction * dy, start[2] + fraction * dz])
}

function obstacleClearance(start: RasPoint3D, end: RasPoint3D, anchors: RasPoint3D[], bufferMm: number): number {
  return Math.max(0, Math.min(...anchors.map((point) => segmentDistance(point, start, end))) - bufferMm)
}

function formatMm(distance: number): string {
  return distance.toFixed(1)
}

function scoreApproach(
  approach: SurgicalApproach,
  center: RasPoint3D,
  radiusMm: number,
  category: LesionCategory,
  region: Region,
): Omit<SpatialApproachScore, 'rank' | 'score'> & { rawScore: number } {
  const reflected = center[0] < 0
  const entryRas = getActiveEntryRas(approach, null, reflected)
  const corridorLengthMm = getCorridorLengthMm(approach, entryRas, center, reflected)
  const edgeRatio = corridorLengthMm > radiusMm ? 1 - radiusMm / corridorLengthMm : 0
  const path = sampleCorridorPath(approach, entryRas, center, reflected, edgeRatio)
  const sampleCount = Math.max(1, Math.ceil(edgeRatio * (path.sampledPointsRas.length - 1)))
  const corridor = [...path.sampledPointsRas.slice(0, sampleCount), path.positionRas]
  const clearanceMm = {
    midline: Infinity,
    brainstem: Infinity,
    duralSinuses: Infinity,
    opticChiasm: Infinity,
  }
  for (let i = 1; i < corridor.length; i++) {
    const start = corridor[i - 1]
    const end = corridor[i]
    const midline = start[0] * end[0] <= 0 ? 0 : Math.min(Math.abs(start[0]), Math.abs(end[0]))
    clearanceMm.midline = Math.min(clearanceMm.midline, midline)
    clearanceMm.brainstem = Math.min(clearanceMm.brainstem, polylineClearance(start, end, [brainstemPolyline], 8))
    clearanceMm.duralSinuses = Math.min(clearanceMm.duralSinuses, polylineClearance(start, end, sinusPolylines, 2.5))
    clearanceMm.opticChiasm = Math.min(clearanceMm.opticChiasm, obstacleClearance(start, end, [opticChiasm], 3))
  }
  const anatomicalFit = region.affinity[approach.id] ?? -15
  const categoryFit = categoryAffinity[category][region.id]?.[approach.id] ?? 0
  const midlinePenalty = midlineCorridors.has(approach.id) ? 0 : Math.max(0, 8 - clearanceMm.midline) * 0.65
  const brainstemPenalty = Math.max(0, 10 - clearanceMm.brainstem) * 1.2
  const sinusPenalty = Math.max(0, 7 - clearanceMm.duralSinuses) * 0.8
  const opticPenalty = Math.max(0, 6 - clearanceMm.opticChiasm) * 1.15
  const coverage = evaluateApproachCoverage(approach, { centerRas: center, radiusMm }, reflected)
  const reachBoost = 0.02 * coverage.coreCoveragePct + 0.03 * coverage.totalCoveragePct
  const rawScore = 51 + anatomicalFit + categoryFit + reachBoost - corridorLengthMm * 0.09
    - midlinePenalty - brainstemPenalty - sinusPenalty - opticPenalty
  const [obstacle, obstacleDistance] = ([
    ['脑干', clearanceMm.brainstem],
    ['静脉窦', clearanceMm.duralSinuses],
    ['视交叉', clearanceMm.opticChiasm],
  ] as const).reduce((nearest, current) => current[1] < nearest[1] ? current : nearest)
  const fit = anatomicalFit > 0 ? '与该区域方向相符' : '对该区域覆盖有限'
  const categoryNote = categoryFit > 0 ? `，${categoryNames[category].zh}类型提高教学排序` : ''

  return {
    approachId: approach.id,
    name: approach.name,
    entryRas,
    corridorLengthMm,
    clearanceMm,
    rawScore,
    rationale: `${regionalRationale[approach.id]}，${fit}${categoryNote}。入口至病灶中心约 ${formatMm(corridorLengthMm)} 毫米，病灶外走廊距离中线最近约 ${formatMm(clearanceMm.midline)} 毫米，${obstacle}示意净距约 ${formatMm(obstacleDistance)} 毫米。${coverage.summary}`,
  }
}

export function evaluateFreeLesion(centerRas: RasPoint3D, radiusMm: number, category: LesionCategory) {
  if (!centerRas.every(Number.isFinite) || !Number.isFinite(radiusMm) || radiusMm < 0) {
    throw new RangeError('A lesion requires a finite RAS center and a non-negative finite radius')
  }

  const region = closestRegion(centerRas)
  const isOutsideCranium = isPointOutsideCranium(centerRas)
  const nearestStructures = criticalStructures.map<AtlasStructureDistance>((structure) => {
    const lines = structurePolylines[structure.id]
    const distanceMm = lines
      ? closestPolylineDistance(centerRas, lines)
      : closestDistance(centerRas, [structure.centroidRas])
    return {
      structureId: structure.id,
      name: structure.name,
      distanceMm,
      edgeDistanceMm: Math.max(0, distanceMm - radiusMm),
      distanceSource: lines ? 'centerline' : 'centroid',
    }
  }).sort((a, b) => a.distanceMm - b.distanceMm).slice(0, 5)

  const ranks = ['primary', 'alternative', 'conditional'] as const
  const recommendations = SURGICAL_APPROACHES.map((approach) => scoreApproach(approach, centerRas, radiusMm, category, region))
    .sort((a, b) => b.rawScore - a.rawScore || a.corridorLengthMm - b.corridorLengthMm)
    .slice(0, ranks.length)
    .map(({ rawScore, ...approach }, index): SpatialApproachScore => ({
      ...approach,
      rank: ranks[index],
      score: Math.round(Math.min(100, Math.max(0, rawScore))),
    }))

  return {
    regionId: region.id,
    region: region.name,
    isOutsideCranium,
    nearestStructures,
    recommendations,
    interpretation: isOutsideCranium
      ? '提示：当前坐标位于标准图谱颅腔外，下列排序、净距与覆盖率仅作示意参考，无法用于常规颅内入路评估。'
      : '教学排序依据图谱连续结构中心线、入路轨迹、可达范围和病变类别。净距与覆盖率为图谱示意估计，具体解剖、血管走行和可行入路需结合个体影像确认。',
  } satisfies SpatialEvaluationResult
}
