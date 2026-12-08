---
name: motion-video
description: Code-driven AI motion graphics & explainer video production skill (Remotion 2.5D + Three.js 3D + MotionKit + automated media gates + multi-agent orchestration). Activate when planning, building, rendering, auditing, or reworking motion video episodes or segments in this repository.
---

# Motion Video Studio Skill

Produce, audit, and iterate code-driven motion graphics videos with **schema-enforced storyboards**, **MotionKit physics/camera primitives**, **pure-Node FFmpeg quality gates**, and **multi-agent parallel execution**.

## Streamlined 6-Step Workflow

1. **Environment Check**: Run `pnpm mv doctor` once to verify FFmpeg, FFprobe, Browser, Remotion, and `@remotion/three`.
2. **Episode Init & Design**: Run `pnpm mv init episodes/<id> --title "..." --theme tech-dark` (themes: `editorial-paper`, `tech-dark`, `clean-saas`, `blueprint`). Edit `design.json` if needed.
3. **Storyboard First (Look & Framing Gate)**: Author `storyboard.json` BEFORE writing TSX. Every segment requires a concrete `hook` (看点), `visualDelta`, `route` (`mg` | `3d` | `screen` | `hybrid`), and beats with explicit `framingChange` + `cameraMove`. Validate via `pnpm mv validate episodes/<id>` (runs Zod + `chain()` dead-air gap check).
4. **Parallel Segment Production**:
   - Manual/single-segment: Implement `src/remotion/segments/<ID>*.tsx`, then `pnpm mv render episodes/<id> --segment <ID> --quality preview`.
   - Multi-segment automated: Run `run_workflow` with `workflows/produce_episode.py` (passes `{"episodeDir": "episodes/<id>"}`). Workers self-heal against audit failures automatically.
5. **Automated Media Gate Audit**: Run `pnpm mv audit <video.mp4> --episode episodes/<id> --segment <ID> [--prev <prev.mp4>] [--srt episodes/<id>/subtitles.srt]`. Hard failures (`stillness`, `flicker`, `srt-lint` errors) block completion until fixed at the root cause.
6. **Interactive Review & Scoped Rework**: Build Review Studio (`pnpm mv review episodes/<id>`). Export `rework-ticket.json` from the UI and invoke `workflows/rework_segment.py` (uses closed-GOP partial re-render when timing is unchanged).

## Hard Quality Rules

- **No Pure-Opacity Fades (D1)**: Never fade elements in/out with opacity alone. Use `clipPath`, geometric scale/unfold, SVG polyline prefix growth (`FlowDiagram`), or source split. Exceptions must be listed in `design.json -> d1Policy.allowedExceptions`.
- **No Smoothstep Camera**: Use `cameraTiming()` + `ease.camera` from `src/motion-kit/` with `createCameraMove` or `handoffCamera`.
- **No PPT Dead Air**: Never leave >2s of unchanged `32×18` composition outside `readingWindows`. Overlap adjacent beats (`chain(beats)`) and drive secondary reactions with `LAG.near`/`mid`/`far`.
- **No Fake Path Length**: Do not use normalized `pathLength` with round linecaps (renders full stroke on frame 0 in Chrome). Sample explicit polyline prefix points instead.

## Deep References (Read On Demand)

- Motion curves, `chain`, `LAG`, 2.5D/3D cameras: [motion-principles.md](references/motion-principles.md)
- D1 lifecycle rules & gate remediation: [d1-and-gates.md](references/d1-and-gates.md)
- Multi-agent `run_workflow` & rework tickets: [orchestration.md](references/orchestration.md)
- Upstream archive (`Table-VideoSOP`): [docs/02_制作SOP.md](../../../docs/02_制作SOP.md) and [experience/视觉叙事与连续MG.md](../../../experience/视觉叙事与连续MG.md)
