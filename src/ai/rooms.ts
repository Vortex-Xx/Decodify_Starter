import { aiEnabled, askJson } from '@/ai/client';
import { registerLevel } from '@/levels/worlds';
import { buildRoom, clampParams, type RoomParams } from '@/logic/roomGen';
import { decodeRoomRequest, roomNameFor } from '@/logic/roomRequest';
import { sanitizeLines } from '@/logic/hints';
import { assertValidLevel } from '@/utils/validateLevel';

/**
 * Challenge Room generator (docs/CONTRACT.md section 7, docs/AI.md).
 *
 * The model decides the room PARAMETERS (theme, length, difficulty, how much
 * Phase Shift, enemies, shards, name). The game decides the GEOMETRY with
 * `buildRoom`, which is solvable by construction, and validates the result.
 * Offline (or if the model fails), a typed request is decoded with keywords
 * (`src/logic/roomRequest.ts`) on top of a time-seeded preset, so the request
 * still shapes the room. Never rejects, never returns an invalid level.
 */

export interface GeneratedRoom {
  levelId: string;
  source: 'ai' | 'preset';
  /** Room name shown to the player. */
  name: string;
  /** What the offline decoder understood from the request (may be empty). */
  tags: string[];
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
function register(params: RoomParams, oracleLines: string[]): { id: string; name: string } {
  const id = `gen-${++counter}`;
  try {
    const level = { ...buildRoom(params), id };
    for (const o of level.objects ?? []) {
      if (o.type === 'npc.oracle') o.lines = sanitizeLines([`[GEN] Room ${level.name} compiled.`, ...oracleLines]);
    }
    assertValidLevel(level, id);
    registerLevel(level);
    return { id, name: level.name };
  } catch {
    const level = { ...buildRoom(presetParams(1)), id };
    registerLevel(level);
    return { id, name: level.name };
  }
}

/** Offline path: a time-seeded preset with the decoded request on top. */
function decodedParams(prompt: string, seed: number): { params: RoomParams; tags: string[] } {
  const base = presetParams(seed);
  const { params, tags } = decodeRoomRequest(prompt);
  if (tags.length === 0) return { params: base, tags };
  const merged = { ...base, ...params };
  return {
    params: clampParams({ ...merged, name: roomNameFor(merged.theme, merged.difficulty) }),
    tags,
  };
}

export async function generateChallengeRoom(
  opts: { prompt?: string } = {},
): Promise<GeneratedRoom> {
  const timeSeed = Date.now() % 1_000_000_007;
  const prompt = (opts.prompt ?? '').trim().slice(0, 200);
  try {
    if (aiEnabled()) {
      const request = prompt || 'A fun, fair room for a returning player.';
      const raw = await askJson(`Room request: ${request}`, isRecord, {
        system: SYSTEM,
        temperature: 0.9,
      });
      if (raw) {
        const params = clampParams({ ...raw, seed: raw.seed ?? timeSeed });
        const lines = prompt ? [`[AI] Built from: ${prompt}`] : ['[AI] Room designed live.'];
        const { id, name } = register(params, lines);
        return { levelId: id, source: 'ai', name, tags: [] };
      }
    }
  } catch {
    // fall through to the offline decoder
  }
  const { params, tags } = decodedParams(prompt, timeSeed);
  const lines = tags.length
    ? [`[REQ] Decoded: ${tags.join(', ')}`, '[INFO] Offline decoder. Validated, solvable.']
    : ['[INFO] Generated, validated, solvable.'];
  const { id, name } = register(params, lines);
  return { levelId: id, source: 'preset', name, tags };
}
