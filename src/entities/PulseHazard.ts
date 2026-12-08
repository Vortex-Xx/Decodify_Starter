import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { CIPHER_TEX } from '@/core/cipherTextures';
import { isOn, isTelegraphing, type PulseParams } from '@/logic/pulse';
import type { GameScene } from '@/scenes/GameScene';
import { sfx } from '@/systems/AudioManager';
import type { DeathCause } from '@/types';

export interface PulseOptions extends PulseParams {
  /** Size in tiles. */
  w: number;
  h: number;
}

/**
 * `hazard.pulse`: a frost-beam zone. Deadly only while ON; flickers for
 * 400 ms before turning ON. The body lives in the shared `hazards` group, and
 * is enabled only while ON, so GameScene's existing hazard overlap kills with
 * cause `pulse` (read from `deathCause`).
 *
 * (x, y) passed in is the CENTER of the top-left tile (registry convention).
 */
export class PulseHazard extends Phaser.GameObjects.Rectangle {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly deathCause: DeathCause = 'pulse';
  private readonly timing: PulseParams;
  private tiles: Phaser.GameObjects.Image[] = [];
  private wasOn = false;

  constructor(scene: GameScene, x: number, y: number, options: PulseOptions) {
    const size = GAME.TILE_SIZE;
    const w = Math.max(1, Math.floor(options.w));
    const h = Math.max(1, Math.floor(options.h));
    const left = x - size / 2;
    const top = y - size / 2;

    super(scene, left + (w * size) / 2, top + (h * size) / 2, w * size, h * size, 0x000000, 0);
    this.timing = { period: options.period, on: options.on, offset: options.offset };

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.hazards.add(this);
    // Slightly forgiving hitbox: a graze at the edge does not kill.
    this.body.setSize(w * size - 6, h * size - 6);

    for (let ty = 0; ty < h; ty++) {
      for (let tx = 0; tx < w; tx++) {
        this.tiles.push(
          scene.add
            .image(left + tx * size + size / 2, top + ty * size + size / 2, CIPHER_TEX.pulse)
            .setDepth(DEPTH.hazards),
        );
      }
    }

    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      for (const tile of this.tiles) tile.destroy();
      this.tiles = [];
    });

    // Shapes are not on the update list by default; opt in for preUpdate.
    this.addToUpdateList();
    this.sync(scene.time.now);
  }

  preUpdate(time: number, _delta: number): void {
    this.sync(time);
  }

  private sync(time: number): void {
    const { period, on, offset } = this.timing;
    const active = isOn(time, period, on, offset);
    const warning = !active && isTelegraphing(time, period, on, offset);
    this.body.enable = active;

    const alpha = active ? 1 : warning ? (Math.floor(time / 60) % 2 === 0 ? 0.75 : 0.2) : 0.12;
    for (const tile of this.tiles) tile.setAlpha(alpha);

    if (active && !this.wasOn && this.onScreen()) sfx.play('pulse');
    this.wasOn = active;
  }

  private onScreen(): boolean {
    const view = this.scene.cameras.main.worldView;
    return Phaser.Geom.Rectangle.Overlaps(view, this.getBounds());
  }
}
