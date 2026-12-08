import React from 'react';
import type { MotionTheme } from '../themes/types.js';

export interface SubtitleCue {
  t0: number;
  t1: number;
  text: string;
}

export interface SubtitlesOverlayProps {
  t: number;
  cues: SubtitleCue[];
  theme: MotionTheme;
}

export const SubtitlesOverlay: React.FC<SubtitlesOverlayProps> = ({ t, cues, theme }) => {
  const active = cues.find((c) => t >= c.t0 && t < c.t1);
  if (!active) return null;

  return (
    <div
      style={{
        position: 'absolute',
        left: 60,
        right: 60,
        bottom: 36,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 99999,
      }}
    >
      <div
        style={{
          padding: '8px 20px',
          borderRadius: 8,
          background: 'rgba(8, 12, 24, 0.82)',
          color: '#FFFFFF',
          border: `1px solid ${theme.colors.border}`,
          fontFamily: theme.fonts.body,
          fontSize: 26,
          fontWeight: 600,
          lineHeight: 1.35,
          textAlign: 'center',
        }}
      >
        {active.text}
      </div>
    </div>
  );
};
