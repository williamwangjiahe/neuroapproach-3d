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
> **Windows 绿色单文件版下载**：**[NeuroApproach3D.exe（约 2.3 MB，免安装/离线可用）](https://github.com/williamwangjiahe/neuroapproach-3d/releases/latest/download/NeuroApproach3D.exe)**

![NeuroApproach 3D Preview](docs/preview_3d.png)

---

## 核心特性 / Key Features

- **MNI152 RAS+ 标准化三维神经解剖图谱与脑沟 AO 立体着色**：30 个经几何与封闭性校验的 `.glb` 解剖网格（原始标准模型 `10.21 MB`，生产构建经 Meshopt + 量化压缩至 `2.15 MB`，体积减少 `79.0%`），涵盖头皮、发际线、颅骨穹窿与颅底、硬脑膜/大脑镰/小脑幕、脑室、深部核团、Willis 环及前后循环动脉、硬膜静脉窦/深静脉以及视神经至后组脑神经；在不改写原始 `.glb` 文件的前提下，PBR 渲染期对皮质、小脑、脑干及海马自动生成 Laplacian 曲率脑沟环境光遮蔽（Sulcal AO）顶点着色，还原 Rhoton 标本级沟回立体层次，并支持三平面（轴位/冠位/矢状位）四边标准影像方位标尺（`R/L/A/P/S/I`）。
- **直接点击解剖聚焦与孤立虚化观察（Structure Isolation）**：点击任意三维解剖网格、右侧解剖术语或左侧 30 结构模糊检索下拉框，即可平滑飞跃聚焦并弹出结构说明浮卡；通过 `0–100%` 隔离虚化滑块将其余解剖结构渐隐为半透明幽灵轮廓，专注透视深部血管与脑神经关系；支持**左/右侧镜像学习模式**，一键左右镜像并同步切换体位与预设视角。
- **紧凑拉丝黄铜数字标牌与 Ribas 2006 脑沟关键点**：借鉴 3D Atlas of Neurological Surgery 风格，将全库 10 个经典颅骨表面标志点中与当前入路相关的子集升级为紧凑黄铜数字标牌（`1–N`），配合右侧“标志点编号导览”列表一键点击飞跃聚焦与显隐切换；额外内置 7 个 **Ribas 2006 脑沟与颅底关键点**（`ASyP`、`IFSp`、`SFSp`、`SRP`、`IRP`、`IPSp`、`PSqP`），支持“Ribas 脑沟点”开关叠加。
- **临床解剖级入路几何与空间引擎**：
  - **连续解剖折线防碰撞与包络边界检验**：`spatialAdvisor.ts` 采用连续折线距离算法评估矢状窦、直窦、横/乙状窦、海绵窦、双侧 Labbé 静脉、前后循环主干及脑神经净距，并新增标准颅腔椭球越界警示；`reachEvaluator.ts` 在体积采样外增加 26 点球面外缘探针，杜绝包络边缘外溢的假阳性 `full` 评估。
  - **高保真切口骨窗与深部解剖通路**：支持微创迷你翼点、眉弓锁孔等变体的专属骨窗要点与硬膜切开说明；「辅助虚线」开关默认隐藏闭合骨窗/发际线虚线并严格随皮肤/颅骨图层显隐联动；`subtemporal-kawase` 外层咬平颞鳞下缘并颅内叠加 **Kawase 岩前磨除三角**；`supracerebellar-infratentorial` 校准半坐位前屈（`-45°`）与小脑上弧形通道；`endoscopic-endonasal` 采用真鼻孔起点经蝶弯曲通道；动脉瘤场景按真实瘤顶朝向（`domeDirectionRas`）渲染 3D 瘤囊；支持 **MVD V 根/VII 根亚型**与 **MCA 分叉 / Monro 孔 / 内侧颞叶对比靶点**实时切换；顶部及走廊底栏通过 `getCorridorLengthMm` 按真实直/曲线弧长统一计算工作深度与动态显微镜放大倍数；后颅窝血管（基底动脉、椎动脉、PICA/AICA/SCA）与 CN III–XII、Dandy 静脉已通过脑干/小脑/颅底零穿透门禁校准。
- **React 19 原生三维投影标注与教学工具栏**：全新原生 3D→2D 标签投影引擎（`ViewportLabels.tsx`）彻底替代 `@react-three/drei` `<Html>`，消除高频切换病例时的控制台与 WebGL 异常；视口右上角提供教学工具栏：**画笔批注**（3 色墨水笔与 `清画板`）、**高分辨率 PNG 一键截图导出**（`截图`）、**URL Hash 状态链接复制分享**（`分享`，含 MVD 亚型等完整状态）、**全屏演示**（`全屏`）及**清除结构聚焦**（`清聚焦`）。
- **首屏分片加载、流畅模式与双模式离线可用**：主入口按功能拆包并懒加载 Three.js/R3F 引擎；30 个解剖模型分 3 级优先队列并发渐进渲染，并在 URL 中附加基于顶点/面片/质心的 `?v=...` 版本指纹（`atlasLoader.ts` 与 `sw.js` 严格同步），确保图谱校准后彻底绕过旧 PWA Service Worker 缓存；顶部“流畅模式”在检测到软件渲染/弱显卡时自动开启 lightweight Lambert 照明与 1× DPR；内置 PWA Service Worker（`sw.js`）及零依赖便携离线包（`2.20 MB` ZIP）。
- **三种教学模式与全量表面投影红线**：包含**场景学习**（18 病例 × 17 入路 × 37 切口 × 27 骨窗）、**自由定位**（RAS 自定义靶点实时推荐）与**自测考核**；全库 36 个开颅变体的钻孔严格锁定闭合骨窗边缘（`burrRimMax ≤ 0.5 mm`，实测 `≤ 0.003 mm`），双语术语严格零括号。

---

## 三维交互操作 / Controls

| 操作 | 功能 |
| --- | --- |
| **左键拖动 / 左键单击** | 360° 自由旋转 / 单击三维解剖网格直接聚焦并高亮 |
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
- **直接下载运行**：前往 Releases 下载最新的 **[NeuroApproach3D.exe](https://github.com/williamwangjiahe/neuroapproach-3d/releases/latest/download/NeuroApproach3D.exe)**（约 `2.32 MB`），内置完整前端与 30 个三维模型，双击即以独立应用窗口运行（依赖系统 Edge / Chrome WebView，无需任何环境与网络连接，关闭窗口自动退出）。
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
# 校验 30 个解剖 GLB 网格完整性、皮质包绕与椎动脉/延髓通道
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
│   ├── assets/atlas/           # 30 个 MNI152 RAS+ 未压缩基准 .glb 模型及 manifest.json
│   ├── icon.png                # 512×512 应用图标
│   └── manifest.webmanifest    # PWA 应用清单
├── scripts/
│   ├── atlas_pipeline/         # 表面投影、钻孔贴缘、几何门禁与 2D 图表生成脚本
│   ├── desktop/                # Windows 单文件桌面启动器源码 (.cs) 与多分辨率图标 (.ico)
│   ├── build_exe.mjs           # 将 dist/ 与 C# 启动器编译为单文件 NeuroApproach3D.exe
│   ├── optimize_dist_atlas.mjs # 构建期 GLB 量化 + Meshopt 压缩脚本
│   ├── generate_sw.mjs         # 构建期 PWA 离线 Service Worker 生成脚本
│   ├── serve_offline.mjs       # 零外部依赖本地离线静态服务器
│   └── pack_offline.mjs        # 便携离线 ZIP 打包脚本
└── src/
    ├── components/
    │   ├── viewport/           # 3D 场景 (meshShading 脑沟 AO、ViewportLabels 投影、ViewportTools 教学工具栏、TriPlanarMiniView)
    │   └── ...                 # 临床左右面板与实验室风格控件
    ├── data/                   # 18 病例、17 入路、30 解剖结构、Ribas 7 脑沟关键点与文献库
    ├── engine/                 # 连续折线空间推荐与表面探针可达包络评估引擎
    ├── store/                  # Zustand 全局状态管理（含镜像、隔离、聚焦与标注状态）
    └── __tests__/              # 几何不变量、双语术语、临床完整性与 UI 集成测试
```

---

## 参考文献与数据署名 / References & Attribution

- **解剖与入路参考**：Rhoton's *Cranial Anatomy and Surgical Approaches*、Cohen-Gadol *The Neurosurgical Atlas*（3D Atlas of Neurological Surgery）、BrainFacts *3D Brain*、Ribas *et al.* (*Neurosurgery* 2006, Craniometric Points & Sulcal Keypoints)、Hernesniemi（LSO）、Figueiredo（Minipterional）、AHA/ASA 2022 脑出血指南、BTF 重型颅脑损伤手术指南、Lawton *et al.* (*Neurosurg Rev* 2024, `PMC10866748`) 等。
- **三维解剖网格署名**：基于 **BodyParts3D**（The Database Center for Life Science, DBCLS，遵循 **CC-BY-SA-2.1-JP** 协议）、**MNI152** 标准空间及 **Harvard-Oxford** 脑图谱配准重建。

> **教学免责声明**：本项目仅用于神经外科解剖学与手术入路空间关系教学演示，不可直接替代个体化影像评估、术前导航规划或临床诊疗决策。
