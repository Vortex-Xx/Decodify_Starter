import { describe, expect, it } from 'vitest';
import { checkReachable } from '@/logic/reach';
import { buildRoom, clampParams, seededRng } from '@/logic/roomGen';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef } from '@/types';

describe('clampParams', () => {
  it('never throws and always returns in-range values', () => {
    for (const raw of [
      null,
      undefined,
      42,
      'x',
      [],
      {},
      { length: 9999, difficulty: -3, phaseDensity: 7 },
    ]) {
      const p = clampParams(raw);
      expect(p.length).toBeGreaterThanOrEqual(40);
      expect(p.length).toBeLessThanOrEqual(90);
      expect(p.difficulty).toBeGreaterThanOrEqual(1);
      expect(p.difficulty).toBeLessThanOrEqual(5);
      expect(p.phaseDensity).toBeGreaterThanOrEqual(0);
      expect(p.phaseDensity).toBeLessThanOrEqual(1);
    }
  });

  it('coerces strings, rejects unknown themes and cleans the name', () => {
    const p = clampParams({
      length: '70',
      theme: 'lava',
      glitches: 9,
      name: '  <b>Ice**Box</b>  ',
    });
    expect(p.length).toBe(70);
    expect(p.theme).toBe('frost');
    expect(p.glitches).toBe(3);
    expect(p.name).toBe('bIceBoxb');
  });
});

describe('seededRng', () => {
  it('is deterministic per seed', () => {
    const a = seededRng(5);
    const b = seededRng(5);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe('buildRoom: the game guarantees solvability', () => {
  it('is deterministic: same params, same room', () => {
    const params = clampParams({ seed: 99, difficulty: 3, shards: 2 });
    expect(buildRoom(params)).toEqual(buildRoom(params));
  });

  it('300 seeds x difficulty 1..5: zero validator errors and the goal is reachable', () => {
    const failures: string[] = [];
    for (let difficulty = 1; difficulty <= 5; difficulty++) {
      for (let seed = 0; seed < 300; seed++) {
        const level = buildRoom(
          clampParams({
            seed,
            difficulty,
            length: 40 + (seed % 51),
            phaseDensity: (seed % 11) / 10,
            glitches: seed % 4,
            shards: seed % 4,
            theme: ['frost', 'night', 'cave', 'dusk', 'meadow'][seed % 5],
          }),
        );
        const { errors } = validateLevel(level, `seed ${seed} d${difficulty}`);
        const reach = checkReachable(level);
        if (errors.length > 0 || !reach.goal || !reach.shards) {
          failures.push(
            `seed ${seed} d${difficulty}: ${errors.join('; ')} ${JSON.stringify(reach)}`,
          );
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('uses Phase Shift when phaseDensity is high', () => {
    const level = buildRoom(clampParams({ seed: 3, phaseDensity: 1, length: 70 }));
    expect(level.objects?.some((o) => o.type === 'block.phase')).toBe(true);
  });
});

describe('checkReachable can fail (so the proof means something)', () => {
  const base = (map: string[], objects: LevelDef['objects']): LevelDef => ({
    id: 't',
    world: 0,
    name: 't',
    playerStart: { x: 1, y: 2 },
    legend: { '#': 'solid' },
    map,
    objects,
  });

  it('rejects a gap too wide to jump', () => {
    const map = [
      '#..............#',
      '#..............#',
      '#..............#',
      '####.......#####',
      '####.......#####',
    ];
    // 7-tile gap: row 3 has '.' at cols 4..10
    expect(checkReachable(base(map, [{ type: 'goal', x: 13, y: 2 }])).goal).toBe(false);
  });

  it('accepts the same gap bridged by a phase block', () => {
    const map = [
      '#..............#',
      '#..............#',
      '#..............#',
      '####.......#####',
      '####.......#####',
    ];
    const objects = [
      { type: 'block.phase', x: 4, y: 3, w: 7, h: 1, phase: 1 },
      { type: 'goal', x: 13, y: 2 },
    ];
    expect(checkReachable(base(map, objects)).goal).toBe(true);
  });

  it('rejects a shard locked behind its own gate', () => {
    const map = ['#..............#', '#..............#', '#..............#', '################'];
    const objects = [
      { type: 'gate.firewall', x: 6, y: 0, w: 1, h: 3, need: 1 },
      { type: 'shard', x: 10, y: 2 },
      { type: 'goal', x: 13, y: 2 },
    ];
    expect(checkReachable(base(map, objects)).shards).toBe(false);
  });
});
