# Motion Video Studio — Agent Routing

This project upgrades `duoduoler-ops/Table-VideoSOP` into a turnkey TypeScript + Remotion + Three.js + pure-Node media-gate + multi-agent orchestration studio.

## Fast Routing

| Task | Entry Point |
| --- | --- |
| Motion video planning, coding, rendering, auditing, or rework | Activate skill `.agents/skills/motion-video/SKILL.md` |
| Environment & dependency verification | `pnpm mv doctor` |
| Episode schema & dead-air validation | `pnpm mv validate episodes/<id>` |
| Render segment / master / closed-GOP patch | `pnpm mv render episodes/<id> [--segment D01 \| --all]` |
| Full automated media audit (`stillness` + `flicker` + `localPop` + `seam` + `srtLint`) | `pnpm mv audit <video.mp4>` |
| Build Interactive Review Studio HTML | `pnpm mv review episodes/<id>` |
| Multi-agent parallel episode production | `run_workflow` -> `workflows/produce_episode.py` |
| Scoped rework from Review Studio ticket | `run_workflow` -> `workflows/rework_segment.py` |

## Archived Upstream Reference (`Table-VideoSOP`)

Deep methodology docs, historical motion examples, and Markdown templates from `Table-VideoSOP` are preserved under `docs/`, `experience/`, `examples/`, `assets/motion/`, and `scripts/` for deep reference. When building new episodes in this workspace, prefer `src/schemas/`, `src/motion-kit/`, `src/components/`, and `pnpm mv` CLI.
