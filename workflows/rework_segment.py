# Antigravity run_workflow entry: Scoped segment rework from Review Studio rework-ticket.json.
import json

episode_dir = args["episodeDir"]
ticket_path = args["ticketPath"]
prev_video = args.get("prevVideoPath")

with open(ticket_path, "r", encoding="utf-8") as f:
    ticket = json.load(f)

seg_id = ticket["segmentId"]
phase(f"Scoped Rework {seg_id}")

reworker = agent(
    role=f"Rework {seg_id}",
    workspace="inherit",
)

items = ticket.get("items", [])
keep_all = sorted({k for item in items for k in item.get("keepItems", [])})
first_range = items[0]["rangeSec"] if items else None
use_patch = bool(prev_video and first_range and all(i.get("patchOnlyIfTimingUnchanged") for i in items))

patch_hint = (
    f"Timing is unchanged: use closed-GOP partial re-render splice:\n"
    f"pnpm mv render \"{episode_dir}\" --segment {seg_id} --patch-range {first_range[0]}:{first_range[1]} --base \"{prev_video}\""
    if use_patch
    else f"Run full segment render:\npnpm mv render \"{episode_dir}\" --segment {seg_id} --quality preview"
)

result = await reworker(
    f"Execute rework ticket {ticket['ticketId']} for segment {seg_id} in {episode_dir}.\n"
    f"Items to fix:\n{json.dumps(items, ensure_ascii=False, indent=2)}\n"
    f"MUST KEEP UNCHANGED: {keep_all}\n\n"
    f"1) Edit only segment {seg_id} code.\n"
    f"2) {patch_hint}\n"
    f"3) Run pnpm mv audit on the new MP4 (--episode \"{episode_dir}\" --segment {seg_id}).\n"
    f"4) Rebuild Review Studio with A/B compare: pnpm mv review \"{episode_dir}\""
    + (f" --compare \"{prev_video}\"" if prev_video else ""),
    schema={
        "type": "object",
        "required": ["segmentId", "newVideoPath", "auditStatus", "reviewHtmlPath"],
        "properties": {
            "segmentId": {"type": "string"},
            "newVideoPath": {"type": "string"},
            "auditStatus": {"type": "string"},
            "reviewHtmlPath": {"type": "string"},
        },
    },
)
del reworker
log(f"Rework complete for {seg_id}: {result['auditStatus']} -> {result['reviewHtmlPath']}")
