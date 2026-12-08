import React from 'react';
import { dampedStep, ease, seg } from '../motion-kit/kit.js';
import type { MotionTheme } from '../themes/types.js';

export interface DataBarItem {
  label: string;
  value: number;
  unit?: string;
  color?: string;
  at: number;
}

export interface DataChartProps {
  t: number;
  title: string;
  items: DataBarItem[];
  maxValue: number;
  theme: MotionTheme;
  width?: number;
}

export const DataChart: React.FC<DataChartProps> = ({
  t,
  title,
  items,
  maxValue,
  theme,
  width = 520,
}) => {
  return (
    <div
      style={{
        width,
        background: theme.colors.surface,
        border: `2px solid ${theme.colors.border}`,
        borderRadius: theme.radius.card,
        padding: '20px 24px',
        boxShadow: theme.colors.shadow,
      }}
    >
      <div style={{ fontFamily: theme.fonts.heading, fontSize: 22, fontWeight: 700, marginBottom: 18, color: theme.colors.textPrimary }}>
        {title}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {items.map((item) => {
          const dt = t - item.at;
          const growth = Math.max(0, Math.min(1.12, dampedStep(dt, { zeta: 0.62, omega: 8.5 })));
          const labelReveal = seg(t, item.at - 0.15, item.at + 0.25, ease.reveal);
          const pct = Math.min(100, (item.value / Math.max(1e-6, maxValue)) * 100 * growth);
          const displayVal = Math.round(item.value * Math.min(1, growth));

          return (
            <div key={item.label} style={{ clipPath: `inset(0 ${Math.round((1 - labelReveal) * 100)}% 0 0)` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 16 }}>
                <span style={{ color: theme.colors.textSecondary, fontWeight: 600 }}>{item.label}</span>
                <span style={{ fontFamily: theme.fonts.mono, color: item.color ?? theme.colors.accent, fontWeight: 700 }}>
                  {displayVal}
                  {item.unit ?? ''}
                </span>
              </div>
              <div style={{ height: 18, borderRadius: 9, background: theme.colors.bgSecondary, overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${pct.toFixed(2)}%`,
                    borderRadius: 9,
                    background: item.color ?? theme.colors.accent,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
