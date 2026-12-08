# D1 Lifecycle & Automated Media Gates

## D1 Lifecycle Contract

- Visible MG elements and packaging overlays must enter/exit/replace via observable geometric processes: `clipPath` directional wipe, scale unfold from anchor, SVG polyline prefix growth, or source copy split.
- Subtitles (`SubtitlesOverlay`) cut directly without fade animations.

## Automated Scanners (`pnpm mv audit`)

| Scanner | What It Catches | Remediation |
| --- | --- | --- |
| `stillness` | >50% still frames, >2s continuous freeze, >20% `32×18` composition hold >2s, or unintended `<30%` edge-kept 1-frame cut | Add framing changes per beat, overlap `chain()`, or declare intentional chapter cuts (`--cut`) / reading holds (`--reading`). Never pad with fake jitter. |
| `flicker` | `>=3` frames where `prev` & `next` match while `curr` flashes globally or in an `8×6` block | Fix z-fighting, conditional mount race, or rapid state toggle. |
| `local-pop` | Single-frame localized block jump (`>=18`) surrounded by static frames | Replace instant mount/unmount or 1-frame text swap with clip-wipe or scale reveal. |
| `seam-color` | Pixel/edge jump or color-space (`range/space/primaries/transfer`) mismatch between adjacent segments | Align export color tags (`bt709`) and match exit/entry framing or register cut. |
| `srt-lint` | Timestamp overlaps, long lines (>24 CJK), high CPS (>7.5), trailing sentence punctuation (`。，；`) while preserving `3.14`, `v2.4.1`, URLs, filenames | Clean punctuation in `subtitles.srt` and split long cues. |
