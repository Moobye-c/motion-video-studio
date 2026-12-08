import React from 'react';
import { ease, seg } from '../motion-kit/kit.js';
import type { MotionTheme } from '../themes/types.js';

export interface CodeLineReplacement {
  lineIndex: number;
  newText: string;
  at: number;
  dur?: number;
}

export interface CodeRevealProps {
  t: number;
  start: number;
  filename: string;
  lines: string[];
  highlightLine?: number;
  replacement?: CodeLineReplacement;
  theme: MotionTheme;
  width?: number;
}

export const CodeReveal: React.FC<CodeRevealProps> = ({
  t,
  start,
  filename,
  lines,
  highlightLine = 0,
  replacement,
  theme,
  width = 620,
}) => {
  const panelEnter = seg(t, start, start + 0.35, ease.reveal);
  const lineHeight = 34;
  const lensTop = 58 + highlightLine * lineHeight;

  return (
    <div
      style={{
        width,
        background: theme.colors.surface,
        border: `2px solid ${theme.colors.border}`,
        borderRadius: theme.radius.card,
        boxShadow: theme.colors.shadow,
        overflow: 'hidden',
        clipPath: `inset(0 0 ${Math.round((1 - panelEnter) * 100)}% 0)`,
      }}
    >
      <div
        style={{
          padding: '10px 16px',
          background: theme.colors.bgSecondary,
          borderBottom: `1px solid ${theme.colors.border}`,
          fontFamily: theme.fonts.mono,
          fontSize: 14,
          color: theme.colors.accent,
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        <span>{filename}</span>
        <span style={{ color: theme.colors.textMuted }}>TypeScript</span>
      </div>

      <div style={{ position: 'relative', padding: '14px 16px', fontFamily: theme.fonts.mono, fontSize: 16, lineHeight: `${lineHeight}px` }}>
        <div
          style={{
            position: 'absolute',
            left: 8,
            right: 8,
            top: lensTop - 44,
            height: lineHeight,
            borderRadius: 6,
            background: theme.colors.accentSoft,
            borderLeft: `4px solid ${theme.colors.accent}`,
          }}
        />
        {lines.map((line, idx) => {
          const lineP = seg(t, start + 0.1 + idx * 0.08, start + 0.32 + idx * 0.08, ease.reveal);
          const isReplaced = replacement && replacement.lineIndex === idx;
          const repP = isReplaced ? seg(t, replacement.at, replacement.at + (replacement.dur ?? 0.45), ease.process) : 0;

          return (
            <div
              key={idx}
              style={{
                position: 'relative',
                height: lineHeight,
                whiteSpace: 'pre',
                overflow: 'hidden',
                clipPath: `inset(0 ${Math.round((1 - lineP) * 100)}% 0 0)`,
              }}
            >
              <span style={{ color: theme.colors.textMuted, marginRight: 14 }}>{String(idx + 1).padStart(2, '0')}</span>
              {!isReplaced || repP <= 0 ? (
                <span style={{ color: idx === highlightLine ? theme.colors.textPrimary : theme.colors.textSecondary }}>{line}</span>
              ) : (
                <span style={{ position: 'relative', display: 'inline-block' }}>
                  <span
                    style={{
                      color: theme.colors.danger,
                      clipPath: `inset(0 0 0 ${Math.round(repP * 100)}%)`,
                      display: 'inline-block',
                    }}
                  >
                    {line}
                  </span>
                  <span
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      color: theme.colors.success,
                      fontWeight: 700,
                      clipPath: `inset(0 ${Math.round((1 - repP) * 100)}% 0 0)`,
                    }}
                  >
                    {replacement.newText}
                  </span>
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
