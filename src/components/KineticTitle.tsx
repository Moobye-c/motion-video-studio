import React from 'react';
import { actionEnvelope, ease, seg } from '../motion-kit/kit.js';
import type { MotionTheme } from '../themes/types.js';

export interface KineticTitleProps {
  t: number;
  start: number;
  kicker?: string;
  title: string;
  subtitle?: string;
  theme: MotionTheme;
  align?: 'left' | 'center';
}

export const KineticTitle: React.FC<KineticTitleProps> = ({
  t,
  start,
  kicker,
  title,
  subtitle,
  theme,
  align = 'left',
}) => {
  const reveal = seg(t, start, start + 0.42, ease.reveal);
  const subReveal = seg(t, start + 0.12, start + 0.56, ease.reveal);
  const env = actionEnvelope(t, start + 0.08, { anticipation: 0.08, release: 0.16, squash: 0.04, stretch: 0.05, settle: 0.02 });
  const scaleX = 1 - env;
  const scaleY = 1 + env * 0.6;
  const lineWidthPct = Math.round(reveal * 100);

  return (
    <div
      style={{
        textAlign: align,
        transform: `scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`,
        transformOrigin: align === 'center' ? '50% 50%' : '0% 50%',
      }}
    >
      {kicker && (
        <div
          style={{
            display: 'inline-block',
            padding: '5px 14px',
            borderRadius: theme.radius.badge,
            background: theme.colors.accentSoft,
            border: `1px solid ${theme.colors.accent}`,
            color: theme.colors.accent,
            fontFamily: theme.fonts.mono,
            fontSize: 15,
            fontWeight: 700,
            letterSpacing: '0.06em',
            marginBottom: 12,
            clipPath: `inset(0 ${100 - Math.round(reveal * 100)}% 0 0)`,
          }}
        >
          {kicker}
        </div>
      )}
      <div
        style={{
          fontFamily: theme.fonts.heading,
          fontSize: 44,
          fontWeight: 800,
          lineHeight: 1.15,
          color: theme.colors.textPrimary,
          clipPath: `inset(0 ${100 - Math.round(reveal * 100)}% 0 0)`,
        }}
      >
        {title}
      </div>
      <div
        style={{
          height: 4,
          width: `${lineWidthPct}%`,
          maxWidth: 260,
          margin: align === 'center' ? '12px auto 0' : '12px 0 0',
          background: theme.colors.accent,
          borderRadius: 99,
        }}
      />
      {subtitle && (
        <div
          style={{
            marginTop: 12,
            fontSize: 20,
            color: theme.colors.textSecondary,
            clipPath: `inset(${100 - Math.round(subReveal * 100)}% 0 0 0)`,
          }}
        >
          {subtitle}
        </div>
      )}
    </div>
  );
};
