import { aiEnabled, askJson } from '@/ai/client';
import { registerLevel } from '@/levels/worlds';
import { buildRoom, clampParams, type RoomParams } from '@/logic/roomGen';
import { assertValidLevel } from '@/utils/validateLevel';

/**
 * Challenge Room generator (docs/CONTRACT.md section 7, docs/AI.md).
 *
 * The model decides the room PARAMETERS (theme, length, difficulty, how much
 * Phase Shift, enemies, shards, name). The game decides the GEOMETRY with
 * `buildRoom`, which is solvable by construction, and validates the result.
 * Offline, a preset with a time-based seed is used. Never rejects, never
 * returns an invalid level.
 */

export interface GeneratedRoom {
  levelId: string;
  source: 'ai' | 'preset';
}

const PRESETS: Array<Omit<RoomParams, 'seed'>> = [
  {
    theme: 'frost',
    length: 56,
    difficulty: 2,
    phaseDensity: 0.5,
    glitches: 1,
    shards: 2,
    name: 'Cold Cache',
  },
  {
    theme: 'night',
    length: 64,
    difficulty: 3,
    phaseDensity: 0.4,
    glitches: 2,
    shards: 3,
    name: 'Midnight Packet',
  },
  {
    theme: 'cave',
    length: 72,
    difficulty: 4,
    phaseDensity: 0.6,
    glitches: 2,
    shards: 3,
    name: 'Deep Stack',
  },
  {
    theme: 'dusk',
    length: 48,
    difficulty: 1,
    phaseDensity: 0.3,
    glitches: 0,
    shards: 1,
    name: 'Warm Reboot',
  },
  {
    theme: 'frost',
    length: 84,
    difficulty: 5,
    phaseDensity: 0.7,
    glitches: 3,
    shards: 3,
    name: 'Kernel Panic',
  },
];

const SYSTEM = [
  'You configure a challenge room for Decodify, a 2D platformer about flipping',
  'the world between phase 0 and phase 1. Reply with ONE JSON object only:',
  '{"seed": integer, "theme": "frost"|"night"|"cave"|"dusk"|"meadow",',
  ' "length": 40-90, "difficulty": 1-5, "phaseDensity": 0-1,',
  ' "glitches": 0-3, "shards": 0-3, "name": "2-3 word room name"}',
  'Match the request. Pick a fresh random seed.',
].join('\n');

let counter = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function presetParams(seed: number): RoomParams {
  const preset = PRESETS[seed % PRESETS.length];
  return { ...preset, seed };
}

/** Build, validate and register a room. Falls back to a known-good room. */
function register(params: RoomParams): string {
  const id = `gen-${++counter}`;
  try {
    const level = { ...buildRoom(params), id };
    assertValidLevel(level, id);
    registerLevel(level);
  } catch {
    const level = { ...buildRoom(presetParams(1)), id };
    registerLevel(level);
  }
  return id;
}

export async function generateChallengeRoom(
  opts: { prompt?: string } = {},
): Promise<GeneratedRoom> {
  const timeSeed = Date.now() % 1_000_000_007;
  try {
    if (aiEnabled()) {
      const request = opts.prompt?.trim() || 'A fun, fair room for a returning player.';
      const raw = await askJson(`Room request: ${request.slice(0, 200)}`, isRecord, {
        system: SYSTEM,
        temperature: 0.9,
      });
      if (raw) {
        const params = clampParams({ ...raw, seed: raw.seed ?? timeSeed });
        return { levelId: register(params), source: 'ai' };
      }
    }
  } catch {
    // fall through to the preset
  }
  return { levelId: register(presetParams(timeSeed)), source: 'preset' };
}
