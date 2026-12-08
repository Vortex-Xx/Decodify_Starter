import { describe, expect, it } from 'vitest';
import { WORLDS } from '@/levels/worlds';
import {
  canUnlockLevel,
  earnedWorldUnlocks,
  starsInWorld,
  worldGate,
  worldIndexOf,
  worldOpen,
  worldStartingWith,
  type GateWorld,
} from '@/logic/worldGate';

const worlds: GateWorld[] = [
  { name: 'Meadow', levels: [{ id: '1-1' }, { id: '1-2' }] },
  { name: 'Frostbyte', levels: [{ id: '2-1' }, { id: '2-2' }], starsToUnlock: 4 },
  { name: 'Core', levels: [{ id: '3-1' }], starsToUnlock: 5 },
  { name: 'Bonus', levels: [{ id: '4-1' }] },
];

const stars = (table: Record<string, number>) => (id: string) => table[id] ?? 0;
const cleared = (ids: string[]) => (id: string) => ids.includes(id);
const all = () => true;

describe('world star gates', () => {
  it('counts one world, each level clamped to 0..3', () => {
    expect(starsInWorld(worlds[0], stars({ '1-1': 3, '1-2': 9, '2-1': 3 }))).toBe(6);
    expect(starsInWorld(undefined, stars({}))).toBe(0);
  });

  it('ONLY the previous world counts toward a gate', () => {
    // Lots of Meadow stars do not help Core; only Frostbyte stars do.
    const s = stars({ '1-1': 3, '1-2': 3, '2-1': 2, '2-2': 2 });
    expect(worldGate(worlds, 2, s)).toEqual({ need: 5, have: 4, open: false });
    expect(worldGate(worlds, 2, stars({ '2-1': 3, '2-2': 2 })).open).toBe(true);
    expect(worldGate(worlds, 1, s)).toEqual({ need: 4, have: 6, open: true });
  });

  it('a world is open only when the previous world is cleared AND stars are met', () => {
    const enough = stars({ '1-1': 2, '1-2': 2 });
    expect(worldOpen(worlds, 0, stars({}), cleared([]))).toBe(true);
    expect(worldOpen(worlds, 1, enough, cleared(['1-1']))).toBe(false);
    expect(worldOpen(worlds, 1, enough, cleared(['1-1', '1-2']))).toBe(true);
    expect(worldOpen(worlds, 1, stars({ '1-1': 1, '1-2': 2 }), all)).toBe(false);
  });

  it('ungated worlds only need the previous world cleared', () => {
    expect(worldOpen(worlds, 3, stars({}), cleared(['3-1']))).toBe(true);
    expect(worldOpen(worlds, 3, stars({}), cleared([]))).toBe(false);
  });

  it('finds worlds by level', () => {
    expect(worldIndexOf(worlds, '2-2')).toBe(1);
    expect(worldIndexOf(worlds, 'gen-1')).toBe(-1);
    expect(worldStartingWith(worlds, '2-1')).toBe(1);
    expect(worldStartingWith(worlds, '2-2')).toBe(-1);
  });

  it('blocks only the first level of a shut world from normal unlocking', () => {
    const low = stars({ '1-1': 1, '1-2': 1 });
    expect(canUnlockLevel(worlds, '2-1', low)).toBe(false);
    expect(canUnlockLevel(worlds, '1-2', low)).toBe(true);
    expect(canUnlockLevel(worlds, '2-2', low)).toBe(true);
  });

  it('earned unlocks list every open world start', () => {
    expect(
      earnedWorldUnlocks(worlds, stars({ '1-1': 2, '1-2': 2 }), cleared(['1-2'])),
    ).toEqual(['2-1']);
    expect(earnedWorldUnlocks(worlds, stars({ '1-1': 2, '1-2': 1 }), all)).not.toContain('2-1');
  });
});

describe('the real worlds', () => {
  it('every world after the first is gated, and reachable from its previous world alone', () => {
    WORLDS.forEach((world, index) => {
      if (index === 0) return;
      const required = world.starsToUnlock ?? 0;
      expect(required, world.name).toBeGreaterThan(0);
      expect(required, world.name).toBeLessThanOrEqual(WORLDS[index - 1].levels.length * 3);
    });
  });

  it('Core Dump needs at least 7 Frostbyte stars; 2 per Frostbyte level is enough', () => {
    const core = WORLDS.findIndex((w) => w.name === 'Core Dump');
    expect(WORLDS[core].starsToUnlock).toBeGreaterThanOrEqual(7);
    expect(worldOpen(WORLDS, core, () => 2, all)).toBe(true);
    // Maxed Meadow stars do not count toward Core Dump.
    const meadowOnly = (id: string) => (id.startsWith('1-') ? 3 : 1);
    expect(worldOpen(WORLDS, core, meadowOnly, all)).toBe(false);
  });
});
