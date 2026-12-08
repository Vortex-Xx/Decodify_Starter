import { GAME } from '@/config/game';
import { CIPHER_TEX } from '@/core/cipherTextures';
import { Enemy } from '@/entities/Enemy';
import { assistGlitchSpeed } from '@/logic/assist';
import { GLITCH_POINTS, glitchMoving, type GlitchParams } from '@/logic/glitch';
import { rectsOverlap } from '@/logic/phase';
import {
  initialBound,
  isLive,
  PHASE_TINT,
  stepBound,
  type BoundState,
} from '@/logic/phaseBound';
import type { GameScene } from '@/scenes/GameScene';
import { assist } from '@/systems/Assist';
import { gameState } from '@/systems/GameState';
import type { Phase } from '@/types';

/**
 * `enemy.glitch`: a flying stutter-mover. Ignores gravity, patrols `range`
 * tiles centred on its spawn along `axis`, freezes and flickers between
 * bursts. Stompable for 150 points.
 *
 * Optional `phase: 0|1` binds it to one phase (tinted cyan/orange): in the
 * other phase it is a harmless ghost. See `src/logic/phaseBound.ts`.
 */
export class Glitch extends Enemy {
  private readonly axis: 'x' | 'y';
  private readonly min: number;
  private readonly max: number;
  private dir = 1;
  /** Per-instance offset so a row of glitches does not move in lockstep. */
  private readonly offset: number;
  private readonly bound: Phase | null;
  private boundState: BoundState;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    params: GlitchParams & { phase?: Phase | null },
  ) {
    super(scene, x, y, CIPHER_TEX.glitch, 0);
    // Join the group BEFORE configuring the body: the group resets defaults
    // (allowGravity: true) when a body is added.
    scene.groups.enemies.add(this);
    this.body.setAllowGravity(false);
    this.body.setSize(24, 22);
    this.body.setOffset(4, 5);

    this.points = GLITCH_POINTS;
    this.speed = params.speed;
    this.axis = params.axis;
    const half = (params.range * GAME.TILE_SIZE) / 2;
    const home = this.axis === 'x' ? x : y;
    this.min = home - half;
    this.max = home + half;
    this.offset = Math.floor((x * 7 + y * 13) % 600);

    this.bound = params.phase ?? null;
    this.boundState = initialBound(this.bound, gameState.phase);
    this.harmless = !isLive(this.boundState);
    if (this.bound !== null) this.setTint(PHASE_TINT[this.bound]);
  }

  private touchingPlayer(): boolean {
    const body = (this.scene as GameScene).player?.body;
    if (!body) return false;
    return rectsOverlap(
      { x: body.x, y: body.y, width: body.width, height: body.height },
      { x: this.body.x, y: this.body.y, width: this.body.width, height: this.body.height },
    );
  }

  protected tick(time: number, _delta: number): void {
    const pos = this.axis === 'x' ? this.x : this.y;
    const blockedLow = this.axis === 'x' ? this.body.blocked.left : this.body.blocked.up;
    const blockedHigh = this.axis === 'x' ? this.body.blocked.right : this.body.blocked.down;
    if (pos <= this.min || blockedLow) this.dir = 1;
    if (pos >= this.max || blockedHigh) this.dir = -1;

    const moving = glitchMoving(time, this.offset);
    const speed = assistGlitchSpeed(this.speed, assist.enabled);
    const v = moving ? this.dir * speed : 0;
    if (this.axis === 'x') this.body.setVelocity(v, 0);
    else this.body.setVelocity(0, v);

    if (this.bound !== null) {
      this.boundState = stepBound(
        this.bound,
        gameState.phase,
        this.touchingPlayer(),
        this.boundState,
      );
      this.harmless = !isLive(this.boundState);
    }

    if (this.harmless) {
      // Phase ghost (or materialising on the player): faint, steady.
      this.setAlpha(this.boundState.grace ? 0.5 : 0.2);
    } else {
      // Flicker while frozen: the "glitch" read.
      this.setAlpha(moving ? 1 : Math.floor(time / 50) % 2 === 0 ? 0.35 : 0.9);
    }
    if (this.axis === 'x') this.setFlipX(this.dir > 0);
  }
}
