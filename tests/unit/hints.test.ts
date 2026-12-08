import { describe, expect, it } from 'vitest';
import { WORLDS } from '@/levels/worlds';
import {
  MAX_HINT_CHARS,
  MAX_HINT_LINES,
  authoredLevelIds,
  cacheKey,
  fallbackLines,
  hintTier,
  sanitizeLines,
} from '@/logic/hints';
import type { DeathCause } from '@/types';

const CAUSES: Array<DeathCause | null> = ['pit', 'spikes', 'enemy', 'pulse', null];

describe('hintTier', () => {
  it('moves to tier 1 at 3 deaths and tier 2 at 6', () => {
    expect([0, 2, 3, 5, 6, 40].map(hintTier)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe('fallbackLines', () => {
  it('covers every level in WORLDS', () => {
    const ids = WORLDS.flatMap((w) => w.levels.map((l) => l.id));
    for (const id of ids) expect(authoredLevelIds()).toContain(id);
  });

  it('returns readable lines for every level, tier and cause (plus unknown levels)', () => {
    const ids = [...WORLDS.flatMap((w) => w.levels.map((l) => l.id)), 'gen-7'];
    for (const id of ids) {
      for (const tier of [0, 1, 2] as const) {
        for (const cause of CAUSES) {
          const lines = fallbackLines(id, tier, cause);
          expect(lines.length).toBeGreaterThan(0);
          expect(lines.length).toBeLessThanOrEqual(MAX_HINT_LINES);
          for (const line of lines) expect(line.length).toBeLessThanOrEqual(MAX_HINT_CHARS);
        }
      }
    }
  });

  it('uses the authored JSON lines at tier 0', () => {
    expect(fallbackLines('2-1', 0, null, ['[BOOT] Hello.'])).toEqual(['[BOOT] Hello.']);
  });

  it('leads with a cause-specific line at tiers 1 and 2', () => {
    expect(fallbackLines('2-2', 1, 'pulse')[0]).toContain('Beam');
    expect(fallbackLines('2-2', 1, 'pit')[0]).toContain('Fall');
    expect(fallbackLines('2-2', 2, 'enemy')[0]).toContain('Stomp');
  });

  it('builds distinct cache keys per level, tier and cause', () => {
    expect(cacheKey('2-1', 1, 'pit')).toBe('2-1:1:pit');
    expect(cacheKey('2-1', 0, null)).toBe('2-1:0:none');
  });
});

describe('sanitizeLines', () => {
  it('strips quotes, markdown, numbering and list markers', () => {
    expect(
      sanitizeLines('1. "**[WARN]** Jump `now`"\n- *[TIP]* Flip   early\n## [FIX] Go'),
    ).toEqual(['[WARN] Jump now', '[TIP] Flip early', '[FIX] Go']);
  });

  it('keeps at most 3 lines and drops blank ones', () => {
    expect(sanitizeLines('a\n\n b \nc\nd\ne')).toEqual(['a', 'b', 'c']);
  });

  it('cuts long lines to 60 chars at a word boundary', () => {
    const long = '[INFO] ' + 'signal '.repeat(20);
    const [line] = sanitizeLines(long);
    expect(line.length).toBeLessThanOrEqual(MAX_HINT_CHARS);
    expect(line.endsWith(' ')).toBe(false);
    expect(line.endsWith('signal')).toBe(true);
  });

  it('handles empty and null input', () => {
    expect(sanitizeLines(null)).toEqual([]);
    expect(sanitizeLines('   \n  ')).toEqual([]);
    expect(sanitizeLines(['', '```'])).toEqual([]);
  });
});
