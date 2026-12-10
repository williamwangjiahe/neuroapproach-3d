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

- **MNI152 RAS+ 标准化三维神经解剖图谱与脑沟 AO 立体着色**：31 个经几何与封闭性校验的 `.glb` 解剖网格（原始标准模型 `10.740 MB`，生产构建经 Meshopt + 量化压缩至 `2.295 MB`，体积减少 `78.6%`），涵盖头皮、发际线、颅骨穹窿与颅底、硬脑膜/大脑镰/小脑幕、脑室、深部核团、Willis 环及前后循环动脉（包含采用单条 C² 连续主样条跨段切分导出的双侧颈内动脉 Bouthillier `C1–C7`、大脑前动脉 `A1–A3` 与大脑中动脉 `M3–M4` 零缝隙连续分段、分叉内嵌连接、新增 **Heubner 回返动脉**与**内侧/外侧豆纹动脉**、脉络膜前动脉 `AChA`、眼动脉颅内起始段、脑桥旁正中动脉池内段，并校准 `AICA/ICA` 与 `视束/PComA` 零交叉）、硬膜静脉窦/深静脉（含顶叶上矢状窦旁桥静脉）以及与脑干表面连续附着锚定的嗅神经 `CN I` 至后组脑神经 `CN XII`；在不改写原始 `.glb` 文件的前提下，PBR 渲染期对皮质、小脑、脑干及海马自动生成 Laplacian 曲率脑沟环境光遮蔽（Sulcal AO）顶点着色，还原 Rhoton 标本级沟回立体层次，并支持三平面（轴位/冠位/矢状位）四边标准影像方位标尺（`R/L/A/P/S/I`）。
- **脑叶、深部核团、脑室与脑干多级细分、所见即所得视角、血管连续导航、X-Ray 透视与交互式剖面切片**：
  - **173 个可独立交互细分子结构**：支持在 3D 视口直接点击或通过左侧面板 31 结构、图层快速选择标签及 **173 细分条目**单独选中、悬停、隐藏、对比与一键**独立显示**：双侧大脑皮质基于 MNI152 RAS+ 空间脑叶网格实时无损拆分为**额叶、顶叶、颞叶、枕叶、岛叶、边缘叶**（共 12 个脑叶实体）；**基底节**细分为**尾状核、壳核、苍白球**；**海马区**细分为**海马与杏仁核**；**脑室系统**细分为双侧侧脑室体/前角、颞角、枕角、室间孔及第三脑室、中脑导水管、第四脑室共 11 个分部；**胼胝体与双侧穹隆**、**垂体腺与垂体柄**、**小脑半球与蚓部**、**大脑镰与小脑幕**以及**脑干中脑、脑桥、延髓**均支持独立点击高亮、组内对比与一键“独立显示”（Solo 模式自动隐去病灶与可达包络残余遮挡，并在父图层关闭时仍允许单独呈现聚焦结构）；左侧预设新增**“深部解剖”**视图，选中颈内动脉、大脑前动脉或大脑中动脉任意分段时，聚焦卡片提供 `C1–C7`、`A1–A3`、`M1–M4` 连续切段控制及一键整条血管高亮。
  - **所见即所得无转角单选**：3D 视口单选任意血管、脑神经、脑叶、深部核团、脑室分部、脑干分段或小脑，或在结构清单中切换条目时，均严格维持用户当前观察视角与镜头角度不主动旋转跳转；仅当用户主动点击聚焦卡片中的“镜头聚焦到此结构”瞄准镜按钮、MVD 压迫区聚焦或颅骨标志点导览时才移动镜头。
  - **嵌套外壳从后向前 Painter 排序与视角 Fresnel X-Ray 透视着色**：渲染管线按皮肤→颅盖→颅底/颈椎→硬脑膜→皮质→后颅窝→脑室→深部核团严密同心层级分配背面 `backOrder` 与正面 `frontOrder`，统一关闭透明网格误开的 `depthWrite` 并为双面薄壳背面叠加 `polygonOffset` 防 Z-fighting 闪烁，在片元着色中基于 `N·V` 视角梯度实现中心高透视、切线轮廓清晰勾勒且不依赖“景深着色”开关的渐进 X-Ray 透视；同时视口工具栏提供**聚焦 / 隐藏 / 多选**三态交互切换、**景深着色**开关与**剖面切片**控制器（支持**轴位 / 冠位 / 矢状位 / 沿走廊**实时滑切、正反保留切换及“保留血管神经完整显示”），支持多选 3D 基准间距与实时镜头景深差标尺。
- **MVD 微血管减压病理形变联动与乙状窦后骨窗校准**：选择**三叉神经痛与面肌痉挛微血管减压**病例并切换 `三叉神经 V 根`（小脑上动脉 `SCA`）或 `面神经 VII 根`（小脑前下动脉 `AICA`）亚型时，渲染引擎在客户端动态形变责任血管袢与神经根 REZ 压迫区（退出即无损还原正常基准解剖）并支持一键镜头聚焦压迫区；同步完成**乙状窦后入路**约 `29 × 27 mm` 圆角 D 形骨窗前缘弧度及横窦-乙状窦交界乳突磨除带几何校准。
- **紧凑拉丝黄铜数字标牌、Ribas 2006 脑沟点与整洁首次视图**：首次进入应用时默认**关闭**皮肤切口、骨窗开启、手术走廊及颅骨标志点四项叠加层，以纯净三维神经解剖模型迎候交互，用户可按需在控制面板/视口按钮开启，或通过 `overlays=` 与 `part=` URL Hash 参数精确分享；全库 10 个经典颅骨表面标志点按当前入路相关性以紧凑黄铜数字标牌（`1–N`）与右侧“标志点编号导览”呈现，另内置 7 个 **Ribas 2006 脑沟与颅底关键点**（`ASyP`、`IFSp`、`SFSp`、`SRP`、`IRP`、`IPSp`、`PSqP`）。
- **经典入路术语规范与创伤大骨瓣双侧几何校准**：
  - **12 大手术入路分类与统一术语检索**：导出 `APPROACH_CATEGORIES` 与统一别名检索引擎（`approachSearch.ts`），左侧检索框支持 **Kawase 入路**、**中颅底手术**、**颞下入路**、**远外侧入路**、**颞下岩前 Kawase 入路** 等经典表述及分类名直达对应临床场景与术式，`insular-medial-temporal` 备选推荐规范指向 `subtemporal` 经典颞下入路。
  - **创伤急性硬膜下血肿双侧几何校准**：标准大骨瓣（右 `166.15 × 121.57 mm` / 左 `166.10 × 121.33 mm`）与扩大去大骨瓣（右 `182.42 × 127.68 mm` / 左 `182.17 × 127.45 mm`）大问号切口与骨窗严格收紧至切口+蒂部包络内部（`insideFraction = 1.000`、`crossings = 0`），耳周段下缘与骨瓣/磨除带安全限定于耳郭附着根部上方（`earFlapMinZ ≥ -29 mm`），并生成原生左脑实测几何（`leftSideGeometry`）。
  - **连续解剖折线防碰撞与深部结构零穿透**：`spatialAdvisor.ts` 采用连续折线距离评估矢状窦、直窦、横/乙状窦、海绵窦、双侧 Labbé 静脉、前后循环主干及脑神经净距并检测颅腔越界；`reachEvaluator.ts` 增加 26 点球面外缘探针；`subtemporal-kawase` 移除悬空三维三角贴片，保留外层颞鳞下缘咬平与深部硬膜前区解剖标志描述；后颅窝血管与新增 10 处颅底微血管/脑神经均通过 `validate_atlas.py` 零穿透门禁。
- **React 19 原生三维投影标注与教学工具栏**：原生 3D→2D 标签投影引擎（`ViewportLabels.tsx`）消除高频切换病例时的控制台异常；视口右上角提供**画笔批注**、**高分辨率 PNG 截图**、**URL Hash 分享**（含 `focus`/`part`/`overlays`/`mvd` 完整状态）、**全屏演示**及**清聚焦**。
- **首屏分片加载、流畅模式与双模式离线可用**：按功能拆包并懒加载 Three.js/R3F；31 个解剖模型分 3 级优先队列并发渲染，在 URL 中附加清单 `sha256`（缺省回退几何指纹）`?v=...` 与 `sw.js` 严格同步；内置 PWA Service Worker（`sw.js`）及便携离线包。
- **三种教学模式与全量表面投影红线**：包含**场景学习**（18 病例 × 17 入路 × 37 切口 × 27 骨窗）、**自由定位**与**自测考核**；全库 36 个开颅变体钻孔严格锁定闭合骨窗边缘（`burrRimMax ≤ 0.5 mm`，实测 `≤ 0.003 mm`），双语术语严格零括号。

---

## 三维交互操作 / Controls

| 操作 | 功能 |
| --- | --- |
| **左键拖动 / 左键单击** | 360° 自由旋转 / 单击三维解剖网格（含独立脑叶、脑干分段与小脑）高亮并维持当前视角不自动转角 |
| **中键拖动 / 滚轮** | 平移视角 / 缩放观察 |
| **`Q` / `E` 键** | 沿视线滚转（Roll） |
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
    │   ├── viewport/           # 3D 场景 (cortexLobeSplitter、meshShading、depthCueShader、ViewportLabels 等)
    │   └── ...                 # 临床左右面板与实验室风格控件
    ├── data/                   # 18 病例、17 入路、12 分类、31 解剖组 / 142 细分结构、脑叶 RAS 网格、Ribas 7 脑沟关键点与文献库
    ├── engine/                 # 连续折线空间推荐与表面探针可达包络评估引擎
    ├── store/                  # Zustand 全局状态管理（含镜像、隔离、聚焦与标注状态）
    └── __tests__/              # 几何不变量、双语术语、临床完整性与 UI 集成测试
```

---

## 参考文献与数据署名 / References & Attribution

- **解剖与入路参考**：Rhoton's *Cranial Anatomy and Surgical Approaches*、Cohen-Gadol *The Neurosurgical Atlas*（3D Atlas of Neurological Surgery）、BrainFacts *3D Brain*、Ribas *et al.* (*Neurosurgery* 2006, Craniometric Points & Sulcal Keypoints)、Hernesniemi（LSO）、Figueiredo（Minipterional）、AHA/ASA 2022 脑出血指南、BTF 重型颅脑损伤手术指南、Lawton *et al.* (*Neurosurg Rev* 2024, `PMC10866748`) 等。
- **三维解剖网格署名**：基于 **BodyParts3D**（The Database Center for Life Science, DBCLS，遵循 **CC-BY-SA-2.1-JP** 协议）、**MNI152** 标准空间及 **Harvard-Oxford** 脑图谱配准重建。

> **教学免责声明**：本项目仅用于神经外科解剖学与手术入路空间关系教学演示，不可直接替代个体化影像评估、术前导航规划或临床诊疗决策。
