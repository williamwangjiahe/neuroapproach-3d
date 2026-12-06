import manifest from '../../public/assets/atlas/manifest.json'
import type { AnatomyLayer, AnatomyStructureMeta, BilingualText, CraniometricLandmark, RasPoint3D } from '../types/neuro'

const descriptions = {
  cortex_left: [{ zh: '左大脑皮质', en: 'Left cerebral cortex' }, '经皮质或经脑沟通道需同时考虑语言定位、运动区和皮质静脉。'],
  cortex_right: [{ zh: '右大脑皮质', en: 'Right cerebral cortex' }, '评估中央区运动定位、注意网络和皮质静脉，优势半球仍需个体化确认。'],
  ventricles: [{ zh: '脑室系统', en: 'Ventricular system' }, '观察室间孔、导水管和第四脑室，分别对应不同的脑脊液梗阻部位。'],
  basal_ganglia_left: [{ zh: '左基底节', en: 'Left basal ganglia' }, '壳核内侧邻近内囊。图谱基底节为合并模型，内囊应结合个体影像确认。'],
  basal_ganglia_right: [{ zh: '右基底节', en: 'Right basal ganglia' }, '壳核外侧邻近外囊和岛叶。豆纹动脉及内囊纤维需结合个体影像判断。'],
  thalamus_left: [{ zh: '左丘脑', en: 'Left thalamus' }, '内侧邻第三脑室，后方邻深静脉，外侧邻内囊后肢。'],
  thalamus_right: [{ zh: '右丘脑', en: 'Right thalamus' }, '内侧邻第三脑室，后方邻深静脉，外侧邻内囊后肢。'],
  hippocampus_left: [{ zh: '左海马', en: 'Left hippocampus' }, '构成颞角底内侧的显著隆起，左侧病灶应结合语言优势与术前记忆评估。'],
  hippocampus_right: [{ zh: '右海马', en: 'Right hippocampus' }, '经颞叶或脉络裂通道需考虑海马、穹隆及邻近视放射。'],
  corpus_callosum: [{ zh: '胼胝体与穹隆', en: 'Corpus callosum and fornix' }, '同一模型显示连合纤维和穹隆。室间孔附近需保护记忆相关纤维。'],
  brainstem: [{ zh: '脑干', en: 'Brainstem' }, '识别中脑、脑桥和延髓与邻近脑池的关系，个体病灶可明显改变其轮廓。'],
  cerebellum: [{ zh: '小脑', en: 'Cerebellum' }, '小脑幕下小脑上通道沿上表面行进，后正中入路需要区分半球、扁桃体和蚓部。'],
  pituitary_sella: [{ zh: '垂体与垂体柄', en: 'Pituitary gland and stalk' }, '位于视交叉下方，双侧邻海绵窦及颈内动脉。'],
  pineal: [{ zh: '松果体', en: 'Pineal gland' }, '毗邻四叠体池、第三脑室后部和大脑大静脉复合体。'],
  dura_falx_tentorium: [{ zh: '大脑镰与小脑幕', en: 'Falx cerebri and tentorium' }, '两层硬膜反折提供入路方向参照，附着缘与重要静脉窦相邻。'],
  skull_vault: [{ zh: '颅盖', en: 'Calvaria' }, '用于教学切口与骨窗叠加，缝线和个体骨厚需结合骨窗影像。'],
  skull_base: [{ zh: '颅底', en: 'Cranial base' }, '展示眼眶缘、岩骨、颅底孔道和枕骨大孔的代表性关系。'],
  cervical_spine: [{ zh: '上颈椎', en: 'Upper cervical spine' }, '显示第一至第四颈椎、椎管和邻近椎间盘，为枕颈交界入路提供参照。'],
  skin_head_neck: [{ zh: '头颈部皮肤', en: 'Head and neck skin' }, '显示头颈部外表和切口投影。'],
  arteries_willis_anterior: [{ zh: '大脑动脉环前部', en: 'Anterior circle of Willis' }, '前交通复合体和床突旁颈内动脉区域需要个体血管影像确认穿支及分支变异。'],
  arteries_mca_left: [{ zh: '左大脑中动脉', en: 'Left middle cerebral artery' }, '岛叶面分支与正常皮质供血支需分辨，同侧深穿支邻近基底节。'],
  arteries_mca_right: [{ zh: '右大脑中动脉', en: 'Right middle cerebral artery' }, '外侧裂通道需要识别主干、岛叶段与皮质分支，并判断深穿支供血。'],
  arteries_posterior: [{ zh: '椎基底及后循环动脉', en: 'Vertebrobasilar and posterior circulation arteries' }, '包括椎基底与小脑动脉的示意路线，分支和穿支关系存在个体差异。'],
  veins_dural_sinuses: [{ zh: '硬脑膜静脉窦与邻近静脉', en: 'Dural venous sinuses and adjacent veins' }, '包含上矢状窦、横窦、乙状窦及部分邻近静脉，术前应评估优势侧回流。'],
  veins_deep_galen: [{ zh: '深静脉与大脑大静脉', en: 'Deep cerebral veins and vein of Galen' }, '大脑内静脉和基底静脉汇入深静脉复合体，松果体及后第三脑室病灶可移位推挤。'],
  cn2_optic: [{ zh: '视神经与视交叉', en: 'Optic nerves and chiasm' }, '鞍旁、鞍上和前床突病灶需要评估视神经管、交叉移位及其血供。'],
  cn3_4_6_ocular: [{ zh: '动眼神经、滑车神经和展神经', en: 'Oculomotor, trochlear and abducens nerves' }, '分别与后交通动脉、幕缘和岩斜区关系密切，海绵窦段关系需结合个体影像。'],
  cn5_trigeminal: [{ zh: '三叉神经', en: 'Trigeminal nerve' }, '由桥脑外侧至三叉神经腔，后颅窝减压关注根部全程及责任血管。'],
  cn7_8_cpa: [{ zh: '面神经与前庭蜗神经', en: 'Facial and vestibulocochlear nerves' }, '横跨桥小脑角至内听道。肿瘤内侧和前方的神经走行可有明显变异。'],
  cn9_12_lower: [{ zh: '后组脑神经', en: 'Lower cranial nerves IX to XII' }, '后颅窝与枕骨大孔显露需要关注吞咽、发声及舌运动相关神经。'],
} satisfies Record<string, [BilingualText, string]>

export type AnatomyStructureId = keyof typeof descriptions

function manifestPoint(values: number[]): RasPoint3D {
  if (values.length !== 3 || !values.every(Number.isFinite)) {
    throw new Error('Atlas coordinate must contain three finite RAS values')
  }
  return [values[0], values[1], values[2]]
}

function isStructureId(id: string): id is AnatomyStructureId {
  return Object.hasOwn(descriptions, id)
}

export const ANATOMY_LAYERS: AnatomyLayer[] = [
  { id: 'skin', label: { zh: '皮肤', en: 'Skin' }, defaultVisible: true, defaultOpacity: 0.30 },
  { id: 'skull', label: { zh: '颅骨', en: 'Skull' }, defaultVisible: true, defaultOpacity: 0.18 },
  { id: 'cervical_spine', label: { zh: '上颈椎', en: 'Upper cervical spine' }, defaultVisible: true, defaultOpacity: 0.90 },
  { id: 'dura', label: { zh: '硬脑膜', en: 'Dura mater' }, defaultVisible: true, defaultOpacity: 0.25 },
  { id: 'cortex', label: { zh: '大脑皮质', en: 'Cerebral cortex' }, defaultVisible: true, defaultOpacity: 0.45 },
  { id: 'deep', label: { zh: '深部结构', en: 'Deep structures' }, defaultVisible: true, defaultOpacity: 1 },
  { id: 'posterior_fossa', label: { zh: '后颅窝', en: 'Posterior fossa' }, defaultVisible: true, defaultOpacity: 1 },
  { id: 'arteries', label: { zh: '动脉', en: 'Arteries' }, defaultVisible: true, defaultOpacity: 1 },
  { id: 'veins', label: { zh: '静脉', en: 'Veins' }, defaultVisible: true, defaultOpacity: 1 },
  { id: 'cranial_nerves', label: { zh: '脑神经', en: 'Cranial nerves' }, defaultVisible: true, defaultOpacity: 1 },
]

export const ANATOMY_CATALOG: AnatomyStructureMeta[] = manifest.structures.map((structure) => {
  const layer = ANATOMY_LAYERS.find(({ id }) => id === structure.layer)
  if (!layer || !isStructureId(structure.id)) {
    throw new Error(`Missing anatomy metadata for ${structure.id}`)
  }
  const [name, clinicalNote] = descriptions[structure.id]

  return {
    id: structure.id,
    name,
    layer: layer.id,
    defaultColor: structure.defaultColor, // Includes the atlas pipeline's bone palette.
    defaultOpacity: structure.defaultOpacity,
    clinicalNote,
    centroidRas: manifestPoint(structure.centroidRas),
    boundsRas: { min: manifestPoint(structure.boundsRas.min), max: manifestPoint(structure.boundsRas.max) },
  }
})

// Lateral points are shown on the patient's right in this MNI152 schematic.
export const CRANIOMETRIC_LANDMARKS = [
  { id: 'pterion', name: { zh: '翼点', en: 'Pterion' }, ras: [70.349589, 32.619315, -17.590597], description: { zh: '额骨、顶骨、颞骨鳞部与蝶骨大翼相接区。', en: 'Junction region of frontal, parietal, squamous temporal and greater sphenoid wing.' }, clinicalSignificance: '提示外侧裂近端与蝶骨嵴方向，深面脑膜中动脉分支易受损。' },
  { id: 'mccarty-keyhole', name: { zh: '麦卡蒂关键孔', en: 'McCarty keyhole' }, ras: [60.775565, 61.990651, -22.586921], description: { zh: '额颧缝后方的额眶交界参照。', en: 'Fronto-orbital junction reference behind the frontozygomatic suture.' }, clinicalSignificance: '在额眶开颅中提示前窝硬膜与眶骨膜的相对位置。' },
  { id: 'asterion', name: { zh: '星点', en: 'Asterion' }, ras: [74.134269, -73.151009, -48.683574], description: { zh: '人字缝、顶乳缝及枕乳缝交会区。', en: 'Junction of lambdoid, parietomastoid and occipitomastoid sutures.' }, clinicalSignificance: '帮助定向乙状窦后骨窗，横窦和乙状窦位置需用影像校核。' },
  { id: 'inion', name: { zh: '枕外隆凸', en: 'Inion' }, ras: [-0.020075, -131.252625, -49.573374], description: { zh: '枕骨后方的中线骨性隆起。', en: 'Posterior midline prominence of the external occipital protuberance.' }, clinicalSignificance: '标记后正中切口的上部方向，窦汇有个体变异。' },
  { id: 'nasion', name: { zh: '鼻根点', en: 'Nasion' }, ras: [-0.1953, 99.321748, -31.961064], description: { zh: '额鼻缝的中线点。', en: 'Midline point of the frontonasal suture.' }, clinicalSignificance: '前中线方向参照，额窦上界需阅片。' },
  { id: 'ts-junction', name: { zh: '横窦乙状窦交界', en: 'Transverse–sigmoid sinus junction' }, ras: [79.078924, -66.695587, -47.695622], description: { zh: '横窦弯向乙状窦的颅骨外表投影。', en: 'Outer-skull projection of the transition from transverse to sigmoid sinus.' }, clinicalSignificance: '界定乙状窦后骨窗前上缘，静脉窦影像优先于体表投影。' },
  { id: 'mastoid-tip', name: { zh: '乳突尖', en: 'Mastoid tip' }, ras: [70.010497, -30.050983, -82.339034], description: { zh: '颞骨乳突下端的示意投影。', en: 'Schematic projection of the inferior mastoid process.' }, clinicalSignificance: '用于颈枕部肌群及乙状窦后入路定向，邻近乳突气房与面神经出口区域。' },
  { id: 'zygomatic-root', name: { zh: '颧弓根', en: 'Zygomatic root' }, ras: [78.171391, 5.990633, -56.281075], description: { zh: '颧弓与颞骨连接的后方参照。', en: 'Posterior reference at the temporal attachment of the zygomatic arch.' }, clinicalSignificance: '提示颞下暴露的低位方向，切口设计需注意面神经额支。' },
  { id: 'supraorbital-notch', name: { zh: '眶上切迹', en: 'Supraorbital notch' }, ras: [24.930514, 92.982208, -23.742711], description: { zh: '眶上缘眶上神经血管穿出处的示意点。', en: 'Schematic exit point of the supraorbital neurovascular bundle along the superior orbital rim.' }, clinicalSignificance: '额下或眉弓入路中提示眶上神经和血管的保护位置。' },
  { id: 'bregma', name: { zh: '前囟点', en: 'Bregma' }, ras: [2.143883, 19.889151, 78.250462], description: { zh: '冠状缝与矢状缝交点。', en: 'Junction of the coronal and sagittal sutures.' }, clinicalSignificance: '辅助半球间通道定位，骨缝与静脉窦中线可不重合。' },
] satisfies CraniometricLandmark[]
