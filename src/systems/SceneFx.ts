import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { DeathCause, Phase, ThemeName } from '@/types';

/**
 * Visual-only effects for GameScene: level intro card, ambient particles,
 * phase scan sweep, the player's speed trail, and the death / level-clear
 * banners.
 *
 * Nothing here touches physics bodies, game state or input. Every object and
 * tween belongs to the scene, so a restart cleans everything up.
 */

const DEATH_LINE: Record<DeathCause, string> = {
  pit: 'FELL OUT OF RANGE',
  spikes: 'SPIKED',
  enemy: 'TAKEN OUT BY AN ENEMY',
  pulse: 'FRIED BY A PULSE BEAM',
};

const CONFETTI = [0x7ef2d0, 0xffd166, 0xff8ba5, 0x3fe0ff, 0xffffff];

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

  /** Screen-space text helper for banners. */
  private bannerText(x: number, y: number, text: string, size: number, color: string, stroke: string) {
    return this.scene.add
      .text(x, y, text, {
        fontFamily: GAME.FONT,
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        stroke,
        strokeThickness: Math.max(3, Math.round(size / 7)),
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 2);
  }

  /**
   * "SIGNAL LOST" glitch banner. `final` = no lives left ("SIGNAL TERMINATED").
   * Lives as long as the scene (restart cleans it up).
   */
  deathBanner(cause: DeathCause, final: boolean): void {
    const s = this.scene;
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT * 0.4;

    const veil = s.add
      .rectangle(cx, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0x2a0010, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 4)
      .setAlpha(0);
    s.tweens.add({ targets: veil, alpha: final ? 0.6 : 0.38, duration: 220 });

    const band = s.add
      .rectangle(cx, cy + 8, GAME.WIDTH, 96, 0x050a14, 0.8)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 3)
      .setScale(1, 0);
    s.tweens.add({ targets: band, scaleY: 1, duration: 140, ease: 'Quad.easeOut' });

    const word = final ? 'SIGNAL TERMINATED' : 'SIGNAL LOST';
    const size = final ? 44 : 50;
    // RGB-split copies behind the main title.
    const red = this.bannerText(cx, cy, word, size, '#ff3355', '#ff3355').setAlpha(0.7);
    const cyan = this.bannerText(cx, cy, word, size, '#33e0ff', '#33e0ff').setAlpha(0.7);
    red.setBlendMode(Phaser.BlendModes.ADD);
    cyan.setBlendMode(Phaser.BlendModes.ADD);
    const title = this.bannerText(cx, cy, word, size, '#ffffff', '#5a0018');
    const sub = this.bannerText(
      cx,
      cy + 40,
      final ? `${DEATH_LINE[cause]}  ·  NO LIVES LEFT` : DEATH_LINE[cause],
      16,
      '#ffb3c0',
      '#050a14',
    ).setAlpha(0);

    for (const t of [title, red, cyan]) t.setScale(1.7).setAlpha(0);
    s.tweens.add({ targets: title, scale: 1, alpha: 1, duration: 200, ease: 'Back.easeOut' });
    s.tweens.add({ targets: [red, cyan], scale: 1, alpha: 0.7, duration: 200, ease: 'Back.easeOut' });
    s.tweens.add({ targets: sub, alpha: 1, y: cy + 36, duration: 260, delay: 160 });

    // Glitch: jitter the split copies and flash thin horizontal slices.
    const slices: Phaser.GameObjects.Rectangle[] = [];
    let tick = 0;
    s.time.addEvent({
      delay: 45,
      loop: true,
      callback: () => {
        tick++;
        const strong = tick % 7 === 0;
        const dx = strong ? 9 : 2 + (tick % 3);
        red.setPosition(cx - dx, cy + (strong ? 2 : 0));
        cyan.setPosition(cx + dx, cy - (strong ? 2 : 0));
        title.setX(strong ? cx + Phaser.Math.Between(-5, 5) : cx);
        for (const r of slices) r.destroy();
        slices.length = 0;
        const n = strong ? 4 : 1;
        for (let i = 0; i < n; i++) {
          slices.push(
            s.add
              .rectangle(
                Phaser.Math.Between(0, GAME.WIDTH),
                Phaser.Math.Between(0, GAME.HEIGHT),
                Phaser.Math.Between(80, 420),
                Phaser.Math.Between(2, 6),
                Phaser.Math.RND.pick([0xff3355, 0x33e0ff, 0xffffff]),
                0.35,
              )
              .setScrollFactor(0)
              .setDepth(DEPTH.hud - 3)
              .setBlendMode(Phaser.BlendModes.ADD),
          );
        }
      },
    });
  }

  /** "LEVEL CLEAR" banner: letters pop in, shine sweep, confetti. */
  clearBanner(subtitle: string, accent: number): void {
    const s = this.scene;
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT * 0.38;

    const band = s.add
      .rectangle(cx, cy + 10, GAME.WIDTH, 110, 0x050a14, 0.72)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 4)
      .setScale(0, 1);
    s.tweens.add({ targets: band, scaleX: 1, duration: 220, ease: 'Cubic.easeOut' });
    for (const y of [cy - 45, cy + 65]) {
      const edge = s.add
        .rectangle(y < cy ? 0 : GAME.WIDTH, y, GAME.WIDTH, 3, accent, 0.95)
        .setOrigin(y < cy ? 0 : 1, 0.5)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud - 3)
        .setScale(0, 1);
      s.tweens.add({ targets: edge, scaleX: 1, duration: 380, ease: 'Cubic.easeOut' });
    }

    // Letters drop in one by one.
    const word = 'LEVEL CLEAR';
    const size = 52;
    const spacing = 38;
    const startX = cx - ((word.length - 1) * spacing) / 2;
    [...word].forEach((ch, i) => {
      if (ch === ' ') return;
      const letter = this.bannerText(startX + i * spacing, cy - 60, ch, size, '#ffffff', '#0b3a33')
        .setScale(0.2)
        .setAlpha(0);
      s.tweens.add({
        targets: letter,
        y: cy,
        scale: 1,
        alpha: 1,
        delay: 60 + i * 35,
        duration: 300,
        ease: 'Back.easeOut',
        onComplete: () =>
          s.tweens.add({ targets: letter, y: cy - 6, duration: 160, yoyo: true, delay: i * 25 }),
      });
    });

    const sub = this.bannerText(cx, cy + 44, subtitle, 16, '#bff7ea', '#050a14').setAlpha(0);
    s.tweens.add({ targets: sub, alpha: 1, duration: 250, delay: 420 });

    // Shine sweep across the letters.
    const shine = s.add
      .rectangle(cx - 300, cy, 26, 80, 0xffffff, 0.35)
      .setAngle(18)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1)
      .setBlendMode(Phaser.BlendModes.ADD);
    s.tweens.add({
      targets: shine,
      x: cx + 300,
      duration: 420,
      delay: 480,
      ease: 'Sine.easeInOut',
      onComplete: () => shine.destroy(),
    });

    // Confetti from the top of the screen.
    const confetti = s.add.particles(0, 0, TEX.particle, {
      x: { min: 40, max: GAME.WIDTH - 40 },
      y: -10,
      speedY: { min: 160, max: 320 },
      speedX: { min: -90, max: 90 },
      gravityY: 260,
      rotate: { min: 0, max: 360 },
      scale: { start: 0.9, end: 0.4 },
      lifespan: 1600,
      tint: CONFETTI,
      quantity: 6,
      frequency: 30,
      emitting: true,
    });
    confetti.setScrollFactor(0).setDepth(DEPTH.hud - 3);
    s.time.delayedCall(420, () => confetti.stop());
  }
}
