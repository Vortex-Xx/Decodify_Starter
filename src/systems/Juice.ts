import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';

/**
 * Game-feel helpers (docs/CONTRACT.md section 7).
 * Every helper belongs to the calling scene so restarts never leak timers/tweens.
 */

const activeHitstops = new WeakSet<Phaser.Scene>();

export const juice: {
  hitstop(scene: Phaser.Scene, ms: number): void;
  dust(scene: Phaser.Scene, x: number, y: number): void;
  popText(scene: Phaser.Scene, x: number, y: number, text: string, color?: string): void;
  ring(scene: Phaser.Scene, x: number, y: number, color: number): void;
} = {
  hitstop(scene: Phaser.Scene, ms: number): void {
    try {
      if (!scene?.sys?.isActive() || !scene.physics?.world) return;
      if (activeHitstops.has(scene)) return;
      const duration = Math.max(16, Math.min(ms, 180));
      activeHitstops.add(scene);
      scene.physics.world.pause();

      const resume = () => {
        activeHitstops.delete(scene);
        try {
          if (scene.physics?.world) scene.physics.world.resume();
        } catch {
          // Scene already torn down
        }
      };

      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, resume);
      scene.time.delayedCall(duration, () => {
        scene.events.off(Phaser.Scenes.Events.SHUTDOWN, resume);
        if (scene.sys?.isActive()) resume();
        else activeHitstops.delete(scene);
      });
    } catch {
      // Safe no-op
    }
  },

  dust(scene: Phaser.Scene, x: number, y: number): void {
    try {
      if (!scene?.sys?.isActive()) return;
      const hasTex = scene.textures.exists(TEX.particle);
      const count = 5;
      for (let i = 0; i < count; i++) {
        const spread = (i - (count - 1) / 2) * 7;
        const puff = hasTex
          ? scene.add.image(x + spread * 0.4, y, TEX.particle).setScale(0.75)
          : scene.add.circle(x + spread * 0.4, y, 3, 0xffffff, 0.85);
        puff.setDepth(DEPTH.effects).setAlpha(0.75);

        scene.tweens.add({
          targets: puff,
          x: x + spread * 1.9,
          y: y - 5 - Math.abs(spread) * 0.35,
          scale: 0.1,
          alpha: 0,
          duration: 210 + (i % 2) * 50,
          ease: 'Quad.easeOut',
          onComplete: () => puff.destroy(),
        });
      }
    } catch {
      // Safe no-op
    }
  },

  popText(scene: Phaser.Scene, x: number, y: number, text: string, color = '#ffffff'): void {
    try {
      if (!scene?.sys?.isActive()) return;
      const label = scene.add
        .text(x, y - 6, text, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          fontStyle: 'bold',
          color,
          stroke: '#0f172a',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.effects + 5);

      scene.tweens.add({
        targets: label,
        y: y - 34,
        alpha: 0,
        duration: 560,
        ease: 'Cubic.easeOut',
        onComplete: () => label.destroy(),
      });
    } catch {
      // Safe no-op
    }
  },

  ring(scene: Phaser.Scene, x: number, y: number, color: number): void {
    try {
      if (!scene?.sys?.isActive()) return;
      const circle = scene.add
        .circle(x, y, 10, color, 0.12)
        .setStrokeStyle(3, color, 0.95)
        .setDepth(DEPTH.effects + 2);

      scene.tweens.add({
        targets: circle,
        scale: 3.6,
        alpha: 0,
        duration: 260,
        ease: 'Cubic.easeOut',
        onComplete: () => circle.destroy(),
      });
    } catch {
      // Safe no-op
    }
  },
};
