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

  it('earns the world once the previous world is cleared AND stars are enough', () => {
    const enough = stars({ '1-1': 2, '1-2': 2 });
    expect(earnedWorldUnlocks(worlds, enough, cleared(['1-1']))).toEqual([]);
    expect(earnedWorldUnlocks(worlds, enough, cleared(['1-1', '1-2']))).toEqual(['2-1']);
    expect(
      earnedWorldUnlocks(worlds, stars({ '1-1': 1, '1-2': 2 }), cleared(['1-1', '1-2'])),
    ).toEqual([]);
  });

  it('the real Frostbyte Peaks gate is reachable (need <= stars available before it)', () => {
    const index = WORLDS.findIndex((w) => w.name === 'Frostbyte Peaks');
    const max = WORLDS.slice(0, index).reduce((n, w) => n + w.levels.length * 3, 0);
    const required = WORLDS[index].starsToUnlock ?? 0;
    expect(required).toBeGreaterThan(0);
    expect(required).toBeLessThanOrEqual(max);
  });
});
