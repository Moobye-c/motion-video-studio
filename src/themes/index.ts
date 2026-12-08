import type { ThemeId } from '../schemas/design.schema.js';
import type { MotionTheme } from './types.js';
import { editorialPaperTheme } from './editorial-paper.js';
import { techDarkTheme } from './tech-dark.js';
import { cleanSaasTheme } from './clean-saas.js';
import { blueprintTheme } from './blueprint.js';

export const THEMES: Record<ThemeId, MotionTheme> = {
  'editorial-paper': editorialPaperTheme,
  'tech-dark': techDarkTheme,
  'clean-saas': cleanSaasTheme,
  blueprint: blueprintTheme,
};

export function getTheme(id: ThemeId = 'tech-dark'): MotionTheme {
  return THEMES[id] ?? techDarkTheme;
}

export * from './types.js';
export type { ThemeId } from '../schemas/design.schema.js';
