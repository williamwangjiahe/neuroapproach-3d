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

- **MNI152 RAS+ 标准化三维神经解剖图谱**：30 个经几何与封闭性校验的 `.glb` 解剖网格（原始标准模型 `10.23 MB`，生产构建经 Meshopt + 量化压缩至 `2.15 MB`，体积减少 `79.0%`），涵盖头皮、发际线、颅骨穹窿与颅底、硬脑膜/大脑镰/小脑幕、脑室、深部核团、Willis 环及前后循环动脉、硬膜静脉窦/深静脉以及视神经至后组脑神经，支持三平面（轴位/冠位/矢状位）实时定位。
- **首屏分片与分级渐进加载**：主入口按功能拆包并懒加载 Three.js/R3F 三维引擎；30 个解剖模型按“外层颅骨皮层 → 血管硬膜脑神经 → 幕下与深部核团”分 3 级优先队列并发加载，实时呈现加载进度且每完成一个结构即刻渲染，无需等待全量下载。
- **低配/核显友好与流畅模式**：移除高开销双遍折射渲染（`transmission`）及冗余逐帧回调，显著缩短核显/办公电脑着色器首次编译时间；支持顶部**“流畅模式”**开关（检测到软件渲染/弱显卡时自动开启，亦可手动切换），动态切换轻量 Lambert 材质、1× DPR 与无环境贴图照明。
- **双模式离线可用（PWA + 本地离线一键启动）**：
  - 在线站点内置 Web App Manifest 与构建期生成的 Service Worker（`sw.js`），首次加载后自动后台缓存全部应用外壳与 30 个解剖模型，断网刷新亦可离线使用或安装为桌面 PWA 应用；
  - 支持完全脱离网络的本地静态服务与零依赖便携离线包（`2.20 MB` ZIP）。
- **18 类经典神经外科病例 × 17 条黄金手术入路 × 37 种切口变体 × 27 套开颅骨窗**：
  - 覆盖额颞–眶上族（经典翼点、迷你翼点、LSO、mLSO、眶颧、单/双额下、眉弓锁孔）、颞下–岩前–外侧裂族（经典颞下、改良颞下、Kawase、经外侧裂岛叶）、后颅窝与颅颈交界族（乙状窦后、枕下正中/旁正中、远外侧、幕下小脑上）、纵裂/凸面/经鼻（前纵裂、经皮质凸面、内镜经鼻）及创伤/恶性脑梗死半球去大骨瓣（标准 vs 扩大）。
  - **严格表面投影与贴缘钻孔约束**：全量 37 个切口投影至头皮外表面、27 套骨窗投影至颅骨外板并自动进行实时 3D 骨窗开窗与颅底咬除/磨平区（蝶骨嵴、中颅窝底、眶顶内板、岩尖、枕髁）着色；全库 36 个开颅变体的钻孔均严格锁定在闭合骨窗边缘（`burrRimMax ≤ 0.003 mm`）。
- **三种教学模式**：
  - **场景学习**：18 个肿瘤、动脉瘤、脑出血、动静脉畸形、创伤及功能神经外科病例，分步演进骨窗、浅层通道、深层解剖与靶区界面，展示可达包络（Reach Envelope）与风险结构。
  - **自由定位**：在 RAS 空间自由移动自定义病灶并实时评估各入路可达性与工作角。
  - **自测考核**：隐藏答案并检验入路选择与关键风险结构判断。
- **术者摆位与视角联动**：支持标准解剖位 / 手术体位切换、转头/仰俯/侧倾微调、“术者视角（Surgeon's Eye）”及左右侧镜像切换、中英文双语术语即时切换。

---

## 三维交互操作 / Controls

| 操作 | 功能 |
| --- | --- |
| **左键拖动** | 360° 自由旋转 |
| **中键拖动** | 平移视角 |
| **鼠标滚轮** | 缩放 |
| **`Q` / `E` 键** | 沿视线滚转（Roll） |
| **底部视角栏** | 一键切换 全景 / 正位 / 侧位 / 颅底 / 后颅窝 / 术者视角 / 手术体位 / 走廊深度 |

---

## 37 变体正射规划图谱与校验指标

仓库内置全自动表面投影与正射图谱渲染流水线（[`scripts/atlas_pipeline/`](scripts/atlas_pipeline/)），为全部 37 个切口-骨窗组合生成带发际线、硬膜静脉窦、颅骨标志点、钻孔落点及咬平区的正射校验图，详见 [metrics.md](docs/overlay_charts/metrics.md)。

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
├── .github/workflows/        # GitHub Pages 部署与 Windows EXE 自动发布工作流
├── AGENTS.md                 # 仓库研发规范与 GitHub/README 同步清单
├── docs/
│   ├── overlay_charts/       # 37 张 2D 正射规划图、总览图与 metrics.md
│   └── preview_3d.png        # 3D 视口预览图
├── public/
│   ├── assets/atlas/         # 30 个 MNI152 RAS+ 未压缩基准 .glb 模型及 manifest.json
│   ├── icon.png              # 512×512 应用图标
│   └── manifest.webmanifest  # PWA 应用清单
├── scripts/
│   ├── atlas_pipeline/       # 表面投影、钻孔贴缘、几何门禁与 2D 图表生成脚本
│   ├── desktop/              # Windows 单文件桌面启动器源码 (.cs) 与多分辨率图标 (.ico)
│   ├── build_exe.mjs         # 将 dist/ 与 C# 启动器编译为单文件 NeuroApproach3D.exe
│   ├── optimize_dist_atlas.mjs # 构建期 GLB 量化 + Meshopt 压缩脚本
│   ├── generate_sw.mjs       # 构建期 PWA 离线 Service Worker 生成脚本
│   ├── serve_offline.mjs     # 零外部依赖本地离线静态服务器
│   └── pack_offline.mjs      # 便携离线 ZIP 打包脚本
└── src/
    ├── components/           # 3D 场景 (Three.js/R3F 分片懒加载与分级加载器)、临床面板与三平面定位器
    ├── data/                 # 18 病例、17 入路、解剖目录与参考文献库
    ├── engine/               # 可达性包络评估与空间推荐引擎
    ├── store/                # Zustand 全局状态管理
    └── __tests__/            # 几何不变量、双语术语、状态与 UI 集成测试
```

---

## 参考文献与数据署名 / References & Attribution

- **解剖与入路参考**：Rhoton's *Cranial Anatomy and Surgical Approaches*、Cohen-Gadol *The Neurosurgical Atlas*、Hernesniemi（LSO）、Figueiredo（Minipterional）、BTF 重型颅脑损伤手术指南、Lawton *et al.* (*Neurosurg Rev* 2024, `PMC10866748`) 等。
- **三维解剖网格署名**：基于 **BodyParts3D**（The Database Center for Life Science, DBCLS，遵循 **CC-BY-SA-2.1-JP** 协议）、**MNI152** 标准空间及 **Harvard-Oxford** 脑图谱配准重建。

> **教学免责声明**：本项目仅用于神经外科解剖学与手术入路空间关系教学演示，不可直接替代个体化影像评估、术前导航规划或临床诊疗决策。
