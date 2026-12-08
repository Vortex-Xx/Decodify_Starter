import { beforeEach, describe, expect, it } from 'vitest';
import { gameState } from '@/systems/GameState';

describe('gameState fresh level vs respawn', () => {
  beforeEach(() => gameState.reset());

  it('keeps checkpoint, shards and stats on respawn but resets phase', () => {
    gameState.startRun('2-1');
    gameState.checkpoint = { levelId: '2-1', x: 100, y: 200 };
    gameState.shardsCollected.add('5,6');
    gameState.phase = 1;
    gameState.recordDeath('pit');

    gameState.startLevel('2-1'); // death restart of the same level

    expect(gameState.phase).toBe(0);
    expect(gameState.checkpoint).toEqual({ levelId: '2-1', x: 100, y: 200 });
    expect(gameState.shardsCollected.has('5,6')).toBe(true);
    expect(gameState.levelStats.deaths).toBe(1);
    expect(gameState.lastDeathCause).toBe('pit');
  });

  it('clears everything on a fresh level or a different level', () => {
    gameState.startRun('2-1');
    gameState.checkpoint = { levelId: '2-1', x: 1, y: 2 };
    gameState.shardsCollected.add('1,1');
    gameState.recordDeath('enemy');

    gameState.freshLevel('2-1');
    expect(gameState.checkpoint).toBeUndefined();
    expect(gameState.shardsCollected.size).toBe(0);
    expect(gameState.levelStats.deaths).toBe(0);
    // same-level retry keeps the cause for Oracle hints; another level clears it
    expect(gameState.lastDeathCause).toBe('enemy');
    gameState.freshLevel('2-2');
    expect(gameState.lastDeathCause).toBeNull();
    gameState.freshLevel('2-1');

    gameState.checkpoint = { levelId: '2-1', x: 1, y: 2 };
    gameState.startLevel('2-2');
    expect(gameState.checkpoint).toBeUndefined();
    expect(gameState.currentLevelId).toBe('2-2');
  });

  it('refills lives at a checkpoint without lowering them', () => {
    gameState.startRun('2-1');
    gameState.loseLife();
    gameState.loseLife();
    gameState.refillLives(3);
    expect(gameState.lives).toBe(3);
  });

  it('counts hint deaths across retries until the level is completed', () => {
    gameState.startRun('2-2');
    gameState.recordDeath('pit');
    gameState.recordDeath('pit');
    gameState.startRun('2-2'); // game over -> retry
    gameState.recordDeath('pulse');
    expect(gameState.levelStats.deaths).toBe(1);
    expect(gameState.deathsForHints('2-2')).toBe(3);
    gameState.clearHintDeaths('2-2');
    expect(gameState.deathsForHints('2-2')).toBe(0);
  });
});
