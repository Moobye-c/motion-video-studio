# Motion Video Studio

基于 **[duoduoler-ops/Table-VideoSOP](https://github.com/duoduoler-ops/Table-VideoSOP)** 全面升级的代码驱动 AI 动效视频工作流工程（TypeScript + Remotion + Three.js + 纯 Node 媒体门禁 + 交互式审片台 + 多 Agent 自动编排）。

## 相比原仓库的四大核心升级（对应 #2、#3、#4、#5）

| 升级维度 | 原仓库 (`Table-VideoSOP`) 局限 | 本工程升级实现 |
| --- | --- | --- |
| **#2 多 Agent 自动编排** | 需人工开多个对话窗口、复制三行指令、手工搬运进度 | `src/orchestration/planner.ts` + `workflows/produce_episode.py` & `rework_segment.py`（基于 `run_workflow` 自动分批、并发出片、门禁失败自愈重试与总装） |
| **#3 高级媒体扫描与审片台 + 真 3D** | 部分扫描器仅存于未移植 Python 说明；CSS `matrix3d` 无深度缓冲；无交互审片页 | 新增纯 Node/FFmpeg **隔帧闪 (`flicker`)、局部跳变 (`local-pop`)、接点差分与色彩核对 (`seam-color`)、字幕标点校验 (`srt-lint`)**；接入 `@remotion/three` 真 3D 深度渲染；一键生成零外部依赖 **Interactive Review Studio**（时间轴 + A/B 对比 + 一键导出 `ReworkTicket` + 闭合 GOP 局部重渲拼接） |
| **#4 轻量化 Schema 与精简 Skill** | 依赖海量 Markdown 规则与手工 JSON `apply` 请求外壳 | 以 `zod` 强类型约束分镜看点/构图/设计/状态/返修单（`src/schemas/`），统一收口为 `pnpm mv <cmd>` 单一 CLI 与精炼 Antigravity Skill（`.agents/skills/motion-video/`） |
| **#5 开箱即用运行环境与主题组件库** | 不自带 Remotion/浏览器/FFmpeg 依赖，示例偏单一卡片风 | 内置 Remotion 4 + Three.js + `ffmpeg-static` + `ffprobe-static` 完整环境；提供 4 套可视化主题与 D1 合规的 2.5D/3D 组件库及三段示范工程（`episodes/demo-studio`） |

## 快速开始

```powershell
# 1. 安装依赖（Windows 下首次运行）
pnpm install

# 2. 检查环境（Node / FFmpeg / FFprobe / Chrome / Remotion / Three.js）
pnpm mv doctor

# 3. 校验示范工程分镜与动作链空档
pnpm mv validate episodes/demo-studio

# 4. 渲染示范分段（D01 2.5D 流水线 / D02 Three.js 真 3D / D03 代码与图表）
pnpm mv render episodes/demo-studio --segment D01 --quality preview
pnpm mv render episodes/demo-studio --segment D02 --quality preview
pnpm mv render episodes/demo-studio --segment D03 --quality preview

# 5. 运行全套媒体门禁审计与跨段接点核对
pnpm mv audit episodes/demo-studio/renders/D01-v01/D01.mp4 --srt episodes/demo-studio/subtitles.srt
pnpm mv audit episodes/demo-studio/renders/D02-v01/D02.mp4 --prev episodes/demo-studio/renders/D01-v01/D01.mp4

# 6. 生成交互式审片台
pnpm mv review episodes/demo-studio
```

## 目录说明

- `src/motion-kit/` — TypeScript 版动效物理与 2.5D 相机原语（保留 `chain`、`LAG`、`dampedStep`、`cameraTiming`、`projectPlane` 等核心数学）
- `src/themes/` — 4 套预设主题（`editorial-paper`、`tech-dark`、`clean-saas`、`blueprint`）
- `src/components/` — D1 合规 2.5D / Three.js 3D / 代码演化 / 流程连线 / 数据图表 / 字幕组件库
- `src/schemas/` — Zod 强类型分镜、设计、状态、审计与返修单契约
- `src/audit/` — 纯 Node + FFmpeg 媒体门禁（`stillness`、`flicker`、`local-pop`、`seam-color`、`srt-lint`）
- `src/render/` — Remotion 渲染器与闭合 GOP 无损局部重渲拼接
- `src/review/` — 交互式 HTML5 审片台生成器
- `src/orchestration/` & `workflows/` — 多 Agent 自动编排与返修工作流
- `.agents/skills/motion-video/` — 精简版 Antigravity 渐进式披露 Skill
- `docs/UPSTREAM_ATTRIBUTION.md` — 上游 `Table-VideoSOP` 署名与许可说明
