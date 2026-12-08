import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { CIPHER_TEX } from '@/core/cipherTextures';
import { assistBeamTiming } from '@/logic/assist';
import { rectsOverlap, type Rect } from '@/logic/phase';
import {
  initialBound,
  isLive,
  PHASE_TINT,
  stepBound,
  type BoundState,
} from '@/logic/phaseBound';
import { isOn, isTelegraphing, type PulseParams } from '@/logic/pulse';
import type { GameScene } from '@/scenes/GameScene';
import { assist } from '@/systems/Assist';
import { sfx } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import type { DeathCause, Phase } from '@/types';

export interface PulseOptions extends PulseParams {
  /** Size in tiles. */
  w: number;
  h: number;
  /** Optional phase binding: only fires while the world is in this phase. */
  phase?: Phase | null;
}

/**
 * `hazard.pulse`: a frost-beam zone. Deadly only while ON; flickers for
 * 400 ms before turning ON. The body lives in the shared `hazards` group, and
 * is enabled only while ON, so GameScene's existing hazard overlap kills with
 * cause `pulse` (read from `deathCause`).
 *
 * Optional `phase: 0|1` binds the beam to one phase (tinted cyan/orange); in
 * the other phase it is a harmless ghost. See `src/logic/phaseBound.ts`.
 *
 * (x, y) passed in is the CENTER of the top-left tile (registry convention).
 */
export class PulseHazard extends Phaser.GameObjects.Rectangle {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly deathCause: DeathCause = 'pulse';
  private readonly timing: PulseParams;
  private tiles: Phaser.GameObjects.Image[] = [];
  private wasOn = false;
  private readonly bound: Phase | null;
  private boundState: BoundState;
  private readonly zone: Rect;

  constructor(scene: GameScene, x: number, y: number, options: PulseOptions) {
    const size = GAME.TILE_SIZE;
    const w = Math.max(1, Math.floor(options.w));
    const h = Math.max(1, Math.floor(options.h));
    const left = x - size / 2;
    const top = y - size / 2;

    super(scene, left + (w * size) / 2, top + (h * size) / 2, w * size, h * size, 0x000000, 0);
    this.timing = { period: options.period, on: options.on, offset: options.offset };
    this.bound = options.phase ?? null;
    this.boundState = initialBound(this.bound, gameState.phase);
    this.zone = { x: left + 3, y: top + 3, width: w * size - 6, height: h * size - 6 };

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
            .setDepth(DEPTH.hazards)
            .setTint(this.bound === null ? 0xffffff : PHASE_TINT[this.bound]),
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
    const { period, on, offset } = assistBeamTiming(this.timing, assist.enabled);
    const firing = isOn(time, period, on, offset);
    const warning = !firing && isTelegraphing(time, period, on, offset);
    if (this.bound !== null) {
      // Grace only matters while the beam fires: flipping into a firing beam
      // you stand in never kills; it arms once you step out (or it turns off).
      this.boundState = stepBound(
        this.bound,
        gameState.phase,
        firing && this.touchingPlayer(),
        this.boundState,
      );
    }
    const live = isLive(this.boundState);
    const active = firing && live;
    this.body.enable = active;

    let alpha = active ? 1 : warning ? (Math.floor(time / 60) % 2 === 0 ? 0.75 : 0.2) : 0.12;
    if (!this.boundState.inPhase) alpha = firing ? 0.16 : 0.06; // phase ghost
    else if (firing && !live) alpha = 0.45; // grace
    for (const tile of this.tiles) tile.setAlpha(alpha);

    if (active && !this.wasOn && this.onScreen()) sfx.play('pulse');
    this.wasOn = active;
  }

  private touchingPlayer(): boolean {
    const body = (this.scene as GameScene).player?.body;
    if (!body) return false;
    return rectsOverlap({ x: body.x, y: body.y, width: body.width, height: body.height }, this.zone);
  }

  private onScreen(): boolean {
    const view = this.scene.cameras.main.worldView;
    return Phaser.Geom.Rectangle.Overlaps(view, this.getBounds());
  }
}
