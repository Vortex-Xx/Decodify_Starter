import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { CIPHER_TEX } from '@/core/cipherTextures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * `checkpoint`: a relay flag. Touching it once sets the respawn point and
 * refills lives (GameScene.handleCheckpoint). Stands on the floor of its tile,
 * like the goal.
 */
export class Checkpoint extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  /** Where the player respawns: the centre of the checkpoint's tile. */
  readonly spawnX: number;
  readonly spawnY: number;
  activated = false;

  constructor(scene: GameScene, x: number, y: number, activated: boolean) {
    super(scene, x, y + GAME.TILE_SIZE / 2, CIPHER_TEX.checkpointOff);
    this.spawnX = x;
    this.spawnY = y;
    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.items);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.body.setSize(24, 48);
    scene.groups.checkpoints.add(this);
    if (activated) this.activate();
  }

  activate(): void {
    this.activated = true;
    this.setTexture(CIPHER_TEX.checkpointOn);
  }
}
