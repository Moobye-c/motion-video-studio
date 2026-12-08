import fs from 'node:fs';
import path from 'node:path';
import type { SrtLintReport } from '../schemas/audit.schema.js';

interface ParsedCue {
  index: number;
  t0: number;
  t1: number;
  text: string;
}

function parseSrtTimestamp(raw: string): number {
  const m = /^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/.exec(raw.trim());
  if (!m) throw new Error(`Invalid SRT timestamp: ${raw}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
}

export function parseSrt(rawText: string): ParsedCue[] {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const blocks = normalized.split(/\n{2,}/);
  const cues: ParsedCue[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    if (lines.length < 3) continue;
    const index = Number(lines[0].trim());
    const timeParts = lines[1].split('-->');
    if (timeParts.length !== 2) continue;
    const t0 = parseSrtTimestamp(timeParts[0]);
    const t1 = parseSrtTimestamp(timeParts[1]);
    const text = lines.slice(2).join('\n').trim();
    cues.push({ index, t0, t1, text });
  }
  return cues;
}

function maskProtectedTokens(line: string): string {
  return line
    .replace(/https?:\/\/\S+/gi, '<URL>')
    .replace(/\bv?\d+\.\d+(?:\.\d+)*\b/gi, '<VER>')
    .replace(/\b\d+\.\d+\b/g, '<NUM>')
    .replace(/[\w-]+\.(?:cjs|mjs|ts|tsx|js|jsx|json|md|mp4|srt|py|html|css|png|svg|wav|mp3)\b/gi, '<FILE>');
}

function cjkWeightedLength(text: string): number {
  let len = 0;
  for (const ch of text) {
    len += /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch) ? 1 : 0.5;
  }
  return len;
}

export function lintSrtFile(srtPath: string): SrtLintReport {
  const abs = path.resolve(srtPath);
  const raw = fs.readFileSync(abs, 'utf8');
  const cues = parseSrt(raw);
  const errors: string[] = [];
  const warnings: string[] = [];
  const readingWindows: SrtLintReport['readingWindows'] = [];

  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (cue.t1 <= cue.t0) {
      errors.push(`Cue #${cue.index}: end time (${cue.t1}s) <= start time (${cue.t0}s).`);
    }
    if (i > 0 && cue.t0 < cues[i - 1].t1 - 1e-6) {
      errors.push(`Cue #${cue.index}: overlaps previous cue #${cues[i - 1].index} (${cue.t0}s < ${cues[i - 1].t1}s).`);
    }

    const lines = cue.text.split('\n');
    for (const line of lines) {
      const wLen = cjkWeightedLength(line);
      if (wLen > 24) {
        warnings.push(`Cue #${cue.index}: line too long (${wLen.toFixed(1)} CJK-equiv chars): "${line}"`);
      }
      const masked = maskProtectedTokens(line);
      if (/[。，；、,;]|(?<!\w)\.(?!\w)|[。，；,.]\s*$/.test(masked)) {
        warnings.push(`Cue #${cue.index}: contains sentence/clause punctuation (preserve only internal dots in decimals/versions/URLs/filenames): "${line}"`);
      }
    }

    const dur = Math.max(0.1, cue.t1 - cue.t0);
    const cps = Math.round((cjkWeightedLength(cue.text.replace(/\s+/g, '')) / dur) * 100) / 100;
    if (cps > 7.5) {
      warnings.push(`Cue #${cue.index}: reading speed ${cps} chars/s exceeds comfortable 7.5 chars/s.`);
    }

    readingWindows.push({
      t0: Math.round(cue.t0 * 1000) / 1000,
      t1: Math.round(cue.t1 * 1000) / 1000,
      text: cue.text,
      cps,
    });
  }

  return {
    srtPath: abs,
    cueCount: cues.length,
    errors,
    warnings,
    readingWindows,
  };
}
