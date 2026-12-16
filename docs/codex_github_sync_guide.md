# NeuroApproach 3D — Codex GitHub 同步与推送交接指引

> 本文档为 **Codex** 接手本仓库（`NeuroApproach 3D`）GitHub 同步与推送操作时的标准执行规范。所有命令与路径均基于仓库实际配置编写，并严格遵守根目录 [`AGENTS.md`](../AGENTS.md) 的研发红线。

---

## 1. 仓库与交接总览

| 项目 | 实际配置 |
| --- | --- |
| 本地工作区 | `<repo-root>`（本机克隆目录） |
| 远程仓库 `origin` | `https://github.com/williamwangjiahe/neuroapproach-3d.git` |
| 目标推送分支 | `main`（本地跟踪 `origin/main`） |
| Git 基础配置 | `credential.helper=manager`，`core.autocrlf=true` |
| 运行 Shell | Windows PowerShell 5.1（执行 npm 请使用 `npm.cmd`；多条命令串联请使用 `;` 而非 `&&`） |
| 权威协作规范 | 改动或推送前必须先阅读 [`AGENTS.md`](../AGENTS.md) |

---

## 2. 现有推送方式与脚本

### 2.1 根目录批处理脚本：`一键推送到GitHub.bat`

- **脚本位置**：[`一键推送到GitHub.bat`](../一键推送到GitHub.bat)
- **实际执行逻辑**：
  1. 切换编码至 UTF-8（`chcp 65001`）并进入仓库根目录；
  2. 执行 `git push -u origin main`；
  3. 打印 GitHub Pages 设置与访问链接提示；
  4. 末尾执行 `pause` 等待人工按键退出。
- **不会执行的操作**：该脚本**不会**自动执行 `git add`、`git commit`、`typecheck`、`test`、`build` 或图谱校验。
- **使用边界（重要）**：
  - **适用场景**：供用户在本地已提交 commit 后双击推送，或用于在出现浏览器 OAuth 认证弹窗时由用户手动完成授权。
  - **Codex 禁忌**：**Codex CLI 严禁直接运行 `一键推送到GitHub.bat`**，因为末尾的 `pause` 会永久阻塞非交互终端；Codex 必须使用下述标准 Git 命令行流程完成同步。

### 2.2 Codex 标准 Git 命令行提交流程

请按以下顺序在 PowerShell 中执行（严禁使用 `git push --force` 或 `--force-with-lease` 覆盖 `main`）：

1. **确认当前分支与工作区变更**
   ```powershell
   git branch --show-current
   git status -sb
   git diff --stat
   ```
   确认当前位于 `main` 分支，核对所有待提交与未跟踪文件。

2. **核对远程同步状态（只拉取元数据，不破坏本地变更）**
   ```powershell
   git fetch origin
   git status -sb
   ```
   - 若提示 `main...origin/main` 落后于远端（`behind`），先停下来检查远端提交差异，再按安全方式合并或 `git pull --rebase` 处理，切勿强行覆盖 `origin/main`。

3. **同步文档（`AGENTS.md` §3 强制要求）**
   - 凡涉及新功能、交互变更、目录/脚本变化、模型体积变化或构建/启动方式调整，均须同步更新 [`README.md`](../README.md)（以及 `docs/` 中的对应说明或图谱总览，如 [`docs/clinical_review_checklist.md`](clinical_review_checklist.md)）。

4. **规范暂存并复核暂存区**
   优先按明确路径精确暂存（或在使用 `git add -A` 后立即全量复核）：
   ```powershell
   git add <explicit-paths>
   git status --short
   git diff --cached --stat
   ```

5. **提交规范（遵循本仓库既有提交风格）**
   本仓库提交历史采用简洁祈使句英文摘要（如 `Add ...`、`Fix ...`、`Calibrate ...`、`Synchronize ...`、`Update ...`），禁止使用 `update`、`wip`、`fix bug` 等模糊描述：
   ```powershell
   git commit -m "Add/Fix/Calibrate <concise summary of verified change>"
   ```

6. **推送到 `origin/main`**
   ```powershell
   git push origin main
   ```
   - 若 Git Credential Manager 弹出交互式浏览器登录，或命令返回 `401`/`403` 鉴权失败，**立即停止**，向用户汇报并请用户手动完成浏览器 GitHub 授权或双击运行 `一键推送到GitHub.bat`。

---

## 3. 推送前的门禁与检查（依据 `AGENTS.md`）

在执行 `git commit` 与 `git push` 前，必须按改动范围通过以下全部门禁；未全部通过前禁止推送。

### 3.1 通用前端 / 脚本必跑门禁（所有代码与脚本改动均须执行）

```powershell
npm.cmd run typecheck
npm.cmd run test
npm.cmd run build
```

- `npm.cmd run typecheck`：运行 `tsc --noEmit`。
- `npm.cmd run test`：运行 `vitest run`。
- `npm.cmd run build`：依次执行 `vite build` → `node scripts/optimize_dist_atlas.mjs`（仅压缩 `dist/assets/atlas/` 下的 31 个 `.glb` 至 `<= 4.5 MB`）→ `node scripts/generate_sw.mjs`（生成 `dist/sw.js`）。

### 3.2 图谱、切口或骨窗几何变动必跑门禁

当改动涉及 `public/assets/atlas/`、`scripts/atlas_pipeline/`、切口/骨窗/标志点几何或相关临床数据时，**必须额外执行**：

```powershell
.venv\Scripts\python.exe scripts\atlas_pipeline\validate_atlas.py
.venv\Scripts\python.exe scripts\atlas_pipeline\project_surgical_overlays.py --check
```

- 若修改了切口或骨窗正射投影结果，按需重新渲染 2D 校验图谱并确认 `docs/overlay_charts/` 同步更新：
  ```powershell
  .venv\Scripts\python.exe scripts\atlas_pipeline\render_overlay_charts.py
  ```

### 3.3 桌面 EXE 打包脚本变动必跑门禁

当改动涉及 `scripts/build_exe.mjs`、`scripts/desktop/**`、离线服务器或 Service Worker 逻辑时，在 `npm.cmd run build` 之后同步执行：

```powershell
npm.cmd run build:exe
```

该命令要求 `dist/` 已就绪，将调用 Windows `.NET Framework 4.x csc.exe` 编译输出 `release/NeuroApproach3D.exe`，并自动执行 `--self-test` 自检。

### 3.4 核心几何、术语与视觉不变量核对

- **钻孔贴缘红线**：所有开颅变体钻孔须锁定于闭合骨窗边缘（`burrRimMax <= 0.5 mm`）；
- **双语术语红线**：所有 `BilingualText` 双语术语字段严禁出现半角或全角括号 `()（）`；
- **视觉规范红线**：保留 “Rhoton 解剖实验室” 暗曜石底色 + 拉丝黄铜视觉规范。

---

## 4. 文件过滤与提交禁忌

### 4.1 `.gitignore` 已忽略目录与严禁提交清单

当前 [`.gitignore`](../.gitignore) 明确忽略以下目录：

- `/node_modules/`
- `/dist/`
- `/release/`
- `/.venv/`
- `/.cache/`
- `__pycache__/`

**提交禁忌：**

1. **严禁使用 `git add -f` 强制提交任何被忽略目录或构建产物**。
2. **严禁提交临时产物与大体积二进制包**：包括但不限于 `release/NeuroApproach3D.exe`、`.cache/NeuroApproach3D-Offline.zip`、`.cache/exe-build/`、`dist/`、`.venv/`、`node_modules/`。Windows 单文件 `NeuroApproach3D.exe` 由 GitHub Actions 自动构建并随 Release 发布，绝不随源码入库。
3. **严禁提交敏感与受限信息**：包括密钥、Token、`.env` 文件、个人凭据或任何未脱敏患者/临床个体记录。

### 4.2 基准图谱资产红线保护

- [`public/assets/atlas/*.glb`](../public/assets/atlas)（共 31 个标准 MNI152 RAS+ 未压缩网格）与 [`public/assets/atlas/manifest.json`](../public/assets/atlas/manifest.json) 是仓库的**未压缩源基准**。
- **严禁**将 Meshopt 压缩后的模型覆盖回 `public/assets/atlas/`，也**严禁**任何脚本原地改写该目录（[`scripts/optimize_dist_atlas.mjs`](../scripts/optimize_dist_atlas.mjs) 仅作用于 `dist/assets/atlas/`，且内置同目录与硬链接保护检查）。
- **防误改核验**：若本次任务不涉及图谱重建，暂存前必须运行以下命令确认源图谱无任何变动：
  ```powershell
  git status -- public/assets/atlas
  ```
  若任务确需重建图谱，须保证 `validate_atlas.py` 全量通过、`public/assets/atlas/*.glb` 保持未压缩标准格式，且 `manifest.json` 同步一致。

### 4.3 推送前暂存区终审

执行 `git commit` 前必须核对：

```powershell
git diff --cached --stat
```

确认暂存清单中无意外二进制文件、无忽略目录残留、无未授权修改的基准 `.glb` 文件。

---

## 5. 推送后的验证工作

推送至 `origin/main` 后，须立即跟进以下两个 GitHub Actions 工作流（仓库当前本地未安装 `gh` CLI，且仓库为公开库，可通过 GitHub REST API 或网页直接核对）：

### 5.1 需关注的自动化工作流

1. **`Deploy NeuroApproach 3D to GitHub Pages`**（[`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml)）
   - 运行环境：`ubuntu-latest` + Node 22
   - 流水线：`npm ci` → `npm run typecheck` → `npm run test` → `npm run build` → 上传并部署至 GitHub Pages
   - 在线地址：`https://williamwangjiahe.github.io/neuroapproach-3d/`
2. **`Build NeuroApproach 3D Windows EXE`**（[`.github/workflows/build-exe.yml`](../.github/workflows/build-exe.yml)）
   - 运行环境：`windows-latest` + Node 22
   - 流水线：`npm ci` → `npm run typecheck` → `npm run test` → `npm run build` → `npm run build:exe` → 上传 `NeuroApproach3D-win-x64` 构建产物并更新滚动 `latest` Release（内置 3 次重试）
   - 滚动下载地址：`https://github.com/williamwangjiahe/neuroapproach-3d/releases/latest/download/NeuroApproach3D.exe`

### 5.2 触发路径过滤规则（`paths-ignore` 注意事项）

- `deploy-pages.yml` 忽略：`README.md`、`docs/**`
- `build-exe.yml` 忽略：`README.md`、`docs/**`、`AGENTS.md`
- **关键提示**：纯 `README.md` 或 `docs/**` 文档提交**不会**自动触发这两个工作流；仅修改 `AGENTS.md` 时只触发 Pages 部署而不会触发 EXE 构建。核对状态时切勿将其误判为 CI 故障；若确需补跑，可在 GitHub Actions 页面手动触发 `workflow_dispatch`。

### 5.3 PowerShell 状态核对命令（无需 `gh` CLI）

推送后先记录本地最新提交 SHA，再通过 GitHub API 核对运行状态与 Release 资产：

```powershell
$sha = (git rev-parse HEAD).Trim()
Write-Output "Pushed SHA: $sha"

# 1. 查询 main 分支最近 6 次 Actions 运行（核对 head_sha、status=completed、conclusion=success）
$runs = Invoke-RestMethod "https://api.github.com/repos/williamwangjiahe/neuroapproach-3d/actions/runs?branch=main&per_page=6"
$runs.workflow_runs |
  Where-Object { $_.head_sha -eq $sha } |
  Select-Object name, status, conclusion, html_url, updated_at |
  Format-Table -AutoSize

# 2. 查询滚动 latest Release（核对构建提交 SHA 与 NeuroApproach3D.exe 资源更新时间）
$rel = Invoke-RestMethod "https://api.github.com/repos/williamwangjiahe/neuroapproach-3d/releases/tags/latest"
$rel | Select-Object tag_name, name, published_at, body
$rel.assets | Select-Object name, size, updated_at, browser_download_url | Format-Table -AutoSize
```

- **网页直查入口**：
  - Actions 运行列表：`https://github.com/williamwangjiahe/neuroapproach-3d/actions`
  - Pages 在线站点：`https://williamwangjiahe.github.io/neuroapproach-3d/`
  - 最新 Release 页：`https://github.com/williamwangjiahe/neuroapproach-3d/releases/tag/latest`
- **CI 失败处置原则**：若任一工作流出现 `conclusion != success`，必须先查看日志定位失败原因并在本地修复后提交新 commit 重新推送，严禁放任红灯或强推回滚历史。

---

## 6. 一页速查清单

- [ ] 已确认位于 `main` 分支且同步 `origin/main`（无未拉取落后提交）。
- [ ] 已按改动范围通过门禁：`typecheck` + `test` + `build`（涉及图谱/几何额外通过 `validate_atlas.py` 与 `project_surgical_overlays.py --check`；涉及桌面启动器额外通过 `build:exe`）。
- [ ] 已同步更新 `README.md` 及相关 `docs/` 文档。
- [ ] 已运行 `git status -- public/assets/atlas` 确认未意外改写 31 个基准 `.glb` 与 `manifest.json`。
- [ ] 已运行 `git diff --cached --stat` 确认未暂存 `dist/`、`release/`、`.cache/`、`.venv/`、`node_modules/` 或敏感文件。
- [ ] 未使用 `一键推送到GitHub.bat` 阻塞脚本，已通过 `git commit` + `git push origin main` 完成推送。
- [ ] 已核对 GitHub Actions（Pages 与 EXE）对应提交 SHA 的运行结果为 `completed / success`（若命中 `paths-ignore` 已知豁免则显式说明）。
