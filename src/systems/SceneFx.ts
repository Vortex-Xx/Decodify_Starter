import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { Phase, ThemeName } from '@/types';

/**
 * Visual-only effects for GameScene: level intro card, ambient particles,
 * phase scan sweep and the player's speed trail.
 *
 * Nothing here touches physics bodies, game state or input. Every object and
 * tween belongs to the scene, so a restart cleans everything up.
 */

const PHASE_COLOR: Record<Phase, number> = { 0: 0x3fe0ff, 1: 0xff9f3f };

/** Per-theme ambient particles (all drawn with the shared 8x8 particle). */
const AMBIENT: Record<
  ThemeName,
  { tint: number[]; fall: number; drift: number; alpha: number; scale: number; every: number }
> = {
  frost: { tint: [0xffffff, 0xd6f3ff], fall: 38, drift: 22, alpha: 0.75, scale: 0.55, every: 90 },
  night: { tint: [0x3fe0ff, 0x9d7bff], fall: -16, drift: 10, alpha: 0.55, scale: 0.4, every: 160 },
  cave: { tint: [0xc8a878, 0x8f7a5c], fall: 8, drift: 14, alpha: 0.45, scale: 0.4, every: 180 },
  dusk: { tint: [0xffc27a, 0xff8f6b], fall: -10, drift: 18, alpha: 0.5, scale: 0.4, every: 170 },
  meadow: { tint: [0xfff1a8, 0xd9ffb0], fall: -8, drift: 16, alpha: 0.5, scale: 0.4, every: 190 },
};

export class SceneFx {
  private lastTrail = 0;

  constructor(private scene: Phaser.Scene) {}

  /** Slide-in title card ("2-1  COLD BOOT"). Only on a fresh level entry. */
  levelIntro(levelId: string, name: string, accent: number): void {
    const s = this.scene;
    const cy = GAME.HEIGHT * 0.36;
    const bar = s.add
      .rectangle(GAME.WIDTH / 2, cy, GAME.WIDTH, 64, 0x050a14, 0.72)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 3)
      .setScale(1, 0);
    const stripe = s.add
      .rectangle(0, cy + 30, GAME.WIDTH, 3, accent, 0.9)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 2)
      .setScale(0, 1);
    const title = s.add
      .text(-200, cy, `${levelId}   ${name.toUpperCase()}`, {
        fontFamily: GAME.FONT,
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#050a14',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 2);

    s.tweens.add({ targets: bar, scaleY: 1, duration: 160, ease: 'Quad.easeOut' });
    s.tweens.add({ targets: stripe, scaleX: 1, duration: 420, ease: 'Cubic.easeOut' });
    s.tweens.chain({
      targets: title,
      tweens: [
        { x: GAME.WIDTH / 2, duration: 380, ease: 'Back.easeOut' },
        { x: GAME.WIDTH / 2 + 12, duration: 900, ease: 'Linear' },
        { x: GAME.WIDTH + 260, alpha: 0, duration: 300, ease: 'Cubic.easeIn' },
      ],
      onComplete: () => {
        s.tweens.add({
          targets: [bar, stripe],
          alpha: 0,
          duration: 200,
          onComplete: () => {
            bar.destroy();
            stripe.destroy();
          },
        });
        title.destroy();
      },
    });
  }

  /** Gentle theme particles in screen space (snow on frost, motes at night...). */
  ambient(theme: ThemeName): void {
    const a = AMBIENT[theme] ?? AMBIENT.meadow;
    const fromTop = a.fall >= 0;
    const emitter = this.scene.add.particles(0, 0, TEX.particle, {
      x: { min: -20, max: GAME.WIDTH + 20 },
      y: fromTop ? -10 : GAME.HEIGHT + 10,
      lifespan: 9000,
      speedY: { min: a.fall * 0.6, max: a.fall * 1.4 + (fromTop ? 10 : -10) },
      speedX: { min: -a.drift, max: a.drift },
      scale: { min: a.scale * 0.5, max: a.scale },
      alpha: { start: a.alpha, end: 0 },
      tint: a.tint,
      frequency: a.every,
      quantity: 1,
    });
    emitter.setScrollFactor(0).setDepth(DEPTH.effects - 1);
    // Pre-warm so the screen is not empty on entry.
    emitter.fastForward(6000);
  }

  /** A bright line sweeping across the screen in the new phase's colour. */
  scanSweep(phase: Phase): void {
    const s = this.scene;
    const color = PHASE_COLOR[phase];
    const line = s.add
      .rectangle(-10, GAME.HEIGHT / 2, 8, GAME.HEIGHT, color, 0.55)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1)
      .setBlendMode(Phaser.BlendModes.ADD);
    const glow = s.add
      .rectangle(-30, GAME.HEIGHT / 2, 40, GAME.HEIGHT, color, 0.14)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1)
      .setBlendMode(Phaser.BlendModes.ADD);
    s.tweens.add({
      targets: [line, glow],
      x: GAME.WIDTH + 30,
      duration: 260,
      ease: 'Quad.easeIn',
      onComplete: () => {
        line.destroy();
        glow.destroy();
      },
    });
  }

  /**
   * Afterimages behind a fast-moving sprite (spring launches, long falls).
   * Call every frame; it rate-limits itself.
   */
  trail(target: Phaser.Physics.Arcade.Sprite, time: number, phase: Phase): void {
    const body = target.body as Phaser.Physics.Arcade.Body | null;
    if (!body || !target.visible) return;
    const fast = Math.abs(body.velocity.y) > 620 || Math.abs(body.velocity.x) > 330;
    if (!fast || time - this.lastTrail < 45) return;
    this.lastTrail = time;
    const ghost = this.scene.add
      .image(target.x, target.y, target.texture.key, target.frame.name)
      .setFlipX(target.flipX)
      .setOrigin(target.originX, target.originY)
      .setScale(target.scaleX, target.scaleY)
      .setDepth(DEPTH.player - 1)
      .setTint(PHASE_COLOR[phase])
      .setAlpha(0.45)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: 220,
      onComplete: () => ghost.destroy(),
    });
  }
}
