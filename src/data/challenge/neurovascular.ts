import type { ChallengeQuestion } from '../../types/challenge'

export const NEUROVASCULAR_QUESTIONS: ChallengeQuestion[] = [
  {
    id: 'nv-heubner-origin',
    kind: 'boolean',
    domain: 'vascular',
    difficulty: 2,
    prompt: {
      zh: '判断正误：Heubner 回返动脉最常起自大脑前动脉近端 A2 段或前交通交界处，并折返供血尾状核头与内囊前肢',
      en: 'True or false: The recurrent artery of Heubner most commonly arises near proximal A2 or the AComA junction and supplies the caudate head and anterior internal capsule',
    },
    options: [
      { id: 'true', label: { zh: '正确', en: 'True' } },
      { id: 'false', label: { zh: '错误', en: 'False' } },
    ],
    correctOptionId: 'true',
    explanation: 'Heubner 回返动脉为最粗大的内侧纹状体穿支，贴 A1 上前方逆行至前穿质，前交通动脉瘤夹闭须避免误夹导致对侧上肢或面部无力及构音障碍。',
    tags: [
      { zh: 'Heubner 回返动脉', en: 'Recurrent artery of Heubner' },
      { zh: '前交通动脉', en: 'Anterior communicating artery' },
    ],
    anatomyLink: {
      scenarioId: 'acoma-aneurysm',
      approachId: 'pterional',
      target: { kind: 'part', structureId: 'arteries_willis_anterior', partId: 'arteries_willis_anterior::right-recurrent-artery-of-heubner' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Supratentorial Arteries' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'nv-ica-bouthillier-c5',
    kind: 'single',
    domain: 'vascular',
    difficulty: 2,
    prompt: {
      zh: '在 Bouthillier 颈内动脉七段分类中，位于近端硬膜环与远端硬膜环之间的分段是哪一段',
      en: 'In the Bouthillier classification, which ICA segment lies between the proximal and distal dural rings',
    },
    options: [
      { id: 'a', label: { zh: 'C5 床突段', en: 'C5 clinoid segment' } },
      { id: 'b', label: { zh: 'C4 海绵窦段', en: 'C4 cavernous segment' } },
      { id: 'c', label: { zh: 'C6 眼段', en: 'C6 ophthalmic segment' } },
      { id: 'd', label: { zh: 'C3 破裂孔段', en: 'C3 lacerum segment' } },
    ],
    correctOptionId: 'a',
    explanation: 'C5 床突段被近、远端硬膜环包绕并紧邻前床突，硬膜外磨除前床突与切开远端硬膜环可控制床突旁及眼动脉段动脉瘤。',
    tags: [
      { zh: '颈内动脉 C5 床突段', en: 'Clinoid C5 segment' },
      { zh: '前床突', en: 'Anterior clinoid process' },
    ],
    anatomyLink: {
      scenarioId: 'medial-sphenoid-clinoid',
      approachId: 'pterional',
      target: { kind: 'part', structureId: 'arteries_willis_anterior', partId: 'arteries_willis_anterior::right-ica-c5-clinoid' },
    },
    references: [
      { source: 'Journal article', title: 'Bouthillier et al. Neurosurgery 1996', chapterOrTopic: 'Segments of the Internal Carotid Artery' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'nv-acha-origin-risk',
    kind: 'single',
    domain: 'vascular',
    difficulty: 2,
    prompt: {
      zh: '脉络膜前动脉通常自颈内动脉 C7 交通段的哪一侧发出，且误夹后典型危害是什么',
      en: 'Where does the anterior choroidal artery typically originate on the C7 ICA and what is the major deficit if occluded',
    },
    options: [
      { id: 'a', label: { zh: '起自后交通动脉远侧后外侧壁，闭塞可致对侧偏瘫与同向偏盲', en: 'Posterolateral C7 distal to PComA, risking contralateral hemiplegia and hemianopsia' } },
      { id: 'b', label: { zh: '起自颈内动脉岩段膝部，闭塞主要引起传导性耳聋', en: 'Petrous genu, causing conductive hearing loss' } },
      { id: 'c', label: { zh: '起自大脑前动脉 A3 段，闭塞引起额叶失语', en: 'ACA A3 segment, causing expressive aphasia' } },
      { id: 'd', label: { zh: '起自小脑上动脉主干，闭塞致水平眼球震颤', en: 'SCA trunk, causing isolated horizontal nystagmus' } },
    ],
    correctOptionId: 'a',
    explanation: '脉络膜前动脉沿视束下外侧进入脉络裂，同时供血内囊后肢、视束及外侧膝状体，后交通动脉瘤夹闭时须确保夹尖下方完全保留该分支。',
    tags: [
      { zh: '脉络膜前动脉', en: 'Anterior choroidal artery' },
      { zh: '后交通动脉瘤', en: 'Posterior communicating artery aneurysm' },
    ],
    anatomyLink: {
      scenarioId: 'pcoma-mca-aneurysm',
      approachId: 'pterional',
      target: { kind: 'part', structureId: 'arteries_willis_anterior', partId: 'arteries_willis_anterior::right-anterior-choroidal-artery' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'Anterior Choroidal Artery' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'nv-lateral-lenticulostriate',
    kind: 'single',
    domain: 'vascular',
    difficulty: 1,
    prompt: {
      zh: '起自大脑中动脉 M1 中远段上后壁并穿入壳核、外囊邻区，在高血压壳核出血与 MCA 夹闭中严禁牺牲的穿支是哪一组',
      en: 'Which perforators arising from the mid-to-distal MCA M1 trunk supply the putamen and internal capsule and must be preserved',
    },
    options: [
      { id: 'a', label: { zh: '外侧豆纹动脉', en: 'Lateral lenticulostriate arteries' } },
      { id: 'b', label: { zh: '脑桥旁正中动脉', en: 'Paramedian pontine arteries' } },
      { id: 'c', label: { zh: '垂体上动脉', en: 'Superior hypophyseal arteries' } },
      { id: 'd', label: { zh: '颞前皮层支 M4 段', en: 'Temporal cortical M4 branches' } },
    ],
    correctOptionId: 'a',
    explanation: '外侧豆纹动脉垂直向上进入前穿质外侧，供应壳核、苍白球外侧及内囊膝后肢，是壳核出血常见出血来源，岛叶手术与 MCA 动脉瘤手术中需完全保留。',
    tags: [
      { zh: '外侧豆纹动脉', en: 'Lateral lenticulostriate artery' },
      { zh: '壳核出血', en: 'Putaminal hemorrhage' },
    ],
    anatomyLink: {
      scenarioId: 'putaminal-ich',
      approachId: 'transsylvian-insular',
      target: { kind: 'part', structureId: 'arteries_mca_right', partId: 'arteries_mca_right::right-lateral-lenticulostriate-artery' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'Middle Cerebral Artery and Perforators' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'nv-mvd-tn-culprit',
    kind: 'single',
    domain: 'cranial_nerve',
    difficulty: 1,
    prompt: {
      zh: '经典原发性三叉神经痛在微血管减压术中最常见的责任压迫血管是哪一支',
      en: 'Which vessel is the most frequent compressing culprit encountered during microvascular decompression for trigeminal neuralgia',
    },
    options: [
      { id: 'a', label: { zh: '小脑上动脉', en: 'Superior cerebellar artery' } },
      { id: 'b', label: { zh: '小脑后下动脉', en: 'Posterior inferior cerebellar artery' } },
      { id: 'c', label: { zh: '眼动脉颅内段', en: 'Intracranial ophthalmic artery' } },
      { id: 'd', label: { zh: '大脑中动脉 M3 段', en: 'MCA M3 opercular segment' } },
    ],
    correctOptionId: 'a',
    explanation: '小脑上动脉绕行中脑外侧后常于三叉神经感觉根出脑干区上方及内上方形成压迹，是三叉神经痛最常见责任血管，其次为小脑前下动脉与岩静脉。',
    tags: [
      { zh: '小脑上动脉', en: 'Superior cerebellar artery' },
      { zh: '三叉神经痛', en: 'Trigeminal neuralgia' },
    ],
    anatomyLink: {
      scenarioId: 'mvd-tn-hfs',
      approachId: 'retrosigmoid',
      target: { kind: 'part', structureId: 'arteries_posterior', partId: 'arteries_posterior::right-sca' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Microvascular Decompression for Trigeminal Neuralgia', chapterOrTopic: 'Offending Vessels' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'nv-mvd-hfs-culprit',
    kind: 'single',
    domain: 'cranial_nerve',
    difficulty: 2,
    prompt: {
      zh: '面肌痉挛微血管减压术中，除了小脑前下动脉外，在延髓橄榄与面神经 REZ 下缘最常共同参与压迫的血管组合是哪一项',
      en: 'In addition to AICA, which vessels commonly compress the facial nerve root exit zone in hemifacial spasm',
    },
    options: [
      { id: 'a', label: { zh: '小脑后下动脉或椎动脉迂曲袢', en: 'Posterior inferior cerebellar artery or tortuous vertebral artery' } },
      { id: 'b', label: { zh: '脉络膜前动脉与后交通动脉', en: 'Anterior choroidal and posterior communicating arteries' } },
      { id: 'c', label: { zh: 'Heubner 回返动脉与前交通动脉', en: 'Recurrent artery of Heubner and AComA' } },
      { id: 'd', label: { zh: '基底静脉与大脑内静脉', en: 'Basal vein of Rosenthal and internal cerebral vein' } },
    ],
    correctOptionId: 'a',
    explanation: '面神经出脑干区位于桥延沟外侧下缘，主要由小脑前下动脉、小脑后下动脉及扩张迂曲的椎动脉从腹下外侧顶压 REZ 导致脱髓鞘与异常传导。',
    tags: [
      { zh: '面神经', en: 'Facial nerve' },
      { zh: '小脑前下动脉', en: 'Anterior inferior cerebellar artery' },
    ],
    anatomyLink: {
      scenarioId: 'mvd-tn-hfs',
      approachId: 'retrosigmoid',
      target: { kind: 'part', structureId: 'cn7_8_cpa', partId: 'cn7_8_cpa::right-cn-vii-facial' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Microvascular Decompression for Hemifacial Spasm', chapterOrTopic: 'Pathological Compression at REZ' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'nv-cn4-dorsal-origin',
    kind: 'boolean',
    domain: 'cranial_nerve',
    difficulty: 1,
    prompt: {
      zh: '判断正误：滑车神经 CN IV 是唯一自脑干背侧发出的脑神经，绕大脑脚行于小脑幕游离缘下方，切开小脑幕切迹时极易受损',
      en: 'True or false: The trochlear nerve CN IV is the only cranial nerve arising from the dorsal brainstem and courses just beneath the tentorial edge',
    },
    options: [
      { id: 'true', label: { zh: '正确', en: 'True' } },
      { id: 'false', label: { zh: '错误', en: 'False' } },
    ],
    correctOptionId: 'true',
    explanation: '滑车神经从下丘下方脑干背侧交叉后发出，纤细且紧贴小脑幕游离缘下方进入幕缘硬膜，颞下与岩前入路切开小脑幕须紧贴岩上窦下方后方先确认该神经。',
    tags: [
      { zh: '滑车神经', en: 'Trochlear nerve' },
      { zh: '小脑幕游离缘', en: 'Tentorial incisura' },
    ],
    anatomyLink: {
      scenarioId: 'petroclival-tentorial',
      approachId: 'subtemporal-kawase',
      target: { kind: 'part', structureId: 'cn3_4_6_ocular', partId: 'cn3_4_6_ocular::right-cn-iv-trochlear' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Tentorial Incisura' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'nv-cn3-pcoma-sca',
    kind: 'single',
    domain: 'cranial_nerve',
    difficulty: 2,
    prompt: {
      zh: '动眼神经穿行于脚间池向外前方走近海绵窦顶壁时，其上下相邻的两支关键动脉分别是哪一对',
      en: 'Which two arteries typically bracket the cisternal oculomotor nerve superiorly and inferiorly near the interpeduncular cistern',
    },
    options: [
      { id: 'a', label: { zh: '上方大脑后动脉 P1 与下方小脑上动脉，后外邻后交通动脉', en: 'Posterior cerebral artery superiorly and superior cerebellar artery inferiorly with PComA superolateral' } },
      { id: 'b', label: { zh: '上方大脑前动脉 A1 与下方眼动脉', en: 'ACA A1 superiorly and ophthalmic artery inferiorly' } },
      { id: 'c', label: { zh: '上方小脑前下动脉与下方小脑后下动脉', en: 'AICA superiorly and PICA inferiorly' } },
      { id: 'd', label: { zh: '上方大脑中动脉 M1 与下方豆纹动脉', en: 'MCA M1 superiorly and lenticulostriate arteries inferiorly' } },
    ],
    correctOptionId: 'a',
    explanation: '动眼神经穿出中脑后正好位于大脑后动脉与小脑上动脉之间，向外前方并行紧邻后交通动脉外侧壁，因此后交通动脉瘤常先引起动眼神经麻痹。',
    tags: [
      { zh: '动眼神经', en: 'Oculomotor nerve' },
      { zh: '后交通动脉', en: 'Posterior communicating artery' },
    ],
    anatomyLink: {
      scenarioId: 'pcoma-mca-aneurysm',
      approachId: 'pterional',
      target: { kind: 'part', structureId: 'cn3_4_6_ocular', partId: 'cn3_4_6_ocular::right-cn-iii-oculomotor' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Tentorial Incisura and Oculomotor Nerve' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'nv-cn7-8-iac',
    kind: 'single',
    domain: 'cranial_nerve',
    difficulty: 3,
    prompt: {
      zh: '在右侧内听道底部经典分界中，位于前上方且处于横向嵴上方、Bill 嵴前方的神经是哪一支',
      en: 'At the fundus of the internal acoustic meatus, which nerve occupies the anterosuperior quadrant above the transverse crest and anterior to Bill bar',
    },
    options: [
      { id: 'a', label: { zh: '面神经 CN VII', en: 'Facial nerve CN VII' } },
      { id: 'b', label: { zh: '耳蜗神经', en: 'Cochlear nerve' } },
      { id: 'c', label: { zh: '前庭上神经', en: 'Superior vestibular nerve' } },
      { id: 'd', label: { zh: '前庭下神经', en: 'Inferior vestibular nerve' } },
    ],
    correctOptionId: 'a',
    explanation: '内听道底水平嵴将其分为上下两区，垂直嵴即 Bill 嵴进一步划分上区：前上为面神经、后上为前庭上神经、前下为耳蜗神经、后下为前庭下神经。',
    tags: [
      { zh: '面神经', en: 'Facial nerve' },
      { zh: '前庭神经鞘瘤', en: 'Vestibular schwannoma' },
    ],
    anatomyLink: {
      scenarioId: 'cpa-vestibular-schwannoma',
      approachId: 'retrosigmoid',
      target: { kind: 'part', structureId: 'cn7_8_cpa', partId: 'cn7_8_cpa::right-cn-vii-facial' },
    },
    references: [
      { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: 'The Cerebellopontine Angle and Internal Acoustic Meatus' },
    ],
    reviewStatus: 'draft',
  },
  {
    id: 'nv-labbe-vein-risk',
    kind: 'boolean',
    domain: 'pitfall',
    difficulty: 1,
    prompt: {
      zh: '判断正误：颞下入路与岩前入路术中抬高颞叶时，撕裂或电凝汇入横窦的 Labbé 静脉可导致严重的颞叶静脉性水肿与出血性梗死',
      en: 'True or false: Injuring or coagulating the inferior anastomotic vein of Labbe during subtemporal retraction can cause severe venous temporal lobe infarction',
    },
    options: [
      { id: 'true', label: { zh: '正确', en: 'True' } },
      { id: 'false', label: { zh: '错误', en: 'False' } },
    ],
    correctOptionId: 'true',
    explanation: 'Labbé 静脉是颞叶外侧面主要的浅静脉回流通道，在优势侧尤为重要，保护要点在于骨窗贴平颅底、充分释放脑脊液并沿静脉硬膜附着处顺行游离一段减张。',
    tags: [
      { zh: '拉贝静脉', en: 'Vein of Labbe' },
      { zh: '颞下入路', en: 'Subtemporal approach' },
    ],
    anatomyLink: {
      scenarioId: 'basilar-apex-aneurysm',
      approachId: 'modified-subtemporal',
      target: { kind: 'part', structureId: 'veins_dural_sinuses', partId: 'veins_dural_sinuses::right-vein-of-labbe' },
    },
    references: [
      { source: 'Neurosurgical Atlas', title: 'Subtemporal Approach', chapterOrTopic: 'Preservation of Vein of Labbe' },
    ],
    reviewStatus: 'draft',
  },
]
