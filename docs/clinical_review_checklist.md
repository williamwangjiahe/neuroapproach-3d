# NeuroApproach 3D — 临床内容逐条复核清单（18 场景 × 17 入路 × 37 切口变式）

> [!NOTE]
> 本清单当前状态均为 `draft`（待临床医生复核）。你可以在应用右侧“术野解剖”标签页中点击 **标记为临床已复核**（自动保存至浏览器本地），或在审阅后直接通知我批量修订 `src/data/scenarios.ts` 与 `src/data/approaches.ts`。

---

## 一、18 个典型病灶场景核对表

| # | 场景 ID | 病灶名称 | 病种 | MNI152 RAS (mm) | 首选入路 | 备选对比入路 | 核心权威出处 | 复核状态 |
|---|---|---|---|---|---|---|---|---|
| 1 | `acoma-aneurysm` | 前交通动脉瘤 | 动脉瘤 | `(1, 19, -3)` | `pterional` 翼点 | `orbitozygomatic` 眶颧 | Rhoton / Neurosurgical Atlas | [ ] 待复核 |
| 2 | `pcoma-mca-aneurysm` | 后交通或大脑中动脉瘤 | 动脉瘤 | `(14, 1, -15)` | `pterional` 翼点 | `transsylvian-insular` 经外侧裂 | Rhoton / Neurosurgical Atlas | [ ] 待复核 |
| 3 | `basilar-apex-aneurysm` *(v3新增)* | 基底动脉顶端动脉瘤 | 动脉瘤 | `(0, -14, -15)` | `modified-subtemporal` 改良颞下 | `subtemporal` 经典颞下 / `orbitozygomatic` 眶颧 | Rhoton / Neurosurgical Atlas | [ ] 待复核 |
| 4 | `putaminal-ich` | 壳核脑出血 | 脑出血 | `(27, -1, 3)` | `transsylvian-insular` 经外侧裂-岛叶 | `transcortical-convexity` 凸面经皮质 | Neurosurgical Atlas / AHA 2022 | [ ] 待复核 |
| 5 | `cerebellar-ich` | 小脑出血 | 脑出血 | `(15, -64, -36)` | `midline-suboccipital` 枕下正中 | `retrosigmoid` 乙状窦后 | Rhoton / AHA 2022 | [ ] 待复核 |
| 6 | `sellar-tuberculum` | 鞍结节脑膜瘤 | 肿瘤 | `(0, 12, -15)` | `endoscopic-endonasal` 内镜经鼻 | `subfrontal` 额下 | Neurosurgical Atlas / Rhoton | [ ] 待复核 |
| 7 | `cpa-vestibular-schwannoma` | 桥小脑角前庭神经鞘瘤 | 肿瘤 | `(21, -33, -34)` | `retrosigmoid` 乙状窦后 | `subtemporal-kawase` 颞下前岩骨 | Rhoton / Neurosurgical Atlas | [ ] 待复核 |
| 8 | `trigeminal-schwannoma` *(v3新增)* | 哑铃型三叉神经鞘瘤 | 肿瘤 | `(18, -14, -22)` | `modified-subtemporal` 改良颞下 | `subtemporal-kawase` Kawase / `subtemporal` 经典颞下 / `retrosigmoid` 乙状窦后 | Neurosurgical Atlas / Samii | [ ] 待复核 |
| 9 | `petroclival-tentorial` | 岩斜区与小脑幕脑膜瘤 | 肿瘤 | `(13, -24, -29)` | `subtemporal-kawase` 颞下前岩骨 | `modified-subtemporal` 改良颞下 / `retrosigmoid` 乙状窦后 | Rhoton / Neurosurgical Atlas | [ ] 待复核 |
| 10 | `parasagittal-falcine` | 矢状窦旁与大脑镰旁脑膜瘤 | 肿瘤 | `(10, -10, 56)` | `anterior-interhemispheric` 前纵裂 | `transcortical-convexity` 凸面经皮质 | Neurosurgical Atlas / Rhoton | [ ] 待复核 |
| 11 | `pineal-posterior-3v` | 松果体区与第三脑室后部肿瘤 | 肿瘤 | `(0, -34, 4)` | `supracerebellar-infratentorial` 幕下小脑上 | `anterior-interhemispheric` 前纵裂 / `transcortical-convexity` 枕下经天幕 | Rhoton / Neurosurgical Atlas | [ ] 待复核 |
| 12 | `cortical-sylvian-avm` | 大脑凸面与外侧裂区 AVM | AVM | `(46, -4, 14)` | `transsylvian-insular` 经外侧裂 | `transcortical-convexity` 凸面经皮质 | Neurosurgical Atlas / Rhoton | [ ] 待复核 |
| 13 | `trauma-sdh-malignant-mca` | 急性硬膜下血肿与恶性 MCA 梗死减压 | 创伤急诊 | `(52, -6, 16)` | `trauma-hemispheric-flap` 外伤大骨瓣 | `transcortical-convexity` 局部凸面 | Neurosurgical Atlas / Guidelines | [ ] 待复核 |
| 14 | `mvd-tn-hfs` | 三叉神经痛与面肌痉挛微血管减压 | 功能神外 | `(16, -29, -31)` | `retrosigmoid` 乙状窦后（锁孔） | `subtemporal-kawase` 颞下前岩骨 | Rhoton / Neurosurgical Atlas | [ ] 待复核 |
| 15 | `foramen-magnum-ventral` | 腹侧枕骨大孔脑膜瘤 | 肿瘤 | `(8, -36, -50)` | `far-lateral` 远外侧入路 | `midline-suboccipital` 枕下正中 | Rhoton / Neurosurgical Atlas | [ ] 待复核 |
| 16 | `ventricular-trigone-colloid` | 侧脑室三角区病变与第三脑室胶样囊肿 | 肿瘤 | `(22, -46, 16)` | `transcortical-convexity` 凸面经皮质 | `anterior-interhemispheric` 经胼胝体前部 | Rhoton / Neurosurgical Atlas | [ ] 待复核 |
| 17 | `insular-medial-temporal` | 岛叶胶质瘤与内侧颞叶海马病灶 | 肿瘤 | `(36, 0, -4)` | `transsylvian-insular` 经外侧裂-岛叶 | `transcortical-convexity` 凸面经皮质 | Neurosurgical Atlas / Rhoton | [ ] 待复核 |
| 18 | `medial-sphenoid-clinoid` | 蝶骨嵴内侧与前床突脑膜瘤 | 肿瘤 | `(20, 12, -16)` | `orbitozygomatic` 眶颧入路 | `pterional` 翼点 | Rhoton / Neurosurgical Atlas | [ ] 待复核 |

---

## 二、17 条黄金手术入路（含多切口变式与可达范围）核对

| # | 入路 ID | 入路名称 | 内置皮肤切口变式 | 重点核对项（骨窗 · 可达范围边界 · 核心避坑） |
|---|---|---|---|---|
| 1 | `pterional` | 翼点入路 | 经典 Yasargil 弧形 / 微创迷你翼点 (5–7 cm) | McCarty 关键孔、蝶骨嵴外侧磨平；核心覆盖前循环 Willis 环与鞍旁，后下方盲区受天幕缘限制 |
| 2 | `lateral-supraorbital` *(新增)* | 眶上外侧入路 (LSO) | Hernesniemi 发际内短弧形 / 额颞前发际短弧 | 额骨颞上线单孔开颅、~4 cm 小骨瓣平前颅底，切口止于颧弓上方 2–3 cm，不常规截颧弓；保护面神经额支与减少颞肌萎缩 |
| 3 | `modified-lateral-supraorbital` *(新增)* | 改良眶上外侧入路 (mLSO) | 扩展发际内眶上外侧 / 眉弓外侧延伸锁孔 | 1–2 孔低位额眶蝶骨瓣，充分磨平蝶骨嵴 + 硬膜外/内前床突磨除与视神经管开放，显著拓展至前床突与床突旁 ICA |
| 4 | `orbitozygomatic` | 眶颧入路 | 经典扩翼点发际内 / 迷你眶颧短弧 | 眶上缘+颧弓截骨增加由下向上仰角，扩展可达高位前交通及脚间窝上份 |
| 3 | `subfrontal` | 额下入路 | 单侧额部弧形 / 眉弓锁孔 (3–4 cm) / 双额冠状 | 贴前颅底进入视交叉池，保护嗅束、修补开放额窦 |
| 4 | `anterior-interhemispheric` | 前纵裂入路 | 额部半冠状 / 旁正中直切口 | 避开上矢状窦旁桥静脉、识别双侧胼周动脉后再切开胼胝体 |
| 5 | `transsylvian-insular` | 经外侧裂-岛叶入路 | 额颞外侧裂弧形 / 局部微创外侧裂弧形 | 锐性分开外侧裂保护 M2/M3 及外侧豆纹动脉 |
| 6 | `transcortical-convexity` | 凸面经皮质入路 | 靶向线性 / 马蹄形皮瓣 | 避开中央沟、语言区与视放射；枕下经天幕注意保护直窦 |
| 7 | `subtemporal` *(v3新增)* | 经典颞下入路 | 倒 U 马蹄形 / 耳前垂直线性 / 耳前问号形 | 平中颅窝底颞骨低位窗（不截颧弓、不磨岩尖）；保护 **Labbé 静脉**，范围受限于颞叶牵拉与小脑幕缘 |
| 8 | `modified-subtemporal` *(v3新增)* | 改良颞下入路 | 耳前扩展问号切口 / 改良耳上大弧形 | 颧弓截骨降底缘视角 + 小脑幕切开/Meckel 腔硬膜间入路；显著扩展至脚间窝、上斜坡及中后颅窝骑跨肿瘤 |
| 9 | `subtemporal-kawase` | 颞下前岩骨 (Kawase) 入路 | 标准问号形 / 耳上倒 U | 识别 GSPN、弓状隆起与 V3 构成 Kawase 三角并磨除岩尖至内听道前方 |
| 10 | `retrosigmoid` | 乙状窦后入路 | 经典直切口 / **C 形切口** / 懒 S 形 | 星点定位横窦-乙状窦交界，保护 Dandy 静脉与 CN VII/VIII；C 形可扩大操作角并减少术后头痛/CSF 漏 |
| 11 | `midline-suboccipital` | 枕下正中入路 | 后正中直切口 / 旁正中直切口 | Inion 至 C2；咬除枕骨大孔后缘及必要时 C1 后弓 |
| 12 | `far-lateral` | 远外侧入路 | 倒曲棍球棒 / 乳突后微创弧形 / 马蹄形 | 显露椎动脉 V3 段，磨除枕髁后 1/3 内缘、保护舌下神经管 CN XII |
| 13 | `supracerebellar-infratentorial` | 幕下小脑上入路 | 后正中直切口 / 旁正中直切口 | 跨越横窦下缘；四叠体池内保护大脑内静脉、Galen 静脉与滑车神经 |
| 14 | `endoscopic-endonasal` | 内镜经鼻入路 | 双鼻孔经蝶内镜通道（无外切口） | 鼻中隔黏膜瓣预制，识别 ICA 隆起与视神经管，多层颅底重建防 CSF 漏 |
| 15 | `trauma-hemispheric-flap` | 标准外伤大骨瓣 | 经典大问号 (RQM) / **改良 Kempe T 形** | 骨瓣 >=12×15 cm 且咬平蝶骨嵴至中颅窝底；Kempe 双蒂保留头皮血供防远端缺血坏死 |
