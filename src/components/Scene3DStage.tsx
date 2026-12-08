import React, { useMemo } from 'react';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { MotionTheme } from '../themes/types.js';
import type { Vec3 } from '../motion-kit/space.js';

export interface CameraRig3DProps {
  position: Vec3;
  target: Vec3;
  fov?: number;
}

const CameraRig3D: React.FC<CameraRig3DProps> = ({ position, target, fov = 42 }) => {
  const camera = useThree((state) => state.camera);
  if (camera instanceof THREE.PerspectiveCamera) {
    camera.fov = fov;
    camera.position.set(position[0], position[1], position[2]);
    camera.lookAt(target[0], target[1], target[2]);
    camera.updateProjectionMatrix();
  }
  return null;
};

export interface LayerPlate3DProps {
  position: Vec3;
  rotation?: Vec3;
  size?: [number, number, number];
  title: string;
  subtitle?: string;
  badge?: string;
  accentColor: string;
  surfaceColor: string;
  textColor: string;
  subTextColor: string;
  metalness?: number;
  roughness?: number;
  scale?: number;
}

function makePlateTexture(
  title: string,
  subtitle: string | undefined,
  badge: string | undefined,
  accentColor: string,
  surfaceColor: string,
  textColor: string,
  subTextColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 448;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = surfaceColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.fillStyle = accentColor;
  ctx.fillRect(10, 10, canvas.width - 20, 14);

  if (badge) {
    ctx.fillStyle = accentColor;
    ctx.fillRect(42, 54, 156, 42);
    ctx.fillStyle = '#08101E';
    ctx.font = 'bold 24px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(badge, 58, 83);
  }

  ctx.fillStyle = textColor;
  ctx.font = 'bold 46px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillText(title, 42, badge ? 168 : 120);

  if (subtitle) {
    ctx.fillStyle = subTextColor;
    ctx.font = '28px "Segoe UI", "Microsoft YaHei", sans-serif';
    const lines = subtitle.split('\n');
    lines.forEach((line, idx) => {
      ctx.fillText(line, 42, (badge ? 228 : 184) + idx * 40);
    });
  }

  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(42, 360, 684, 38);
  ctx.globalAlpha = 1;
  ctx.fillStyle = accentColor;
  ctx.fillRect(42, 360, 420, 38);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const LayerPlate3D: React.FC<LayerPlate3DProps> = ({
  position,
  rotation = [0, 0, 0],
  size = [3.6, 2.1, 0.16],
  title,
  subtitle,
  badge,
  accentColor,
  surfaceColor,
  textColor,
  subTextColor,
  metalness = 0.2,
  roughness = 0.4,
  scale = 1,
}) => {
  const safeScale = Math.max(0.001, scale);
  const texture = useMemo(
    () => makePlateTexture(title, subtitle, badge, accentColor, surfaceColor, textColor, subTextColor),
    [title, subtitle, badge, accentColor, surfaceColor, textColor, subTextColor],
  );

  const sideMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: accentColor, metalness, roughness }),
    [accentColor, metalness, roughness],
  );
  const faceMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: texture, metalness: metalness * 0.5, roughness }),
    [texture, metalness, roughness],
  );

  const materials = useMemo(
    () => [sideMat, sideMat, sideMat, sideMat, faceMat, sideMat],
    [sideMat, faceMat],
  );

  return (
    <mesh
      position={position}
      rotation={rotation}
      scale={[safeScale, safeScale, safeScale]}
      material={materials}
    >
      <boxGeometry args={size} />
    </mesh>
  );
};

export interface Scene3DStageProps {
  width: number;
  height: number;
  theme: MotionTheme;
  cameraPosition: Vec3;
  cameraTarget: Vec3;
  fov?: number;
  children?: React.ReactNode;
}

export const Scene3DStage: React.FC<Scene3DStageProps> = ({
  width,
  height,
  theme,
  cameraPosition,
  cameraTarget,
  fov = 42,
  children,
}) => {
  return (
    <div style={{ width, height, position: 'relative', background: theme.colors.bgGradient }}>
      <ThreeCanvas
        width={width}
        height={height}
        camera={{ fov, near: 0.1, far: 200, position: cameraPosition }}
        style={{ width, height }}
      >
        <color attach="background" args={[theme.three.clearColor]} />
        <ambientLight intensity={theme.three.ambientIntensity} />
        <directionalLight position={[6, 8, 9]} intensity={1.45} color={theme.three.keyLightColor} />
        <directionalLight position={[-6, -3, -5]} intensity={0.7} color={theme.three.rimLightColor} />
        <CameraRig3D position={cameraPosition} target={cameraTarget} fov={fov} />
        {children}
      </ThreeCanvas>
    </div>
  );
};
