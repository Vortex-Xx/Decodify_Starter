/**
 * Star gates between worlds. Pure (no Phaser, no storage), unit-tested.
 *
 * A world may declare `starsToUnlock` in `src/levels/worlds.ts`. Its first
 * level unlocks only when BOTH hold:
 *   - the previous world's last level has been cleared, and
 *   - the stars earned in all earlier worlds add up to `starsToUnlock`.
 * Worlds without the field unlock the normal way (clear the level before).
 * The judge shortcut `U` still unlocks everything (it bypasses this).
 */

export interface GateWorld {
  name: string;
  levels: ReadonlyArray<{ id: string }>;
  starsToUnlock?: number;
}

/** Best stars recorded for a level id (0 if never cleared). */
export type StarsOf = (levelId: string) => number;
/** Has the level been cleared at least once? */
export type ClearedOf = (levelId: string) => boolean;

export interface GateStatus {
  /** Stars required (0 = no gate). */
  need: number;
  /** Stars earned in all earlier worlds. */
  have: number;
  open: boolean;
}

function need(world: GateWorld | undefined): number {
  const n = Number(world?.starsToUnlock ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Total stars earned in worlds before `index`. */
export function starsBefore(worlds: readonly GateWorld[], index: number, starsOf: StarsOf): number {
  let total = 0;
  for (const world of worlds.slice(0, Math.max(0, index))) {
    for (const level of world.levels) total += Math.max(0, Math.min(3, starsOf(level.id) || 0));
  }
  return total;
}

export function worldGate(worlds: readonly GateWorld[], index: number, starsOf: StarsOf): GateStatus {
  const required = need(worlds[index]);
  const have = starsBefore(worlds, index, starsOf);
  return { need: required, have, open: required === 0 || have >= required };
}

/** Index of the world whose FIRST level is `levelId`, or -1. */
export function worldStartingWith(worlds: readonly GateWorld[], levelId: string): number {
  return worlds.findIndex((w) => w.levels[0]?.id === levelId);
}

/**
 * May the normal "clear a level, unlock the next" flow unlock `levelId`?
 * False only for the first level of a world whose star gate is still shut.
 */
export function canUnlockLevel(
  worlds: readonly GateWorld[],
  levelId: string,
  starsOf: StarsOf,
): boolean {
  const index = worldStartingWith(worlds, levelId);
  return index < 0 || worldGate(worlds, index, starsOf).open;
}

/**
 * First levels of worlds that have now been EARNED: the previous world's last
 * level cleared and (if the world is gated) enough stars. Call after stars
 * are recorded; the Result screen is the single place worlds unlock.
 */
export function earnedWorldUnlocks(
  worlds: readonly GateWorld[],
  starsOf: StarsOf,
  clearedOf: ClearedOf,
): string[] {
  const out: string[] = [];
  worlds.forEach((world, index) => {
    if (index === 0) return;
    const first = world.levels[0]?.id;
    const prevLast = worlds[index - 1]?.levels.at(-1)?.id;
    if (!first || !prevLast || !clearedOf(prevLast)) return;
    if (worldGate(worlds, index, starsOf).open) out.push(first);
  });
  return out;
}
