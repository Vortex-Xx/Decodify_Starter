import type { DeathCause } from '@/types';

/**
 * Pure Oracle hint rules (docs/CONTRACT.md section 8). No Phaser, no network.
 *
 * Tier by deaths in this level: 0 = intro, 1 = after 3 deaths (cause-specific
 * hint), 2 = after 6 deaths (near-explicit solution). The authored table below
 * is the offline voice of the Oracle; AI lines only ever replace it.
 */

export type HintTier = 0 | 1 | 2;

/** Contract: max 3 lines, max 60 chars each. */
export const MAX_HINT_LINES = 3;
export const MAX_HINT_CHARS = 60;

export function hintTier(deaths: number): HintTier {
  if (deaths >= 6) return 2;
  if (deaths >= 3) return 1;
  return 0;
}

type CauseKey = DeathCause | 'any';

/** First line: reacts to how the player keeps dying. */
const CAUSE_LINES: Record<1 | 2, Record<CauseKey, string>> = {
  1: {
    pit: '[WARN] Fall telemetry spiking. Mind the gaps.',
    spikes: '[WARN] Spike contact logged. Jump earlier.',
    enemy: '[WARN] Hostile process hits logged. Stomp from above.',
    pulse: '[WARN] Beam burns logged. Watch for the flicker.',
    any: '[WARN] Repeated crashes logged. Slow down.',
  },
  2: {
    pit: '[FIX] Bridges over pits are phase blocks. Flip first.',
    spikes: '[FIX] Hold jump for full height over spike rows.',
    enemy: '[FIX] Glitches freeze every half second. Stomp then.',
    pulse: '[FIX] Cross right as a beam shuts off. 1 count, go.',
    any: '[FIX] Stop, read the glyphs, then flip with X.',
  },
};

/** Intro lines, plus level-specific advice per tier. */
interface LevelHints {
  intro: string[];
  1: string[];
  2: string[];
}

const DEFAULT_HINTS: LevelHints = {
  intro: ['[BOOT] Oracle online. Signal is weak here.', '[INFO] X or E flips world phase 0/1.'],
  1: ['[INFO] Outlined blocks are real in the other phase.', '[TIP] Flip mid-air to land on them.'],
  2: [
    '[FIX] Cyan 0 is solid in phase 0, orange 1 in phase 1.',
    '[FIX] Checkpoints always respawn you in phase 0.',
  ],
};

const LEVEL_HINTS: Record<string, LevelHints> = {
  '1-1': {
    intro: ['[BOOT] Practice sector. No phase blocks yet.', '[INFO] Stomp walkers, grab coins.'],
    1: ['[INFO] Run up to speed before long jumps.', '[TIP] Release jump early for short hops.'],
    2: ['[FIX] Jump from the very edge of each ledge.', '[FIX] Land on walkers, not into them.'],
  },
  '1-2': {
    intro: ['[BOOT] Toolkit sector. Springs and platforms.', '[INFO] Moving platforms carry you.'],
    1: [
      '[INFO] Springs launch high. Steer in the air.',
      '[TIP] Wait for the platform to come back.',
    ],
    2: [
      '[FIX] Ride platforms to the end before jumping.',
      '[FIX] Hit springs straight on, then drift.',
    ],
  },
  '2-1': {
    intro: [
      '[BOOT] Relay signal lost across Frostbyte Peaks.',
      '[INFO] Press X or E to flip phase.',
    ],
    1: [
      '[INFO] Orange outlines become a bridge in phase 1.',
      '[TIP] Cyan walls vanish in phase 1.',
    ],
    2: [
      '[FIX] Flip to 1 before the gap, walk across.',
      '[FIX] Flip back to 0 for cyan floors later.',
    ],
  },
  '2-2': {
    intro: [
      '[WARN] Packet loss on the night relay.',
      '[INFO] Glitches stutter. Beams flicker first.',
    ],
    1: ['[INFO] Glitches pause and flicker. Strike then.', '[TIP] Beams warn 0.4 s before firing.'],
    2: [
      '[FIX] Stand still, count a beam cycle, then dash.',
      '[FIX] Use the checkpoint flag before the beams.',
    ],
  },
  '2-3': {
    intro: ['[ALERT] Firewall ahead. 3 data shards needed.', '[INFO] Shards hide on side routes.'],
    1: ['[INFO] Shards stay collected after you respawn.', '[TIP] Check upper ledges and vaults.'],
    2: [
      '[FIX] Grab one shard per side route, then return.',
      '[FIX] The gate opens the moment you hold 3.',
    ],
  },
  '2-4': {
    intro: [
      '[WARN] Stack overflow on the spire.',
      '[INFO] Stairs alternate 0 and 1. Climb by flipping.',
    ],
    1: [
      '[INFO] Flip at the top of each jump, not before.',
      '[TIP] Springs launch about 8 tiles up.',
    ],
    2: [
      '[FIX] Jump, flip at the peak, land, repeat.',
      '[FIX] A denied flip means you are inside a block.',
    ],
  },
  '3-1': {
    intro: [
      '[ROOT] Entering Core Dump. Final relay ahead.',
      '[INFO] 5 shards breach the root firewall.',
    ],
    1: [
      '[INFO] Every trick at once: phase, beams, glitches.',
      '[TIP] Shards persist. Bank them, then push on.',
    ],
    2: [
      '[FIX] Clear one section, touch the flag, breathe.',
      '[FIX] Time beams first, flip second, jump last.',
    ],
  },
};

/** Level ids the authored table covers (tests assert it matches WORLDS). */
export function authoredLevelIds(): string[] {
  return Object.keys(LEVEL_HINTS);
}

/**
 * The offline Oracle. Tier 0 uses the level's authored JSON lines when given,
 * otherwise the table's intro. Tiers 1-2 lead with a cause-specific line.
 */
export function fallbackLines(
  levelId: string,
  tier: HintTier,
  cause: DeathCause | null,
  authored: readonly string[] = [],
): string[] {
  const hints = LEVEL_HINTS[levelId] ?? DEFAULT_HINTS;
  if (tier === 0) {
    const intro = authored.length > 0 ? [...authored] : hints.intro;
    return sanitizeLines(intro);
  }
  const lead = CAUSE_LINES[tier][cause ?? 'any'];
  return sanitizeLines([lead, ...hints[tier]]);
}

/** Cache key for AI hints. */
export function cacheKey(levelId: string, tier: HintTier, cause: DeathCause | null): string {
  return `${levelId}:${tier}:${cause ?? 'none'}`;
}

function clip(line: string): string {
  if (line.length <= MAX_HINT_CHARS) return line;
  const cut = line.slice(0, MAX_HINT_CHARS);
  const space = cut.lastIndexOf(' ');
  return (space > MAX_HINT_CHARS / 2 ? cut.slice(0, space) : cut).trimEnd();
}

/**
 * Make model (or authored) text safe for a speech bubble: max 3 lines, max
 * 60 chars each, no quotes, no markdown, no list markers, no blank lines.
 */
export function sanitizeLines(raw: string | readonly string[] | null | undefined): string[] {
  if (!raw) return [];
  const source =
    typeof raw === 'string' ? raw.split(/\r?\n/) : raw.flatMap((l) => String(l).split(/\r?\n/));
  return source
    .map((line) =>
      line
        .replace(/```[a-z]*|`/gi, '')
        .replace(/["“”«»]/g, '')
        .replace(/^\s*['‘’]+|['‘’]+\s*$/g, '')
        .replace(/\*\*|__|~~/g, '')
        .replace(/^\s*(#{1,6}|>|[-*+•]|\d+[.)])\s+/, '')
        .replace(/[*_]/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((line) => line.length > 0)
    .slice(0, MAX_HINT_LINES)
    .map(clip);
}
