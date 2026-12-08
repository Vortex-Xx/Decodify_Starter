import { EMPTY_CHARS, TILE_KINDS, kindForChar } from '../data/legend';
import type { LevelDef, SpawnSpec, TileKind } from '../types';

export interface ValidationResult {
  errors: string[];
  warnings: string[];
}

const MAX_SIZE = 400;
/** Contract section 5: levels are at least this wide. */
const MIN_WIDTH = 40;
const THEMES = ['meadow', 'cave', 'dusk', 'frost', 'night'];

/** Tile rectangle covered by an object with optional `w`/`h` (top-left anchored). */
interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rectOf(object: Record<string, unknown>, defaultH = 1): TileRect {
  const w = isFiniteNumber(object.w) ? object.w : 1;
  const h = isFiniteNumber(object.h) ? object.h : defaultH;
  return { x: object.x as number, y: object.y as number, w, h };
}

function covers(rect: TileRect, x: number, y: number): boolean {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

function isPositiveInt(value: unknown): boolean {
  return isFiniteNumber(value) && Number.isInteger(value) && value > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Structural validation for a level, shared by the CLI (`npm run validate`)
 * and the unit tests.
 *
 * The goal is to catch the mistakes that actually happen when authoring maps:
 * ragged rows, an unknown legend character, a spawn inside a wall, or a level
 * with no goal.
 */
export function validateLevel(raw: unknown, source = '<level>'): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fail = (message: string) => errors.push(`${source}: ${message}`);
  const warn = (message: string) => warnings.push(`${source}: ${message}`);
  /** Optional phase binding on hazards: absent, or exactly 0 / 1. */
  const checkBoundPhase = (object: Record<string, unknown>, tag: string) => {
    if (object.phase !== undefined && object.phase !== 0 && object.phase !== 1) {
      fail(`${tag} \`phase\` must be 0 or 1 when set`);
    }
  };

  if (!isRecord(raw)) {
    fail('level must be an object');
    return { errors, warnings };
  }

  const level = raw as Partial<LevelDef>;

  if (typeof level.id !== 'string' || level.id.trim() === '') {
    fail('`id` must be a non-empty string');
  }
  if (typeof level.name !== 'string' || level.name.trim() === '') {
    fail('`name` must be a non-empty string');
  }
  if (!isFiniteNumber(level.world)) {
    fail('`world` must be a number');
  }
  if (level.theme !== undefined && !THEMES.includes(String(level.theme))) {
    warn(`unknown theme "${String(level.theme)}" (falls back to meadow)`);
  }
  if (level.tileSize !== undefined && (!isFiniteNumber(level.tileSize) || level.tileSize <= 0)) {
    fail('`tileSize` must be a positive number when provided');
  }

  // ---- map -------------------------------------------------------------
  if (!Array.isArray(level.map) || level.map.length === 0) {
    fail('`map` must be a non-empty array of strings');
    return { errors, warnings };
  }

  const rows = level.map;
  if (rows.some((row) => typeof row !== 'string')) {
    fail('every entry in `map` must be a string');
    return { errors, warnings };
  }

  const width = rows[0].length;
  const height = rows.length;
  if (width === 0) fail('`map` rows must not be empty');
  if (width > MAX_SIZE || height > MAX_SIZE) fail(`\`map\` is too large (max ${MAX_SIZE})`);
  if (width > 0 && width < MIN_WIDTH)
    warn(`map is ${width} tiles wide; levels should be >= ${MIN_WIDTH}`);
  rows.forEach((row, y) => {
    if (row.length !== width) {
      fail(`map row ${y} is ${row.length} chars, expected ${width} (all rows must match)`);
    }
  });

  // ---- legend ----------------------------------------------------------
  if (!isRecord(level.legend)) {
    fail('`legend` must be an object mapping characters to tile kinds');
  } else {
    for (const [char, kind] of Object.entries(level.legend)) {
      if (char.length !== 1) fail(`legend key "${char}" must be a single character`);
      if (!TILE_KINDS.includes(kind as TileKind)) {
        fail(`legend "${char}" has unknown tile kind "${String(kind)}"`);
      }
    }
  }

  if (!isRecord(level.legend) || !isRecord(level.playerStart)) {
    return { errors, warnings };
  }

  // ---- unknown characters in the map -----------------------------------
  const allowed = new Set([...EMPTY_CHARS, ...Object.keys(level.legend)]);
  const unknown = new Set<string>();
  for (const row of rows) {
    for (const char of row) {
      if (!allowed.has(char)) unknown.add(char);
    }
  }
  unknown.forEach((char) => fail(`map uses "${char}" but the legend does not define it`));

  const solidAt = (x: number, y: number): boolean =>
    kindForChar(level as LevelDef, rows[y]?.[x] ?? '.') === 'solid';
  const standableAt = (x: number, y: number): boolean => {
    const kind = kindForChar(level as LevelDef, rows[y]?.[x] ?? '.');
    return kind === 'solid' || kind === 'oneway';
  };

  // ---- objects ---------------------------------------------------------
  const objects = level.objects ?? [];
  const goals: SpawnSpec[] = [];
  /** Phase-0 blocks (solid at every start/respawn), pulses, floors. */
  const phase0Blocks: TileRect[] = [];
  const pulses: TileRect[] = [];
  const checkpoints: Array<{ x: number; y: number; index: number }> = [];
  const gates: Array<{ need: number; index: number }> = [];
  let shardCount = 0;

  if (!Array.isArray(objects)) {
    fail('`objects` must be an array when provided');
  } else {
    objects.forEach((object, index) => {
      if (!isRecord(object)) {
        fail(`objects[${index}] must be an object`);
        return;
      }
      if (typeof object.type !== 'string' || object.type.trim() === '') {
        fail(`objects[${index}] needs a string \`type\``);
        return;
      }
      if (!isFiniteNumber(object.x) || !isFiniteNumber(object.y)) {
        fail(`objects[${index}] (${object.type}) needs numeric \`x\` and \`y\``);
        return;
      }
      const tag = `objects[${index}] (${object.type})`;
      if (object.x < 0 || object.y < 0 || object.x >= width || object.y >= height) {
        warn(`${tag} is outside the map`);
      }
      for (const key of ['w', 'h'] as const) {
        if (object[key] !== undefined && !isPositiveInt(object[key])) {
          fail(`${tag} \`${key}\` must be a positive integer`);
        }
      }

      switch (object.type) {
        case 'goal':
          goals.push(object as SpawnSpec);
          break;
        case 'shard':
          shardCount += 1;
          break;
        case 'checkpoint':
          checkpoints.push({ x: Math.floor(object.x), y: Math.floor(object.y), index });
          break;
        case 'block.phase':
          if (object.phase !== 0 && object.phase !== 1) {
            fail(`${tag} \`phase\` must be 0 or 1`);
          } else if (object.phase === 0) {
            phase0Blocks.push(rectOf(object));
          }
          break;
        case 'gate.firewall': {
          const need = object.need ?? 3;
          if (!isFiniteNumber(need) || !Number.isInteger(need) || need < 0) {
            fail(`${tag} \`need\` must be a non-negative integer`);
          } else {
            gates.push({ need, index });
          }
          break;
        }
        case 'enemy.glitch':
          checkBoundPhase(object, tag);
          if (object.axis !== undefined && object.axis !== 'x' && object.axis !== 'y') {
            fail(`${tag} \`axis\` must be "x" or "y"`);
          }
          for (const key of ['range', 'speed'] as const) {
            if (object[key] !== undefined && !(isFiniteNumber(object[key]) && object[key] > 0)) {
              fail(`${tag} \`${key}\` must be a positive number`);
            }
          }
          break;
        case 'hazard.pulse': {
          checkBoundPhase(object, tag);
          const period = object.period ?? 2400;
          const on = object.on ?? 1200;
          if (!isFiniteNumber(period) || period < 200) {
            fail(`${tag} \`period\` must be a number >= 200`);
          } else if (!isFiniteNumber(on) || on < 0 || on > period) {
            fail(`${tag} \`on\` must be between 0 and \`period\``);
          } else if (on >= period) {
            warn(`${tag} is always on (on >= period); it can never be crossed`);
          }
          if (object.offset !== undefined && !isFiniteNumber(object.offset)) {
            fail(`${tag} \`offset\` must be a number`);
          }
          pulses.push(rectOf(object));
          break;
        }
      }
    });

    if (goals.length === 0) {
      fail('level has no `goal` object — it can never be completed');
    } else if (goals.length > 1) {
      fail(`level has ${goals.length} goals; exactly one is required`);
    }

    for (const gate of gates) {
      if (gate.need > shardCount) {
        fail(
          `objects[${gate.index}] (gate.firewall) needs ${gate.need} shards but the level has only ${shardCount}`,
        );
      }
    }
  }

  /** Every respawn happens in phase 0: the spot must be free and safe then. */
  const checkSafeSpot = (x: number, y: number, label: string): void => {
    if (solidAt(x, y)) fail(`${label} is inside a solid tile`);
    else if (phase0Blocks.some((r) => covers(r, x, y))) {
      fail(`${label} is inside a phase-0 block (phase is 0 at every start/respawn)`);
    } else if (pulses.some((r) => covers(r, x, y))) {
      fail(`${label} is inside a hazard.pulse zone`);
    }
  };

  // ---- spawn -----------------------------------------------------------
  const start = level.playerStart as { x: number; y: number };
  if (!isFiniteNumber(start.x) || !isFiniteNumber(start.y)) {
    fail('`playerStart.x/y` must be numbers');
  } else if (start.x < 0 || start.y < 0 || start.x >= width || start.y >= height) {
    fail('`playerStart` is outside the map');
  } else {
    checkSafeSpot(Math.floor(start.x), Math.floor(start.y), '`playerStart`');
  }

  // ---- checkpoints -----------------------------------------------------
  for (const cp of checkpoints) {
    const label = `objects[${cp.index}] (checkpoint)`;
    checkSafeSpot(cp.x, cp.y, label);
    const floored =
      standableAt(cp.x, cp.y + 1) || phase0Blocks.some((r) => covers(r, cp.x, cp.y + 1));
    if (!floored) warn(`${label} has no floor under it in phase 0`);
  }

  return { errors, warnings };
}

/** Throws if a level is invalid. Convenient at runtime and in tests. */
export function assertValidLevel(raw: unknown, source = '<level>'): void {
  const { errors } = validateLevel(raw, source);
  if (errors.length > 0) {
    throw new Error(`Invalid level:\n${errors.join('\n')}`);
  }
}
