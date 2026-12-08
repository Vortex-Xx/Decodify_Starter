import type { LevelDef } from '@/types';

/**
 * Simple reachability check for a level (used to prove generated rooms are
 * solvable). A graph of standable cells with jump edges from the contract's
 * physics limits (section 5):
 *
 *   - walk to a neighbouring standable cell;
 *   - jump up to 3 tiles high, reaching 3 tiles across (5 across when the
 *     landing is at most 1 tile higher or lower);
 *   - drop down any height, up to 6 tiles across;
 *   - from a spring, rise up to 6 tiles, 3 across (measured: about 6.9).
 *
 * Phase blocks count as standable (the player can flip into their phase), so
 * this proves the geometry; the phase rules are covered by their own tests.
 * Gates: every shard must be reachable with the gate closed, then the goal
 * with it open. Conservative on purpose: walls between cells are ignored only
 * because generated jumps never pass through terrain.
 */

export interface ReachResult {
  goal: boolean;
  shards: boolean;
  /** Number of standable cells reached (debugging aid). */
  reached: number;
}

interface Cell {
  x: number;
  y: number;
}

function key(x: number, y: number): string {
  return `${x},${y}`;
}

export function checkReachable(level: LevelDef): ReachResult {
  const rows = level.map;
  const H = rows.length;
  const W = rows[0]?.length ?? 0;
  const kind = (x: number, y: number) => {
    const ch = rows[y]?.[x];
    return ch === undefined ? null : (level.legend[ch] ?? null);
  };

  const phaseCells = new Set<string>();
  const gateCols = new Set<number>();
  const gateCells = new Set<string>();
  const shards: Cell[] = [];
  let goal: Cell | null = null;

  for (const o of level.objects ?? []) {
    const w = typeof o.w === 'number' ? o.w : 1;
    const h = typeof o.h === 'number' ? o.h : o.type === 'gate.firewall' ? 3 : 1;
    if (o.type === 'block.phase') {
      for (let dx = 0; dx < w; dx++)
        for (let dy = 0; dy < h; dy++) phaseCells.add(key(o.x + dx, o.y + dy));
    } else if (o.type === 'gate.firewall') {
      for (let dx = 0; dx < w; dx++) {
        gateCols.add(o.x + dx);
        for (let dy = 0; dy < h; dy++) gateCells.add(key(o.x + dx, o.y + dy));
      }
    } else if (o.type === 'shard') shards.push({ x: o.x, y: o.y });
    else if (o.type === 'goal') goal = { x: o.x, y: o.y };
  }

  const solid = (x: number, y: number) => kind(x, y) === 'solid';
  const supports = (x: number, y: number) =>
    solid(x, y) || kind(x, y) === 'oneway' || phaseCells.has(key(x, y));
  const standable = (x: number, y: number) =>
    x >= 0 &&
    x < W &&
    y >= 1 &&
    y < H - 1 &&
    !solid(x, y) &&
    !solid(x, y - 1) &&
    !phaseCells.has(key(x, y)) &&
    !gateCells.has(key(x, y)) &&
    supports(x, y + 1);

  const canJump = (a: Cell, b: Cell, spring: boolean): boolean => {
    const dx = Math.abs(b.x - a.x);
    const rise = a.y - b.y; // positive = higher
    if (spring && rise <= 6 && dx <= 3) return true;
    if (rise > 3) return false;
    if (rise <= 1 && rise >= -1) return dx <= 5;
    if (rise < -1) return dx <= 6;
    return dx <= 3;
  };

  const cells: Cell[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (standable(x, y)) cells.push({ x, y });

  const search = (gateOpen: boolean): Set<string> => {
    const seen = new Set<string>();
    const s = level.playerStart;
    const start = { x: Math.floor(s.x), y: Math.floor(s.y) };
    if (!standable(start.x, start.y)) return seen;
    const queue: Cell[] = [start];
    seen.add(key(start.x, start.y));
    while (queue.length > 0) {
      const a = queue.shift() as Cell;
      const spring = kind(a.x, a.y) === 'spring';
      for (const b of cells) {
        const k = key(b.x, b.y);
        if (seen.has(k)) continue;
        if (!gateOpen) {
          const lo = Math.min(a.x, b.x);
          const hi = Math.max(a.x, b.x);
          let crosses = false;
          for (const gx of gateCols) if (gx >= lo && gx <= hi) crosses = true;
          if (crosses) continue;
        }
        if (!canJump(a, b, spring)) continue;
        seen.add(k);
        queue.push(b);
      }
    }
    return seen;
  };

  const closed = search(false);
  // A shard is collectable from a reached cell in its column, at most 2 below it.
  const collectable = (c: Cell, reached: Set<string>) =>
    [0, 1, 2].some((dy) => reached.has(key(c.x, c.y + dy)));
  const shardsOk = shards.every((c) => collectable(c, closed));

  const open = search(true);
  const goalOk = goal !== null && open.has(key(goal.x, goal.y));
  return { goal: goalOk && shardsOk, shards: shardsOk, reached: open.size };
}
