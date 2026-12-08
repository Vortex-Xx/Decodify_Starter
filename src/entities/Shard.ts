import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { CIPHER_TEX } from '@/core/cipherTextures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * `shard`: a data shard. Not a coin: it is worth more, feeds firewall gates,
 * and stays collected across respawns (tracked by id in `gameState`).
 */
export class Shard extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  readonly id: string;
  collected = false;

  constructor(scene: GameScene, x: number, y: number, id: string, alreadyCollected: boolean) {
    super(scene, x, y, CIPHER_TEX.shard);
    this.id = id;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.items);

    scene.groups.shards.add(this);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(18, 22);

    if (alreadyCollected) {
      this.collected = true;
      this.body.enable = false;
      this.setVisible(false);
      return;
    }

    scene.tweens.add({
      targets: this,
      y: y - 5,
      angle: { from: -6, to: 6 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  collect(): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: this.y - 24,
      alpha: 0,
      scale: 2,
      duration: 260,
      onComplete: () => this.setVisible(false),
    });
    return true;
  }
}
