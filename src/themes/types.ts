import type { ThemeId } from '../schemas/design.schema.js';

export interface MotionTheme {
  id: ThemeId;
  name: string;
  colors: {
    bgPrimary: string;
    bgSecondary: string;
    bgGradient: string;
    surface: string;
    surfaceElevated: string;
    border: string;
    borderStrong: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    accent: string;
    accentSoft: string;
    secondary: string;
    success: string;
    warning: string;
    danger: string;
    gridLine: string;
    shadow: string;
  };
  fonts: {
    heading: string;
    body: string;
    mono: string;
  };
  radius: {
    card: number;
    pill: number;
    badge: number;
  };
  three: {
    clearColor: string;
    ambientIntensity: number;
    keyLightColor: string;
    rimLightColor: string;
    plateMetalness: number;
    plateRoughness: number;
  };
}
