import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { CIPHER_TEX } from '@/core/cipherTextures';
import type { PhaseRect } from '@/logic/phase';
import type { GameScene } from '@/scenes/GameScene';
import type { Phase } from '@/types';

export interface PhaseBlockOptions {
  phase: Phase;
  /** Width in tiles. */
  w: number;
  /** Height in tiles. */
  h: number;
}

const GHOST_TINT: Record<Phase, number> = { 0: 0x3fe0ff, 1: 0xff9f3f };

/**
 * `block.phase`: a w×h rectangle of tiles that is solid only while the world
 * phase equals `phase`. One static body covers the whole rectangle; each tile
 * gets its own image so it reads like terrain.
 *
 * (x, y) passed in is the CENTER of the top-left tile (registry convention).
 */
export class PhaseBlock extends Phaser.GameObjects.Rectangle {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly phase: Phase;
  private tiles: Phaser.GameObjects.Image[] = [];

  constructor(scene: GameScene, x: number, y: number, options: PhaseBlockOptions) {
    const size = GAME.TILE_SIZE;
    const w = Math.max(1, Math.floor(options.w));
    const h = Math.max(1, Math.floor(options.h));
    const left = x - size / 2;
    const top = y - size / 2;

    super(scene, left + (w * size) / 2, top + (h * size) / 2, w * size, h * size, 0x000000, 0);
    this.phase = options.phase;

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.phaseBlocks.add(this);

    for (let ty = 0; ty < h; ty++) {
      for (let tx = 0; tx < w; tx++) {
        const image = scene.add
          .image(left + tx * size + size / 2, top + ty * size + size / 2, CIPHER_TEX.blockGhost)
          .setDepth(DEPTH.tiles + 2);
        this.tiles.push(image);
      }
    }

    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      for (const tile of this.tiles) tile.destroy();
      this.tiles = [];
    });
  }

  /** Footprint for the pure flip rules. */
  get rect(): PhaseRect {
    return {
      x: this.x - this.width / 2,
      y: this.y - this.height / 2,
      width: this.width,
      height: this.height,
      phase: this.phase,
    };
  }

  /** Show solid glyph tiles when active, faint outlines when not (rule 3.3). */
  /** `animate`: pop tiles in / flash them out (visual only; the body toggles instantly). */
  setWorldPhase(worldPhase: Phase, animate = false): void {
    const active = worldPhase === this.phase;
    this.body.enable = active;
    const texture = active
      ? this.phase === 0
        ? CIPHER_TEX.block0
        : CIPHER_TEX.block1
      : CIPHER_TEX.blockGhost;

    for (const tile of this.tiles) {
      tile.setTexture(texture);
      if (active) tile.clearTint().setAlpha(1);
      else tile.setTint(GHOST_TINT[this.phase]).setAlpha(0.85);
      if (!animate) continue;
      this.scene.tweens.killTweensOf(tile);
      if (active) {
        // Materialise: pop from slightly small to full size.
        tile.setScale(0.7);
        this.scene.tweens.add({ targets: tile, scale: 1, duration: 170, ease: 'Back.easeOut' });
      } else {
        // Dematerialise: bright flash fading to the ghost look.
        tile.setScale(1).setAlpha(1);
        this.scene.tweens.add({ targets: tile, alpha: 0.85, duration: 200, ease: 'Quad.easeOut' });
      }
    }
  }
}
