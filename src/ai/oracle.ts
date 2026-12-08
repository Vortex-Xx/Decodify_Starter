import { aiEnabled, askLines } from '@/ai/client';
import { cacheKey, sanitizeLines, type HintTier } from '@/logic/hints';
import type { DeathCause } from '@/types';

/**
 * Adaptive Oracle hints (docs/CONTRACT.md section 8, docs/AI.md).
 *
 * The model decides the wording; the game decides when advice changes (tier)
 * and guarantees a readable result (sanitised, cached, authored fallback).
 * Every call is fire-and-forget from the game's point of view: it never
 * rejects, never blocks gameplay, and makes zero requests when AI is off.
 */

export interface OracleContext {
  levelId: string;
  levelName: string;
  theme: string;
  tier: HintTier;
  cause: DeathCause | null;
  deaths: number;
  phaseUses: number;
  /** The authored lines for this tier, as a tone/content reference. */
  reference: readonly string[];
}

const SYSTEM = [
  'You are the Oracle in Decodify: Signal Lost, a 2D platformer.',
  'You are a terse sysadmin ghost who speaks in log lines.',
  'Write exactly 3 lines, each at most 12 words.',
  'Start each line with a tag like [WARN], [INFO], [TIP] or [FIX].',
  'No quotes, no numbering, no markdown, no emoji.',
  'Game facts: X or E flips the world between phase 0 and phase 1.',
  'Cyan 0 blocks are solid only in phase 0, orange 1 blocks only in phase 1.',
  'Data shards open firewall gates. Glitch enemies freeze briefly; stomp them.',
  'Frost beams flicker before firing. Checkpoints respawn you in phase 0.',
].join('\n');

const TIER_GOAL: Record<HintTier, string> = {
  0: 'Greet the player and introduce this level in your own words.',
  1: 'The player keeps dying. Give a specific hint about the cause.',
  2: 'The player is stuck. Give a near-explicit step-by-step solution.',
};

/** Exported for tests and docs. */
export function oraclePrompt(ctx: OracleContext): string {
  return [
    `Level ${ctx.levelId} "${ctx.levelName}" (theme: ${ctx.theme}).`,
    `Deaths here: ${ctx.deaths}. Last death cause: ${ctx.cause ?? 'none'}.`,
    `Phase flips used: ${ctx.phaseUses}.`,
    TIER_GOAL[ctx.tier],
    `Authored hint for reference (rephrase, do not copy): ${ctx.reference.join(' / ')}`,
  ].join('\n');
}

const cache = new Map<string, string[]>();
const inflight = new Map<string, Promise<string[] | null>>();

/**
 * Ask the model for Oracle lines. Resolves `null` (never rejects) when AI is
 * disabled, the request fails, or nothing usable comes back.
 */
export function requestOracleLines(ctx: OracleContext): Promise<string[] | null> {
  if (!aiEnabled()) return Promise.resolve(null);

  const key = cacheKey(ctx.levelId, ctx.tier, ctx.cause);
  const cached = cache.get(key);
  if (cached) return Promise.resolve(cached);

  const pending = inflight.get(key);
  if (pending) return pending;

  const request = askLines(oraclePrompt(ctx), { system: SYSTEM, temperature: 0.8 })
    .then((raw) => {
      const lines = sanitizeLines(raw);
      if (lines.length === 0) return null;
      cache.set(key, lines);
      return lines;
    })
    .catch(() => null)
    .finally(() => inflight.delete(key));

  inflight.set(key, request);
  return request;
}

/** Tests only. */
export function clearOracleCache(): void {
  cache.clear();
  inflight.clear();
}
