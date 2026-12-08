import { registerEntity } from '@/core/Registry';
import { Checkpoint } from '@/entities/Checkpoint';
import { Coin } from '@/entities/Coin';
import { FirewallGate } from '@/entities/FirewallGate';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { Oracle } from '@/entities/Oracle';
import { PhaseBlock } from '@/entities/PhaseBlock';
import { PulseHazard } from '@/entities/PulseHazard';
import { Shard } from '@/entities/Shard';
import { toPhase } from '@/logic/phase';
import { gateNeed, shardId } from '@/logic/shards';
import { GAME } from '@/config/game';
import { gameState } from '@/systems/GameState';
import { Glitch } from '@/entities/enemies/Glitch';
import { Walker } from '@/entities/enemies/Walker';
import { glitchParams } from '@/logic/glitch';
import { parseBoundPhase } from '@/logic/phaseBound';
import { pulseParams } from '@/logic/pulse';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------- Signal Lost (CONTRACT §4) */

registerEntity('block.phase', (scene, spec) => {
  return new PhaseBlock(scene, spec.x, spec.y, {
    phase: toPhase(spec.phase),
    w: Number(spec.w ?? 1) || 1,
    h: Number(spec.h ?? 1) || 1,
  });
});

registerEntity('checkpoint', (scene, spec) => {
  const cp = gameState.checkpoint;
  const reached = cp?.levelId === scene.levelDef.id && cp.x === spec.x && cp.y === spec.y;
  return new Checkpoint(scene, spec.x, spec.y, reached);
});

registerEntity('shard', (scene, spec) => {
  // Factories get pixel centres; the id uses the original tile position.
  const id = shardId(Math.floor(spec.x / GAME.TILE_SIZE), Math.floor(spec.y / GAME.TILE_SIZE));
  return new Shard(scene, spec.x, spec.y, id, gameState.shardsCollected.has(id));
});

registerEntity('gate.firewall', (scene, spec) => {
  return new FirewallGate(scene, spec.x, spec.y, {
    w: Number(spec.w ?? 1) || 1,
    h: Number(spec.h ?? 3) || 3,
    need: gateNeed(spec.need),
  });
});

registerEntity('enemy.glitch', (scene, spec) => {
  return new Glitch(scene, spec.x, spec.y, {
    ...glitchParams(spec),
    phase: parseBoundPhase(spec.phase),
  });
});

registerEntity('hazard.pulse', (scene, spec) => {
  return new PulseHazard(scene, spec.x, spec.y, {
    ...pulseParams(spec),
    phase: parseBoundPhase(spec.phase),
    w: Number(spec.w ?? 1) || 1,
    h: Number(spec.h ?? 1) || 1,
  });
});

registerEntity('npc.oracle', (scene, spec) => {
  // Only the level's first Oracle gives adaptive (tiered / AI) hints; later
  // ones, such as an ending message, keep their authored lines.
  const first = scene.levelDef.objects?.find((o) => o.type === 'npc.oracle');
  const isFirst =
    !!first &&
    first.x === Math.floor(spec.x / GAME.TILE_SIZE) &&
    first.y === Math.floor(spec.y / GAME.TILE_SIZE);
  return new Oracle(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Oracle'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
    adaptive: spec.adaptive !== false && isFirst,
  });
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

// TODO(workshop): register your NPC here (challenge 1).
// TODO(workshop): register your enemy here (challenge 2).
// TODO(workshop): register your collectible here (challenge 6).
//
// One line each. The walkthroughs are in docs/CHALLENGES.md.
//
// Pattern:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.
