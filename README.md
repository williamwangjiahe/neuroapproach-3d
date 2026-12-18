![NeuroApproach 3D Banner](docs/banner.png)

# NeuroApproach 3D

**交互式神经外科手术入路与颅脑三维解剖教学实验室**  
*Interactive 3D Neurosurgical Approach Selection & Rhoton-Style Anatomical Learning Lab*

[![Live Demo](https://img.shields.io/badge/GitHub%20Pages-Live%20Demo-C9A46A?style=for-the-badge)](https://williamwangjiahe.github.io/neuroapproach-3d/)
[![Windows EXE](https://img.shields.io/badge/Windows-NeuroApproach3D.exe-5FB3B3?style=for-the-badge&logo=windows)](https://github.com/williamwangjiahe/neuroapproach-3d/releases/latest/download/NeuroApproach3D.exe)
![React 19](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react)
![Three.js](https://img.shields.io/badge/Three.js-R3F-000000?style=for-the-badge&logo=three.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript)

> **在线体验 / Live Demo**：**[https://williamwangjiahe.github.io/neuroapproach-3d/](https://williamwangjiahe.github.io/neuroapproach-3d/)**  
> **Windows 绿色单文件版下载**：**[NeuroApproach3D.exe（约 2.36 MB，免安装/离线可用）](https://github.com/williamwangjiahe/neuroapproach-3d/releases/latest/download/NeuroApproach3D.exe)**

![NeuroApproach 3D Preview](docs/preview_3d.png)

---

## 核心特性 / Key Features

- **MNI152 RAS+ 标准化三维神经解剖图谱与脑沟 AO 立体着色**：31 个经几何与封闭性校验的 `.glb` 解剖网格（原始标准模型 `10.739 MB`，生产构建经 Meshopt + 量化压缩至 `2.310 MB`，体积减少 `78.5%`），涵盖头皮、发际线、颅骨穹窿与颅底、**Rhoton 级 9 分部硬脑膜反折与颅底硬膜体系**（顶部提升至顶叶凸面且前延至鸡冠的大脑镰、沿横窦与岩上窦附着并按真实幕裂间隙逐点贴合且让出中脑切迹/三叉神经孔口/岩静脉/SCIT 走廊的小脑幕、深贴小脑后蚓切迹的小脑镰、与垂体柄同心对齐的中央鞍隔孔鞍隔、避让颅骨斜坡的斜坡硬膜，以及严格限定于颞叶内侧与海马下外侧硬膜外隙并紧密包覆岩尖三叉神经节/干的双侧海绵窦硬膜壁与颞下岩尖梅克尔腔硬膜囊；全 9 项硬膜网格对皮质/小脑/脑干/深部核团/海马/脑室/颅骨通过 `validate_atlas.py` `9×16` 零穿模与神经血管零冲突门禁）、脑室、深部核团、Willis 环及前后循环动脉（包含采用单条 C² 连续主样条跨段切分导出的双侧颈内动脉 Bouthillier `C1–C7`、大脑前动脉 `A1–A3` 与大脑中动脉 `M3–M4` 零缝隙连续分段、分叉内嵌连接、**Heubner 回返动脉**与**内侧/外侧豆纹动脉**、脉络膜前动脉 `AChA`、眼动脉颅内起始段、脑桥旁正中动脉池内段，并校准 `AICA` 与 `CN VII/VIII`、`CN III` 与 `SCA/CN V1`、`CN IX` 与乙状窦、`AICA/ICA` 及 `视束/PComA` 零穿插间距）、硬膜静脉窦/深静脉（保持大脑内静脉/基底静脉→大脑大静脉→直窦解剖级联汇入、平滑跨过三叉神经孔口上脊的**岩上窦 SPS**与顶叶上矢状窦旁桥静脉）以及与脑干表面连续附着锚定的嗅神经 `CN I` 至后组脑神经 `CN XII`（其中双侧**三叉神经 CN V 根部及 V1–V3 分支**严格顺经脑桥侧外池穿入颞下硬膜外隙与梅克尔腔硬膜囊内，通过 `validate_atlas.py` 大脑皮质与海马 **0 穿入**及双侧梅克尔腔硬膜贴合 `min ≥ 0.15 mm` / `median ≤ 2.0 mm` 门禁）；在不改写原始 `.glb` 文件的前提下，PBR 渲染期对皮质、小脑、脑干、丘脑及海马自动生成 Laplacian 曲率脑沟环境光遮蔽（Sulcal AO）顶点着色，还原 Rhoton 标本级沟回立体层次，并支持三平面（轴位/冠位/矢状位）四边标准影像方位标尺（`R/L/A/P/S/I`）。
- **194 项多级深部/硬膜/颅颈细分、所见即所得视角、射线拾取穿透与 X-Ray 透视/剖面系统**：
  - **194 个可独立交互细分子结构**：支持在 3D 视口直接点击或通过左侧面板 31 结构、图层快速选择标签及 **194 细分条目**单独选中、悬停、隐藏、对比与一键**独立显示**：双侧大脑皮质基于 MNI152 RAS+ 空间脑叶网格实时无损拆分为**额叶、顶叶、颞叶、枕叶、岛叶、边缘叶**（共 12 个脑叶实体）；**硬脑膜反折与颅底硬膜**拆分为**大脑镰、小脑幕、小脑镰、鞍隔、斜坡硬膜及双侧海绵窦硬膜壁、梅克尔腔硬膜囊**共 9 个独立结构；**基底节**细分为**尾状核、壳核、苍白球**；**双侧丘脑**实时细分为**丘脑前部、背内侧与中央核群、丘脑枕**；**海马区**细分为**海马与杏仁核**；**脑室系统**细分为双侧侧脑室体/前角、颞角、枕角、室间孔及第三脑室、中脑导水管、第四脑室共 11 个分部；**胼胝体与双侧穹隆**、**垂体腺与垂体柄**、**小脑半球与蚓部**、**脑干四段（中脑、脑桥、延髓、上颈髓）**以及**上颈椎连通分量 7 细分（寰椎 C1、枢椎 C2、C3–C4 椎骨与 3 个椎间盘）**均支持独立点击高亮、组内对比与一键“独立显示”（Solo 模式自动隐藏病灶、包络与所有手术叠加物以消除遮挡，重新聚焦已隐藏目标自动解除隐藏）；聚焦卡片容器采用内容自适应高度（`flex: 0 1 auto`），卡片下方空白视口全区域透传指针与滚轮交互，短屏视口下自动滚动且不遮挡底栏；左侧预设包含**“深部解剖”**视图，聚焦分段血管/硬脑膜/深部核团/脑干/上颈椎时提供连续切段切换与一键整组对比。
  - **所见即所得无转角单选**：3D 视口单选任意血管、脑神经、脑叶、深部核团、脑室分部、脑干分段、上颈椎或小脑，或在结构清单中切换条目时，均严格维持用户当前观察视角与镜头角度不主动旋转跳转；仅当用户主动点击聚焦卡片中的“镜头聚焦到此结构”瞄准镜按钮、MVD 压迫区聚焦或颅骨标志点导览时才移动镜头。
  - **嵌套外壳从后向前 Painter 排序、X-Ray 透视与剖面/骨窗射线穿透**：渲染管线按皮肤→颅盖→颅底/颈椎→硬脑膜→皮质→后颅窝→脑室→深部核团严密同心层级分配背面 `backOrder` 与正面 `frontOrder`，在半透明透视区间（`rawAlpha < 0.72`）开启双面渲染（背面叠加 `polygonOffset` 防 Z-fighting）并关闭 `depthWrite`、在近不透明表皮/颅骨实心区间（`rawAlpha >= 0.72`）开启 `depthWrite` 确保前壁正确遮挡内壁；片元着色器基于 `N·V` 视角梯度实现中心高透视与切线轮廓清晰勾勒；射线拾取过滤器（`pickingFilter.ts`）精确剔除已被“剖面切片”或“开颅骨窗/磨除区”裁除的三角形命中点，可直接透窗点击深部血管与神经；多选对比全量更新实时镜头景深差（三维标注上限 5 对防遮挡），未就绪子结构标为“坐标加载中”。
- **MVD 病理形变联动、统一曲线走廊与自测防泄题闭环**：选择**三叉神经痛与面肌痉挛微血管减压**病例并切换 `三叉神经 V 根`（`SCA`）或 `面神经 VII 根`（`AICA`）亚型及**远外侧条件分支**（严格锁定 HFS 靶点）时，MVD 形变器兼容压缩量化 `Int16` 交错属性在客户端自动解交错反量化，真实形变责任血管袢与神经根 REZ 压迫区并在切换亚型/侧别后无损复位；**正中/旁正中幕下小脑上（SCIT）**走廊沿小脑上间隙行进零穿入直窦/大脑镰，**内镜经鼻**入口统一使用鼻孔自然起点 `[0, 128, -90]` 并由三维管道、深度环、沿走廊剖面、三平面小图与空间推荐引擎共用同一轨迹；自由定位与学习模式严格统一患者侧别映射，自测未提交前锁定规范侧别、屏蔽沿走廊剖切与分享泄题字段。
- **紧凑拉丝黄铜数字标牌、Ribas 2006 脑沟点与整洁首次视图**：首次进入应用时默认**关闭**皮肤切口、骨窗开启、手术走廊及颅骨标志点四项叠加层，以纯净三维神经解剖模型迎候交互，用户可按需在控制面板/视口按钮开启，或通过 `overlays=` 与 `part=` URL Hash 参数精确分享；全库 10 个经典颅骨表面标志点按当前入路相关性以紧凑黄铜数字标牌（`1–N`）与右侧“标志点编号导览”呈现，另内置 7 个 **Ribas 2006 脑沟与颅底关键点**（`ASyP`、`IFSp`、`SFSp`、`SRP`、`IRP`、`IPSp`、`PSqP`）。
- **经典入路术语规范与创伤大骨瓣双侧几何校准**：
  - **12 大手术入路分类与统一术语检索**：导出 `APPROACH_CATEGORIES` 与统一别名检索引擎（`approachSearch.ts`），左侧检索框支持 **Kawase 入路**、**中颅底手术**、**颞下入路**、**远外侧入路**、**颞下岩前 Kawase 入路** 等经典表述及分类名直达对应临床场景与术式，`insular-medial-temporal` 备选推荐规范指向 `subtemporal` 经典颞下入路。
  - **创伤急性硬膜下血肿双侧几何校准**：标准大骨瓣（右 `166.15 × 121.57 mm` / 左 `166.10 × 121.33 mm`）与扩大去大骨瓣（右 `182.42 × 127.68 mm` / 左 `182.17 × 127.45 mm`）大问号切口与骨窗严格收紧至切口+蒂部包络内部（`insideFraction = 1.000`、`crossings = 0`），耳周段下缘与骨瓣/磨除带安全限定于耳郭附着根部上方（`earFlapMinZ ≥ -29 mm`），并生成原生左脑实测几何（`leftSideGeometry`）。
  - **连续解剖折线防碰撞与深部结构零穿透**：`spatialAdvisor.ts` 采用连续折线距离评估矢状窦、直窦、横/乙状窦、海绵窦、双侧 Labbé 静脉、前后循环主干及脑神经净距并检测颅腔越界；`reachEvaluator.ts` 增加 26 点球面外缘探针；`subtemporal-kawase` 移除悬空三维三角贴片，保留外层颞鳞下缘咬平与深部硬膜前区解剖标志描述；后颅窝血管与新增 10 处颅底微血管/脑神经均通过 `validate_atlas.py` 零穿透门禁。
- **React 19 原生三维投影标注与教学工具栏**：原生 3D→2D 标签投影引擎（`ViewportLabels.tsx`）消除高频切换病例时的控制台异常；视口右上角提供**画笔批注**、**高分辨率 PNG 截图**、**URL Hash 分享**（含 `focus`/`part`/`overlays`/`mvd` 完整状态）、**全屏演示**及**清聚焦**。
- **首屏分片加载、流畅模式与双模式离线可用**：按功能拆包并懒加载 Three.js/R3F；31 个解剖模型分 3 级优先队列并发渲染，在 URL 中附加清单 `sha256`（缺省回退几何指纹）`?v=...` 与 `sw.js` 严格同步；Service Worker（`sw.js`）在新版本图谱全部缓存完成前保留上一版可用图谱缓存并在 5xx 断流时自动回退离线首页；EXE 桌面端分享自动生成公网演示地址，GitHub Actions 构建前强制执行 `typecheck` 与 `vitest`。
- **三种教学模式、Rhoton 每日一题彩蛋与全量表面投影红线**：包含**场景学习**（18 病例 × 17 入路 × 37 切口 × 27 骨窗）、**自由定位**与**自测考核**；顶部栏内置轻量**Rhoton 每日一题与无尽连击闯关**彩蛋（40 道双语临床题目，按本地日期确定性每日刷新并本地持久化打卡天数与最高连胜纪录，支持一键在 3D 视图定位复盘并在未提交自测时自动防泄题）；全库 36 个开颅变体钻孔严格锁定闭合骨窗边缘（`burrRimMax ≤ 0.5 mm`，实测 `≤ 0.003 mm`），双语术语严格零括号。
- **暗曜石液态玻璃与 Apple Pro 精工交互体系**：在严格保留 Rhoton 实验室暗曜石（`#0E0F11`）底色与拉丝黄铜（`#C9A46A`）视觉规范的前提下，采用凹槽式分段控件（`.mode-switch`、`.clinical-tabs`、交互模式组）、高饱和磨砂液态玻璃浮层与内嵌镜面高光、定制胶囊切换开关与精密滑块、等宽对齐数字排版（`tabular-nums`）、同心圆角层级、按压微缩即时反馈及 `prefers-reduced-motion` / `prefers-reduced-transparency` / `prefers-contrast` 全无障碍适配，并确保 HUD 下方空白视口全程透传 3D 旋转与缩放交互。

---

## 三维交互操作 / Controls

| 操作 | 功能 |
| --- | --- |
| **左键拖动 / 左键单击** | 360° 自由旋转 / 单击三维解剖网格（含独立脑叶、脑干分段与小脑）高亮并维持当前视角不自动转角 |
| **中键拖动 / 滚轮** | 平移视角 / 缩放观察 |
| **`Q` / `E` 键** | 沿视线滚转（Roll） |
| **`?` 键 / 顶栏 `使用说明`** | 打开/关闭轻量使用说明弹窗（概览功能分区、交互方式与快捷键） |
| **`Alt + R` / 顶栏 `Rhoton 解剖实验室`** | 打开/关闭每日一题与无尽连击闯关彩蛋（含 7 日打卡与 3D 联动复盘） |
| **右侧/底部视角栏** | 一键切换 全景 / 正位 / 侧位 / 颅底 / 后颅窝 / 术者视角 / 手术体位 / 左侧镜像 / 走廊深度 |
| **左上隔离滑块** | 拖拽 `0–100%` 虚化周边解剖结构，快速聚焦深部靶区与危险血管 |
| **右上教学工具栏** | `画笔批注`（3 色墨水与 `清画板`）、`截图`（导出带标注 PNG）、`分享`（复制含当前病例与视角 Hash）、`全屏`、`清聚焦` |
| **右侧标志点导览** | 点击 `1–N` 入路关联颅骨标志点编号或开启 `Ribas 脑沟点` 实现 3D 相机飞跃定位 |

---

## 37 变体正射规划图谱与校验指标

仓库内置全自动表面投影与正射图谱渲染流水线（[`scripts/atlas_pipeline/`](scripts/atlas_pipeline/)），为全部 37 个切口-骨窗组合生成带发际线、硬膜静脉窦、颅骨标志点、钻孔落点及咬平区的正射校验图，详见 [metrics.md](docs/overlay_charts/metrics.md)；逐条临床校对记录见 [clinical_review_checklist.md](docs/clinical_review_checklist.md)。

![37 Surgical Overlay Charts Contact Sheet](docs/overlay_charts/contact_sheet.png)

---

## 本地启动、离线使用与开发 / Quick Start & Offline

### 0. Windows 单文件绿色版 `NeuroApproach3D.exe`（最省心，免装 Node / Python）
- **直接下载运行**：前往 Releases 下载最新的 **[NeuroApproach3D.exe](https://github.com/williamwangjiahe/neuroapproach-3d/releases/latest/download/NeuroApproach3D.exe)**（约 `2.36 MB`），内置完整前端与 31 个三维模型，双击即以独立应用窗口运行（依赖系统 Edge / Chrome WebView，无需任何环境与网络连接，关闭窗口自动退出）。
- **本机自行打包**：
```bash
npm run build
npm run build:exe   # 输出至 release/NeuroApproach3D.exe 并自动运行 HTTP + GLB 自检
```

### 1. 本地离线一键启动（源码目录运行）
构建一次后即可完全断网运行：
```bash
# 构建生产包（含代码分包、GLB Meshopt 压缩与离线 Service Worker 生成）
npm run build

# 启动本地离线静态服务并自动打开浏览器（http://127.0.0.1:4173）
npm run offline
```
- **Windows 双击启动**：直接双击根目录 [`一键启动.bat`](一键启动.bat)，会自动检测 `dist/` 构建产物并用本地静态服务器（优先 Node.js，其次 Python `http.server`）离线运行。
- **生成便携离线压缩包**：运行 `npm run pack:offline`，将在 `.cache/NeuroApproach3D-Offline.zip`（约 `2.20 MB`）生成包含 `dist/`、独立 `离线启动.bat` 与使用说明的自包含离线包，拷贝至其他装有 Node.js 或 Python 的电脑解压即可离线使用（无需 `node_modules`）。

### 2. 开发调试模式
- 环境要求：Node.js 20+（推荐 LTS）；Python 3.11+（仅运行图谱投影与校验流水线时需要）。
```bash
# 1. 安装依赖
npm install

# 2. 启动 Vite 热更新开发服务器（http://localhost:5173）
npm run dev
```

### 3. 类型检查、测试与构建
```bash
npm run typecheck
npm run test
npm run build
```

### 4. 图谱与手术切口校验流水线
```bash
# 校验 31 个解剖 GLB 网格完整性、皮质包绕及颅底神经血管零穿透门禁
.venv/Scripts/python.exe scripts/atlas_pipeline/validate_atlas.py

# 校验 17 入路 × 37 切口 × 27 骨窗的几何约束、耳廓/鼻窦净距与钻孔贴缘度
.venv/Scripts/python.exe scripts/atlas_pipeline/project_surgical_overlays.py --check

# 重新渲染 37 张 2D 正射规划图与总览图
.venv/Scripts/python.exe scripts/atlas_pipeline/render_overlay_charts.py
```

---

## 目录结构 / Repository Structure

```text
├── .github/workflows/          # GitHub Pages 部署与 Windows EXE 自动发布工作流
├── AGENTS.md                   # 仓库研发规范与 GitHub/README 同步清单
├── docs/
│   ├── clinical_review_checklist.md # 18 病例 × 17 入路 × 37 切口及 Ribas 关键点校对台账
│   ├── codex_github_sync_guide.md   # Codex GitHub 同步与推送交接指引
│   ├── overlay_charts/         # 37 张 2D 正射规划图、总览图与 metrics.md
│   └── preview_3d.png          # 3D 视口预览图
├── public/
│   ├── assets/atlas/           # 31 个 MNI152 RAS+ 未压缩基准 .glb 模型及 manifest.json
│   ├── icon.png                # 512×512 应用图标
│   └── manifest.webmanifest    # PWA 应用清单
├── scripts/
│   ├── atlas_pipeline/         # 表面投影、钻孔贴缘、几何门禁、脑叶 RAS 网格生成与 2D 图表脚本
│   ├── desktop/                # Windows 单文件桌面启动器源码 (.cs) 与多分辨率图标 (.ico)
│   ├── build_exe.mjs           # 将 dist/ 与 C# 启动器编译为单文件 NeuroApproach3D.exe
│   ├── optimize_dist_atlas.mjs # 构建期 GLB 量化 + Meshopt 压缩脚本
│   ├── generate_sw.mjs         # 构建期 PWA 离线 Service Worker 生成脚本
│   ├── serve_offline.mjs       # 零外部依赖本地离线静态服务器
│   └── pack_offline.mjs        # 便携离线 ZIP 打包脚本
└── src/
    ├── components/
    │   ├── viewport/           # 3D 场景 (anatomySplitter、cortexLobeSplitter、mvdDeformation、depthCueShader、ViewportLabels 等)
    │   └── ...                 # 临床左右面板与实验室风格控件
    ├── data/                   # 18 病例、17 入路、12 分类、31 解剖组 / 194 细分结构、40 道 Rhoton 每日一题库、脑叶 RAS 网格、Ribas 7 脑沟关键点与文献库
    ├── engine/                 # 连续折线/曲线空间推荐与表面探针可达包络评估引擎
    ├── utils/                  # 坐标系、曲线剖面、空间相对方位、入路检索与射线拾取穿透过滤
    ├── store/                  # Zustand 全局状态管理（含镜像迁移、隔离、聚焦与自测侧别校验）
    └── __tests__/              # 几何不变量、双语术语、运行时拆分、拾取过滤与 UI 集成测试
```

---

## 参考文献与数据署名 / References & Attribution

- **解剖与入路参考**：Rhoton's *Cranial Anatomy and Surgical Approaches*、Cohen-Gadol *The Neurosurgical Atlas*（3D Atlas of Neurological Surgery）、BrainFacts *3D Brain*、Ribas *et al.* (*Neurosurgery* 2006, Craniometric Points & Sulcal Keypoints)、Hernesniemi（LSO）、Figueiredo（Minipterional）、AHA/ASA 2022 脑出血指南、BTF 重型颅脑损伤手术指南、Lawton *et al.* (*Neurosurg Rev* 2024, `PMC10866748`) 等。
- **三维解剖网格署名**：基于 **BodyParts3D**（The Database Center for Life Science, DBCLS，遵循 **CC-BY-SA-2.1-JP** 协议）、**MNI152** 标准空间及 **Harvard-Oxford** 脑图谱配准重建。

> **教学免责声明**：本项目仅用于神经外科解剖学与手术入路空间关系教学演示，不可直接替代个体化影像评估、术前导航规划或临床诊疗决策。
