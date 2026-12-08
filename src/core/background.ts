import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { THEMES } from '@/config/theme';
import { seededRandom } from '@/utils/math';
import type { Theme } from '@/types';

interface Snowflake {
  dot: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  phase: number;
}

const MAX_SNOWFLAKES = 54;

function detectThemeName(theme: Theme, explicitName?: string): string {
  if (explicitName) return explicitName;
  for (const [name, entry] of Object.entries(THEMES)) {
    if (entry === theme) return name;
  }
  return 'meadow';
}

/**
 * Lightweight camera-pinned snowfall with zero per-frame allocation.
 * Cleans up its update listener on scene shutdown/destroy.
 */
export function addSnowfall(
  scene: Phaser.Scene,
  count = 48,
  depth = DEPTH.clouds + 1,
): void {
  const capped = Math.min(Math.max(1, count), MAX_SNOWFLAKES);
  const rand = seededRandom(42);
  const flakes: Snowflake[] = [];

  for (let i = 0; i < capped; i++) {
    const size = rand() > 0.72 ? 3 : 2;
    const alpha = 0.35 + rand() * 0.5;
    const dot = scene.add
      .rectangle(rand() * GAME.WIDTH, rand() * GAME.HEIGHT, size, size, 0xffffff, alpha)
      .setScrollFactor(0)
      .setDepth(depth);

    flakes.push({
      dot,
      vx: -10 - rand() * 18,
      vy: 26 + rand() * 38,
      phase: rand() * Math.PI * 2,
    });
  }

  let elapsed = 0;
  const onUpdate = (_time: number, delta: number) => {
    const dt = Math.min(delta, 50) / 1000;
    elapsed += dt;
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      let x = f.dot.x + (f.vx + Math.sin(elapsed * 1.4 + f.phase) * 10) * dt;
      let y = f.dot.y + f.vy * dt;
      if (y > GAME.HEIGHT + 4) {
        y = -4;
        x = ((x % GAME.WIDTH) + GAME.WIDTH) % GAME.WIDTH;
      }
      if (x < -4) x += GAME.WIDTH + 8;
      else if (x > GAME.WIDTH + 4) x -= GAME.WIDTH + 8;
      f.dot.setPosition(x, y);
    }
  };

  scene.events.on('update', onUpdate);
  const cleanup = () => {
    scene.events.off('update', onUpdate);
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
  scene.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
}

/**
 * Cheap parallax backdrop: three layers of shapes at different scroll factors,
 * plus stars for `night` and gentle snowfall for `frost`/`night`.
 */
export function createBackground(
  scene: Phaser.Scene,
  theme: Theme,
  widthPx: number,
  themeName?: string,
): void {
  const resolved = detectThemeName(theme, themeName);
  scene.cameras.main.setBackgroundColor(theme.sky);

  if (resolved === 'night') {
    const stars = scene.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(DEPTH.hills - 2);
    const rand = seededRandom(101);
    for (let i = 0; i < 42; i++) {
      const sx = rand() * GAME.WIDTH;
      const sy = rand() * (GAME.HEIGHT * 0.62);
      const r = rand() > 0.8 ? 2 : 1;
      stars.fillStyle(i % 5 === 0 ? 0x9be7ff : 0xffffff, 0.35 + rand() * 0.55);
      stars.fillRect(sx, sy, r, r);
    }
  }

  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(resolved === 'night' ? 0x9be7ff : 0xffffff, resolved === 'night' ? 0.14 : 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(resolved === 'night' ? 0xe0f2fe : 0xffffff, resolved === 'night' ? 0.45 : 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add.graphics().setScrollFactor(0.45).setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, resolved === 'night' ? 0.32 : 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }

  if (resolved === 'frost' || resolved === 'night') {
    addSnowfall(scene, resolved === 'frost' ? 50 : 36, DEPTH.clouds + 1);
  }
}
