import { bus } from '@/core/EventBus';
import type { PhaseBlock } from '@/entities/PhaseBlock';
import { canFlip, otherPhase, type Rect } from '@/logic/phase';
import type { GameScene } from '@/scenes/GameScene';
import { sfx } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import { juice } from '@/systems/Juice';
import type { Phase } from '@/types';

const RING_COLOR: Record<Phase, number> = { 0: 0x3fe0ff, 1: 0xff9f3f };

/**
 * Phaser glue for Phase Shift. The rules live in `src/logic/phase.ts`;
 * `gameState.phase` is the single source of truth for the current phase.
 */
export class PhaseSystem {
  constructor(private scene: GameScene) {}

  private blocks(): PhaseBlock[] {
    return this.scene.groups.phaseBlocks.getChildren() as PhaseBlock[];
  }

  /** Sync every block to the current phase (call after the level is built). */
  apply(animate = false): void {
    const phase = gameState.phase;
    for (const block of this.blocks()) block.setWorldPhase(phase, animate);
    bus.emit('phase:changed', { phase });
  }

  /**
   * Try to flip the world. Returns true on success. A denied flip changes no
   * state, emits `phase:denied`, buzzes, and shakes the camera a little.
   */
  tryFlip(player: Rect, at: { x: number; y: number }): boolean {
    const target = otherPhase(gameState.phase);
    const rects = this.blocks().map((block) => block.rect);

    if (!canFlip(player, rects, target)) {
      bus.emit('phase:denied', {});
      sfx.play('phaseDenied');
      this.scene.cameras.main.shake(90, 0.004);
      return false;
    }

    gameState.phase = target;
    gameState.levelStats.phaseUses += 1;
    this.apply(true);
    this.scene.fx.scanSweep(target);
    sfx.play('phase');
    juice.ring(this.scene, at.x, at.y, RING_COLOR[target]);
    // A faint wash in the new phase's colour: the whole world "changes key".
    this.scene.screenTint(RING_COLOR[target], 0.12, 220);
    return true;
  }
}
