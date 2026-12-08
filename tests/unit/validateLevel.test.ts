import { describe, expect, it } from 'vitest';
import { validateLevel } from '@/utils/validateLevel';

// 40 wide: the contract minimum, so a well-formed level has no warnings.
const WALL = '#'.repeat(40);
const ROOM = '#' + '.'.repeat(38) + '#';

function level(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '1-1',
    world: 1,
    name: 'Test Level',
    playerStart: { x: 1, y: 1 },
    legend: { '#': 'solid', '^': 'spike' },
    map: [WALL, ROOM, ROOM, WALL],
    objects: [{ type: 'goal', x: 3, y: 2 }],
    ...overrides,
  };
}

describe('validateLevel', () => {
  it('accepts a well-formed level', () => {
    const { errors, warnings } = validateLevel(level(), 'ok.json');
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('rejects ragged rows', () => {
    const { errors } = validateLevel(level({ map: ['#####', '#...'] }));
    expect(errors.join('\n')).toContain('all rows must match');
  });

  it('rejects characters missing from the legend', () => {
    const { errors } = validateLevel(level({ map: ['#####', '#..X#', '#####', '#####'] }));
    expect(errors.join('\n')).toContain('"X"');
  });

  it('rejects a spawn inside a solid tile', () => {
    const { errors } = validateLevel(level({ playerStart: { x: 0, y: 0 } }));
    expect(errors.join('\n')).toContain('inside a solid tile');
  });

  it('rejects a level with no goal', () => {
    const { errors } = validateLevel(level({ objects: [] }));
    expect(errors.join('\n')).toContain('no `goal`');
  });

  it('rejects an unknown tile kind', () => {
    const { errors } = validateLevel(level({ legend: { '#': 'lava' } }));
    expect(errors.join('\n')).toContain('unknown tile kind');
  });

  it('warns about objects outside the map', () => {
    const { errors, warnings } = validateLevel(
      level({
        objects: [
          { type: 'goal', x: 3, y: 2 },
          { type: 'coin', x: 99, y: 2 },
        ],
      }),
    );
    expect(errors).toEqual([]);
    expect(warnings.join('\n')).toContain('outside the map');
  });

  it('rejects non-object input without throwing', () => {
    const { errors } = validateLevel(null);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects an empty map', () => {
    const { errors } = validateLevel(level({ map: [] }));
    expect(errors.join('\n')).toContain('non-empty');
  });

  it('warns about narrow maps and unknown themes', () => {
    const { errors, warnings } = validateLevel(
      level({ map: ['#####', '#...#', '#...#', '#####'], theme: 'lava' }),
    );
    expect(errors).toEqual([]);
    expect(warnings.join('\n')).toContain('>= 40');
    expect(warnings.join('\n')).toContain('unknown theme');
  });

  it('rejects more than one goal', () => {
    const { errors } = validateLevel(
      level({
        objects: [
          { type: 'goal', x: 3, y: 2 },
          { type: 'goal', x: 5, y: 2 },
        ],
      }),
    );
    expect(errors.join('\n')).toContain('exactly one');
  });
});

describe('validateLevel: Signal Lost entities', () => {
  const goal = { type: 'goal', x: 30, y: 2 };

  it('accepts every contract entity with valid fields', () => {
    const { errors, warnings } = validateLevel(
      level({
        objects: [
          goal,
          { type: 'block.phase', x: 5, y: 1, w: 2, h: 1, phase: 1 },
          { type: 'shard', x: 6, y: 2 },
          { type: 'gate.firewall', x: 10, y: 1, h: 2, need: 1 },
          { type: 'checkpoint', x: 12, y: 2 },
          { type: 'enemy.glitch', x: 15, y: 1, range: 3, speed: 60, axis: 'y' },
          { type: 'enemy.glitch', x: 17, y: 1, phase: 1 },
          { type: 'hazard.pulse', x: 20, y: 2, period: 2000, on: 800, offset: 100 },
          { type: 'hazard.pulse', x: 24, y: 2, phase: 0 },
        ],
      }),
    );
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('rejects a phase other than 0 or 1', () => {
    const { errors } = validateLevel(
      level({ objects: [goal, { type: 'block.phase', x: 5, y: 1, phase: 2 }] }),
    );
    expect(errors.join('\n')).toContain('`phase` must be 0 or 1');
  });

  it('rejects non-positive w/h', () => {
    const { errors } = validateLevel(
      level({ objects: [goal, { type: 'block.phase', x: 5, y: 1, phase: 0, w: 0 }] }),
    );
    expect(errors.join('\n')).toContain('`w` must be a positive integer');
  });

  it('rejects a gate that needs more shards than the level has', () => {
    const { errors } = validateLevel(
      level({
        objects: [goal, { type: 'shard', x: 4, y: 2 }, { type: 'gate.firewall', x: 9, y: 1 }],
      }),
    );
    expect(errors.join('\n')).toContain('needs 3 shards but the level has only 1');
  });

  it('rejects a start or checkpoint inside a phase-0 block', () => {
    const { errors } = validateLevel(
      level({
        objects: [
          goal,
          { type: 'block.phase', x: 1, y: 1, phase: 0 },
          { type: 'block.phase', x: 8, y: 2, phase: 0 },
          { type: 'checkpoint', x: 8, y: 2 },
        ],
      }),
    );
    const text = errors.join('\n');
    expect(text).toContain('`playerStart` is inside a phase-0 block');
    expect(text).toContain('(checkpoint) is inside a phase-0 block');
  });

  it('allows a start inside a phase-1 block (it is a ghost in phase 0)', () => {
    const { errors } = validateLevel(
      level({ objects: [goal, { type: 'block.phase', x: 1, y: 1, phase: 1 }] }),
    );
    expect(errors).toEqual([]);
  });

  it('rejects a checkpoint inside a solid tile or pulse, warns without a floor', () => {
    const { errors, warnings } = validateLevel(
      level({
        objects: [
          goal,
          { type: 'checkpoint', x: 0, y: 1 },
          { type: 'hazard.pulse', x: 20, y: 2 },
          { type: 'checkpoint', x: 20, y: 2 },
          { type: 'checkpoint', x: 25, y: 1 },
        ],
      }),
    );
    const text = errors.join('\n');
    expect(text).toContain('(checkpoint) is inside a solid tile');
    expect(text).toContain('(checkpoint) is inside a hazard.pulse zone');
    expect(warnings.join('\n')).toContain('no floor under it');
  });

  it('rejects bad glitch and pulse fields', () => {
    const { errors } = validateLevel(
      level({
        objects: [
          goal,
          { type: 'enemy.glitch', x: 5, y: 1, axis: 'z', range: -1 },
          { type: 'hazard.pulse', x: 9, y: 1, period: 50 },
          { type: 'hazard.pulse', x: 11, y: 1, period: 1000, on: 2000 },
        ],
      }),
    );
    const text = errors.join('\n');
    expect(text).toContain('`axis` must be "x" or "y"');
    expect(text).toContain('`range` must be a positive number');
    expect(text).toContain('`period` must be a number >= 200');
    expect(text).toContain('`on` must be between 0 and `period`');
  });

  it('rejects a hazard phase binding other than 0 or 1', () => {
    const { errors } = validateLevel(
      level({
        objects: [
          goal,
          { type: 'enemy.glitch', x: 5, y: 1, phase: 2 },
          { type: 'hazard.pulse', x: 9, y: 1, phase: '1' },
        ],
      }),
    );
    expect(errors.filter((e) => e.includes('`phase` must be 0 or 1 when set'))).toHaveLength(2);
  });
});
