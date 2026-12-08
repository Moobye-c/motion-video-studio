# Multi-Agent Orchestration & Scoped Rework

## Automated Episode Production (`workflows/produce_episode.py`)

Invoke via Antigravity `run_workflow` with `ScriptPath: "workflows/produce_episode.py"` and `Args: {"episodeDir": "episodes/<id>", "maxRetries": 2}`:

1. **Preflight & Plan**: Runs `pnpm mv validate` and `pnpm mv workflow-plan` to compute batch order, exclusive file scopes, and worker prompts.
2. **Batch Execution**: Runs Batch 1 first (pilot/foundation segments), then fans out subsequent batches via `parallel()`.
3. **Self-Healing Gate Loop**: Each worker renders its segment (`pnpm mv render --segment <ID>`) and audits (`pnpm mv audit`). If `overallStatus === "fail"`, the same stateful worker agent receives exact `hardFailures` and repairs the root cause up to `maxRetries` times.
4. **Master Assembly**: Renders master composition, audits full video + SRT, and builds `qa/review-studio/index.html`.

## Scoped Rework (`workflows/rework_segment.py`)

1. Reviewer opens `qa/review-studio/index.html`, scrubs to exact frame, records quote + rule + `keepItems`, and downloads `rework-ticket.json`.
2. Invoke `run_workflow` with `ScriptPath: "workflows/rework_segment.py"` and `Args: {"episodeDir": "episodes/<id>", "ticketPath": "...", "prevVideoPath": "..."}`.
3. When `patchOnlyIfTimingUnchanged` is true, CLI uses `--patch-range start:end --base prev.mp4` to re-render only the enclosing closed-GOP keyframes and losslessly splice (`-auto_convert 0 -c copy`).
