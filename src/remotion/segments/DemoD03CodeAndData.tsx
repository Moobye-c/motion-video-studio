import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { cameraTiming, createCameraMove, cubicPath, makeCamera, ease } from '../../motion-kit/index.js';
import { getTheme, type ThemeId } from '../../themes/index.js';
import { CameraStage25D, Plane25D } from '../../components/CameraStage25D.js';
import { KineticTitle } from '../../components/KineticTitle.js';
import { CodeReveal } from '../../components/CodeReveal.js';
import { DataChart } from '../../components/DataChart.js';

export interface DemoD03Props {
  themeId?: ThemeId;
}

export const DemoD03CodeAndData: React.FC<DemoD03Props> = ({ themeId = 'tech-dark' }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const theme = getTheme(themeId);
  const viewport = { width, height };
  const focalLength = 1050;

  const camCode = makeCamera({ position: [-290, 20, -760], target: [-280, 40, 0], viewport, focalLength });
  const camData = makeCamera({ position: [300, 10, -780], target: [290, 40, 0], viewport, focalLength });
  const camOverview = makeCamera({ position: [0, -35, -1140], target: [0, 20, 0], viewport, focalLength });

  const panToData = createCameraMove({
    positionPath: cubicPath([camCode.position, [-120, -40, -900], [140, -35, -880], camData.position]),
    targetPath: cubicPath([camCode.target, [-100, 20, 0], [120, 25, 0], camData.target]),
    start: 2.1,
    end: 3.9,
    timing: cameraTiming(2.1, 3.9, ease.camera),
    viewport,
    focalLength,
  });

  const pullOverview = createCameraMove({
    positionPath: cubicPath([camData.position, [220, -10, -920], [90, -25, -1060], camOverview.position]),
    targetPath: cubicPath([camData.target, [180, 30, 0], [60, 22, 0], camOverview.target]),
    start: 4.1,
    end: 5.8,
    timing: cameraTiming(4.1, 5.8, ease.camera),
    viewport,
    focalLength,
  });

  const introPush = createCameraMove({
    positionPath: cubicPath([[-440, -30, -980], [-380, -10, -900], [-330, 10, -820], camCode.position]),
    targetPath: cubicPath([[-320, 20, 0], [-300, 30, 0], [-290, 35, 0], camCode.target]),
    start: 0,
    end: 1.9,
    timing: cameraTiming(0, 1.9, ease.camera),
    viewport,
    focalLength,
  });

  const camera = t < 2.0 ? introPush(t) : t < 4.0 ? panToData(t) : pullOverview(t);

  const codeLines = [
    'const timeline = chain(beats, {',
    '  lead: 0.10, overlap: 0.12',
    '});',
    'const cam = createCameraMove({',
    '  timing: createTiming({ start, end })',
    '});',
  ];

  const chartItems = [
    { label: '自动化媒体门禁覆盖率', value: 96, unit: '%', color: theme.colors.accent, at: 2.6 },
    { label: '多 Agent 分段并行提速', value: 82, unit: '%', color: theme.colors.success, at: 3.1 },
    { label: '单人手工操作减少比例', value: 78, unit: '%', color: theme.colors.warning, at: 3.6 },
  ];

  return (
    <CameraStage25D theme={theme} width={width} height={height}>
      <Plane25D id="d03-title" geometry={{ center: [0, -220, 20], width: 1080, height: 160, rotation: [0, 0, 0] }} camera={camera}>
        <KineticTitle
          t={t}
          start={0.05}
          kicker="SEGMENT D03 · CODE & BENCHMARK"
          title="Schema 约束 + 量化门禁对比"
          theme={theme}
        />
      </Plane25D>

      <Plane25D id="d03-code" geometry={{ center: [-310, 65, 0], width: 620, height: 310, rotation: [0, 4, 0] }} camera={camera}>
        <CodeReveal
          t={t}
          start={0.15}
          filename="src/scenes/pipeline.ts"
          lines={codeLines}
          highlightLine={4}
          replacement={{
            lineIndex: 4,
            newText: '  timing: cameraTiming(start, end, ease.camera)',
            at: 1.15,
            dur: 0.65,
          }}
          theme={theme}
          width={620}
        />
      </Plane25D>

      <Plane25D id="d03-chart" geometry={{ center: [315, 65, 0], width: 520, height: 310, rotation: [0, -4, 0] }} camera={camera}>
        <DataChart
          t={t}
          title="Motion Video Studio 能力升级"
          items={chartItems}
          maxValue={100}
          theme={theme}
          width={520}
        />
      </Plane25D>
    </CameraStage25D>
  );
};
