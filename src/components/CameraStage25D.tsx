import React from 'react';
import { projectPlane, type Camera3D, type PlaneSpec } from '../motion-kit/space.js';
import type { MotionTheme } from '../themes/types.js';

export interface Plane25DProps {
  id: string;
  geometry: PlaneSpec;
  camera: Camera3D;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

export const Plane25D: React.FC<Plane25DProps> = ({ id, geometry, camera, style, children }) => {
  const projected = projectPlane(geometry, camera);
  if (!projected.projectable || !projected.cssTransform) {
    return null;
  }
  const avgDepth = (projected.depthRange[0] + projected.depthRange[1]) / 2;
  const zIndex = Math.max(1, Math.round(10000 - avgDepth));

  return (
    <div
      data-object-id={id}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: geometry.width,
        height: geometry.height,
        boxSizing: 'border-box',
        transformOrigin: '0 0',
        transform: projected.cssTransform,
        zIndex,
        willChange: 'transform',
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export interface CameraStage25DProps {
  theme: MotionTheme;
  width: number;
  height: number;
  showGrid?: boolean;
  children?: React.ReactNode;
}

export const CameraStage25D: React.FC<CameraStage25DProps> = ({
  theme,
  width,
  height,
  showGrid = true,
  children,
}) => {
  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        overflow: 'hidden',
        background: theme.colors.bgGradient,
        fontFamily: theme.fonts.body,
        color: theme.colors.textPrimary,
      }}
    >
      {showGrid && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `linear-gradient(to right, ${theme.colors.gridLine} 1px, transparent 1px), linear-gradient(to bottom, ${theme.colors.gridLine} 1px, transparent 1px)`,
            backgroundSize: '48px 48px',
            pointerEvents: 'none',
          }}
        />
      )}
      {children}
    </div>
  );
};
