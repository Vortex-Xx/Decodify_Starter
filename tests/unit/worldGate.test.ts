import { describe, expect, it } from 'vitest';
import { WORLDS } from '@/levels/worlds';
import {
  canUnlockLevel,
  earnedWorldUnlocks,
  starsBefore,
  worldGate,
  worldStartingWith,
  type GateWorld,
} from '@/logic/worldGate';

const worlds: GateWorld[] = [
  { name: 'Meadow', levels: [{ id: '1-1' }, { id: '1-2' }] },
  { name: 'Frostbyte', levels: [{ id: '2-1' }, { id: '2-2' }], starsToUnlock: 4 },
  { name: 'Core', levels: [{ id: '3-1' }] },
];

const stars = (table: Record<string, number>) => (id: string) => table[id] ?? 0;
const cleared = (ids: string[]) => (id: string) => ids.includes(id);

describe('world star gates', () => {
  it('counts stars from earlier worlds only, clamped to 0..3 each', () => {
    const s = stars({ '1-1': 3, '1-2': 9, '2-1': 3 });
    expect(starsBefore(worlds, 1, s)).toBe(6);
    expect(starsBefore(worlds, 0, s)).toBe(0);
    expect(starsBefore(worlds, 2, s)).toBe(9);
  });

  it('a gated world is shut below the requirement and open at it', () => {
    expect(worldGate(worlds, 1, stars({ '1-1': 2, '1-2': 1 }))).toEqual({
      need: 4,
      have: 3,
      open: false,
    });
    expect(worldGate(worlds, 1, stars({ '1-1': 2, '1-2': 2 })).open).toBe(true);
  });

  it('worlds without starsToUnlock are never gated', () => {
    expect(worldGate(worlds, 2, stars({}))).toEqual({ need: 0, have: 0, open: true });
    expect(canUnlockLevel(worlds, '3-1', stars({}))).toBe(true);
  });

  it('blocks only the first level of a shut world', () => {
    const low = stars({ '1-1': 1, '1-2': 1 });
    expect(worldStartingWith(worlds, '2-1')).toBe(1);
    expect(canUnlockLevel(worlds, '2-1', low)).toBe(false);
    expect(canUnlockLevel(worlds, '1-2', low)).toBe(true);
    expect(canUnlockLevel(worlds, '2-2', low)).toBe(true);
  });

  it('an ungated world unlocks once the previous world is cleared', () => {
    expect(earnedWorldUnlocks(worlds, stars({}), cleared(['2-2']))).toEqual(['3-1']);
  });

  it('earns the world once the previous world is cleared AND stars are enough', () => {
    const enough = stars({ '1-1': 2, '1-2': 2 });
    expect(earnedWorldUnlocks(worlds, enough, cleared(['1-1']))).toEqual([]);
    expect(earnedWorldUnlocks(worlds, enough, cleared(['1-1', '1-2']))).toEqual(['2-1']);
    expect(
      earnedWorldUnlocks(worlds, stars({ '1-1': 1, '1-2': 2 }), cleared(['1-1', '1-2'])),
    ).toEqual([]);
  });

  it('every world after the first is star-gated, and every gate is reachable', () => {
    WORLDS.forEach((world, index) => {
      if (index === 0) return;
      const max = WORLDS.slice(0, index).reduce((n, w) => n + w.levels.length * 3, 0);
      const required = world.starsToUnlock ?? 0;
      expect(required, world.name).toBeGreaterThan(0);
      expect(required, world.name).toBeLessThanOrEqual(max);
    });
  });

  it('Core Dump: 2 stars on every earlier level is exactly enough', () => {
    const index = WORLDS.findIndex((w) => w.name === 'Core Dump');
    const twoEach = () => 2;
    const allCleared = () => true;
    expect(worldGate(WORLDS, index, twoEach).open).toBe(true);
    expect(earnedWorldUnlocks(WORLDS, twoEach, allCleared)).toEqual(
      expect.arrayContaining([WORLDS[index].levels[0].id]),
    );
    const oneLess = (id: string) => (id === '2-4' ? 1 : 2);
    expect(worldGate(WORLDS, index, oneLess).open).toBe(false);
  });
});
