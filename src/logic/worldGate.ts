/**
 * Star gates between worlds. Pure (no Phaser, no storage), unit-tested.
 *
 * A world may declare `starsToUnlock` in `src/levels/worlds.ts`. The world is
 * OPEN only when BOTH hold:
 *   - the previous world's last level has been cleared, and
 *   - the stars earned in the PREVIOUS WORLD ONLY add up to `starsToUnlock`
 *     (each world's stars count only toward the next world).
 * The first world is always open. Worlds without the field only need the
 * previous world cleared. The judge shortcut `U` bypasses all of this.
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
  /** Stars earned in the previous world. */
  have: number;
  /** Enough stars (ignores whether the previous world is cleared). */
  open: boolean;
}

function need(world: GateWorld | undefined): number {
  const n = Number(world?.starsToUnlock ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Stars earned in one world (each level clamped to 0..3). */
export function starsInWorld(world: GateWorld | undefined, starsOf: StarsOf): number {
  let total = 0;
  for (const level of world?.levels ?? []) {
    total += Math.max(0, Math.min(3, starsOf(level.id) || 0));
  }
  return total;
}

/** Star status of world `index`'s gate (stars come from world `index - 1`). */
export function worldGate(worlds: readonly GateWorld[], index: number, starsOf: StarsOf): GateStatus {
  const required = need(worlds[index]);
  const have = index > 0 ? starsInWorld(worlds[index - 1], starsOf) : 0;
  return { need: required, have, open: required === 0 || have >= required };
}

/** Is world `index` open: previous world cleared and its star gate met? */
export function worldOpen(
  worlds: readonly GateWorld[],
  index: number,
  starsOf: StarsOf,
  clearedOf: ClearedOf,
): boolean {
  if (index <= 0) return true;
  const prevLast = worlds[index - 1]?.levels.at(-1)?.id;
  if (!prevLast || !clearedOf(prevLast)) return false;
  return worldGate(worlds, index, starsOf).open;
}

/** Index of the world that contains `levelId`, or -1. */
export function worldIndexOf(worlds: readonly GateWorld[], levelId: string): number {
  return worlds.findIndex((w) => w.levels.some((l) => l.id === levelId));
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
 * First levels of worlds that are now open. Call after stars are recorded;
 * the Result screen is the single place worlds unlock.
 */
export function earnedWorldUnlocks(
  worlds: readonly GateWorld[],
  starsOf: StarsOf,
  clearedOf: ClearedOf,
): string[] {
  const out: string[] = [];
  worlds.forEach((world, index) => {
    const first = world.levels[0]?.id;
    if (index > 0 && first && worldOpen(worlds, index, starsOf, clearedOf)) out.push(first);
  });
  return out;
}
