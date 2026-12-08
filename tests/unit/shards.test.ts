import { beforeEach, describe, expect, it } from 'vitest';
import { countShards, gateNeed, gateOpen, shardId } from '@/logic/shards';
import { gameState } from '@/systems/GameState';

describe('shard and gate rules', () => {
  it('builds a stable id from tile coordinates', () => {
    expect(shardId(12, 4)).toBe('12,4');
  });

  it('counts only shard objects', () => {
    expect(
      countShards([
        { type: 'shard', x: 1, y: 1 },
        { type: 'coin', x: 2, y: 1 },
        { type: 'shard', x: 3, y: 1 },
      ]),
    ).toBe(2);
    expect(countShards(undefined)).toBe(0);
  });

  it('opens a gate only once enough shards are collected', () => {
    expect(gateOpen(2, 3)).toBe(false);
    expect(gateOpen(3, 3)).toBe(true);
    expect(gateOpen(4, 3)).toBe(true);
    expect(gateOpen(0, 0)).toBe(true);
  });

  it('defaults a missing or bad need to 3', () => {
    expect(gateNeed(undefined)).toBe(3);
    expect(gateNeed('x')).toBe(3);
    expect(gateNeed(-1)).toBe(3);
    expect(gateNeed(5)).toBe(5);
  });
});

describe('gameState shard collection', () => {
  beforeEach(() => gameState.startRun('2-3'));

  it('collects each shard once and scores it', () => {
    expect(gameState.collectShard('1,1')).toBe(true);
    expect(gameState.collectShard('1,1')).toBe(false);
    expect(gameState.levelStats.shards).toBe(1);
    expect(gameState.score).toBe(50);
  });

  it('keeps shards on respawn and clears them on a fresh start', () => {
    gameState.collectShard('1,1');
    gameState.respawn();
    expect(gameState.shardsCollected.has('1,1')).toBe(true);
    gameState.freshLevel('2-3');
    expect(gameState.shardsCollected.size).toBe(0);
    expect(gameState.levelStats.shards).toBe(0);
  });
});
