import React from 'react';
import { LAG, press, seg, ease } from '../motion-kit/kit.js';
import type { MotionTheme } from '../themes/types.js';

export interface FlowNode {
  id: string;
  label: string;
  sublabel?: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  at: number;
}

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  at: number;
  dur: number;
}

export interface FlowDiagramProps {
  t: number;
  width: number;
  height: number;
  nodes: FlowNode[];
  edges: FlowEdge[];
  theme: MotionTheme;
}

function samplePolylinePrefix(x1: number, y1: number, x2: number, y2: number, progress: number, steps = 24) {
  if (progress <= 0) return { points: '', head: { x: x1, y: y1 } };
  const cx1 = x1 + (x2 - x1) * 0.45;
  const cy1 = y1;
  const cx2 = x1 + (x2 - x1) * 0.55;
  const cy2 = y2;

  const evalCubic = (u: number) => {
    const q = 1 - u;
    return {
      x: q ** 3 * x1 + 3 * q ** 2 * u * cx1 + 3 * q * u ** 2 * cx2 + u ** 3 * x2,
      y: q ** 3 * y1 + 3 * q ** 2 * u * cy1 + 3 * q * u ** 2 * cy2 + u ** 3 * y2,
    };
  };

  const count = Math.max(2, Math.ceil(steps * progress));
  const pts: string[] = [];
  let head = { x: x1, y: y1 };
  for (let i = 0; i <= count; i++) {
    const u = (i / count) * progress;
    head = evalCubic(u);
    pts.push(`${head.x.toFixed(1)},${head.y.toFixed(1)}`);
  }
  return { points: pts.join(' '), head };
}

export const FlowDiagram: React.FC<FlowDiagramProps> = ({ t, width, height, nodes, edges, theme }) => {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div style={{ position: 'relative', width, height }}>
      <svg width={width} height={height} style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        {edges.map((edge) => {
          const from = nodeMap.get(edge.from);
          const to = nodeMap.get(edge.to);
          if (!from || !to) return null;
          const fw = from.width ?? 220;
          const fh = from.height ?? 92;
          const th = to.height ?? 92;
          const x1 = from.x + fw;
          const y1 = from.y + fh / 2;
          const x2 = to.x;
          const y2 = to.y + th / 2;
          const p = seg(t, edge.at, edge.at + edge.dur, ease.travel);
          const { points, head } = samplePolylinePrefix(x1, y1, x2, y2, p);
          if (!points) return null;
          return (
            <g key={edge.id}>
              <polyline
                points={points}
                fill="none"
                stroke={theme.colors.accent}
                strokeWidth={4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {p > 0.02 && p < 0.99 && (
                <circle cx={head.x} cy={head.y} r={7} fill={theme.colors.warning} stroke={theme.colors.bgPrimary} strokeWidth={2} />
              )}
            </g>
          );
        })}
      </svg>

      {nodes.map((node) => {
        const w = node.width ?? 220;
        const h = node.height ?? 92;
        const enter = seg(t, node.at, node.at + 0.34, ease.reveal);
        if (enter <= 0.005) return null;

        const incoming = edges.filter((e) => e.to === node.id);
        let impact = 0;
        for (const e of incoming) {
          impact += press(t - (e.at + e.dur) - LAG.near);
        }

        const scaleX = (0.35 + 0.65 * enter) * (1 + impact * 0.08);
        const scaleY = (0.35 + 0.65 * enter) * (1 - impact * 0.08);
        const translateY = impact * 6;

        return (
          <div
            key={node.id}
            style={{
              position: 'absolute',
              left: node.x,
              top: node.y,
              width: w,
              height: h,
              borderRadius: theme.radius.card,
              background: theme.colors.surfaceElevated,
              border: `2px solid ${impact > 0.05 ? theme.colors.accent : theme.colors.borderStrong}`,
              boxShadow: theme.colors.shadow,
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              clipPath: `inset(0 ${Math.round((1 - enter) * 100)}% 0 0)`,
              transform: `translateY(${translateY.toFixed(2)}px) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`,
              transformOrigin: '50% 50%',
            }}
          >
            <div style={{ fontFamily: theme.fonts.heading, fontSize: 20, fontWeight: 700, color: theme.colors.textPrimary }}>
              {node.label}
            </div>
            {node.sublabel && (
              <div style={{ marginTop: 4, fontFamily: theme.fonts.mono, fontSize: 13, color: theme.colors.accent }}>
                {node.sublabel}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
