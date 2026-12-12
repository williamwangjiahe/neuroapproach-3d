import type { SulcalKeypoint } from '../types/neuro'

/**
 * Representative right-sided sulcal and craniometric keypoints in MNI152 RAS+ mm,
 * adapted from Ribas et al. (Neurosurgery 2006;59:ONS177-210) and 3D Atlas of Neurological Surgery.
 */
export const RIBAS_SULCAL_KEYPOINTS: SulcalKeypoint[] = [
  {
    id: 'asyp',
    code: 'ASyP',
    name: { zh: '外侧裂前点', en: 'Anterior Sylvian point' },
    ras: [63, 18, 6],
    skullReference: '翼点后上方及蝶顶缝深面投影区',
    sulcalRelation: '外侧裂水平支与上升支交汇的宽大蛛网膜池，位于额下回三角部下方',
    clinicalSignificance: '常作为经外侧裂入路锐性分离蛛网膜的理想起点，深面直接对应岛阈与前岛叶边界。',
  },
  {
    id: 'ifsp',
    code: 'IFSp',
    name: { zh: '额下中央前沟交点', en: 'Inferior frontal and precentral sulcal point' },
    ras: [58, 4, 24],
    skullReference: 'stephanion 即冠状缝与颞上线交点附近颅表投影，位于翼点后上方',
    sulcalRelation: '额下沟后端与中央前沟下段交汇处',
    clinicalSignificance: '界定岛盖部与中央前回下份前界，优势半球操作需结合语言区功能定位避开运动性语言中枢。',
  },
  {
    id: 'sfsp',
    code: 'SFSp',
    name: { zh: '额上中央前沟交点', en: 'Superior frontal and precentral sulcal point' },
    ras: [28, -4, 62],
    skullReference: '前囟点后外侧约 2.5 至 3 cm、矢状缝旁约 2.5 至 3 cm',
    sulcalRelation: '额上沟后端与中央前沟上段交汇处',
    clinicalSignificance: '作为额叶经脑沟窗口的重要安全参照，后方紧邻中央前回手与上肢运动代表区。',
  },
  {
    id: 'srp',
    code: 'SRP',
    name: { zh: '中央沟上端', en: 'Superior Rolandic point' },
    ras: [12, -28, 72],
    skullReference: '前囟点后方约 4.5 至 5 cm 矢状缝旁',
    sulcalRelation: '中央沟上端达大脑半球上内侧缘处',
    clinicalSignificance: '精确定位中央沟与中央旁小叶，指导窦旁及大脑镰旁脑膜瘤骨窗避让重要运动区与中央旁桥静脉。',
  },
  {
    id: 'irp',
    code: 'IRP',
    name: { zh: '中央沟下端', en: 'Inferior Rolandic point' },
    ras: [62, -14, 16],
    skullReference: '鳞状缝高点上方约 2 至 2.5 cm、耳前垂线上约 4 cm 投影区',
    sulcalRelation: '中央沟实际下端及其延长线投射至外侧裂上方约 2 至 2.5 cm 处的拓扑对应',
    clinicalSignificance: '标示中央盖及面舌运动区下界，用于保护后岛叶上方与中央后回功能皮质。',
  },
  {
    id: 'ipsp',
    code: 'IPSp',
    name: { zh: '顶内中央后沟交点', en: 'Intraparietal and postcentral sulcal point' },
    ras: [42, -38, 54],
    skullReference: '顶结节前上方、矢状缝外侧约 4 cm 顶区凸面',
    sulcalRelation: '顶内沟前段与中央后沟交汇区',
    clinicalSignificance: '常用作经顶上小叶或经顶内沟进入侧脑室三角区的皮质切入定位点，需兼顾深部视放射走行。',
  },
  {
    id: 'psqp',
    code: 'PSqP',
    name: { zh: '顶乳鳞缝移行点', en: 'Posterior squamous parietomastoid point' },
    ras: [68, -56, -24],
    skullReference: '乳突后上方鳞状缝与顶乳缝交界附近骨缝参照点，位于星点前上方',
    sulcalRelation: '对应枕前切迹及颞叶底外侧与小脑幕移行水平',
    clinicalSignificance: '作为后颞窗辅助骨性参照点，Labbé 静脉汇入横窦位置存在显著个体差异，须以术前 MRV 或 CTV 实际静脉回流为准。',
  },
]
