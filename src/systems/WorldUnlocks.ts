import { WORLDS } from '@/levels/worlds';
import {
  earnedWorldUnlocks,
  worldGate,
  worldIndexOf,
  worldOpen,
  type GateStatus,
} from '@/logic/worldGate';
import { save } from '@/systems/SaveManager';

/**
 * Save-file glue for world star gates (rules in `src/logic/worldGate.ts`).
 *
 * Gates are checked LIVE (`isPlayable`), not only when a level unlocks, so a
 * save that listed a level as unlocked before the gate existed cannot skip it.
 * The judge shortcut `U` sets a flag that bypasses gates; it only counts while
 * every level is unlocked, so erasing progress (R R on Title) re-arms gates.
 *
 * Old saves without a star count on a cleared level count as 1 star, the same
 * as Level Select shows.
 */

const JUDGE_KEY = 'decodify.judgeUnlock.v1';

export function starsOf(levelId: string): number {
  const best = save.bestFor(levelId);
  return best?.stars ?? (best ? 1 : 0);
}

const clearedOf = (levelId: string): boolean => save.bestFor(levelId) !== undefined;

/** Called by `U` on Level Select (after `save.unlockAll`). */
export function markJudgeUnlock(): void {
  try {
    localStorage.setItem(JUDGE_KEY, '1');
  } catch {
    // storage blocked: U still unlocks the save, gates just stay live
  }
}

function judgeUnlocked(): boolean {
  let flag: string | null = null;
  try {
    flag = localStorage.getItem(JUDGE_KEY);
  } catch {
    return false;
  }
  return flag === '1' && WORLDS.every((w) => w.levels.every((l) => save.isUnlocked(l.id)));
}

/** Can the player start this level right now? (unlocked AND its world open) */
export function isPlayable(levelId: string): boolean {
  if (!save.isUnlocked(levelId)) return false;
  if (judgeUnlocked()) return true;
  const index = worldIndexOf(WORLDS, levelId);
  return index <= 0 || worldOpen(WORLDS, index, starsOf, clearedOf);
}

/** Unlock every world the player has now earned. Returns newly unlocked ids. */
export function applyEarnedWorldUnlocks(): string[] {
  const earned = earnedWorldUnlocks(WORLDS, starsOf, clearedOf);
  const fresh = earned.filter((id) => !save.isUnlocked(id));
  for (const id of fresh) save.unlock(id);
  return fresh;
}

export interface WorldGateInfo extends GateStatus {
  /** The gated world. */
  worldName: string;
  /** The world whose stars count toward it. */
  fromWorld: string;
}

/** Star gate of world `index` (null for the first world or an ungated one). */
export function gateForWorld(index: number): WorldGateInfo | null {
  if (index <= 0 || !WORLDS[index]) return null;
  const status = worldGate(WORLDS, index, starsOf);
  if (status.need === 0) return null;
  return { ...status, worldName: WORLDS[index].name, fromWorld: WORLDS[index - 1].name };
}

/** Star gate of the world that contains `levelId`. */
export function gateForLevel(levelId: string): WorldGateInfo | null {
  return gateForWorld(worldIndexOf(WORLDS, levelId));
}

/** The goal shown while browsing world `index`: the next world's gate. */
export function goalAfterWorld(index: number): WorldGateInfo | null {
  return gateForWorld(index + 1);
}
