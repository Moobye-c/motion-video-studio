import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { cameraTiming, cubicPath, dampedStep, ease, seg, type Vec3 } from '../../motion-kit/index.js';
import { getTheme, type ThemeId } from '../../themes/index.js';
import { LayerPlate3D, Scene3DStage } from '../../components/Scene3DStage.js';
import { KineticTitle } from '../../components/KineticTitle.js';

export interface DemoD02Props {
  themeId?: ThemeId;
}

export const DemoD02Layers3D: React.FC<DemoD02Props> = ({ themeId = 'tech-dark' }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const theme = getTheme(themeId);

  const explode = seg(t, 0.2, 2.2, ease.reveal);
  const focusShift = dampedStep(t - 2.3, { zeta: 0.65, omega: 6.5 });
  const compact = seg(t, 4.2, 5.7, ease.process);

  const camPath1 = cubicPath([
    [3.8, 1.8, 7.6],
    [1.6, 2.1, 6.8],
    [-1.8, 2.2, 6.2],
    [-3.4, 1.9, 5.9],
  ]);
  const camPath2 = cubicPath([
    [-3.4, 1.9, 5.9],
    [-0.4, 2.4, 5.4],
    [2.6, 2.0, 5.6],
    [3.1, 1.5, 6.6],
  ]);

  const camPos: Vec3 =
    t < 2.8 ? camPath1(cameraTiming(0, 2.8)(t)) : camPath2(cameraTiming(2.8, 5.9)(t));
  const camTarget: Vec3 = [0, 0.05 * Math.sin(t * 1.1), 0];

  const layers = [
    {
      badge: 'LAYER 01',
      title: 'Zod Storyboard',
      subtitle: '强制看点与构图变化\n拒绝无意义纯淡入',
      zBase: -1.8,
      accent: theme.colors.secondary,
    },
    {
      badge: 'LAYER 02',
      title: 'MotionKit 2.5D/3D',
      subtitle: 'chain() 词点前置起势\nLAG 附属件物理回弹',
      zBase: -0.6,
      accent: theme.colors.accent,
    },
    {
      badge: 'LAYER 03',
      title: 'Pure-Node Audit',
      subtitle: '静止 / 隔帧闪 / 局部跳变\n接点与 SRT 标点门禁',
      zBase: 0.6,
      accent: theme.colors.success,
    },
    {
      badge: 'LAYER 04',
      title: 'Review Studio',
      subtitle: '互动时间轴 + A/B 对比\n一键生成返修 Ticket',
      zBase: 1.8,
      accent: theme.colors.warning,
    },
  ];

  const spread = (1 - compact * 0.48) * (0.25 + 0.95 * explode);

  return (
    <div style={{ position: 'relative', width, height, overflow: 'hidden' }}>
      <Scene3DStage
        width={width}
        height={height}
        theme={theme}
        cameraPosition={camPos}
        cameraTarget={camTarget}
        fov={40}
      >
        {layers.map((layer, idx) => {
          const z = layer.zBase * spread;
          const popOut = idx === 2 ? focusShift * 0.75 * (1 - compact) : 0;
          const y = (idx - 1.5) * 0.22 * (1 - compact * 0.5) + popOut * 0.35;
          const rotY = -0.18 + 0.14 * Math.sin(t * 0.9 + idx * 0.4);
          const scale = 0.75 + 0.25 * explode + (idx === 2 ? popOut * 0.08 : 0);

          return (
            <LayerPlate3D
              key={layer.badge}
              position={[popOut * 0.6, y, z]}
              rotation={[0.06, rotY, 0]}
              size={[3.8, 2.2, 0.18]}
              badge={layer.badge}
              title={layer.title}
              subtitle={layer.subtitle}
              accentColor={layer.accent}
              surfaceColor={theme.colors.surface}
              textColor={theme.colors.textPrimary}
              subTextColor={theme.colors.textSecondary}
              metalness={theme.three.plateMetalness}
              roughness={theme.three.plateRoughness}
              scale={scale}
            />
          );
        })}

        <mesh position={[-2.6, Math.sin(t * 2.2) * 0.45, 0.2]} rotation={[t * 0.9, t * 1.3, 0]}>
          <octahedronGeometry args={[0.38, 0]} />
          <meshStandardMaterial color={theme.colors.accent} metalness={0.45} roughness={0.25} />
        </mesh>
      </Scene3DStage>

      <div style={{ position: 'absolute', left: 48, top: 34, pointerEvents: 'none' }}>
        <KineticTitle
          t={t}
          start={0.08}
          kicker="SEGMENT D02 · TRUE 3D Z-BUFFER"
          title="真三维分层架构"
          theme={theme}
        />
      </div>
    </div>
  );
};
