import type { ChallengeQuestion } from '../../types/challenge'

export const LANDMARK_QUESTIONS: ChallengeQuestion[] = [
  {
    id: 'lm-pterion-bones',
    kind: 'single',
    domain: 'landmark',
    difficulty: 1,
    prompt: {
      zh: '翼点是哪四块颅骨交汇形成的标志区域',
      en: 'Which four cranial bones articulate at the pterion',
    },
    options: [
      { id: 'a', label: { zh: '额骨 顶骨 颞骨鳞部 蝶骨大翼', en: 'Frontal parietal squamous temporal and greater wing of sphenoid' } },
      { id: 'b', label: { zh: '额骨 颧骨 颞骨岩部 蝶骨小翼', en: 'Frontal zygomatic petrous temporal and lesser wing of sphenoid' } },
      { id: 'c', label: { zh: '顶骨 枕骨 颞骨乳突部 蝶骨体', en: 'Parietal occipital mastoid temporal and sphenoid body' } },
      { id: 'd', label: { zh: '额骨 鼻骨 筛骨 蝶骨大翼', en: 'Frontal nasal ethmoid and greater wing of sphenoid' } },
    ],
    correctOptionId: 'a',
    explanation: '翼点位于颞窝前部，为额骨、顶骨、颞骨鳞部与蝶骨大翼交汇处，深面紧邻脑膜中动脉前支与外侧裂前部。',
    tags: [
      { zh: '翼点', en: 'Pterion' },
      { zh: '颅骨标志', en: 'Craniometric landmark' },
    ],
    anatomyLink: {
      scenarioId: 'acoma-aneurysm',
      approachId: 'pterional',
      target: { kind: 'structure', structureId: 'skull_vault' },
      revealLandmarks: true,
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'Craniometric Points and Cranial Vault' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'lm-mccarty-keyhole',
    kind: 'single',
    domain: 'landmark',
    difficulty: 2,
    prompt: {
      zh: '眶颧或翼点开颅中经典的 McCarty 关键孔定位后可同时显露哪两个结构界面',
      en: 'Which two compartments does a properly placed McCarty keyhole expose simultaneously',
    },
    options: [
      { id: 'a', label: { zh: '额叶底面硬脑膜与眶骨膜', en: 'Frontal dura and periorbita' } },
      { id: 'b', label: { zh: '颞叶硬膜外与海绵窦外侧壁', en: 'Temporal dura and lateral cavernous wall' } },
      { id: 'c', label: { zh: '小脑幕游离缘与乙状窦前缘', en: 'Tentorial incisura and anterior sigmoid sinus' } },
      { id: 'd', label: { zh: '上矢状窦与桥静脉入口', en: 'Superior sagittal sinus and bridging veins' } },
    ],
    correctOptionId: 'a',
    explanation: 'McCarty 关键孔位于额颧缝后方约 5 至 7 毫米、颞上线下方，跨越眶顶骨板，上半显露额叶硬脑膜，下半显露眶骨膜。',
    tags: [
      { zh: '关键孔', en: 'McCarty keyhole' },
      { zh: '眶颧入路', en: 'Orbitozygomatic approach' },
    ],
    anatomyLink: {
      scenarioId: 'basilar-apex-aneurysm',
      approachId: 'orbitozygomatic',
      target: { kind: 'structure', structureId: 'skull_base' },
      revealLandmarks: true,
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Orbitozygomatic Craniotomy', chapterOrTopic: 'Keyhole Placement' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'lm-asterion-ts-junction',
    kind: 'single',
    domain: 'landmark',
    difficulty: 1,
    prompt: {
      zh: '乙状窦后入路定位战略钻孔时，星点最常对应哪一静脉窦结构邻区',
      en: 'In a retrosigmoid craniotomy, which venous sinus landmark lies closest to the asterion',
    },
    options: [
      { id: 'a', label: { zh: '横窦与乙状窦交界区', en: 'Transverse sigmoid sinus junction' } },
      { id: 'b', label: { zh: '窦汇正中下方', en: 'Inferior border of torcula' } },
      { id: 'c', label: { zh: '岩上窦与海绵窦交界', en: 'Superior petrosal cavernous junction' } },
      { id: 'd', label: { zh: '上矢状窦中后三分之一交界', en: 'Posterior third of superior sagittal sinus' } },
    ],
    correctOptionId: 'a',
    explanation: '星点由顶骨、枕骨与颞骨乳突部交汇形成，通常投影于横窦远段或横窦乙状窦交界处上方，战略孔需向其前下方安全偏置。',
    tags: [
      { zh: '星点', en: 'Asterion' },
      { zh: '横窦乙状窦交界', en: 'Transverse sigmoid junction' },
    ],
    anatomyLink: {
      scenarioId: 'cpa-vestibular-schwannoma',
      approachId: 'retrosigmoid',
      target: { kind: 'part', structureId: 'veins_dural_sinuses', partId: 'veins_dural_sinuses::right-sigmoid-sinus' },
      revealLandmarks: true,
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Posterior Cranial Fossa' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'lm-ribas-asyp',
    kind: 'single',
    domain: 'landmark',
    difficulty: 2,
    prompt: {
      zh: 'Ribas 沟回标志点中的外侧裂前点 ASyP 在颅表主要对应哪一解剖方位',
      en: 'What does the Ribas anterior sylvian point ASyP localize on the cortical surface',
    },
    options: [
      { id: 'a', label: { zh: '外侧裂前升支与水平支基部三角岛盖区', en: 'Base of the triangular operculum where anterior sylvian rami arise' } },
      { id: 'b', label: { zh: '中央沟上端与半球上缘交界', en: 'Superior junction of central sulcus and hemispheric border' } },
      { id: 'c', label: { zh: '顶枕沟与人字缝交界', en: 'Parieto-occipital sulcus at the lambdoid suture' } },
      { id: 'd', label: { zh: '颞下沟后端与星点交界', en: 'Posterior inferior temporal sulcus near asterion' } },
    ],
    correctOptionId: 'a',
    explanation: '外侧裂前点 ASyP 位于眶额裂与三角部交界处，深面正对外侧裂前池与岛叶前限，是经外侧裂分离的经典起点参照。',
    tags: [
      { zh: 'Ribas 沟回点', en: 'Ribas sulcal keypoints' },
      { zh: '外侧裂', en: 'Sylvian fissure' },
    ],
    anatomyLink: {
      scenarioId: 'cortical-sylvian-avm',
      approachId: 'transsylvian-insular',
      target: { kind: 'part', structureId: 'cortex_right', partId: 'cortex_right::right-insular-lobe' },
      revealSulcalKeypoints: true,
    },
    references: [
      { source: 'Journal article', title: 'Ribas et al. Neurosurgery 2006', chapterOrTopic: 'Surgical Anatomy of Microneurosurgical Sulcal Key Points' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'lm-ribas-srp-bregma',
    kind: 'single',
    domain: 'landmark',
    difficulty: 2,
    prompt: {
      zh: '根据颅骨体表测量规律，中央沟上点 SRP 一般位于前囟 Bregma 后方约多少厘米',
      en: 'Approximately how far posterior to the bregma is the superior rolandic point SRP typically located',
    },
    options: [
      { id: 'a', label: { zh: '约 5 厘米', en: 'Approximately 5 cm' } },
      { id: 'b', label: { zh: '约 1.5 厘米', en: 'Approximately 1.5 cm' } },
      { id: 'c', label: { zh: '约 9 厘米', en: 'Approximately 9 cm' } },
      { id: 'd', label: { zh: '位于前囟前方 2 厘米', en: '2 cm anterior to bregma' } },
    ],
    correctOptionId: 'a',
    explanation: '经典颅骨测量与 Ribas 脑沟关键点定位中，中央沟上端在中线旁通常位于前囟后方约 5 厘米处，矢状窦旁开颅须避让此区运动皮质与桥静脉。',
    tags: [
      { zh: '中央沟上点', en: 'Superior rolandic point' },
      { zh: '前囟', en: 'Bregma' },
    ],
    anatomyLink: {
      scenarioId: 'parasagittal-falcine',
      approachId: 'transcortical-convexity',
      target: { kind: 'part', structureId: 'cortex_right', partId: 'cortex_right::right-frontal-lobe' },
      revealSulcalKeypoints: true,
    },
    references: [
      { source: 'Journal article', title: 'Ribas et al. Neurosurgery 2006', chapterOrTopic: 'Superior Rolandic Point Localization' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'lm-zygomatic-root-floor',
    kind: 'single',
    domain: 'landmark',
    difficulty: 2,
    prompt: {
      zh: '颞下入路开颅时，颧弓根部上缘通常直接提示哪一颅底解剖平面',
      en: 'During a subtemporal craniotomy, what intracranial plane is indicated by the superior border of the zygomatic root',
    },
    options: [
      { id: 'a', label: { zh: '中颅窝底硬脑膜最低平齐线', en: 'Inferior floor level of the middle cranial fossa' } },
      { id: 'b', label: { zh: '外侧裂主干高度', en: 'Level of the main sylvian stem' } },
      { id: 'c', label: { zh: '横窦窦汇最低水平', en: 'Inferior margin of the torcula' } },
      { id: 'd', label: { zh: '前颅窝筛板平面', en: 'Cribriform plate plane of anterior fossa' } },
    ],
    correctOptionId: 'a',
    explanation: '颧弓根与外耳道上嵴向后连线基本平行于中颅窝底，开颅骨窗下缘及颞鳞咬平须尽量贴近颧弓根水平，以减少颞叶牵拉。',
    tags: [
      { zh: '颧弓根', en: 'Zygomatic root' },
      { zh: '中颅窝底', en: 'Middle cranial fossa floor' },
    ],
    anatomyLink: {
      scenarioId: 'basilar-apex-aneurysm',
      approachId: 'subtemporal',
      target: { kind: 'structure', structureId: 'skull_base' },
      revealLandmarks: true,
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Subtemporal Approach', chapterOrTopic: 'Zygomatic Root and Middle Fossa Floor' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'lm-inion-torcula',
    kind: 'boolean',
    domain: 'landmark',
    difficulty: 1,
    prompt: {
      zh: '判断正误：枕外隆凸体表顶点与深面窦汇完全一一对应，枕下开颅钻孔可直接沿隆凸中线正中下钻',
      en: 'True or false: The external occipital protuberance inion directly and symmetrically overlies the torcula, making midline drilling over it safe',
    },
    options: [
      { id: 'true', label: { zh: '正确', en: 'True' } },
      { id: 'false', label: { zh: '错误', en: 'False' } },
    ],
    correctOptionId: 'false',
    explanation: '枕外隆凸仅提示窦汇大致位置，窦汇及其优势横窦常存在解剖偏斜且高度略有差异，钻孔应偏离隆凸下缘以防撕裂窦汇。',
    tags: [
      { zh: '枕外隆凸', en: 'Inion' },
      { zh: '窦汇', en: 'Torcula' },
    ],
    anatomyLink: {
      scenarioId: 'pineal-posterior-3v',
      approachId: 'supracerebellar-infratentorial',
      target: { kind: 'part', structureId: 'veins_dural_sinuses', partId: 'veins_dural_sinuses::straight-sinus' },
      revealLandmarks: true,
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'Suboccipital Surface and Venous Sinuses' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'lm-pineal-sulcal-landmark',
    kind: 'single',
    domain: 'landmark',
    difficulty: 2,
    prompt: {
      zh: '枕下或经幕手术显露深部结构时，松果体主要位于哪一脑池与深静脉结构腹下方',
      en: 'Which cistern and deep venous landmark lie immediately superior and posterior to the pineal gland',
    },
    options: [
      { id: 'a', label: { zh: '四叠体池与大脑大静脉腹下方', en: 'Quadrigeminal cistern beneath the vein of Galen' } },
      { id: 'b', label: { zh: '脚间池与基底动脉顶端上方', en: 'Interpeduncular cistern above basilar apex' } },
      { id: 'c', label: { zh: '桥前池与岩上窦内侧', en: 'Prepontine cistern medial to superior petrosal sinus' } },
      { id: 'd', label: { zh: '终板池与前交通动脉后方', en: 'Lamina terminalis cistern behind anterior communicating artery' } },
    ],
    correctOptionId: 'a',
    explanation: '松果体位于四叠体池前部、第三脑室后壁，背上方紧邻大脑内静脉汇合形成的大脑大静脉与直窦前端。',
    tags: [
      { zh: '松果体', en: 'Pineal gland' },
      { zh: '大脑大静脉', en: 'Vein of Galen' },
    ],
    anatomyLink: {
      scenarioId: 'pineal-posterior-3v',
      approachId: 'supracerebellar-infratentorial',
      target: { kind: 'structure', structureId: 'pineal' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Pineal Region' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'lm-mastoid-tip-foramen-magnum',
    kind: 'single',
    domain: 'landmark',
    difficulty: 2,
    prompt: {
      zh: '远外侧入路显露枕骨大孔腹外侧时，乳突尖深面紧邻哪一颈椎横突标志',
      en: 'In a far-lateral exposure, which cervical lateral process sits directly deep and inferior to the mastoid tip',
    },
    options: [
      { id: 'a', label: { zh: '寰椎 C1 横突', en: 'Transverse process of C1 atlas' } },
      { id: 'b', label: { zh: '枢椎 C2 棘突', en: 'Spinous process of C2 axis' } },
      { id: 'c', label: { zh: '第 4 颈椎椎体前缘', en: 'Anterior body of C4 vertebra' } },
      { id: 'd', label: { zh: '颈静脉孔内侧岩骨尖', en: 'Petrous apex medial to jugular foramen' } },
    ],
    correctOptionId: 'a',
    explanation: '寰椎 C1 横突宽大且偏外，位于乳突尖内下方约 1 厘米处，是枕下三角分离时定位椎动脉 V3 段的可靠骨性标志。',
    tags: [
      { zh: '寰椎 C1', en: 'C1 atlas' },
      { zh: '远外侧入路', en: 'Far-lateral approach' },
    ],
    anatomyLink: {
      scenarioId: 'foramen-magnum-ventral',
      approachId: 'far-lateral',
      target: { kind: 'part', structureId: 'cervical_spine', partId: 'cervical_spine::c1-atlas' },
      revealLandmarks: true,
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Far-Lateral Approach' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'lm-nasion-frontal-sinus',
    kind: 'boolean',
    domain: 'landmark',
    difficulty: 1,
    prompt: {
      zh: '判断正误：鼻根点 Nasion 与眶上切迹连线高度附近是前颅底额窦常见气化分布区，经额底低位开颅须术前核对 CT 额窦边界',
      en: 'True or false: The region between the nasion and supraorbital notch frequently houses pneumatized frontal sinus air cells requiring preoperative CT boundary review',
    },
    options: [
      { id: 'true', label: { zh: '正确', en: 'True' } },
      { id: 'false', label: { zh: '错误', en: 'False' } },
    ],
    correctOptionId: 'true',
    explanation: '额窦高度、宽度个体差异很大，常延伸过眶上切迹内侧，眉弓或单侧额下低位开颅前核对薄层骨窗可提前制定封闭与颅底重建预案。',
    tags: [
      { zh: '额下入路', en: 'Subfrontal approach' },
      { zh: '鼻根点', en: 'Nasion' },
    ],
    anatomyLink: {
      scenarioId: 'sellar-tuberculum',
      approachId: 'subfrontal',
      target: { kind: 'structure', structureId: 'skull_base' },
      revealLandmarks: true,
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Subfrontal and Supraorbital Approaches', chapterOrTopic: 'Frontal Sinus Management' },
    ],
    reviewStatus: 'draft',
  },
]
