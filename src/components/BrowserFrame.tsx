import React from 'react';
import { ease, seg } from '../motion-kit/kit.js';
import type { MotionTheme } from '../themes/types.js';

export interface BrowserFrameProps {
  t: number;
  start: number;
  url: string;
  theme: MotionTheme;
  width?: number;
  height?: number;
  children?: React.ReactNode;
}

export const BrowserFrame: React.FC<BrowserFrameProps> = ({
  t,
  start,
  url,
  theme,
  width = 880,
  height = 460,
  children,
}) => {
  const open = seg(t, start, start + 0.38, ease.reveal);
  return (
    <div
      style={{
        width,
        height,
        background: theme.colors.surface,
        border: `2px solid ${theme.colors.border}`,
        borderRadius: theme.radius.card,
        boxShadow: theme.colors.shadow,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        clipPath: `inset(${Math.round((1 - open) * 50)}% 0)`,
      }}
    >
      <div
        style={{
          height: 40,
          background: theme.colors.bgSecondary,
          borderBottom: `1px solid ${theme.colors.border}`,
          display: 'flex',
          alignItems: 'center',
          padding: '0 14px',
          gap: 8,
        }}
      >
        <span style={{ width: 10, height: 10, borderRadius: 99, background: theme.colors.danger }} />
        <span style={{ width: 10, height: 10, borderRadius: 99, background: theme.colors.warning }} />
        <span style={{ width: 10, height: 10, borderRadius: 99, background: theme.colors.success }} />
        <span
          style={{
            marginLeft: 12,
            fontFamily: theme.fonts.mono,
            fontSize: 13,
            color: theme.colors.textMuted,
          }}
        >
          {url}
        </span>
      </div>
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>{children}</div>
    </div>
  );
};
