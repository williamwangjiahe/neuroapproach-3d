# NeuroApproach 3D — 仓库协作与同步规范

每次对本仓库（`e:\Antigravity\Github项目\neuroapproach-3d`）进行功能开发、图谱校准、UI 调整或脚本优化时，均须完成以下闭环检查并保持 GitHub 仓库与文档同步：

## 1. 核心不变量
- **保留原始图谱基准**：`public/assets/atlas/*.glb` 与 `public/assets/atlas/manifest.json` 为标准 MNI152 RAS+ 未压缩基准文件，任何构建优化不得改写该目录（仅在 `dist/assets/atlas/` 产物阶段执行压缩）。
- **几何与解剖红线**：
  - 所有开颅变体钻孔须锁定于闭合骨窗边缘（`burrRimMax <= 0.5 mm`）；
  - 双语术语字段（`BilingualText`）严禁出现半角或全角括号 `()（）`；
  - 保留 “Rhoton 解剖实验室” 暗曜石底色 + 拉丝黄铜视觉规范。

## 2. 改后必跑门禁
- 涉及图谱、切口或骨窗几何时：
  - `.venv\Scripts\python.exe scripts\atlas_pipeline\validate_atlas.py`
  - `.venv\Scripts\python.exe scripts\atlas_pipeline\project_surgical_overlays.py --check`
- 所有前端/脚本改动完成后：
  - `npm.cmd run typecheck`
  - `npm.cmd run test`
  - `npm.cmd run build`（自动完成 Vite 分包构建 + 31 个 `.glb` Meshopt 压缩 + `dist/sw.js` 生成）
  - 涉及桌面打包脚本改动时同步运行 `npm.cmd run build:exe`（输出并自检 `release/NeuroApproach3D.exe`，目录已忽略）

## 3. 文档与 GitHub 同步约定（强制）
- **同步更新 `README.md`**：凡涉及新功能、交互变更、目录/脚本变化、模型体积或构建/启动方式调整，均须同步更新 `README.md`（及 `docs/` 中的对应说明或图谱总览）。
- **验证后即提交推送**：禁止将已完成的改动长期停留在本地工作区；验收通过后须立即 `git add`（注意 `.cache/` 与 `release/` 保持忽略，不提交临时/二进制大产物，Windows EXE 由 Actions 自动随 Release 发布）、`git commit` 并 `git push origin main`。
- **线上部署复核**：推送后确认 GitHub Actions 工作流（`Deploy NeuroApproach 3D to GitHub Pages` 与 `Build NeuroApproach 3D Windows EXE`）构建与部署通过。
