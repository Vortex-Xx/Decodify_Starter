import type { LevelDef, SpawnSpec, ThemeName } from '@/types';

/**
 * Challenge-room generator (docs/CONTRACT.md section 5 limits).
 *
 * The AI (or a preset) only picks `RoomParams`. This module turns them into a
 * level that is valid and solvable BY CONSTRUCTION: it lays out a column-height
 * terrain from a small set of segments, each sized inside the physics limits
 * (jump <= 3 tiles up, gaps <= 4 tiles, spring ledge 5 up), and always ends in
 * a goal on flat ground. `src/logic/reach.ts` re-checks every room in tests.
 *
 * Pure and deterministic: same params, same room. No Phaser.
 */

export interface RoomParams {
  seed: number;
  theme: ThemeName;
  /** Width in tiles, 40-90. */
  length: number;
  /** 1 (gentle) to 5 (hard). */
  difficulty: number;
  /** 0-1: share of obstacles that use Phase Shift. */
  phaseDensity: number;
  /** 0-3 glitch enemies. */
  glitches: number;
  /** 0-3 shards; a firewall before the goal needs all of them. */
  shards: number;
  name: string;
}

const THEMES: ThemeName[] = ['frost', 'night', 'cave', 'dusk', 'meadow'];

export const ROOM_HEIGHT = 17;
/** Top row of the starting floor (standing row is one above). */
export const ROOM_BASE = 14;
/** Highest allowed ground top row: keeps head room above every ledge. */
const ROOM_CEIL = 6;

function int(value: unknown, fallback: number, min: number, max: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Coerce anything (model JSON, user input) into valid params. Never throws. */
export function clampParams(raw: unknown): RoomParams {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const theme = THEMES.includes(r.theme as ThemeName) ? (r.theme as ThemeName) : 'frost';
  const name =
    typeof r.name === 'string'
      ? r.name
          .replace(/[^\p{L}\p{N} '\-!?.]/gu, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 24)
      : '';
  return {
    seed: int(r.seed, 1, 0, 2 ** 31 - 1),
    theme,
    length: int(r.length, 60, 40, 90),
    difficulty: int(r.difficulty, 2, 1, 5),
    phaseDensity: num(r.phaseDensity, 0.4, 0, 1),
    glitches: int(r.glitches, 1, 0, 3),
    shards: int(r.shards, 0, 0, 3),
    name: name || 'Challenge Room',
  };
}

/** mulberry32: tiny, fast, deterministic PRNG. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Span {
  x0: number;
  x1: number; // inclusive
  g: number; // ground top row
}

/** Build a playable level from params. Always valid, always solvable. */
export function buildRoom(input: RoomParams): LevelDef {
  const p = clampParams(input);
  const rand = seededRng((p.seed ^ Math.imul(p.difficulty, 0x9e3779b1)) >>> 0);
  const pick = (lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));
  const d = p.difficulty;

  const L = p.length;
  const ground: number[] = new Array<number>(L).fill(ROOM_BASE);
  ground[0] = 0; // full-height walls at both ends
  ground[L - 1] = 0;
  const springs = new Set<number>();
  const objects: SpawnSpec[] = [];
  const spans: Span[] = [];

  let x = 1;
  let g = ROOM_BASE;

  const flat = (n: number, placeable = true): void => {
    for (let i = 0; i < n; i++) ground[x + i] = g;
    if (placeable) spans.push({ x0: x, x1: x + n - 1, g });
    x += n;
  };
  const pit = (n: number): void => {
    for (let i = 0; i < n; i++) ground[x + i] = -1;
    x += n;
  };

  // Each segment: [width it needs incl. its landing flat, builder].
  const segments = {
    /** A jumpable gap, 2-4 tiles by difficulty. */
    gap: (): void => {
      pit([2, 3, 3, 4, 4][d - 1]);
      flat(pick(2, 4));
    },
    /** A pit too wide to jump, bridged by phase-1 blocks (split at high difficulty). */
    bridge: (): void => {
      if (d >= 4) {
        const start = x;
        pit(7);
        objects.push({ type: 'block.phase', x: start, y: g, w: 3, h: 1, phase: 1 });
        objects.push({ type: 'block.phase', x: start + 5, y: g, w: 2, h: 1, phase: 0 });
      } else {
        const w = pick(5, 6);
        objects.push({ type: 'block.phase', x, y: g, w, h: 1, phase: 1 });
        pit(w);
      }
      flat(pick(2, 4));
    },
    /** A phase-0 wall too tall to jump: flip to 1 to walk through. */
    wall: (): void => {
      flat(1, false);
      objects.push({ type: 'block.phase', x: x, y: g - 4, w: 1, h: 4, phase: 0 });
      flat(1, false);
      flat(pick(2, 3));
    },
    /** Step up 1-3 tiles (never above the ceiling). */
    up: (): void => {
      const s = Math.min(pick(1, d >= 3 ? 3 : 2), g - ROOM_CEIL);
      g -= Math.max(0, s);
      flat(pick(3, 5));
    },
    /** Step down 1-3 tiles (never below the base). */
    down: (): void => {
      g += Math.min(pick(1, 3), ROOM_BASE - g);
      flat(pick(3, 5));
    },
    /** A spring under a 5-tile cliff. */
    spring: (): void => {
      flat(1, false);
      springs.add(x - 1);
      flat(1, false);
      g -= 5;
      flat(pick(3, 4));
    },
    /** A frost-beam corridor: wide OFF window so the timing is always fair. */
    pulse: (): void => {
      const start = x;
      flat(7, false);
      const period = [3200, 3000, 2800, 2600, 2400][d - 1];
      objects.push({
        type: 'hazard.pulse',
        x: start + 3,
        y: g - 3,
        w: 1,
        h: 3,
        period,
        on: Math.round(period * 0.45),
        offset: pick(0, 9) * 100,
      });
    },
  };
  type Kind = keyof typeof segments;
  const WIDTH: Record<Kind, number> = {
    gap: 8,
    bridge: 11,
    wall: 6,
    up: 6,
    down: 6,
    spring: 6,
    pulse: 7,
  };

  const choose = (): Kind => {
    if (rand() < p.phaseDensity) return rand() < 0.6 ? 'bridge' : 'wall';
    const pool: Kind[] = ['gap', 'gap', 'up', 'down', 'pulse'];
    if (g - 5 >= ROOM_CEIL) pool.push('spring');
    if (d >= 3) pool.push('pulse', 'gap');
    if (g <= ROOM_CEIL + 1) return 'down';
    if (g >= ROOM_BASE) return pool.filter((k) => k !== 'down')[pick(0, pool.length - 2)];
    return pool[pick(0, pool.length - 1)];
  };

  // Safe start: 5 flat tiles (not placeable: keep the start clear).
  flat(5, false);
  const start = { x: 2, y: g - 1 };
  objects.push({
    type: 'npc.oracle',
    x: 4,
    y: g - 1,
    name: 'Oracle',
    texture: 'cipher-oracle',
    lines: [`[GEN] Room ${p.name} compiled.`, '[INFO] Generated, validated, solvable.'],
  });

  const FINAL = 9;
  while (x < L - 1 - FINAL) {
    const kind = choose();
    if (x + WIDTH[kind] > L - 1 - FINAL) break;
    segments[kind]();
  }
  // Final run to the right wall: gate (if shards) then goal, on flat ground.
  const finalStart = x;
  flat(L - 1 - x, false);

  // ---- placements on flat spans ---------------------------------------
  const free = spans.filter((s) => s.x1 - s.x0 >= 1);
  const take = (): Span | undefined => free.splice(pick(0, Math.max(0, free.length - 1)), 1)[0];

  if (L >= 55 || d >= 3) {
    const mid = L / 2;
    free.sort((a, b) => Math.abs(a.x0 - mid) - Math.abs(b.x0 - mid));
    const cp = free.shift();
    if (cp) objects.push({ type: 'checkpoint', x: cp.x0 + 1, y: cp.g - 1 });
  }

  let shards = 0;
  for (let i = 0; i < p.shards; i++) {
    const s = take();
    if (!s) break;
    objects.push({ type: 'shard', x: Math.floor((s.x0 + s.x1) / 2), y: s.g - 2 });
    shards += 1;
  }

  for (let i = 0; i < p.glitches; i++) {
    const s = free.filter((f) => f.x1 - f.x0 >= 2).at(0);
    if (!s) break;
    free.splice(free.indexOf(s), 1);
    const range = Math.min(4, s.x1 - s.x0);
    objects.push({
      type: 'enemy.glitch',
      x: Math.floor((s.x0 + s.x1) / 2),
      y: s.g - 2,
      range,
      speed: 50 + d * 10,
      axis: 'x',
    });
  }

  if (shards > 0) {
    objects.push({ type: 'gate.firewall', x: finalStart + 3, y: g - 4, w: 1, h: 4, need: shards });
  }
  objects.push({ type: 'goal', x: L - 4, y: g - 1 });

  // ---- map ---------------------------------------------------------------
  const map: string[] = [];
  for (let y = 0; y < ROOM_HEIGHT; y++) {
    let row = '';
    for (let cx = 0; cx < L; cx++) {
      const top = ground[cx];
      if (top >= 0 && y >= top) row += '#';
      else if (springs.has(cx) && y === top - 1) row += 'S';
      else row += '.';
    }
    map.push(row);
  }

  return {
    id: 'gen',
    world: 0,
    name: p.name,
    theme: p.theme,
    playerStart: start,
    legend: { '#': 'solid', S: 'spring' },
    map,
    objects,
    hint: `Generated room, difficulty ${d}. Press X or E to flip phase.`,
  };
}
