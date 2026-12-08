import React from 'react';
import { AbsoluteFill, Series, useCurrentFrame, useVideoConfig } from 'remotion';
import { getTheme, type ThemeId } from '../themes/index.js';
import { SubtitlesOverlay, type SubtitleCue } from '../components/SubtitlesOverlay.js';
import { DemoD01Pipeline25D } from './segments/DemoD01Pipeline25D.js';
import { DemoD02Layers3D } from './segments/DemoD02Layers3D.js';
import { DemoD03CodeAndData } from './segments/DemoD03CodeAndData.js';

export interface DemoMasterProps {
  themeId?: ThemeId;
}

const DEMO_CUES: SubtitleCue[] = [
  { t0: 0.3, t1: 2.9, text: '先由 Zod 校验看点与构图变化，再用 MotionKit 编排因果动作链' },
  { t0: 3.1, t1: 5.8, text: '相邻动作重叠接棒，避免 PPT 式静止停顿' },
  { t0: 6.3, t1: 9.2, text: '第二段接入 Three.js 真三维空间与深度遮挡' },
  { t0: 9.4, t1: 11.8, text: '四层模块由纯 Node 门禁与交互审片台闭环' },
  { t0: 12.3, t1: 15.0, text: '用 cameraTiming 替代匀速曲线，自动扫描隔帧闪与跳变' },
  { t0: 15.2, t1: 17.8, text: '支持多 Agent 并行出片与闭环返修' },
];

export const DemoMaster: React.FC<DemoMasterProps> = ({ themeId = 'tech-dark' }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const theme = getTheme(themeId);

  return (
    <AbsoluteFill style={{ background: theme.colors.bgPrimary }}>
      <Series>
        <Series.Sequence durationInFrames={180}>
          <DemoD01Pipeline25D themeId={themeId} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={180}>
          <DemoD02Layers3D themeId={themeId} />
        </Series.Sequence>
        <Series.Sequence durationInFrames={180}>
          <DemoD03CodeAndData themeId={themeId} />
        </Series.Sequence>
      </Series>
      <SubtitlesOverlay t={t} cues={DEMO_CUES} theme={theme} />
    </AbsoluteFill>
  );
};
