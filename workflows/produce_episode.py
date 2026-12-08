# Antigravity run_workflow entry: Multi-agent parallel episode production with self-healing media gates.
import json
import os
import subprocess

episode_dir = args["episodeDir"]
max_retries = int(args.get("maxRetries", 2))

phase("Preflight & Plan")
plan_path = os.path.join(episode_dir, "_work", "workflow-plan.json")
subprocess.run(["pnpm", "mv", "validate", episode_dir], check=True)
subprocess.run(["pnpm", "mv", "workflow-plan", episode_dir, "--out", plan_path], check=True)
with open(plan_path, "r", encoding="utf-8") as f:
    plan = json.load(f)

log(f"Loaded execution plan for {plan['episodeId']} with {len(plan['batches'])} batch(es).")


async def produce_segment(task):
    seg_id = task["segmentId"]
    worker = agent(
        prompt=(
            "You are a Remotion & MotionKit segment specialist. "
            "Follow D1 rules (NO pure opacity fades; use clip-path, geometry scale, or path-prefix reveal) "
            "and use src/motion-kit primitives (chain, LAG, cameraTiming, ease.camera). "
            "Write ONLY inside your exclusive scopes."
        ),
        role=f"Segment {seg_id}",
        workspace="inherit",
    )

    last_audit = None
    for attempt in range(1, max_retries + 2):
        if attempt == 1:
            msg = (
                f"{task['workerPrompt']}\n\n"
                f"After editing/verifying the TSX segment, run:\n"
                f"1) {task['renderCommand']}\n"
                f"2) Run pnpm mv audit on the produced MP4 (with --episode \"{episode_dir}\" --segment {seg_id}).\n"
                "Return the manifest videoPath, auditReportPath, and overallStatus."
            )
        else:
            failures = json.dumps(last_audit.get("hardFailures", []), ensure_ascii=False)
            msg = (
                f"Self-healing attempt #{attempt} for {seg_id}. Previous audit failed with:\n{failures}\n"
                "Fix the root cause in timing/camera/events (do NOT pad with tiny jitter), re-render, and re-audit."
            )

        res = await worker(
            msg,
            schema={
                "type": "object",
                "required": ["segmentId", "videoPath", "auditReportPath", "overallStatus"],
                "properties": {
                    "segmentId": {"type": "string"},
                    "videoPath": {"type": "string"},
                    "auditReportPath": {"type": "string"},
                    "overallStatus": {"type": "string"},
                },
            },
        )
        if os.path.exists(res["auditReportPath"]):
            with open(res["auditReportPath"], "r", encoding="utf-8") as af:
                last_audit = json.load(af)
        if res["overallStatus"] == "pass":
            del worker
            return res

    del worker
    raise RuntimeError(f"Segment {seg_id} failed audit after {max_retries + 1} attempt(s): {last_audit}")


segment_results = []
for batch in plan["batches"]:
    batch_num = batch["batch"]
    batch_ids = set(batch["segmentIds"])
    batch_tasks = [t for t in plan["tasks"] if t["segmentId"] in batch_ids]
    phase(f"Batch {batch_num} ({', '.join(batch['segmentIds'])})")
    results = await parallel(batch_tasks, lambda t: produce_segment(t))
    segment_results.extend(results)
    for r in results:
        log(f"[{r['segmentId']}] {r['overallStatus']} -> {r['videoPath']}")

phase("Master Assembly & Review Studio")
master_agent = agent(
    role="Master Assembler",
    workspace="inherit",
)
master_out = await master_agent(
    f"All segments for {plan['episodeId']} passed media gates:\n{json.dumps(segment_results, ensure_ascii=False, indent=2)}\n\n"
    f"1) Run `{plan['masterAssembly']['renderCommand']}` to render the full master MP4.\n"
    f"2) Run `pnpm mv audit` on the master MP4 (with --srt if subtitles.srt exists).\n"
    f"3) Run `{plan['masterAssembly']['reviewCommand']}` to build Interactive Review Studio.\n"
    "Return masterVideoPath, reviewHtmlPath, and auditStatus.",
    schema={
        "type": "object",
        "required": ["masterVideoPath", "reviewHtmlPath", "auditStatus"],
        "properties": {
            "masterVideoPath": {"type": "string"},
            "reviewHtmlPath": {"type": "string"},
            "auditStatus": {"type": "string"},
        },
    },
)
log(f"Production complete: master={master_out['masterVideoPath']} | review={master_out['reviewHtmlPath']}")
