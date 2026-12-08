import { ZodError } from 'zod';

export * from './design.schema.js';
export * from './storyboard.schema.js';
export * from './episode.schema.js';
export * from './audit.schema.js';
export * from './rework.schema.js';

export function formatZodErrors(error: ZodError): string[] {
  return error.issues.map((issue) => {
    const loc = issue.path.length ? issue.path.join('.') : '<root>';
    return `${loc}: ${issue.message}`;
  });
}
