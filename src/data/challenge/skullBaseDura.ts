import type { ChallengeQuestion } from '../../types/challenge'

export const SKULL_BASE_DURA_QUESTIONS: ChallengeQuestion[] = [
  {
    id: 'sbd-dorello-cn6',
    kind: 'single',
    domain: 'relation',
    difficulty: 2,
    prompt: {
      zh: '展神经 CN VI 自脑桥延髓沟发出后穿经斜坡硬膜进入海绵窦内侧，其跨越岩斜交界的经典硬膜纤维骨管称为什么',
      en: 'Through which osteofibrous conduit does the abducens nerve CN VI pass at the petroclival junction before entering the cavernous sinus',
    },
    options: [
      { id: 'a', label: { zh: 'Dorello 管，紧邻岩蝶韧带下方', en: 'Dorello canal beneath the petrosphenoidal ligament' } },
      { id: 'b', label: { zh: 'Alcock 管与梅克尔腔顶端', en: 'Meckel cave apex alone' } },
      { id: 'c', label: { zh: '视神经管外侧硬膜褶皱', en: 'Optic strut canal lateral fold' } },
      { id: 'd', label: { zh: '舌下神经管前内侧缘', en: 'Hypoglossal canal anterior border' } },
    ],
    correctOptionId: 'a',
    explanation: '展神经穿入斜坡硬膜后沿岩蝶韧带即 Gruber 韧带下方的 Dorello 管进入海绵窦，紧贴 ICA 外侧壁，岩斜脑膜瘤与斜坡手术须于韧带下方及岩尖区警惕保护。',
    tags: [
      { zh: '展神经', en: 'Abducens nerve' },
      { zh: '斜坡硬膜', en: 'Clival dura' },
    ],
    anatomyLink: {
      scenarioId: 'petroclival-tentorial',
      approachId: 'subtemporal-kawase',
      target: { kind: 'part', structureId: 'cn3_4_6_ocular', partId: 'cn3_4_6_ocular::right-cn-vi-abducens' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Cavernous Sinus and Petroclival Region' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'sbd-cavernous-wall-nerves',
    kind: 'single',
    domain: 'relation',
    difficulty: 2,
    prompt: {
      zh: '自上而下排列于海绵窦外侧壁硬膜层间的脑神经顺序正确的是哪一组',
      en: 'Which superior-to-inferior sequence of cranial nerves travels within the lateral wall of the cavernous sinus',
    },
    options: [
      { id: 'a', label: { zh: '动眼神经 滑车神经 三叉神经眼支与上颌支', en: 'Oculomotor trochlear ophthalmic V1 and maxillary V2' } },
      { id: 'b', label: { zh: '展神经 动眼神经 视神经与嗅束', en: 'Abducens oculomotor optic and olfactory' } },
      { id: 'c', label: { zh: '三叉神经下颌支 面神经 滑车神经', en: 'Mandibular V3 facial and trochlear' } },
      { id: 'd', label: { zh: '滑车神经 展神经 前庭蜗神经', en: 'Trochlear abducens and vestibulocochlear' } },
    ],
    correctOptionId: 'a',
    explanation: '海绵窦外侧壁由上至下依次为 CN III、CN IV、V1 及 V2 部分走行；展神经 CN VI 与颈内动脉 C4 段位于海绵窦腔隙内部而非外侧壁层间。',
    tags: [
      { zh: '海绵窦硬膜壁', en: 'Cavernous sinus dural wall' },
      { zh: '颅底脑神经', en: 'Skull base cranial nerves' },
    ],
    anatomyLink: {
      scenarioId: 'trigeminal-schwannoma',
      approachId: 'modified-subtemporal',
      target: { kind: 'part', structureId: 'dura_falx_tentorium', partId: 'dura_falx_tentorium::right-cavernous-sinus-dural-wall' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Cavernous Sinus' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'sbd-meckel-cave-peeling',
    kind: 'single',
    domain: 'relation',
    difficulty: 3,
    prompt: {
      zh: '经颅中窝硬膜间剥离显露梅克尔腔与海绵窦外侧壁时，解剖中颅窝硬膜固有层与神经鞘膜壁层的标准界面位于何处',
      en: 'During middle fossa interdural peeling to expose Meckel cave and the lateral cavernous wall, which plane is dissected',
    },
    options: [
      { id: 'a', label: { zh: '颞叶硬脑膜外层即颅底骨膜层与包裹三叉神经及海绵窦的内层硬膜之间', en: 'Between the temporal meningeal outer dural layer and the inner epineurial dural sheath over V2 and V3' } },
      { id: 'b', label: { zh: '直接切开颞叶软脑膜经海马沟向外剥离', en: 'Through the temporal pia mater lateral to the hippocampus' } },
      { id: 'c', label: { zh: '从岩上窦腔内部直接切入内听道', en: 'Inside the lumen of the superior petrosal sinus' } },
      { id: 'd', label: { zh: '经小脑幕下方沿脑桥腹侧向上钝性推剥', en: 'Infratentorially along the ventral pons' } },
    ],
    correctOptionId: 'a',
    explanation: '沿卵圆孔、圆孔及三叉神经压迹后缘切开固有外层骨膜性硬膜与内层神经鞘膜间的硬膜间界面，可无血进入并完整保留 V1 至 V3 与半月节。',
    tags: [
      { zh: '梅克尔腔硬膜囊', en: 'Meckel cave dura' },
      { zh: '三叉神经鞘瘤', en: 'Trigeminal schwannoma' },
    ],
    anatomyLink: {
      scenarioId: 'trigeminal-schwannoma',
      approachId: 'subtemporal-kawase',
      target: { kind: 'part', structureId: 'cn5_trigeminal', partId: 'cn5_trigeminal::right-cn-v-root-and-meckel-cave' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Trigeminal Schwannoma and Middle Fossa Peeling', chapterOrTopic: 'Interdural Exposure' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'sbd-dandy-vein-sps',
    kind: 'single',
    domain: 'relation',
    difficulty: 2,
    prompt: {
      zh: '乙状窦后入路向桥小脑角上部及三叉神经池推进时，三叉神经外上方常见哪一支连接小脑半球与岩上窦的静脉干',
      en: 'Which prominent venous complex courses superior and lateral to the trigeminal root into the superior petrosal sinus during a retrosigmoid approach',
    },
    options: [
      { id: 'a', label: { zh: '岩上静脉复合体即 Dandy 静脉', en: 'Superior petrosal vein of Dandy' } },
      { id: 'b', label: { zh: 'Labbé 吻合静脉', en: 'Vein of Labbe' } },
      { id: 'c', label: { zh: 'Trolard 上吻合静脉', en: 'Vein of Trolard' } },
      { id: 'd', label: { zh: '透明隔静脉', en: 'Septal vein' } },
    ],
    correctOptionId: 'a',
    explanation: 'Dandy 岩上静脉汇集桥脑外侧、小脑岩面及中脚静脉回流至岩上窦；盲目电凝主干有诱发小脑及脑干静脉性梗死风险，应锐性游离并绕行或仅按分支评估保留。',
    tags: [
      { zh: '岩上静脉', en: 'Superior petrosal vein' },
      { zh: '岩上窦', en: 'Superior petrosal sinus' },
    ],
    anatomyLink: {
      scenarioId: 'mvd-tn-hfs',
      approachId: 'retrosigmoid',
      target: { kind: 'part', structureId: 'veins_dural_sinuses', partId: 'veins_dural_sinuses::right-dandy-vein' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'Venous Anatomy of the Posterior Fossa' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'sbd-monro-foramen-bounds',
    kind: 'single',
    domain: 'relation',
    difficulty: 2,
    prompt: {
      zh: '经纵裂经胼胝体进入侧脑室后，识别室间孔 Monro 孔前后边界的标志结构组合是哪一项',
      en: 'Which two structures form the anterior-superior and posterior borders of the interventricular foramen of Monro',
    },
    options: [
      { id: 'a', label: { zh: '前上为穹隆柱，后界为丘脑前结节并伴静脉角', en: 'Column of fornix anteriorly and anterior tubercle of thalamus posteriorly with the venous angle' } },
      { id: 'b', label: { zh: '前界为胼胝体压部，后界为松果体', en: 'Splenium anteriorly and pineal gland posteriorly' } },
      { id: 'c', label: { zh: '前界为视交叉，后界为乳头体', en: 'Optic chiasm anteriorly and mammillary body posteriorly' } },
      { id: 'd', label: { zh: '前界为杏仁核，后界为小脑蚓部', en: 'Amygdala anteriorly and cerebellar vermis posteriorly' } },
    ],
    correctOptionId: 'a',
    explanation: '脉络丛沿脉络裂向前止于室间孔后缘，穹隆柱绕其前上界下行；若肿瘤阻塞室间孔，可沿脉络丛上方经脉络裂向后扩展至中间帆以保护穹隆柱。',
    tags: [
      { zh: '室间孔', en: 'Foramen of Monro' },
      { zh: '穹隆', en: 'Fornix' },
    ],
    anatomyLink: {
      scenarioId: 'ventricular-trigone-colloid',
      approachId: 'anterior-interhemispheric',
      target: { kind: 'part', structureId: 'ventricles', partId: 'ventricles::right-interventricular-foramen' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Lateral and Third Ventricles' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'sbd-temporal-horn-meyer',
    kind: 'single',
    domain: 'relation',
    difficulty: 3,
    prompt: {
      zh: '经颞下或经皮质入路进入侧脑室颞角切除海马病变时，哪一部分视放射纤维最常覆盖于颞角顶壁及前外侧壁',
      en: 'Which optic radiation bundle drapes over the roof and anterolateral wall of the temporal horn',
    },
    options: [
      { id: 'a', label: { zh: 'Meyer 袢', en: 'Meyer loop' } },
      { id: 'b', label: { zh: '穹隆伞', en: 'Fimbria of fornix' } },
      { id: 'c', label: { zh: '内侧丘系', en: 'Medial lemniscus' } },
      { id: 'd', label: { zh: '扣带束', en: 'Cingulum bundle' } },
    ],
    correctOptionId: 'a',
    explanation: 'Meyer 袢从外侧膝状体先向前绕行覆盖颞角前外上壁再折向枕叶，经颞底海马旁回入路自下而上进入脉络裂可显著降低视野象限缺损率。',
    tags: [
      { zh: '侧脑室颞角', en: 'Temporal horn' },
      { zh: '海马', en: 'Hippocampus' },
    ],
    anatomyLink: {
      scenarioId: 'insular-medial-temporal',
      approachId: 'subtemporal',
      target: { kind: 'part', structureId: 'ventricles', partId: 'ventricles::right-temporal-horn' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Selective Amygdalohippocampectomy', chapterOrTopic: 'Optic Radiation and Meyer Loop' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'sbd-frontalis-branch-interfascial',
    kind: 'single',
    domain: 'pitfall',
    difficulty: 1,
    prompt: {
      zh: '翼点及眶颧入路分离颞肌前部时，采用肌间或筋膜间游离技术的主要目的是保护哪一神经分支',
      en: 'What is the primary purpose of interfascial or subfascial temporalis dissection in a pterional or orbitozygomatic approach',
    },
    options: [
      { id: 'a', label: { zh: '面神经颞支即额支', en: 'Frontal temporal branch of the facial nerve' } },
      { id: 'b', label: { zh: '三叉神经眶上支', en: 'Supraorbital branch of V1' } },
      { id: 'c', label: { zh: '耳大神经后支', en: 'Great auricular nerve' } },
      { id: 'd', label: { zh: '舌下神经降支', en: 'Ansa cervicalis' } },
    ],
    correctOptionId: 'a',
    explanation: '面神经额支跨颧弓浅出后行于颞浅筋膜与脂肪垫之间，在颞深筋膜浅深两层之间进行筋膜间翻瓣或连带脂肪垫保护可避免术后同侧抬眉无力。',
    tags: [
      { zh: '翼点入路', en: 'Pterional approach' },
      { zh: '面神经保护', en: 'Facial nerve preservation' },
    ],
    anatomyLink: {
      scenarioId: 'acoma-aneurysm',
      approachId: 'pterional',
      target: { kind: 'structure', structureId: 'skin_head_neck' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Pterional Craniotomy', chapterOrTopic: 'Interfascial Temporalis Dissection' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'sbd-diaphragma-sellae-stalk',
    kind: 'boolean',
    domain: 'relation',
    difficulty: 2,
    prompt: {
      zh: '判断正误：鞍隔覆盖垂体窝顶部，中央鞍隔孔允许垂体柄穿行连接下丘脑与垂体，术中辨认鞍隔蛛网膜界面有助于减少术后脑脊液漏并保留垂体柄血供',
      en: 'True or false: The diaphragma sellae roofs the sella turcica with a central aperture transmitting the infundibulum, and respecting this interface helps preserve stalk blood supply and prevent CSF leak',
    },
    options: [
      { id: 'true', label: { zh: '正确', en: 'True' } },
      { id: 'false', label: { zh: '错误', en: 'False' } },
    ],
    correctOptionId: 'true',
    explanation: '垂体柄穿行鞍隔中央孔向上连于灰结节，表面携垂体上动脉与门脉微血管网；沿鞍隔下蛛网膜界面锐性剥离瘤壁可最大限度减少垂体功能低下与尿崩症。',
    tags: [
      { zh: '鞍隔', en: 'Diaphragma sellae' },
      { zh: '垂体柄', en: 'Infundibulum' },
    ],
    anatomyLink: {
      scenarioId: 'sellar-tuberculum',
      approachId: 'endoscopic-endonasal',
      target: { kind: 'part', structureId: 'dura_falx_tentorium', partId: 'dura_falx_tentorium::diaphragma-sellae' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Sellar Region and Diaphragma Sellae' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'sbd-cn12-hypoglossal-canal',
    kind: 'single',
    domain: 'cranial_nerve',
    difficulty: 3,
    prompt: {
      zh: '远外侧经髁上扩展磨除颈静脉结节时，位于枕骨髁前上方并自内向外穿行于舌下神经管内的结构是哪一项',
      en: 'Which cranial nerve courses through the hypoglossal canal superior to the occipital condyle and inferior to the jugular tubercle during a far-lateral approach',
    },
    options: [
      { id: 'a', label: { zh: '舌下神经 CN XII', en: 'Hypoglossal nerve CN XII' } },
      { id: 'b', label: { zh: '迷走神经 CN X', en: 'Vagus nerve CN X' } },
      { id: 'c', label: { zh: '舌咽神经 CN IX', en: 'Glossopharyngeal nerve CN IX' } },
      { id: 'd', label: { zh: '副神经颅根 CN XI', en: 'Cranial accessory nerve CN XI' } },
    ],
    correctOptionId: 'a',
    explanation: '舌下神经经延髓橄榄前沟出颅后向斜前方跨过椎动脉入舌下神经管，位于枕骨髁上三分之一与颈静脉结节之间，髁上磨骨须警惕该管皮质轮廓。',
    tags: [
      { zh: '舌下神经', en: 'Hypoglossal nerve' },
      { zh: '远外侧入路', en: 'Far-lateral approach' },
    ],
    anatomyLink: {
      scenarioId: 'foramen-magnum-ventral',
      approachId: 'far-lateral',
      target: { kind: 'part', structureId: 'cn9_12_lower', partId: 'cn9_12_lower::right-cn-xii-hypoglossal' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Foramen Magnum' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'sbd-olfactory-tract-subfrontal',
    kind: 'boolean',
    domain: 'pitfall',
    difficulty: 1,
    prompt: {
      zh: '判断正误：单侧额下或前颅底肿瘤切除术中，早早从额叶底面嗅沟锐性游离嗅束蛛网膜系带有助于显著降低术后嗅觉丧失风险',
      en: 'True or false: Early sharp arachnoid dissection freeing the olfactory tract from the orbital frontal surface reduces postoperative anosmia during subfrontal retraction',
    },
    options: [
      { id: 'true', label: { zh: '正确', en: 'True' } },
      { id: 'false', label: { zh: '错误', en: 'False' } },
    ],
    correctOptionId: 'true',
    explanation: '抬高额叶底面时若未先松解嗅束周围蛛网膜，嗅球易从筛板被撕脱；提前游离约 1.5 至 2 厘米长度即可在牵开额叶时有效保留嗅觉传导。',
    tags: [
      { zh: '嗅束', en: 'Olfactory tract' },
      { zh: '额下入路', en: 'Subfrontal approach' },
    ],
    anatomyLink: {
      scenarioId: 'sellar-tuberculum',
      approachId: 'subfrontal',
      target: { kind: 'part', structureId: 'cn1_olfactory', partId: 'cn1_olfactory::right-olfactory-tract' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Subfrontal Approach', chapterOrTopic: 'Olfactory Nerve Preservation' },
    ],
    reviewStatus: 'draft',
  },
]
