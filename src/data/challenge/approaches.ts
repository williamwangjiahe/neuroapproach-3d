import type { ChallengeQuestion } from '../../types/challenge'

export const APPROACH_QUESTIONS: ChallengeQuestion[] = [
  {
    id: 'app-kawase-triangle-border',
    kind: 'single',
    domain: 'approach',
    difficulty: 2,
    prompt: {
      zh: '颞下岩前 Kawase 入路磨除岩尖骨质时，Kawase 三角的外侧界解剖标志是哪一项',
      en: 'Which landmark forms the lateral border of Kawase triangle during anterior petrosectomy',
    },
    options: [
      { id: 'a', label: { zh: '岩浅大神经', en: 'Greater superficial petrosal nerve' } },
      { id: 'b', label: { zh: '弓状隆起', en: 'Arcuate eminence' } },
      { id: 'c', label: { zh: '岩上窦', en: 'Superior petrosal sinus' } },
      { id: 'd', label: { zh: '三叉神经眼支', en: 'Ophthalmic nerve' } },
    ],
    correctOptionId: 'a',
    explanation: 'Kawase 菱形区外侧界为岩浅大神经，后外侧界为弓状隆起，前内侧界为三叉神经下颌支后缘，内侧界为岩上窦与岩嵴，深方可安全避开岩段颈内动脉与耳蜗。',
    tags: [
      { zh: 'Kawase 入路', en: 'Kawase approach' },
      { zh: '梅克尔腔硬膜囊', en: 'Meckel cave dura' },
    ],
    anatomyLink: {
      scenarioId: 'petroclival-tentorial',
      approachId: 'subtemporal-kawase',
      target: { kind: 'part', structureId: 'dura_falx_tentorium', partId: 'dura_falx_tentorium::right-meckel-cave-dura' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Temporal Bone and Transtemporal Approaches' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'app-oz-vs-pterional',
    kind: 'single',
    domain: 'approach',
    difficulty: 2,
    prompt: {
      zh: '相比常规翼点入路，眶颧入路切除眶上缘与颧弓的主要生物力学优势是什么',
      en: 'What is the primary geometric advantage of removing the orbital rim and zygomatic arch in an orbitozygomatic approach compared with a standard pterional craniotomy',
    },
    options: [
      { id: 'a', label: { zh: '增加由下向上的仰视工作角并缩短至脚间池深度', en: 'Increases inferior-to-superior viewing trajectory and shortens working distance to the interpeduncular cistern' } },
      { id: 'b', label: { zh: '完全避免磨除蝶骨嵴即可显露中线斜坡', en: 'Exposes the midline clivus without sphenoid ridge drilling' } },
      { id: 'c', label: { zh: '直接经幕下显露颈静脉孔下组脑神经', en: 'Provides infratentorial access to the lower cranial nerves' } },
      { id: 'd', label: { zh: '完全免除分开外侧裂的步骤', en: 'Eliminates the need for sylvian fissure dissection in all cases' } },
    ],
    correctOptionId: 'a',
    explanation: '去除了眶上缘与颧弓阻挡后，显微镜可获得更低位的由下向上视角，直视高位基底动脉分叉、脚间池及鞍上高位延伸肿瘤，显著减少额颞叶牵拉。',
    tags: [
      { zh: '眶颧入路', en: 'Orbitozygomatic approach' },
      { zh: '基底动脉顶端动脉瘤', en: 'Basilar apex aneurysm' },
    ],
    anatomyLink: {
      scenarioId: 'basilar-apex-aneurysm',
      approachId: 'orbitozygomatic',
      target: { kind: 'part', structureId: 'arteries_posterior', partId: 'arteries_posterior::basilar-artery' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Orbitozygomatic Craniotomy', chapterOrTopic: 'Indications and Operative Angles' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'app-lso-hernesniemi',
    kind: 'single',
    domain: 'approach',
    difficulty: 2,
    prompt: {
      zh: 'Hernesniemi 经典眶上外侧入路相比传统翼点入路的典型改良特征是哪一项',
      en: 'Which operative feature distinguishes Hernesniemi lateral supraorbital approach from a classic pterional craniotomy',
    },
    options: [
      { id: 'a', label: { zh: '单孔小骨瓣更偏前上方，仅作单层肌皮瓣且更少暴露颞肌下部', en: 'Single-burr-hole more anterior-superior flap with single-layer myocutaneous reflection and minimal temporalis dissection' } },
      { id: 'b', label: { zh: '常规切除颧弓并广泛磨除岩尖至内听道', en: 'Routine zygomatic osteotomy combined with extensive anterior petrosectomy' } },
      { id: 'c', label: { zh: '必须双侧开颅并结扎上矢状窦前三分之一', en: 'Requires bilateral craniotomy with anterior superior sagittal sinus ligation' } },
      { id: 'd', label: { zh: '切口起自乳突尖后方沿耳后向下弧行', en: 'Begins posterior to the mastoid tip and curves inferiorly behind the ear' } },
    ],
    correctOptionId: 'a',
    explanation: '眶上外侧入路切口短、骨窗偏额颞前上、单钻孔成形，在保持对前交通复合体与鞍区良好显露的同时明显缩短开颅与关颅时间。',
    tags: [
      { zh: '眶上外侧入路', en: 'Lateral supraorbital approach' },
      { zh: '前交通动脉瘤', en: 'Anterior communicating artery aneurysm' },
    ],
    anatomyLink: {
      scenarioId: 'acoma-aneurysm',
      approachId: 'lateral-supraorbital',
      target: { kind: 'part', structureId: 'arteries_willis_anterior', partId: 'arteries_willis_anterior::acoma' },
    },
    references: [
      { source: 'Journal article', title: 'Hernesniemi et al. Surg Neurol 2005', chapterOrTopic: 'Lateral Supraorbital Approach as an Alternative to Pterional' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'app-trauma-rqm-ear',
    kind: 'boolean',
    domain: 'approach',
    difficulty: 1,
    prompt: {
      zh: '判断正误：创伤大骨瓣去骨瓣减压术中，骨窗下缘与颞骨咬平区应控制在耳郭附着根部上方与颧弓根水平，同时骨窗须完全包纳于问号皮瓣之内',
      en: 'True or false: In a trauma decompressive hemicraniectomy, the inferior bone flap margin should remain above the auricular attachment root while staying completely inside the scalp flap',
    },
    options: [
      { id: 'true', label: { zh: '正确', en: 'True' } },
      { id: 'false', label: { zh: '错误', en: 'False' } },
    ],
    correctOptionId: 'true',
    explanation: '骨窗若超出皮瓣蒂部下缘或过度下延至耳郭附着根部以下，不仅加重颞下软组织与面神经损伤，还无法完成有效颞底减压并破坏皮瓣血供。',
    tags: [
      { zh: '标准创伤大骨瓣', en: 'Standard trauma hemicraniectomy' },
      { zh: '耳郭附着根部', en: 'Auricular attachment root' },
    ],
    anatomyLink: {
      scenarioId: 'trauma-sdh-malignant-mca',
      approachId: 'trauma-hemispheric-flap',
      target: { kind: 'structure', structureId: 'skull_vault' },
    },
    references: [
      { source: 'Guideline', title: 'BTF Guidelines for Severe Traumatic Brain Injury', chapterOrTopic: 'Decompressive Craniectomy' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'app-scit-corridor',
    kind: 'single',
    domain: 'approach',
    difficulty: 2,
    prompt: {
      zh: '幕下小脑上入路处理松果体区病变时，手术走廊沿哪一自然解剖间隙推进',
      en: 'Which natural anatomical corridor is utilized by the supracerebellar infratentorial approach to the pineal region',
    },
    options: [
      { id: 'a', label: { zh: '小脑上表面与小脑幕下表面之间的小脑上池间隙', en: 'Space between superior cerebellar surface and inferior tentorial surface' } },
      { id: 'b', label: { zh: '经胼胝体压部直接穿过大脑镰下方', en: 'Through the splenium directly across the inferior falx' } },
      { id: 'c', label: { zh: '经小脑延髓裂穿出第四脑室顶', en: 'Through the cerebellomedullary fissure and fourth ventricle roof' } },
      { id: 'd', label: { zh: '经外侧裂向后下穿过岛叶深部', en: 'Posteriorly through the sylvian fissure and deep insula' } },
    ],
    correctOptionId: 'a',
    explanation: 'SCIT 利用重力使小脑自然下垂，沿小脑幕下方与小脑上表面之间直达四叠体池，通常把大脑大静脉留在肿瘤上方受保护位置。',
    tags: [
      { zh: '幕下小脑上入路', en: 'Supracerebellar infratentorial approach' },
      { zh: '小脑幕', en: 'Tentorium cerebelli' },
    ],
    anatomyLink: {
      scenarioId: 'pineal-posterior-3v',
      approachId: 'supracerebellar-infratentorial',
      target: { kind: 'part', structureId: 'dura_falx_tentorium', partId: 'dura_falx_tentorium::tentorium-cerebelli' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Supracerebellar Infratentorial Approach', chapterOrTopic: 'Corridor and Venous Preservation' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'app-endonasal-sellaborder',
    kind: 'single',
    domain: 'approach',
    difficulty: 2,
    prompt: {
      zh: '内镜经鼻蝶入路切除鞍区或鞍结节病变时，手术通道在颈内动脉之间的横向安全工作宽度的核心限制结构是什么',
      en: 'What structure primarily defines the lateral bony and dural working limit during an endoscopic endonasal sellar exposure',
    },
    options: [
      { id: 'a', label: { zh: '双侧颈内动脉海绵窦段与海绵间窦', en: 'Bilateral cavernous internal carotid arteries' } },
      { id: 'b', label: { zh: '双侧滑车神经与岩上窦', en: 'Bilateral trochlear nerves and superior petrosal sinus' } },
      { id: 'c', label: { zh: '双侧乙状窦与星点', en: 'Bilateral sigmoid sinuses and asterion' } },
      { id: 'd', label: { zh: '双侧豆纹动脉外侧干', en: 'Lateral lenticulostriate arteries' } },
    ],
    correctOptionId: 'a',
    explanation: '蝶窦后壁颈内动脉隆起构成经鼻蝶鞍底磨骨最重要的外侧安全红线，扩展经鼻至海绵窦或岩斜区前必须明确双侧 ICA 走形。',
    tags: [
      { zh: '内镜经鼻蝶入路', en: 'Endoscopic endonasal approach' },
      { zh: '颈内动脉海绵窦段', en: 'Cavernous ICA' },
    ],
    anatomyLink: {
      scenarioId: 'sellar-tuberculum',
      approachId: 'endoscopic-endonasal',
      target: { kind: 'part', structureId: 'arteries_willis_anterior', partId: 'arteries_willis_anterior::right-ica-c4-cavernous' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Endoscopic Endonasal Transsphenoidal Approach', chapterOrTopic: 'Sellar and Parasellar Boundaries' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'app-far-lateral-condyle',
    kind: 'single',
    domain: 'approach',
    difficulty: 3,
    prompt: {
      zh: '远外侧入路显露枕骨大孔腹侧与下斜坡病灶时，限制对延髓腹侧正中区视野的核心骨性挡板是哪一部分',
      en: 'In the far-lateral approach, which bony structure acts as the main obstacle restricting an oblique view anterior to the ventral medulla',
    },
    options: [
      { id: 'a', label: { zh: '枕骨髁后内侧三分之一至二分之一', en: 'Posteromedial occipital condyle' } },
      { id: 'b', label: { zh: '乳突气房顶壁与鼓室盖', en: 'Tegmen tympani and mastoid roof' } },
      { id: 'c', label: { zh: '枕外隆凸下方枕骨外嵴', en: 'External occipital crest' } },
      { id: 'd', label: { zh: 'C2 枢椎齿突尖端', en: 'Tip of the C2 odontoid process' } },
    ],
    correctOptionId: 'a',
    explanation: '适度磨除枕骨髁后内侧三分之一可在不破坏颅颈交界稳定性的前提下大幅拓宽延髓腹侧工作角；磨除超过二分之一则须评估枕颈融合需求。',
    tags: [
      { zh: '远外侧入路', en: 'Far-lateral approach' },
      { zh: '枕骨大孔腹侧', en: 'Ventral foramen magnum' },
    ],
    anatomyLink: {
      scenarioId: 'foramen-magnum-ventral',
      approachId: 'far-lateral',
      target: { kind: 'part', structureId: 'brainstem', partId: 'brainstem::medulla' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'Far-Lateral and Transcondylar Approaches' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'app-anterior-interhemispheric-crossing',
    kind: 'boolean',
    domain: 'approach',
    difficulty: 2,
    prompt: {
      zh: '判断正误：前纵裂入路开颅骨窗通常需要适度跨越中线至对侧以牵开大脑镰并紧贴上矢状窦内缘获得垂直操作视角',
      en: 'True or false: An anterior interhemispheric bone flap typically crosses slightly over the midline to allow falcine retraction directly along the sagittal sinus margin',
    },
    options: [
      { id: 'true', label: { zh: '正确', en: 'True' } },
      { id: 'false', label: { zh: '错误', en: 'False' } },
    ],
    correctOptionId: 'true',
    explanation: '骨窗适当越过中线约 1 厘米可在严密保护上矢状窦的基础上顺畅显露并牵拉大脑镰下缘，防止单侧骨窗内侧缘阻挡纵裂深部视线。',
    tags: [
      { zh: '前纵裂入路', en: 'Anterior interhemispheric approach' },
      { zh: '上矢状窦', en: 'Superior sagittal sinus' },
    ],
    anatomyLink: {
      scenarioId: 'parasagittal-falcine',
      approachId: 'anterior-interhemispheric',
      target: { kind: 'part', structureId: 'dura_falx_tentorium', partId: 'dura_falx_tentorium::falx-cerebri' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Anterior Interhemispheric Approach', chapterOrTopic: 'Craniotomy Across the Midline' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'app-subtemporal-insular-vs-kawase',
    kind: 'single',
    domain: 'approach',
    difficulty: 2,
    prompt: {
      zh: '面对岛叶后下方与颞叶内侧海马旁回病灶时，若不经外侧裂而选择经颞底备选通道，应首选哪一种标准术式而非磨除岩尖',
      en: 'When selecting a basal temporal alternative for medial temporal and hippocampal lesions without anterior petrosectomy, which standard approach is indicated',
    },
    options: [
      { id: 'a', label: { zh: '经典颞下入路', en: 'Subtemporal approach' } },
      { id: 'b', label: { zh: '颞下岩前 Kawase 入路', en: 'Subtemporal Kawase anterior petrosectomy' } },
      { id: 'c', label: { zh: '枕下正中入路', en: 'Midline suboccipital approach' } },
      { id: 'd', label: { zh: '眶上外侧入路', en: 'Lateral supraorbital approach' } },
    ],
    correctOptionId: 'a',
    explanation: '岛叶与颞叶内侧病变仅需经典颞下入路经底面到达环池与海马旁回；颞下岩前 Kawase 入路专用于向后下磨除岩尖以显露岩斜区与中上斜坡腹外侧。',
    tags: [
      { zh: '颞下入路', en: 'Subtemporal approach' },
      { zh: '岛叶颞内侧', en: 'Insular and medial temporal' },
    ],
    anatomyLink: {
      scenarioId: 'insular-medial-temporal',
      approachId: 'subtemporal',
      target: { kind: 'part', structureId: 'hippocampus_right', partId: 'hippocampus_right::hippocampus' },
    },
    references: [
      { source: 'Textbook', title: 'Youmans and Winn Neurological Surgery', chapterOrTopic: 'Approaches to the Medial Temporal Lobe' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'app-retrosigmoid-sinus-skeleton',
    kind: 'boolean',
    domain: 'approach',
    difficulty: 1,
    prompt: {
      zh: '判断正误：乙状窦后入路完成骨窗成形后，充分磨除显露横窦下缘与乙状窦后缘蓝色硬膜移行带可最大限度减少对小脑半球的牵拉',
      en: 'True or false: Skeletonizing the inferior margin of the transverse sinus and posterior margin of the sigmoid sinus during a retrosigmoid approach minimizes cerebellar retraction',
    },
    options: [
      { id: 'true', label: { zh: '正确', en: 'True' } },
      { id: 'false', label: { zh: '错误', en: 'False' } },
    ],
    correctOptionId: 'true',
    explanation: '若骨窗外侧未抵近乙状窦后缘或上缘未达横窦下缘，硬膜悬吊后仍会形成骨檐遮挡桥小脑角，导致术者被迫过度向内后牵拉小脑。',
    tags: [
      { zh: '乙状窦后入路', en: 'Retrosigmoid approach' },
      { zh: '乙状窦', en: 'Sigmoid sinus' },
    ],
    anatomyLink: {
      scenarioId: 'cpa-vestibular-schwannoma',
      approachId: 'retrosigmoid',
      target: { kind: 'part', structureId: 'veins_dural_sinuses', partId: 'veins_dural_sinuses::right-sigmoid-sinus' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Retrosigmoid Craniotomy', chapterOrTopic: 'Sinus Skeletonization' },
    ],
    reviewStatus: 'draft',
  },
]
