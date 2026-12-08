import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { CIPHER_TEX } from '@/core/cipherTextures';
import type { GameScene } from '@/scenes/GameScene';

export interface FirewallOptions {
  /** Width in tiles. */
  w: number;
  /** Height in tiles. */
  h: number;
  /** Shards needed to dissolve it. */
  need: number;
}

/**
 * `gate.firewall`: a solid w×h column that dissolves once the player holds
 * `need` shards. GameScene decides when (`checkGates`); this class only knows
 * how to look and how to open.
 *
 * (x, y) passed in is the CENTER of the top-left tile (registry convention).
 */
export class FirewallGate extends Phaser.GameObjects.Rectangle {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly need: number;
  opened = false;
  private parts: Phaser.GameObjects.GameObject[] = [];

  constructor(scene: GameScene, x: number, y: number, options: FirewallOptions) {
    const size = GAME.TILE_SIZE;
    const w = Math.max(1, Math.floor(options.w));
    const h = Math.max(1, Math.floor(options.h));
    const left = x - size / 2;
    const top = y - size / 2;

    super(scene, left + (w * size) / 2, top + (h * size) / 2, w * size, h * size, 0x000000, 0);
    this.need = options.need;

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.gates.add(this);

    for (let ty = 0; ty < h; ty++) {
      for (let tx = 0; tx < w; tx++) {
        this.parts.push(
          scene.add
            .image(left + tx * size + size / 2, top + ty * size + size / 2, CIPHER_TEX.gate)
            .setDepth(DEPTH.tiles + 3),
        );
      }
    }

    this.parts.push(
      scene.add
        .text(this.x, this.y, String(this.need), {
          fontFamily: GAME.MONO,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#3b0a14',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.tiles + 4),
    );

    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      for (const part of this.parts) part.destroy();
      this.parts = [];
    });
  }

  /** Dissolve. `animate` is false when re-opened silently on respawn. */
  open(animate: boolean): void {
    if (this.opened) return;
    this.opened = true;
    this.body.enable = false;

    if (!animate) {
      for (const part of this.parts) (part as Phaser.GameObjects.Image).setVisible(false);
      return;
    }

    this.scene.tweens.add({
      targets: this.parts,
      alpha: 0,
      scaleY: 0.2,
      duration: 380,
      ease: 'Quad.easeIn',
      onComplete: () => {
        for (const part of this.parts) (part as Phaser.GameObjects.Image).setVisible(false);
      },
    });
  }
}
