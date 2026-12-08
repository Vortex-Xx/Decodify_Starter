import type { SpawnSpec } from '@/types';

/**
 * Pure shard / firewall rules (docs/CONTRACT.md section 4). No Phaser.
 */

/** Score for one data shard. */
export const SHARD_POINTS = 50;
/** Default `need` of a `gate.firewall`. */
export const DEFAULT_GATE_NEED = 3;

/** Stable id of a shard: its tile position, so it survives respawns. */
export function shardId(tileX: number, tileY: number): string {
  return `${tileX},${tileY}`;
}

/** Number of `shard` objects in a level. */
export function countShards(objects: readonly SpawnSpec[] | undefined): number {
  return (objects ?? []).filter((o) => o.type === 'shard').length;
}

/** Read a gate's `need`, falling back to the default for missing/bad values. */
export function gateNeed(value: unknown): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_GATE_NEED;
}

/** A firewall dissolves once enough shards are collected. */
export function gateOpen(collected: number, need: number): boolean {
  return collected >= need;
}
