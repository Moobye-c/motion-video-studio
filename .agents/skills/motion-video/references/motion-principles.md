# Motion Principles & Camera Reference

Use `src/motion-kit/` (`import { ... } from '../motion-kit/index.js'`) as the single source for timing, physics, and cameras.

## Easing by Role (Never One Curve for Everything)

- `ease.camera` / `cameraTiming(start, end)`: Fast, decisive start (peak ~2.4x mean speed at ~26%) with long tail settle. Required for all pans, pushes, pulls, and handoffs.
- `ease.reveal`: Decisive arrival (`cubicBezier(0.16, 1, 0.3, 1)`).
- `ease.travel`: Transfer/snap (`cubicBezier(0.22, 0.72, 0.22, 1)`).
- `ease.process`: Symmetric S-curve for visible internal evolution (`search`, `peel`, `expand`).
- `ease.leave` / `ease.fall`: Accelerating exit / gravity drop.

## Physics & Overlapping Beats

- `chain(beats, { overlap: 0.12, lead: 0.1, minGap: 0.5 })`: Starts each beat `0.1s` before the keyword (`at`), overlaps short gaps, and returns `gaps` >= 0.5s. Eliminate gaps via `sway`, anticipation (`actionEnvelope`), or purposeful camera movement.
- `LAG = { near: 3/60, mid: 5/60, far: 7/60 }`: Downstream followers react 3–7 frames AFTER contact (`press(t - contactTime - LAG.near)`).
- `dampedStep`, `sway`, `press`, `shake`, `drop`, `actionEnvelope`: Use directly for weight, overshoot, and anticipation.

## 2.5D vs True 3D

- **2.5D (`CameraStage25D` + `Plane25D`)**: Uses `makeCamera` + `cubicPath` + `projectPlane` homography (`matrix3d`). Ideal for crisp DOM/SVG cards and code/chart boards without intersecting meshes.
- **True 3D (`Scene3DStage` + `LayerPlate3D`)**: Uses `@remotion/three` (`ThreeCanvas`) with real WebGL z-buffer occlusion. Drive camera & object transforms strictly from `useCurrentFrame() / fps` — NEVER `useFrame()` time deltas.
