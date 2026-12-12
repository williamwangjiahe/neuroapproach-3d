import manifest from '../../public/assets/atlas/manifest.json'
import type { AnatomyLayer, AnatomyStructureMeta, BilingualText, CraniometricLandmark, RasPoint3D } from '../types/neuro'

const descriptions = {
  cortex_left: [{ zh: '左大脑皮质脑叶', en: 'Left cerebral cortex lobes' }, '已按额、顶、颞、枕、岛叶与边缘叶解剖分区细分，支持单点击高亮与独立显示。'],
  cortex_right: [{ zh: '右大脑皮质脑叶', en: 'Right cerebral cortex lobes' }, '已按额、顶、颞、枕、岛叶与边缘叶解剖分区细分，支持单点击高亮与独立显示。'],
  ventricles: [{ zh: '脑室系统', en: 'Ventricular system' }, '包含双侧侧脑室体部与前角、颞角、枕角、室间孔、第三脑室、中脑导水管与第四脑室共 11 个分部，支持逐一点击高亮与独立显示。'],
  basal_ganglia_left: [{ zh: '左基底节', en: 'Left basal ganglia' }, '已细分为尾状核、壳核与苍白球三个独立核团；外侧邻外囊与岛叶，内囊前肢分隔尾状核头与豆状核、内囊后肢分隔丘脑与豆状核，深部界限须结合个体 DTI 与影像确认。'],
  basal_ganglia_right: [{ zh: '右基底节', en: 'Right basal ganglia' }, '已细分为尾状核、壳核与苍白球三个独立核团；外侧邻外囊与岛叶，内囊前肢分隔尾状核头与豆状核、内囊后肢分隔丘脑与豆状核，深部界限应结合个体影像判断。'],
  thalamus_left: [{ zh: '左丘脑', en: 'Left thalamus' }, '已细分为丘脑前部、背内侧与中央核群及丘脑枕三个分区；内侧邻第三脑室，丘脑枕构成丘脑后部并毗邻四叠体池，外侧紧邻内囊后肢。'],
  thalamus_right: [{ zh: '右丘脑', en: 'Right thalamus' }, '已细分为丘脑前部、背内侧与中央核群及丘脑枕三个分区；内侧邻第三脑室，丘脑枕构成丘脑后部并毗邻四叠体池，外侧紧邻内囊后肢。'],
  hippocampus_left: [{ zh: '左海马与杏仁核', en: 'Left hippocampus and amygdala' }, '已细分为海马与杏仁核，构成颞角底及前内侧重要核团，外上方邻视放射；左侧病灶应结合语言优势与术前记忆评估。'],
  hippocampus_right: [{ zh: '右海马与杏仁核', en: 'Right hippocampus and amygdala' }, '已细分为海马与杏仁核，经颞叶或脉络裂通道需同时评估海马、穹隆及外上方视放射。'],
  corpus_callosum: [{ zh: '胼胝体与穹隆', en: 'Corpus callosum and fornix' }, '已细分为胼胝体与双侧穹隆三个独立结构；室间孔前上缘邻穹隆柱与穹隆体，切开及分离需保护记忆通路。'],
  brainstem: [{ zh: '脑干', en: 'Brainstem' }, '已细分为中脑、脑桥、延髓及枕骨大孔下方连续的上颈髓共四个分段，术前需结合影像识别病灶推挤造成的轮廓移位。'],
  cerebellum: [{ zh: '小脑', en: 'Cerebellum' }, '已细分为双侧小脑半球与中线小脑蚓部；小脑幕下小脑上通道沿小脑上表面行进，后正中入路经小脑延髓裂可减少蚓部损伤。'],
  pituitary_sella: [{ zh: '垂体与垂体柄', en: 'Pituitary gland and stalk' }, '已细分为垂体腺与垂体柄漏斗部；位于视交叉下方，双侧邻海绵窦、垂体上动脉穿支及颈内动脉。'],
  pineal: [{ zh: '松果体', en: 'Pineal gland' }, '位于第三脑室后壁，上方紧邻大脑内静脉与大脑大静脉复合体，前下方邻中脑顶盖及导水管。'],
  dura_falx_tentorium: [{ zh: '硬脑膜反折与颅底硬膜', en: 'Dural reflections and skull base dura' }, '已细分为大脑镰、小脑幕、小脑镰、鞍隔、斜坡硬膜及双侧海绵窦硬膜壁、梅克尔腔硬膜囊共 9 个硬膜分部，支持逐一隐藏或对比以观察纵裂、幕下与颅底通道。'],
  skull_vault: [{ zh: '颅盖', en: 'Calvaria' }, '用于教学切口与骨窗开窗叠加（按解剖模板包含枕骨鳞部与颞骨岩鳞移行区）；骨缝形态、个体骨厚与导静脉孔需结合术前薄层骨窗 CT。'],
  skull_base: [{ zh: '颅底', en: 'Cranial base' }, '展示眼眶缘、前中颅窝底、斜坡、翼突及与颅盖共同围成的后颅窝代表关系；乳突气房与内听道气化变异需结合薄层 CT。'],
  cervical_spine: [{ zh: '上颈椎', en: 'Upper cervical spine' }, '已细分为寰椎 C1 前后弓与侧块、枢椎 C2 齿突、C3–C4 椎骨及三个椎间盘共 7 个独立结构，为枕颈交界与远外侧入路提供稳定性参照。'],
  skin_head_neck: [{ zh: '头颈部皮肤', en: 'Head and neck skin' }, '显示头颈外表面与切口线投影；浅筋膜、颞浅动脉与面神经分支层次需结合局部解剖保护。'],
  arteries_willis_anterior: [{ zh: '大脑动脉环前部', en: 'Anterior circle of Willis' }, '包含连续分段 ICA C1–C7、ACA A1–A3、Heubner 回返动脉、眼动脉及脉络膜前动脉等关键前循环穿支。'],
  arteries_mca_left: [{ zh: '左大脑中动脉', en: 'Left middle cerebral artery' }, '包含连续分段 M1 至 M4 各支与内外侧豆纹动脉穿支，外侧裂分离与夹闭须严密保护前穿质穿支。'],
  arteries_mca_right: [{ zh: '右大脑中动脉', en: 'Right middle cerebral artery' }, '包含连续分段 M1 至 M4 各支与内外侧豆纹动脉穿支，外侧裂分离须分辨跨行支与终末供血支。'],
  arteries_posterior: [{ zh: '椎基底及后循环动脉', en: 'Vertebrobasilar and posterior circulation arteries' }, '包含椎动脉、基底动脉、小脑后下/前下/小脑上动脉及大脑后动脉示意路径，穿支及袢曲存在个体差异。'],
  veins_dural_sinuses: [{ zh: '硬脑膜静脉窦与邻近静脉', en: 'Dural venous sinuses and adjacent veins' }, '包含上矢状窦、直窦、横窦、乙状窦、海绵窦及 Labbé、岩静脉等邻近属支；术前应通过 MRV 或 CTV 评估优势侧回流。'],
  veins_deep_galen: [{ zh: '深静脉与大脑大静脉', en: 'Deep cerebral veins and vein of Galen' }, '大脑内静脉与基底静脉汇入大脑大静脉并延续为直窦，松果体及后第三脑室病变常将其推挤移位。'],
  cn1_olfactory: [{ zh: '嗅球与嗅束', en: 'Olfactory bulbs and tracts' }, '位于前颅底筛板上方与额叶眶面之间，额下及翼点方向抬高额底时需保护嗅束与额底蛛网膜界面。'],
  cn2_optic: [{ zh: '视神经与视交叉', en: 'Optic nerves and chiasm' }, '涵盖视神经管内段、视交叉至视束；鞍旁、鞍上及前床突病灶需重点评估管内延伸、视交叉移位与垂体上动脉血供。'],
  cn3_4_6_ocular: [{ zh: '动眼神经、滑车神经和展神经', en: 'Oculomotor, trochlear and abducens nerves' }, 'CN III 穿行于大脑后动脉与小脑上动脉之间，CN IV 沿小脑幕游离缘入幕，CN VI 经 Dorello 管入海绵窦。'],
  cn5_trigeminal: [{ zh: '三叉神经', en: 'Trigeminal nerve' }, '由脑桥外侧根入区经三叉神经孔进入 Meckel 腔与半月神经节，微血管减压需关注全程及邻近血管。'],
  cn7_8_cpa: [{ zh: '面神经与前庭蜗神经', en: 'Facial and vestibulocochlear nerves' }, '横跨桥小脑角入内听道，面神经通常位于前庭蜗神经前上方，肿瘤推挤可使神经移位至包膜前方或其他方位。'],
  cn9_12_lower: [{ zh: '后组脑神经', en: 'Lower cranial nerves IX to XII' }, '舌咽、迷走与副神经经颈静脉孔出颅，舌下神经经舌下神经管出颅，枕骨大孔及桥小脑角尾侧操作需重点保护。'],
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
  { id: 'pterion', name: { zh: '翼点', en: 'Pterion' }, ras: [70.349589, 32.619315, -17.590597], description: { zh: '额骨、顶骨、颞骨鳞部与蝶骨大翼相接区。', en: 'Junction region of frontal, parietal, squamous temporal and greater sphenoid wing.' }, clinicalSignificance: '前下方邻外侧蝶骨嵴，深面对应外侧裂前点及脑膜中动脉前支走行的骨沟或骨管。' },
  { id: 'mccarty-keyhole', name: { zh: '麦卡蒂关键孔', en: 'McCarty keyhole' }, ras: [60.775565, 61.990651, -22.586921], description: { zh: '位于颞上线下方，额蝶、蝶颧与额颧缝交点后方约 5 至 6 毫米。', en: 'Located below the superior temporal line, about 5 to 6 mm posterior to the frontosphenoid-sphenozygomatic-frontozygomatic junction.' }, clinicalSignificance: '标准额眶开颅关键孔可同时显露前颅窝硬膜上缘与眶骨膜下缘，位置需随额窦与眶顶调整。' },
  { id: 'asterion', name: { zh: '星点', en: 'Asterion' }, ras: [74.134269, -73.151009, -48.683574], description: { zh: '人字缝、顶乳缝及枕乳缝交会区。', en: 'Junction of lambdoid, parietomastoid and occipitomastoid sutures.' }, clinicalSignificance: '多位于横窦下缘至横窦乙状窦移行区附近但变异较大，乙状窦后首孔常置于星点前下方并以 MRV 或 CTV 校核。' },
  { id: 'inion', name: { zh: '枕外隆凸', en: 'Inion' }, ras: [-0.020075, -131.252625, -49.573374], description: { zh: '枕骨鳞部后方外枕隆凸最突出的中线骨性标志。', en: 'Most prominent midline point of the external occipital protuberance.' }, clinicalSignificance: '常位于窦汇体表投影附近或略偏下，上项线大致对应横窦下缘方向，术前需结合静脉影像确认。' },
  { id: 'nasion', name: { zh: '鼻根点', en: 'Nasion' }, ras: [-0.1953, 99.321748, -31.961064], description: { zh: '额鼻缝与正中矢状面交点。', en: 'Midline point of the frontonasal suture.' }, clinicalSignificance: '前中线及前颅窝底水平参照，区别于经鼻自然鼻孔入口；额窦上界与外侧界需术前 CT 确认。' },
  { id: 'ts-junction', name: { zh: '横窦乙状窦交界', en: 'Transverse–sigmoid sinus junction' }, ras: [79.078924, -66.695587, -47.695622], description: { zh: '横窦弯向乙状窦的颅骨外板表面投影参照。', en: 'Outer-skull surface projection of the transition from transverse to sigmoid sinus.' }, clinicalSignificance: '界定乙状窦后骨窗前上缘，骨缝定位存在双侧变异，静脉窦影像优先于纯体表推算。' },
  { id: 'mastoid-tip', name: { zh: '乳突尖', en: 'Mastoid tip' }, ras: [70.010497, -30.050983, -82.339034], description: { zh: '颞骨乳突最下端骨性突起。', en: 'Inferior apex of the mastoid process.' }, clinicalSignificance: '区分乳突尖、乳突导静脉、二腹肌沟与乳突气房；茎乳孔即面神经出颅口位于乳突尖前内侧深部与茎突之间。' },
  { id: 'zygomatic-root', name: { zh: '颧弓根', en: 'Zygomatic root' }, ras: [78.171391, 5.990633, -56.281075], description: { zh: '颧弓后端与颞骨鳞部相接的骨性根部。', en: 'Posterior root of the zygomatic arch at the squamous temporal bone.' }, clinicalSignificance: '指示中颅窝底及外耳道前缘平面，是颞下低位骨窗参照；皮切多沿颧弓上缘耳屏前起止并保护面神经额支。' },
  { id: 'supraorbital-notch', name: { zh: '眶上切迹', en: 'Supraorbital notch' }, ras: [24.930514, 92.982208, -23.742711], description: { zh: '眶上缘内中三分之一交界处眶上神经血管束穿出标志。', en: 'Exit point of the supraorbital neurovascular bundle along the superior orbital rim.' }, clinicalSignificance: '可表现为切迹或闭合骨孔；眉弓切口内端须止于其外侧，并与更内侧的滑车上神经区分保护。' },
  { id: 'bregma', name: { zh: '前囟点', en: 'Bregma' }, ras: [2.143883, 19.889151, 78.250462], description: { zh: '成人冠状缝与矢状缝交点。', en: 'Junction of the coronal and sagittal sutures.' }, clinicalSignificance: '常位于中央沟上端前方约 4.5 至 5 厘米处并辅助前纵裂及经脑室定位，骨缝与上矢状窦边缘可能不完全重合。' },
] satisfies CraniometricLandmark[]

export const HAIRLINE_CONTOUR_RAS: RasPoint3D[] = [
  [0.004149, 89.382383, 47.217169], [7.951265, 89.222616, 47.053691], [15.92542, 88.714807, 46.478245],
  [23.562466, 87.904867, 45.480172], [31.183449, 86.664606, 44.184767], [38.42323, 84.921058, 42.454292],
  [45.252523, 82.440439, 40.110248], [51.535846, 79.370534, 37.509423], [57.573271, 75.902588, 34.77534],
  [63.183842, 72.028345, 31.580682], [68.492542, 68.006941, 27.866792], [73.201248, 63.816663, 23.235337],
  [77.25292, 59.675832, 17.644756], [81.021073, 55.995226, 11.012189], [83.533667, 52.253146, 2.781027],
  [84.886746, 48.569935, -5.624719], [85.82479, 45.029819, -14.107431], [87.353855, 41.680625, -22.205231],
  [88.702661, 37.973681, -29.522668], [89.443695, 33.468661, -35.293363], [90.180201, 28.672616, -39.003928],
  [90.977257, 22.986642, -40.2261], [92.036998, 16.708249, -38.597831], [93.271503, 9.838505, -34.938828],
  [94.818849, 2.727455, -30.478807], [97.830217, -3.935815, -26.974617], [99.871931, -10.594699, -24.802985],
  [100.592467, -16.582689, -25.380348], [99.697853, -22.321324, -28.431829], [97.959648, -27.39659, -33.351985],
  [95.554732, -32.115928, -39.656361], [93.260813, -36.785509, -46.79143], [91.035307, -41.728611, -54.153059],
  [89.00198, -47.014302, -60.865844], [86.240364, -53.153994, -66.609382], [82.007742, -59.440586, -71.164233],
  [77.308883, -65.345784, -74.331156], [71.687425, -70.849261, -76.461028], [66.156948, -75.99108, -78.081149],
  [60.848939, -81.266418, -79.802368], [55.819347, -86.441267, -81.879649], [50.66854, -91.083457, -83.931693],
  [44.746609, -94.752536, -85.896827], [37.991629, -97.33678, -87.838644], [30.959993, -98.909227, -89.80803],
  [23.447078, -99.694805, -91.896729], [15.84214, -100.122171, -93.538066], [7.713575, -99.684402, -94.495729],
  [0.04059, -99.326898, -94.699498], [-7.764818, -99.70108, -94.442634], [-15.782234, -100.048209, -93.433229],
  [-23.501049, -99.709896, -91.736044], [-30.973044, -98.840089, -89.764066], [-37.988725, -97.112604, -87.77192],
  [-44.569883, -94.590605, -85.762309], [-50.528335, -90.938291, -83.823636], [-55.570971, -86.2616, -81.662427],
  [-60.619497, -81.113249, -79.635963], [-66.025034, -75.877036, -77.89606], [-71.522028, -70.717796, -76.30953],
  [-76.966097, -65.295721, -74.254109], [-81.709038, -59.37875, -71.104661], [-85.872602, -53.14053, -66.4969],
  [-88.575102, -47.052053, -60.74188], [-90.784658, -41.721183, -54.044928], [-92.887794, -36.806028, -46.687873],
  [-95.240817, -32.106174, -39.54546], [-97.524429, -27.293488, -33.199033], [-99.36711, -22.379663, -28.25325],
  [-100.191315, -16.687647, -25.343014], [-99.478431, -10.64425, -24.706901], [-97.437776, -4.054125, -26.831062],
  [-94.467246, 2.679255, -30.403555], [-92.861868, 9.808725, -34.891287], [-91.75662, 16.667069, -38.547825],
  [-90.699507, 22.988449, -40.141006], [-89.8741, 28.482347, -38.91827], [-89.045726, 33.357323, -35.188528],
  [-88.366497, 37.880456, -29.477729], [-87.134707, 41.566598, -22.224808], [-85.568158, 44.843633, -14.072229],
  [-84.552237, 48.413656, -5.628723], [-83.270249, 52.144443, 2.775176], [-80.721664, 55.876612, 10.873122],
  [-76.974114, 59.534748, 17.559892], [-72.942715, 63.677918, 23.125611], [-68.270167, 67.866955, 27.727369],
  [-63.028457, 71.912723, 31.471529], [-57.390102, 75.734433, 34.61232], [-51.417316, 79.244261, 37.389483],
  [-45.150311, 82.327697, 39.996148], [-38.387264, 84.80094, 42.324265], [-31.171808, 86.579866, 44.108364],
  [-23.641594, 87.8456, 45.447609], [-15.869407, 88.647085, 46.339436], [-7.94128, 89.288416, 47.07238],
]
