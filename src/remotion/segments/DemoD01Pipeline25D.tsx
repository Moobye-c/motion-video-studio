import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import {
  cameraTiming,
  createCameraMove,
  cubicPath,
  handoffCamera,
  makeCamera,
  ease,
  seg,
} from '../../motion-kit/index.js';
import { getTheme, type ThemeId } from '../../themes/index.js';
import { CameraStage25D, Plane25D } from '../../components/CameraStage25D.js';
import { KineticTitle } from '../../components/KineticTitle.js';
import { FlowDiagram } from '../../components/FlowDiagram.js';

export interface DemoSegmentProps {
  themeId?: ThemeId;
}

export const DemoD01Pipeline25D: React.FC<DemoSegmentProps> = ({ themeId = 'tech-dark' }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const theme = getTheme(themeId);
  const viewport = { width, height };
  const focalLength = 1050;

  const camStart = makeCamera({ position: [-260, -70, -1180], target: [-180, -10, 0], viewport, focalLength });
  const camMidA = makeCamera({ position: [-80, -10, -820], target: [-60, 10, 0], viewport, focalLength });
  const camMidB = makeCamera({ position: [190, -25, -800], target: [160, 20, 0], viewport, focalLength });
  const camEnd = makeCamera({ position: [10, -55, -1120], target: [0, 10, 0], viewport, focalLength });

  const move1 = createCameraMove({
    positionPath: cubicPath([camStart.position, [-200, -50, -1060], [-120, -20, -900], camMidA.position]),
    targetPath: cubicPath([camStart.target, [-140, 0, 0], [-90, 5, 0], camMidA.target]),
    start: 0,
    end: 2.1,
    timing: cameraTiming(0, 2.1, ease.camera),
    viewport,
    focalLength,
  });

  const move2 = createCameraMove({
    positionPath: cubicPath([camMidA.position, [20, -15, -780], [110, -20, -790], camMidB.position]),
    targetPath: cubicPath([camMidA.target, [20, 15, 0], [100, 18, 0], camMidB.target]),
    start: 2.0,
    end: 4.0,
    timing: cameraTiming(2.0, 4.0, ease.camera),
    viewport,
    focalLength,
  });

  const move3 = handoffCamera({
    follow: () => camMidB,
    destination: camEnd,
    start: 3.9,
    end: 5.9,
    timing: cameraTiming(3.9, 5.9, ease.camera),
  });

  const camera = t < 2.05 ? move1(t) : t < 3.95 ? move2(t) : move3(t);

  const nodes = [
    { id: 'n1', label: 'Zod Storyboard', sublabel: '看点 + 镜头强校验', x: 30, y: 120, width: 230, height: 96, at: 0.25 },
    { id: 'n2', label: 'MotionKit Chain', sublabel: 'chain() + LAG 响应', x: 310, y: 70, width: 230, height: 96, at: 1.15 },
    { id: 'n3', label: 'Media Gates', sublabel: 'stillness + flicker', x: 590, y: 135, width: 230, height: 96, at: 2.35 },
    { id: 'n4', label: 'Review Studio', sublabel: '交互审片 + Rework', x: 870, y: 80, width: 230, height: 96, at: 3.55 },
  ];

  const edges = [
    { id: 'e1', from: 'n1', to: 'n2', at: 0.9, dur: 0.75 },
    { id: 'e2', from: 'n2', to: 'n3', at: 2.05, dur: 0.8 },
    { id: 'e3', from: 'n3', to: 'n4', at: 3.25, dur: 0.8 },
  ];

  const barProgress = seg(t, 4.1, 5.6, ease.process);

  return (
    <CameraStage25D theme={theme} width={width} height={height}>
      <Plane25D id="d01-header" geometry={{ center: [-40, -210, 20], width: 1080, height: 180, rotation: [0, 0, 0] }} camera={camera}>
        <KineticTitle
          t={t}
          start={0.05}
          kicker="SEGMENT D01 · 2.5D PIPELINE"
          title="代码驱动 · 因果动效流水线"
          subtitle="Zod 强校验分镜 → MotionKit 物理排时 → 零黑盒自动化门禁"
          theme={theme}
        />
      </Plane25D>

      <Plane25D
        id="d01-flow-board"
        geometry={{ center: [10, 70, 0], width: 1140, height: 340, rotation: [2, -3, 0] }}
        camera={camera}
        style={{
          background: theme.colors.surface,
          border: `2px solid ${theme.colors.border}`,
          borderRadius: theme.radius.card,
          boxShadow: theme.colors.shadow,
          padding: 16,
        }}
      >
        <FlowDiagram t={t} width={1108} height={290} nodes={nodes} edges={edges} theme={theme} />
        <div
          style={{
            position: 'absolute',
            left: 24,
            right: 24,
            bottom: 18,
            height: 10,
            borderRadius: 99,
            background: theme.colors.bgSecondary,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${Math.round((0.15 + 0.85 * barProgress) * 100)}%`,
              background: theme.colors.accent,
            }}
          />
        </div>
      </Plane25D>
    </CameraStage25D>
  );
};
