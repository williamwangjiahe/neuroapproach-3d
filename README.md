<p align="center">
  <img src="public/icon.png" alt="NeuroApproach 3D Icon" width="120" height="120" />
</p>

# NeuroApproach 3D

**交互式神经外科手术入路与颅脑三维解剖教学实验室**  
*Interactive 3D Neurosurgical Approach Selection & Rhoton-Style Anatomical Learning Lab*

[![Live Demo](https://img.shields.io/badge/GitHub%20Pages-Live%20Demo-C9A46A?style=for-the-badge)](https://williamwangjiahe.github.io/neuroapproach-3d/)
![React 19](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react)
![Three.js](https://img.shields.io/badge/Three.js-R3F-000000?style=for-the-badge&logo=three.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript)

> **在线体验 / Live Demo**：**[https://williamwangjiahe.github.io/neuroapproach-3d/](https://williamwangjiahe.github.io/neuroapproach-3d/)**

![NeuroApproach 3D Preview](docs/preview_3d.png)

---

## 核心特性 / Key Features

- **MNI152 RAS+ 标准化三维神经解剖图谱**：30 个经几何与封闭性校验的 `.glb` 解剖网格（共 `10.23 MB`），涵盖头皮、发际线、颅骨穹窿与颅底、硬脑膜/大脑镰/小脑幕、脑室、深部核团、Willis 环及前后循环动脉、硬膜静脉窦/深静脉以及视神经至后组脑神经，支持三平面（轴位/冠位/矢状位）实时定位。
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

## 本地启动与开发 / Quick Start

### 环境要求
- Node.js 20+（推荐 LTS）
- Python 3.11+（仅运行图谱投影与校验流水线时需要）

### 启动前端应用
```bash
# 1. 安装依赖
npm install

# 2. 启动开发服务器（http://localhost:5173）
npm run dev
```
Windows 用户也可直接双击根目录的 `一键启动.bat`。

### 类型检查、测试与构建
```bash
npm run typecheck
npm run test
npm run build
```

### 图谱与手术切口校验流水线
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
├── .github/workflows/        # GitHub Pages 自动构建与部署工作流
├── docs/
│   ├── overlay_charts/       # 37 张 2D 正射规划图、总览图与 metrics.md
│   └── preview_3d.png        # 3D 视口预览图
├── public/assets/atlas/      # 30 个 MNI152 RAS+ 解剖结构 .glb 模型及 manifest.json
├── scripts/atlas_pipeline/   # 表面投影、钻孔贴缘、几何门禁与 2D 图表生成脚本
└── src/
    ├── components/           # 3D 场景 (Three.js/R3F)、左右临床/图谱面板、三平面定位器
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
