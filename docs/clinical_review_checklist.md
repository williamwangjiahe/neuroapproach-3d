# NeuroApproach 3D — 临床内容逐条复核清单（18 场景 × 17 入路 × 37 切口变式）

> [!NOTE]
> 本清单已按 **BrainFacts 3D Brain** 与 **3D Atlas of Neurological Surgery**（Rhoton / Cohen-Gadol / Ribas）完成系统性解剖、临床与几何校对，并与 `src/data/scenarios.ts`、`src/data/approaches.ts`、`src/data/anatomyCatalog.ts` 及 `src/data/sulcalKeypoints.ts` 保持严格同步。你可以在应用右侧“术野解剖”标签页中点击 **标记为临床已复核**（自动保存至浏览器本地）。

---

## 一、18 个典型病灶场景核对表

| # | 场景 ID | 病灶名称 | 病种 | MNI152 RAS (mm) | 首选入路 | 备选与条件对比入路 | 核心权威出处 | 复核状态 |
|---|---|---|---|---|---|---|---|---|
| 1 | `acoma-aneurysm` | 前交通动脉瘤 | 动脉瘤 | `(1, 19, -3)` | `pterional` 翼点 | `lateral-supraorbital` LSO / `orbitozygomatic` 眶颧 / `modified-lateral-supraorbital` mLSO（含瘤顶指向 `domeDirectionRas`） | Rhoton / Neurosurgical Atlas | [x] 已校对 |
| 2 | `pcoma-mca-aneurysm` | 后交通或大脑中动脉瘤 | 动脉瘤 | `(14, 1, -15)`（MCA 对比靶点 `33, 0, -7`） | `pterional` 翼点 | `lateral-supraorbital` LSO / `modified-lateral-supraorbital` mLSO / `transsylvian-insular` 经外侧裂 | Rhoton / Neurosurgical Atlas | [x] 已校对 |
| 3 | `putaminal-ich` | 壳核脑出血 | 脑出血 | `(27, -1, 3)` | `transsylvian-insular` 经外侧裂岛叶 | `transcortical-convexity` 凸面经皮质 | Neurosurgical Atlas / AHA-ASA 2022 | [x] 已校对 |
| 4 | `cerebellar-ich` | 小脑出血 | 脑出血 | `(15, -64, -36)` | `midline-suboccipital` 枕下正中 | `retrosigmoid` 乙状窦后（明确 AHA/ASA ≥15 mL、脑干受压或脑积水减压指征） | Rhoton / AHA-ASA 2022 | [x] 已校对 |
| 5 | `sellar-tuberculum` | 鞍结节脑膜瘤 | 肿瘤 | `(0, 12, -15)` | `endoscopic-endonasal` 内镜经鼻 | `subfrontal` 额下 / `modified-lateral-supraorbital` mLSO / `lateral-supraorbital` LSO | Neurosurgical Atlas / Rhoton | [x] 已校对 |
| 6 | `cpa-vestibular-schwannoma` | 桥小脑角前庭神经鞘瘤 | 肿瘤 | `(32, -27, -39)` | `retrosigmoid` 乙状窦后 | `far-lateral` 远外侧 | Rhoton / Neurosurgical Atlas | [x] 已校对 |
| 7 | `petroclival-tentorial` | 岩斜区与小脑幕脑膜瘤 | 肿瘤 | `(19, -21, -29)` | `subtemporal-kawase` 颞下经岩前 Kawase | `modified-subtemporal` 改良颞下 / `retrosigmoid` 乙状窦后 | Rhoton / Neurosurgical Atlas | [x] 已校对 |
| 8 | `parasagittal-falcine` | 矢状窦旁与大脑镰旁脑膜瘤 | 肿瘤 | `(9, 18, 65)` | `anterior-interhemispheric` 前半球间 | `transcortical-convexity` 凸面经皮质 | Neurosurgical Atlas / Rhoton | [x] 已校对 |
| 9 | `pineal-posterior-3v` | 松果体区与第三脑室后部肿瘤 | 肿瘤 | `(0, -32, 3)` | `supracerebellar-infratentorial` 幕下小脑上 | `midline-suboccipital` 枕下正中 | Rhoton / Neurosurgical Atlas | [x] 已校对 |
| 10 | `cortical-sylvian-avm` | 皮质与外侧裂动静脉畸形 | AVM | `(49, -11, 13)` | `transsylvian-insular` 经外侧裂岛叶 | `transcortical-convexity` 凸面经皮质 | Neurosurgical Atlas / Rhoton | [x] 已校对 |
| 11 | `trauma-sdh-malignant-mca` | 急性硬膜下血肿与恶性大脑中动脉梗死减压 | 创伤急诊 | `(58, -11, 29)` | `trauma-hemispheric-flap` 大骨瓣半球减压 | `transcortical-convexity` 凸面经皮质 | Neurosurgical Atlas / BTF Guidelines | [x] 已校对 |
| 12 | `mvd-tn-hfs` | 三叉神经痛与面肌痉挛微血管减压 | 功能神外 | `(17, -34, -37)`（乙状窦后 MVD 亚型已校准至 V 根 REZ `18.1, -20.3, -29` 与 VII 根 REZ `19.1, -24.4, -38`） | `retrosigmoid` 乙状窦后（支持 V 根 / VII 根亚型切换） | `far-lateral` 远外侧 | Rhoton / Neurosurgical Atlas | [x] 已校对 |
| 13 | `foramen-magnum-ventral` | 腹侧枕骨大孔脑膜瘤 | 肿瘤 | `(7, -35, -66)` | `far-lateral` 远外侧 | `midline-suboccipital` 枕下正中 | Rhoton / Neurosurgical Atlas | [x] 已校对 |
| 14 | `ventricular-trigone-colloid` | 侧脑室三角区病变与第三脑室胶样囊肿 | 肿瘤 | `(26, -45, 15)`（Monro 孔对比靶点 `0, -2, 10`） | `transcortical-convexity` 凸面经皮质 | `anterior-interhemispheric` 前半球间 | Rhoton / Neurosurgical Atlas | [x] 已校对 |
| 15 | `insular-medial-temporal` | 岛叶与内侧颞叶肿瘤 | 肿瘤 | `(37, -13, -3)`（内侧颞叶对比靶点 `25, -16, -15`） | `transsylvian-insular` 经外侧裂岛叶 | `subtemporal` 经典颞下入路 | Neurosurgical Atlas / Rhoton | [x] 已校对 |
| 16 | `medial-sphenoid-clinoid` | 蝶骨嵴内侧与前床突脑膜瘤 | 肿瘤 | `(17, 13, -21)` | `pterional` 翼点 | `modified-lateral-supraorbital` mLSO / `orbitozygomatic` 眶颧 / `lateral-supraorbital` LSO | Rhoton / Neurosurgical Atlas | [x] 已校对 |
| 17 | `basilar-apex-aneurysm` | 基底动脉顶端动脉瘤 | 动脉瘤 | `(0, -14, -15)` | `modified-subtemporal` 改良颞下 | `subtemporal` 经典颞下 / `orbitozygomatic` 眶颧 | Rhoton / Neurosurgical Atlas | [x] 已校对 |
| 18 | `trigeminal-schwannoma` | 哑铃型三叉神经鞘瘤 | 肿瘤 | `(22, -14, -28)` | `modified-subtemporal` 改良颞下 | `subtemporal-kawase` Kawase / `subtemporal` 经典颞下 / `retrosigmoid` 乙状窦后 | Neurosurgical Atlas / Samii | [x] 已校对 |

---

## 二、17 条黄金手术入路（含 37 种切口变体与可达范围）核对

| # | 入路 ID | 入路名称 | 内置皮肤切口变式 | 重点核对项（骨窗 · 可达范围边界 · 核心避坑） |
|---|---|---|---|---|
| 1 | `pterional` | 翼点入路 | 经典发际内弧形翼点 / 微创迷你翼点 | McCarty 关键孔、蝶骨嵴外侧磨平至眶上裂外端；微创迷你翼点配专属骨窗要点与局部十字切开硬膜；核心覆盖前循环 Willis 环与鞍旁 |
| 2 | `lateral-supraorbital` | 眶上外侧入路 | Hernesniemi 发际内短弧形切口 / 额颞发际弧形切口 | 额骨颞上线单孔开颅、约 4 cm 小骨瓣平前颅底，切口止于颧弓上方，不常规截颧弓；保护面神经额支与减少颞肌剥离萎缩 |
| 3 | `modified-lateral-supraorbital` | 改良眶上外侧入路 | 扩展发际内眶上外侧切口 / 眉弓外侧延伸锁孔切口 | 1–2 孔低位额眶蝶骨瓣，充分磨平蝶骨嵴并行前床突磨除与视神经管开放；眉弓外侧延伸变式配眶上神经保护要点 |
| 4 | `orbitozygomatic` | 眶颧入路 | 额颞颧弓延伸弧形 / 额颞半冠状切口 | 眶上缘 + 颧弓截骨增加由下向上仰角，扩展可达高位前交通及脚间窝上份 |
| 5 | `subfrontal` | 额下入路 | 单侧额部发际内弧形 / 眉弓锁孔切口 / 双额冠状切口 | 贴前颅底进入视交叉池，保护嗅束并严密修补开放额窦；眉弓锁孔与双额冠状均配独立骨窗与硬膜切开说明 |
| 6 | `anterior-interhemispheric` | 前半球间入路 | 前额跨中线短弧形 / 前额马蹄形切口 | 避开上矢状窦旁桥静脉、识别双侧胼周动脉后再切开胼胝体；覆盖高位纵裂及三脑室前部 Monro 孔路径 |
| 7 | `transsylvian-insular` | 经外侧裂岛叶入路 | 额颞弧形切口 / 后延问号切口 | 锐性分离外侧裂保护 M2/M3 及外侧豆纹动脉；后延问号切口扩展后部岛叶与颞上回暴露范围 |
| 8 | `transcortical-convexity` | 凸面经皮质入路 | 凸面弧形切口 / 导航定位直切口 | 避开中央沟、语言区与视放射；优先经顶间沟或颞顶交界进入侧脑室三角区并保护直窦 |
| 9 | `subtemporal` | 经典颞下入路 | 倒 U 马蹄形颞部切口 / 耳前垂直线性切口 / 前方蒂颞部问号切口 | 平中颅窝底颞骨低位窗，不截颧弓、不磨岩尖；严格保护 **Labbé 静脉**，操作角受限于颞叶牵拉与小脑幕缘 |
| 10 | `modified-subtemporal` | 改良颞下入路 | 扩展前方蒂颞部问号切口 / 改良耳上大弧形切口 | 颧弓截骨降低底缘视角 + 小脑幕切开/Meckel 腔硬膜间入路；显著扩展至脚间窝、上斜坡及哑铃型骑跨病灶 |
| 11 | `subtemporal-kawase` | 颞下岩前 Kawase 入路 | 标准问号形切口 / 耳上倒 U 切口 | 外层颞骨开窗要求 **颞鳞下缘咬平至中颅窝底**；深部沿 **岩浅大神经 GSPN**、弓状隆起、三叉神经下颌支 V3 及岩嵴界定的岩前骨区磨除进入桥前池（已移除悬空三维贴片） |
| 12 | `retrosigmoid` | 乙状窦后入路 | 经典直切口 / C 形切口 / 懒 S 形切口 | 星点定位横窦-乙状窦交界，保护岩上静脉（Dandy 静脉）与 CN VII/VIII；C 形及懒 S 形切口提供充分肌瓣外翻与操作角，术后需严密封闭乳突气房骨蜡并水密缝合硬膜以降低脑脊液漏风险 |
| 13 | `midline-suboccipital` | 枕下正中入路 | 枕下正中直切口 / 枕下旁正中倒 U 切口 | 枕外粗隆至 C2；咬除枕骨大孔后缘及必要时 C1 后弓；旁正中倒 U 变式补充枕大神经保护与小脑扁桃体通道 |
| 14 | `far-lateral` | 远外侧入路 | 倒曲棍球棒切口 / 乳突后微创弧形 / 马蹄形切口 | 显露椎动脉 V3 段与 **寰椎后弓椎动脉沟及枕下静脉丛**，必要时部分磨除枕髁后内 1/3、保护舌下神经管 CN XII |
| 15 | `supracerebellar-infratentorial` | 幕下小脑上入路 | 高位枕下旁正中直切口 / 高位枕下正中直切口 | 半坐位头颈前屈（`headExtensionDeg = -45°`，使小脑幕接近水平位），构建小脑上表面至天幕下的弧形自然重力下垂走廊，保护 Galen 静脉、大脑内静脉与滑车神经 |
| 16 | `endoscopic-endonasal` | 内镜经鼻入路 | 鼻孔自然通道 | 真鼻孔中线起点的经蝶弯曲入路，鼻中隔黏膜瓣预制，识别海绵窦段颈内动脉隆起与视神经管，多层颅底重建防脑脊液漏 |
| 17 | `trauma-hemispheric-flap` | 大骨瓣半球减压入路 | 标准大骨瓣大问号 / 扩大去大骨瓣大问号 | 双侧标准型（右 `166.15 × 121.57 mm` / 左 `166.10 × 121.33 mm`）与扩大型（右 `182.42 × 127.68 mm` / 左 `182.17 × 127.45 mm`）闭合骨瓣及磨除区严格包络于切口+蒂部内（`insideFraction = 1.000`），耳周段下缘安全止于耳郭根上方（`earFlapMinZ ≥ -29 mm`），并提供左脑原生投影几何 `leftSideGeometry` |

---

## 三、10 个经典颅骨标志点与 7 个 Ribas (2006) 脑沟关键点核对

1. **颅骨表面标志点（`CRANIOMETRIC_LANDMARKS`，全库 10 点按各入路相关性以 `1–N` 号黄铜数字标牌 + 导览跳转呈现）**：
   - `pterion` 翼点 · `mccarty-keyhole` 麦卡蒂关键孔 · `asterion` 星点 · `inion` 枕外隆凸 · `nasion` 鼻根点 · `ts-junction` 横窦乙状窦交界 · `mastoid-tip` 乳突尖 · `zygomatic-root` 颧弓根 · `supraorbital-notch` 眶上切迹 · `bregma` 前囟点。
2. **Ribas 脑沟与颅底关键点（`src/data/sulcalKeypoints.ts`，`Ribas et al., Neurosurgery 2006`）**：
   - `ASyP` 外侧裂前点 · `IFSp` 额下中央前沟交点 · `SFSp` 额上中央前沟交点 · `SRP` 中央沟上端 · `IRP` 中央沟下端 · `IPSp` 顶内中央后沟交点 · `PSqP` 顶乳鳞缝移行点（经 3D 视口「Ribas 脑沟点」一键开关可视化）。
3. **三维渲染与引擎质控要点**：
   - **空间安全评估**：`spatialAdvisor.ts` 将血管（上矢状窦、直窦、横窦、乙状窦、海绵窦、双侧 Labbé 静脉、前后循环动脉）及脑神经升级为连续折线距离评估，并增设颅腔椭球越界检测。
   - **包络可达性评估**：`reachEvaluator.ts` 在 240 个体积采样点外新增 26 个球面外缘探针，显著降低薄壳外溢导致的 `full / 100%` 假阳性判断。
   - **辅助虚线与图层联动**：发际线、闭合骨窗轮廓及闭合磨除区虚线受右侧“辅助虚线”开关（默认关闭）及对应皮肤/颅骨图层实时可见性双重控制。
   - **颅底神经血管与深部解剖细分（187 项）**：全库 31 个 GLB 包含 187 个可单独选中与孤立的子结构（含丘脑前部/背内侧中央/丘脑枕、脑干四段含上颈髓、上颈椎 C1–C4 及椎间盘、双侧 6 大脑叶、脑室 11 部、基底节与边缘核团、胼胝体与穹隆、垂体与垂体柄、小脑半球与蚓部、大脑镰与小脑幕，以及颅底脑神经与 Willis 环分段血管）；全部通过脑干、小脑、硬膜窦与邻近颅底血管零穿透门禁。
   - **首次视图默认整洁态**：初始化默认隐藏切口、骨窗开启、手术走廊及颅骨标志点（可通过面板点选开启，并支持 `overlays=` 与 `part=` URL Hash 参数共享）。
   - **双语术语红线**：全部 `BilingualText` 字段及 `APPROACH_CATEGORIES` 别名通过正交测试校验，零半角或全角括号。
