import type { AnatomySide, BilingualText, NeurovascularSubpartMeta } from '../types/neuro'

type SubpartSeed = readonly [rawSuffix: string, zh: string, en: string, clinicalNote: string, color?: string]

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function makePartId(parentId: string, rawNodeName: string): string {
  return `${parentId}::${slugify(rawNodeName)}`
}

function makeEntry(
  parentId: string,
  rawNodeName: string,
  side: AnatomySide,
  mirrorPartId: string,
  name: BilingualText,
  clinicalNote: string,
  color?: string,
): NeurovascularSubpartMeta {
  return {
    partId: makePartId(parentId, rawNodeName),
    parentId,
    rawNodeName,
    side,
    mirrorPartId,
    name,
    clinicalNote,
    ...(color ? { color } : {}),
  }
}

function joinZhSide(sidePrefix: string, zh: string): string {
  return /^[A-Za-z0-9]/.test(zh) ? `${sidePrefix} ${zh}` : `${sidePrefix}${zh}`
}

function bilateral(parentId: string, seeds: readonly SubpartSeed[]): NeurovascularSubpartMeta[] {
  return seeds.flatMap(([rawSuffix, zh, en, clinicalNote, color]) => {
    const leftRaw = `Left ${rawSuffix}`
    const rightRaw = `Right ${rawSuffix}`
    const leftId = makePartId(parentId, leftRaw)
    const rightId = makePartId(parentId, rightRaw)
    return [
      makeEntry(parentId, leftRaw, 'left', rightId, { zh: joinZhSide('左侧', zh), en: `Left ${en}` }, clinicalNote, color),
      makeEntry(parentId, rightRaw, 'right', leftId, { zh: joinZhSide('右侧', zh), en: `Right ${en}` }, clinicalNote, color),
    ]
  })
}

function bilateralSplitParents(
  leftParentId: string,
  rightParentId: string,
  seeds: readonly SubpartSeed[],
): NeurovascularSubpartMeta[] {
  return seeds.flatMap(([rawSuffix, zh, en, clinicalNote, color]) => {
    const leftRaw = `Left ${rawSuffix}`
    const rightRaw = `Right ${rawSuffix}`
    const leftId = makePartId(leftParentId, leftRaw)
    const rightId = makePartId(rightParentId, rightRaw)
    return [
      makeEntry(leftParentId, leftRaw, 'left', rightId, { zh: joinZhSide('左侧', zh), en: `Left ${en}` }, clinicalNote, color),
      makeEntry(rightParentId, rightRaw, 'right', leftId, { zh: joinZhSide('右侧', zh), en: `Right ${en}` }, clinicalNote, color),
    ]
  })
}

function bilateralSameRawName(
  leftParentId: string,
  rightParentId: string,
  seeds: readonly SubpartSeed[],
): NeurovascularSubpartMeta[] {
  return seeds.flatMap(([rawNodeName, zh, en, clinicalNote, color]) => {
    const leftId = makePartId(leftParentId, rawNodeName)
    const rightId = makePartId(rightParentId, rawNodeName)
    return [
      makeEntry(leftParentId, rawNodeName, 'left', rightId, { zh: joinZhSide('左侧', zh), en: `Left ${en}` }, clinicalNote, color),
      makeEntry(rightParentId, rawNodeName, 'right', leftId, { zh: joinZhSide('右侧', zh), en: `Right ${en}` }, clinicalNote, color),
    ]
  })
}

function midline(parentId: string, seeds: readonly SubpartSeed[]): NeurovascularSubpartMeta[] {
  return seeds.map(([rawName, zh, en, clinicalNote, color]) => {
    const id = makePartId(parentId, rawName)
    return makeEntry(parentId, rawName, 'midline', id, { zh, en }, clinicalNote, color)
  })
}

const cortexLobeSeeds: readonly SubpartSeed[] = [
  ['Frontal lobe', '额叶', 'frontal lobe', '包含额上回、额中回、额下回、中央前回及眶回；翼点与额下入路抬高额底需保护 Broca 区及眶额皮质静脉。'],
  ['Parietal lobe', '顶叶', 'parietal lobe', '包含中央后回、顶上小叶、缘上回、角回及楔前叶；顶部及三角区经皮质通道需保护感觉区与语言联系区。'],
  ['Temporal lobe', '颞叶', 'temporal lobe', '包含颞上、中、下回及底面梭状回；颞下入路抬高颞叶须严格保护 Labbé 静脉及优势侧颞上回听觉语言中枢。'],
  ['Occipital lobe', '枕叶', 'occipital lobe', '包含楔叶、舌回及距状沟周围初级视皮质；经小脑幕或枕下通道须避免过度牵拉距状皮质引发同向偏盲。'],
  ['Insular lobe', '岛叶', 'insular lobe', '深藏于外侧裂深面并由环岛沟环绕，紧邻外囊、豆纹动脉与 M2 岛段分支，经外侧裂分离须沿软膜下界保护穿支。'],
  ['Limbic lobe', '边缘叶', 'limbic lobe', '包含扣带回及海马旁回，围绕胼胝体与中脑环池分布，前纵裂及经幕入路需注意识别胼周动脉与基底静脉。'],
]

const mcaSeeds: readonly SubpartSeed[] = [
  ['MCA M1', '大脑中动脉 M1 蝶段', 'sphenoidal M1 segment', '外侧裂深部水平段主干，豆纹动脉常起自此段并向内上穿入前穿质。'],
  ['Medial lenticulostriate artery', '内侧豆纹动脉', 'medial lenticulostriate artery', '起自近中段 MCA M1 上后壁并垂直穿入前穿质内侧，供应苍白球与内囊前肢邻区，M1 动脉瘤夹闭须避免误夹。'],
  ['Lateral lenticulostriate artery', '外侧豆纹动脉', 'lateral lenticulostriate artery', '起自中远段 MCA M1 并呈 S 形穿入壳核、尾状核体及内囊膝后肢，是高血压基底节脑出血最常见责任血管及术中严禁牺牲穿支。'],
  ['MCA superior M2', '大脑中动脉 M2 岛段上干', 'superior M2 division', '沿岛叶表面向上干额顶岛盖方向走行，显露前岛病灶时需重点识别。'],
  ['MCA inferior M2', '大脑中动脉 M2 岛段下干', 'inferior M2 division', '沿岛叶下干颞侧岛盖方向走行，与上干共同包绕岛阈及环岛沟分支。'],
  ['MCA M3 frontal opercular', '大脑中动脉 M3 额岛盖支', 'frontal opercular M3 branch', '贴附额叶岛盖内侧面向外侧裂浅出，经外侧裂分离时注意区分跨行支与供血支。'],
  ['MCA M3 rolandic opercular', '大脑中动脉 M3 中央岛盖支', 'rolandic opercular M3 branch', '邻近中央沟下端感觉运动区皮质，损伤可导致对侧运动或感觉障碍。'],
  ['MCA M3 temporal opercular', '大脑中动脉 M3 颞岛盖支', 'temporal opercular M3 branch', '邻近颞上回岛盖内侧面，经外侧裂分离颞盖时易受牵拉或热损伤。'],
  ['MCA M3 parietal opercular', '大脑中动脉 M3 顶岛盖支', 'parietal opercular M3 branch', '贴附顶叶岛盖向外侧裂后上缘行走，优势半球侧邻近角回及缘上回语言网络。'],
  ['MCA M4 frontal cortical', '大脑中动脉 M4 额叶皮层支', 'frontal cortical M4 branch', '跨出外侧裂后行于额下回、额中回凸面蛛网膜下腔内并贴附软膜表面，构成眶前额叶及前语言区皮质供血动脉。'],
  ['MCA M4 rolandic cortical', '大脑中动脉 M4 中央区皮层支', 'rolandic cortical M4 branch', '沿中央前、后回凸面沟回浅出走行，经额顶凸面造瘘或硬膜切开须保护跨行运动区皮质支。'],
  ['MCA M4 temporal cortical', '大脑中动脉 M4 颞叶皮层支', 'temporal cortical M4 branch', '越过外侧裂下缘供应颞上、颞中回外侧皮质，动静脉畸形手术须区分终末入巢支与正常跨行支。'],
  ['MCA M4 parietal cortical', '大脑中动脉 M4 顶叶皮层支', 'parietal cortical M4 branch', '向外上斜行供应顶下小叶、缘上回及角回凸面皮质，侧脑室三角区经皮质入路应避让主要皮质干。'],
]

export const NEUROVASCULAR_SUBPARTS: NeurovascularSubpartMeta[] = [
  ...bilateralSplitParents('cortex_left', 'cortex_right', cortexLobeSeeds),
  ...midline('dura_falx_tentorium', [
    ['Falx cerebri', '大脑镰', 'Falx cerebri', '前附于鸡冠并沿额嵴及上矢状窦向后附着于窦汇，下缘游离于胼胝体上方、后连直窦，经纵裂通道须防范胼周动脉与窦旁桥静脉损伤。', '#A6998F'],
    ['Tentorium cerebelli', '小脑幕', 'Tentorium cerebelli', '分隔幕上枕颞底与幕下小脑上间隙，外附横窦与岩上窦、内侧小脑幕切迹环绕中脑并沿滑车神经上方连至前岩床突褶皱。', '#93857B'],
    ['Falx cerebelli', '小脑镰', 'Falx cerebelli', '居中线从窦汇下方沿枕骨内嵴向枕骨大孔延伸，分隔双侧小脑半球后内面并毗邻枕窦，枕下正中硬膜切开须保护中线静脉窦。', '#9B8D83'],
    ['Diaphragma sellae', '鞍隔', 'Diaphragma sellae', '覆盖垂体窝顶部并在双侧移行于海绵窦顶壁，中央鞍隔孔供垂体柄穿行至下丘脑，经鼻蝶手术须辨认鞍隔下降与脑脊液漏界面。', '#B2A397'],
    ['Clival dura', '斜坡硬膜', 'Clival dura', '贴覆斜坡背面骨质并与基底动脉、脑桥延髓及穿行 Dorello 管的展神经相邻，经鼻扩展斜坡及经岩入路硬膜切开须严密止血并护神经。', '#8B7F76'],
  ]),
  ...bilateral('dura_falx_tentorium', [
    ['cavernous sinus dural wall', '海绵窦硬膜壁', 'cavernous sinus dural wall', '构成海绵窦外侧壁与后上动眼神经三角硬膜包膜，贴邻颈内动脉海绵窦段与穿行该壁的动眼、滑车及三叉神经分支。', '#9F9186'],
    ['Meckel cave dura', '梅克尔腔硬膜囊', 'Meckel cave dura', '经岩骨尖三叉神经压迹形成囊状硬膜鞘包绕三叉神经半月节与神经根，Kawase 与经颅中窝硬膜剥离须辨认岩浅大神经及硬膜界面。', '#ABA095'],
  ]),
  ...bilateral('ventricles', [
    ['lateral ventricle', '侧脑室体部与前角', 'lateral ventricle body and frontal horn', '包含侧脑室额角、体部及三角区，前外侧邻尾状核头，内侧为透明隔，经纵裂经胼胝体进入须避让脉络丛与室间孔穹隆柱。', '#7FA7C9'],
    ['temporal horn', '侧脑室颞角', 'temporal horn of lateral ventricle', '向颞叶深部延伸至海马外上方，底壁为海马隆起，顶壁及外侧壁紧邻 Meyer 袢视放射纤维。', '#6E99BF'],
    ['occipital horn', '侧脑室枕角', 'occipital horn of lateral ventricle', '向枕叶后方延伸，三角区经皮质通道需保护外侧视放射并识别禽距。', '#6E99BF'],
    ['interventricular foramen', '室间孔', 'interventricular foramen of Monro', '连接同侧侧脑室与第三脑室，前上界为穹隆柱，后界为丘脑前结节，紧邻脉络丛及丘纹静脉与透明隔静脉汇合形成的静脉角。', '#96BBD9'],
  ]),
  ...midline('ventricles', [
    ['Third ventricle', '第三脑室', 'Third ventricle', '位于双侧丘脑与下丘脑之间，顶壁悬垂大脑内静脉与中间帆，前下邻视交叉漏斗及乳头体，可经终板或经室间孔进入。', '#6997BE'],
    ['Cerebral aqueduct', '中脑导水管', 'Cerebral aqueduct of Sylvius', '穿行中脑四叠体腹侧连通第三与第四脑室，狭窄或松果体压迫易导致三脑室以上梗阻性脑积水。', '#8BB6D8'],
    ['Fourth ventricle', '第四脑室', 'Fourth ventricle', '位于脑桥延髓背侧与小脑腹侧之间，室底即菱形窝分布面丘、迷走与舌下神经核，后正中入路常经小脑延髓裂显露。', '#5F8FB8'],
  ]),
  ...bilateralSameRawName('basal_ganglia_left', 'basal_ganglia_right', [
    ['Caudate', '尾状核', 'caudate nucleus', '呈 C 形贴附侧脑室前角及体部外侧壁，内囊前肢将其头部分隔于壳核，血供主要来自 Heubner 回返动脉与外侧豆纹动脉。', '#CFA882'],
    ['Putamen', '壳核', 'putamen', '位于岛叶与外囊深面、苍白球外侧，外侧豆纹动脉直接穿入，为高血压基底节脑出血最典型发生部位。', '#B88868'],
    ['Pallidum', '苍白球', 'globus pallidus', '紧贴壳核内侧并与内囊后肢及膝部直接毗邻，内侧豆纹动脉与脉络膜前动脉参与供血，深部操作须避让内囊纤维。', '#D8C3A5'],
  ]),
  ...bilateralSameRawName('hippocampus_left', 'hippocampus_right', [
    ['Hippocampus', '海马', 'hippocampus', '位于侧脑室颞角内侧壁及底壁，沿环池紧邻大脑后动脉 P2 段与基底静脉，经颞角脉络裂显露可最大限度保护外侧新皮质与视放射。', '#C79AA8'],
    ['Amygdala', '杏仁核', 'amygdala', '位于颞角尖端前上方、豆状核下方与前穿质外侧，与海马头、视束及脉络膜前动脉起点毗邻，选择性海马杏仁核切除须严密定位上界内囊前界。', '#B47B8E'],
  ]),
  ...bilateralSameRawName('thalamus_left', 'thalamus_right', [
    ['Anterior thalamus', '丘脑前部', 'anterior thalamus', '构成室间孔后界并与穹隆柱、乳头丘脑束及丘纹静脉毗邻，经脑室途径进入第三脑室须避免牵拉损伤。', '#D39C89'],
    ['Dorsomedial and central thalamus', '背内侧与中央核群', 'dorsomedial and central thalamus', '内侧邻第三脑室壁与丘脑间粘合，外侧经内囊后肢分隔于豆状核，背上方邻大脑内静脉与中间帆。', '#C78A78'],
    ['Pulvinar', '丘脑枕', 'pulvinar of thalamus', '为丘脑最膨大的后部亚区，内下邻四叠体池、大脑大静脉与松果体，外侧邻侧脑室三角区脉络丛。', '#B57666'],
  ]),
  ...midline('corpus_callosum', [
    ['Corpus callosum rostrum, genu, body and splenium', '胼胝体', 'Corpus callosum', '包含嘴、膝、体与压部，纵裂经胼胝体前段切开通常控制在 1.5 至 2.0 厘米内并位于压部前方，以降低离断综合征风险。', '#DDD0C2'],
  ]),
  ...bilateral('corpus_callosum', [
    ['fornix', '穹隆', 'fornix', '构成室间孔前上缘及侧脑室体部内下界向后绕丘脑延续为海马伞，双侧穹隆同时受损可引起严重近期记忆障碍。', '#C9B59C'],
  ]),
  ...midline('pituitary_sella', [
    ['Pituitary gland', '垂体腺', 'Pituitary gland', '位于蝶鞍垂体窝内，双侧邻海绵窦内壁及颈内动脉海绵窦段，上方经鞍隔邻视交叉，经鼻蝶手术须分辨正常垂体受压薄层。', '#D8AE9B'],
    ['Infundibulum', '垂体柄', 'Pituitary stalk and infundibulum', '自灰结节穿行鞍隔孔连至垂体后叶，承载垂体门脉系统与下丘脑垂体轴传导束，鞍上肿瘤分离应沿蛛网膜界面保留血供。', '#E2CBB8'],
  ]),
  ...bilateral('cerebellum', [
    ['cerebellum', '小脑半球', 'cerebellar hemisphere', '覆于后颅窝外侧并分隔小脑上表面幕下间隙与前外侧桥小脑角，乙状窦后及幕下入路须注意牵拉适度并保护岩上静脉。', '#BFA096'],
  ]),
  ...midline('cerebellum', [
    ['Vermis cerebellum', '小脑蚓部', 'Cerebellar vermis', '居中线连接双侧小脑半球，下部构成第四脑室顶并毗邻小脑扁桃体与 PICA，经小脑延髓裂入路可避免切开蚓部。', '#CAA99C'],
  ]),
  ...midline('brainstem', [
    ['Midbrain', '中脑', 'Midbrain', '包括大脑脚、被盖与四叠体顶盖，腹侧紧邻基底动脉顶端及动眼神经，背侧邻松果体及环池滑车神经。'],
    ['Pons', '脑桥', 'Pons', '腹侧基底沟容纳基底动脉并向双侧发出桥旁正中动脉，外侧为三叉神经入脑干区及小脑中脚。'],
    ['Medulla', '延髓', 'Medulla oblongata', '延至枕骨大孔平面并向下延续为上颈髓，橄榄前沟发出舌下神经，橄榄后沟发出后组脑神经，紧邻椎动脉与 PICA。'],
    ['Upper cervical spinal cord', '上颈髓', 'Upper cervical spinal cord', '位于枕骨大孔下方椎管内延续至 C1 至 C4 节段，前方邻枢椎齿突与延髓脊髓交界区，远外侧入路须保护脊髓副神经根与齿状韧带。', '#BA988D'],
  ]),
  ...midline('cervical_spine', [
    ['C1 atlas', '寰椎 C1', 'C1 atlas', '由前后弓、侧块及横突孔构成，后弓上方存在椎动脉沟供 V3 段迂曲跨行并转入硬膜，深面邻齿突。', '#B6A88E'],
    ['C2 axis', '枢椎 C2', 'C2 axis', '借齿突向上与寰椎前弓构成寰枢正中关节，维持头颈旋转稳定性，后外侧横突孔内走行椎动脉。', '#A79980'],
    ['C2-C3 intervertebral disc', 'C2 至 C3 椎间盘', 'C2-C3 intervertebral disc', '连接枢椎与第 3 颈椎椎体间并位于前纵韧带深面，标识高位颈段椎间隙水平。', '#7F868C'],
    ['C3 vertebra', '第 3 颈椎 C3', 'C3 vertebra', '具典型颈椎体、椎板及双侧横突孔，参与保护高位颈髓与椎动脉 V2 升行段。', '#9C8E75'],
    ['C3-C4 intervertebral disc', 'C3 至 C4 椎间盘', 'C3-C4 intervertebral disc', '位于第 3 与第 4 颈椎之间，协助维持上颈椎序列与前路体表投影定位。', '#7F868C'],
    ['C4 vertebra', '第 4 颈椎 C4', 'C4 vertebra', '构成标本上颈段下界骨性支撑，两侧横突孔包绕椎动脉 V2 段上行。', '#92846B'],
    ['C4-C5 intervertebral disc', 'C4 至 C5 椎间盘', 'C4-C5 intervertebral disc', '位于第 4 颈椎下缘，标记上颈段解剖标本的尾侧椎间盘边界。', '#7F868C'],
  ]),
  ...bilateral('arteries_willis_anterior', [
    ['ICA C1 cervical', '颈内动脉 C1 颈段', 'cervical C1 segment of internal carotid artery', '自颈总动脉分叉上行至颅底颈动脉管外口，无分支，近颅底段紧邻颈静脉孔后组脑神经及颈内静脉。'],
    ['ICA C2 petrous', '颈内动脉 C2 岩段', 'petrous C2 segment of internal carotid artery', '穿行颞骨岩部颈动脉管内，分垂直部、膝部与水平部，深行于 Glasscock 与 Kawase 三角底面，磨骨时须将其与耳蜗、内听道一并视为高危保护结构。'],
    ['ICA C3 lacerum', '颈内动脉 C3 破裂孔段', 'lacerum C3 segment of internal carotid artery', '经岩舌韧带后内侧越过破裂孔上方纤维软骨转向海绵窦，经鼻扩展斜坡与岩尖显露需识别此弯。'],
    ['ICA C4 cavernous', '颈内动脉 C4 海绵窦段', 'cavernous C4 segment of internal carotid artery', '穿行海绵窦内并依次呈后垂直部、后弯、水平部及前弯，外下方紧贴展神经，表面发出脑膜垂体干。'],
    ['ICA C5 clinoid', '颈内动脉 C5 床突段', 'clinoid C5 segment of internal carotid artery', '位于近端硬膜环与远端硬膜环之间并紧贴前床突内侧壁，硬膜外磨除前床突是暴露此段与床突旁动脉瘤的关键。'],
    ['ICA C6 ophthalmic', '颈内动脉 C6 眼段', 'ophthalmic C6 segment of internal carotid artery', '自远端硬膜环起至后交通动脉起始近侧，向前内发出眼动脉并向内侧发出垂体上动脉穿支。'],
    ['ICA C7 communicating', '颈内动脉 C7 交通段', 'communicating C7 segment of internal carotid artery', '自后交通动脉起点延至分叉为大脑前与大脑中动脉，先后发出后交通动脉与脉络膜前动脉。'],
    ['ACA A1', '大脑前动脉 A1 交通前段', 'precommunicating A1 segment', '自颈内动脉分叉向内前方越过视神经与视交叉上方走向前交通复合体。'],
    ['ACA A2', '大脑前动脉 A2 交通后段', 'postcommunicating A2 segment', '自前交通动脉起在终板前方沿纵裂向胼胝体膝部升行，近端发出 Heubner 回返动脉，前交通夹闭需保护双侧 A2。'],
    ['ACA A3 pericallosal', '大脑前动脉 A3 胼周段', 'pericallosal A3 segment', '绕行胼胝体膝部并向后延续覆盖胼胝体体部，在 A1 至 A3 分段体系中代表胼胝体体部远段干支，前纵裂入路分离大脑镰下缘时常首先显露。'],
    ['Recurrent artery of Heubner', 'Heubner 回返动脉', 'recurrent artery of Heubner', '最粗大内侧纹状体穿支动脉，多起自近端 A2 或前交通交界处并折返伴行 A1 上前方穿入前穿质，供应尾状核头及内囊前肢。'],
    ['PComA', '后交通动脉', 'posterior communicating artery', '连接颈内动脉与大脑后动脉 P1/P2 交界，沿同侧动眼神经上方及内侧走行。'],
    ['Anterior choroidal artery', '脉络膜前动脉', 'anterior choroidal artery', '起自颈内动脉 C7 交通段后外侧壁并沿视束下外侧经脉络裂入侧脑室脉络丛，供应内囊后肢及视束，误伤可致偏瘫与对侧偏盲。'],
    ['Proximal intracranial ophthalmic artery', '眼动脉颅内起始段', 'proximal intracranial ophthalmic artery', '起自颈内动脉 C6 眼段前内侧壁并位于视神经下方，前床突切除及管内减压需重点保护。'],
  ]),
  ...midline('arteries_willis_anterior', [
    ['AComA', '前交通动脉', 'anterior communicating artery', '连接双侧 A1/A2 交界，背面发出细小下丘脑及视交叉穿支，动脉瘤夹闭需避开后方穿支。'],
  ]),
  ...bilateralSplitParents('arteries_mca_left', 'arteries_mca_right', mcaSeeds),
  ...bilateral('arteries_posterior', [
    ['PICA', '小脑后下动脉', 'posterior inferior cerebellar artery', '绕延髓外侧与小脑扁桃体形成尾侧袢和脉络膜袢，与后组脑神经及延髓穿支关系密切。'],
    ['AICA', '小脑前下动脉', 'anterior inferior cerebellar artery', '经桥小脑角常形成内听道袢，紧邻面神经与前庭蜗神经并可发出迷路动脉。'],
    ['SCA', '小脑上动脉', 'superior cerebellar artery', '在动眼神经下方、三叉神经上方绕中脑与上脑桥外侧走行，是三叉神经痛常见责任血管。'],
    ['PCA P1', '大脑后动脉 P1 交通前段', 'precommunicating P1 segment', '自基底动脉顶端延伸至后交通动脉汇合处，向背侧发出脚间池丘脑穿支。'],
    ['PCA P2', '大脑后动脉 P2 交通后段', 'postcommunicating P2 segment', '经脚池、环池绕中脑外侧与海马旁回之间向后走行，位于小脑幕游离缘内侧。'],
    ['Paramedian pontine artery, cisternal segment', '脑桥旁正中动脉池内段', 'paramedian pontine artery cisternal segment', '自基底动脉背外侧发出并在脑桥腹侧蛛网膜下腔短暂走行后入脑，岩斜与颞下入路牵拉分离时严禁损及。'],
    ['Vertebral V3 to V4', '椎动脉 V3 至 V4 段', 'vertebral artery V3 to V4 segment', 'V3 段绕寰椎侧块与后弓椎动脉沟穿入硬膜，V4 段沿延髓腹外侧上行汇合成基底动脉。'],
  ]),
  ...midline('arteries_posterior', [
    ['Basilar artery', '基底动脉', 'basilar artery', '沿脑桥基底沟上行至脚间池顶端分叉，两侧发出小脑支与大量脑干穿支。'],
  ]),
  ...bilateral('veins_dural_sinuses', [
    ['Transverse sinus', '横窦', 'transverse sinus', '自窦汇沿小脑幕附着缘向外侧走行至岩骨移行处，双侧优势回流常存在解剖差异。'],
    ['Sigmoid sinus', '乙状窦', 'sigmoid sinus', '在岩骨乙状窦沟内呈 S 形下行至颈静脉孔续为颈内静脉，界定乙状窦后骨窗前外侧边界。'],
    ['Cavernous sinus', '海绵窦', 'cavernous sinus', '鞍旁两侧硬膜静脉腔，内有颈内动脉海绵窦段与展神经穿行，外侧壁含动眼、滑车及三叉神经眼支、上颌支。'],
    ['Vein of Labbe', '拉贝静脉', 'inferior anastomotic vein of Labbé', '颞叶外下方重要吻合静脉常汇入横窦前外侧段，颞下与前岩骨入路抬高颞叶时损伤可致颞叶静脉性梗死。'],
    ['Superior petrosal sinus', '岩上窦', 'superior petrosal sinus', '沿岩骨嵴走行并连接海绵窦与横窦乙状窦交界，接纳岩上静脉复合体回流。'],
    ['Dandy vein', '岩上静脉', 'superior petrosal vein of Dandy', '桥小脑角常见多支汇合成的静脉干，汇入岩上窦，乙状窦后及小脑上内侧分离时需优先保留。'],
    ['Parietal parasagittal bridging vein', '顶部矢状窦旁桥静脉', 'parietal parasagittal bridging vein', '皮质回流静脉跨越硬膜下间隙汇入上矢状窦，纵裂与窦旁入路牺牲可引起邻近运动区静脉性水肿或梗死。'],
  ]),
  ...midline('veins_dural_sinuses', [
    ['Superior sagittal sinus', '上矢状窦', 'superior sagittal sinus', '位于大脑镰上附着缘，中线及旁正中开颅须依据静脉成像定位窦边缘及旁窦静脉湖。'],
    ['Torcula', '窦汇', 'confluence of sinuses', '上矢状窦、直窦、枕窦与双侧横窦交汇处，构型常偏向一侧优势横窦。'],
    ['Straight sinus', '直窦', 'straight sinus', '沿大脑镰与小脑幕交界脊线向后下行至窦汇，接纳大脑大静脉及下矢状窦。'],
  ]),
  ...bilateral('veins_deep_galen', [
    ['Internal cerebral vein', '大脑内静脉', 'internal cerebral vein', '沿第三脑室顶脉络组织并排向后行，前方由丘纹静脉与透明隔静脉在室间孔后缘汇成。'],
    ['Basal vein of Rosenthal', '罗森塔尔基底静脉', 'basal vein of Rosenthal', '起自前穿质下方经环池绕中脑向上后方汇入大脑大静脉，幕切迹与后第三脑室手术需注意保护。'],
  ]),
  ...midline('veins_deep_galen', [
    ['Vein of Galen', '大脑大静脉', 'great cerebral vein of Galen', '位于四叠体池松果体后上方，接纳双侧大脑内静脉与基底静脉后续入直窦，松果体手术常被推向上方。'],
  ]),
  ...bilateral('cn1_olfactory', [
    ['Olfactory bulb', '嗅球', 'olfactory bulb', '贴附于前颅底筛板鸡冠外侧方，接收嗅丝一级感觉传入并由僧帽细胞与簇状细胞向嗅束投射，是额底最低位定位参照。'],
    ['Olfactory tract', '嗅束', 'olfactory tract', '沿额叶直回与眶回之间的嗅沟向后走行分出嗅纹，额下及眶上外侧抬高额底需锐性保留蛛网膜界面。'],
  ]),
  ...bilateral('cn2_optic', [
    ['CN II optic nerve', '视神经', 'optic nerve', '自眶内经视神经管入颅池向后内行至视交叉，前床突与鞍结节病变可压迫其管内段与血供。'],
    ['Optic tract', '视束', 'optic tract', '自视交叉后外侧角向后绕大脑脚投射至外侧膝状体，承载对侧半视野视觉纤维。'],
  ]),
  ...midline('cn2_optic', [
    ['Optic chiasm', '视交叉', 'optic chiasm', '位于鞍上池垂体柄前上方，经鼻及经额鞍区手术需识别前移或后移型变异及垂体上动脉穿支。'],
  ]),
  ...bilateral('cn3_4_6_ocular', [
    ['CN III oculomotor', '动眼神经', 'oculomotor nerve', '自脚间窝出中脑后穿行于大脑后动脉与小脑上动脉之间，紧邻后交通动脉经海绵窦顶缘走向眶上裂。'],
    ['CN IV trochlear', '滑车神经', 'trochlear nerve', '唯一自中脑背侧发出且最纤细的脑神经，绕大脑脚外侧经小脑幕游离缘下方入海绵窦并经眶上裂入眶，切幕时极易受损。'],
    ['CN VI abducens', '展神经', 'abducens nerve', '自脑桥延髓沟内侧上行经斜坡硬膜及 Dorello 管穿入海绵窦内，岩尖磨除与斜坡手术需重点辨认。'],
  ]),
  ...bilateral('cn5_trigeminal', [
    ['CN V root and Meckel cave', '三叉神经根及梅克尔腔区域', 'trigeminal root and Meckel cave region', '示脑桥外侧三叉神经感觉运动根经三叉神经孔进入 Meckel 腔及半月神经节的复合结构。'],
    ['CN V1 ophthalmic', '三叉神经眼支', 'ophthalmic division of the trigeminal nerve', '沿海绵窦外侧壁前上行经眶上裂出颅，传导前额角膜感觉，手术保留有助于预防神经源性角膜炎。'],
    ['CN V2 maxillary', '三叉神经上颌支', 'maxillary division of the trigeminal nerve', '经圆孔出中颅窝，构成中颅窝外侧硬膜间分离的重要下边界标志之一。'],
    ['CN V3 mandibular', '三叉神经下颌支', 'mandibular division of the trigeminal nerve', '经卵圆孔出颅含咀嚼运动支，后外侧邻棘孔与脑膜中动脉，后缘界定 Kawase 前岩骨磨除三角前界。'],
  ]),
  ...bilateral('cn7_8_cpa', [
    ['CN VII facial', '面神经', 'facial nerve', '出脑干区位于前庭蜗神经内前下方并在内听道居前上方，前庭神经鞘瘤可将其牵压移位至包膜前方。'],
    ['CN VIII vestibulocochlear', '前庭蜗神经', 'vestibulocochlear nerve', '由耳蜗神经与前庭上下神经组成穿行桥小脑角入内听道，听力保留手术需保护内听动脉并避免过度牵拉。'],
  ]),
  ...bilateral('cn9_12_lower', [
    ['CN IX glossopharyngeal', '舌咽神经', 'glossopharyngeal nerve', '自橄榄后沟最上端发出经颈静脉孔神经部出颅，受损可影响咽感觉与吞咽反射。'],
    ['CN X vagus', '迷走神经', 'vagus nerve', '自橄榄后沟中段多束根丝发出经颈静脉孔出颅，损伤可导致声嘶、吞咽困难及误吸风险。'],
    ['CN XI accessory', '副神经', 'accessory nerve', '脊髓根经枕骨大孔上行与颅根伴行经颈静脉孔出颅，远外侧入路在椎动脉周围易遇及。'],
    ['CN XII hypoglossal', '舌下神经', 'hypoglossal nerve', '自延髓前外侧沟发出经舌下神经管出颅，远外侧经髁或髁上扩展时须明确其在椎动脉后上方的走行。'],
  ]),
]

export const subpartsById: ReadonlyMap<string, NeurovascularSubpartMeta> = new Map(
  NEUROVASCULAR_SUBPARTS.map((item) => [item.partId, item]),
)

export const subpartsByParentId: ReadonlyMap<string, readonly NeurovascularSubpartMeta[]> = (() => {
  const grouped = new Map<string, NeurovascularSubpartMeta[]>()
  for (const item of NEUROVASCULAR_SUBPARTS) {
    const list = grouped.get(item.parentId) ?? []
    list.push(item)
    grouped.set(item.parentId, list)
  }
  return grouped
})()

const rawLookup = new Map<string, NeurovascularSubpartMeta>(
  NEUROVASCULAR_SUBPARTS.map((item) => [`${item.parentId}::${item.rawNodeName}`, item]),
)

export function subpartByRawNode(parentId: string, rawNodeName: string): NeurovascularSubpartMeta | undefined {
  return rawLookup.get(`${parentId}::${rawNodeName}`)
}

export function mirrorSubpartId(partId: string, reflected: boolean): string {
  if (!reflected) return partId
  return subpartsById.get(partId)?.mirrorPartId ?? partId
}
