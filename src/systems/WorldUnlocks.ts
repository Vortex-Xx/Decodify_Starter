import { WORLDS } from '@/levels/worlds';
import { earnedWorldUnlocks, worldGate, worldStartingWith, type GateStatus } from '@/logic/worldGate';
import { save } from '@/systems/SaveManager';

/**
 * Save-file glue for world star gates (rules in `src/logic/worldGate.ts`).
 * Old saves without a star count on a cleared level count as 1 star, the
 * same as Level Select shows.
 */
export function starsOf(levelId: string): number {
  const best = save.bestFor(levelId);
  return best?.stars ?? (best ? 1 : 0);
}

/** Unlock every gated world the player has now earned. Returns newly unlocked ids. */
export function applyEarnedWorldUnlocks(): string[] {
  const earned = earnedWorldUnlocks(WORLDS, starsOf, (id) => save.bestFor(id) !== undefined);
  const fresh = earned.filter((id) => !save.isUnlocked(id));
  for (const id of fresh) save.unlock(id);
  return fresh;
}

export interface LevelGate extends GateStatus {
  worldName: string;
}

/**
 * The star goal shown while browsing world `index`: the gate of the NEXT
 * world (null if there is none, or it has no gate).
 */
export function goalAfterWorld(index: number): LevelGate | null {
  const next = WORLDS[index + 1];
  const first = next?.levels[0]?.id;
  return first ? gateForLevel(first) : null;
}

/** Star gate in front of `levelId` (only for the first level of a gated world). */
export function gateForLevel(levelId: string): LevelGate | null {
  const index = worldStartingWith(WORLDS, levelId);
  if (index < 0) return null;
  const status = worldGate(WORLDS, index, starsOf);
  if (status.need === 0) return null;
  return { ...status, worldName: WORLDS[index].name };
}
