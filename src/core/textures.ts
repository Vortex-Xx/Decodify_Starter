import Phaser from 'phaser';
import { seededRandom } from '@/utils/math';

/**
 * All art in the starter is **generated at runtime** with the canvas API.
 *
 * That is a deliberate choice:
 *  - no external asset downloads, no licensing questions
 *  - every pixel is replaceable — see docs/ASSETS.md
 *  - participants can read exactly how a sprite is made
 *
 * To use your own art, drop a PNG in `public/assets/` and either load it in
 * PreloadScene or replace a generator here.
 */

export const TEX = {
  hero: 'hero',
  walker: 'walker',
  npc: 'npc',
  coin: 'coin',
  goal: 'goal',
  spring: 'spring',
  spike: 'spike',
  platform: 'platform',
  particle: 'particle',
  tileGrass: 'tile-grass',
  tileDirt: 'tile-dirt',
  tileOneway: 'tile-oneway',
  tileFrostTop: 'tile-frost-top',
  tileFrostDirt: 'tile-frost-dirt',
  tileFrostOneway: 'tile-frost-oneway',
  tileNightTop: 'tile-night-top',
  tileNightDirt: 'tile-night-dirt',
  tileCaveTop: 'tile-cave-top',
  tileCaveDirt: 'tile-cave-dirt',
} as const;

/** The hero sheet is 8 frames of 32×32, laid out left to right. */
export const HERO_FRAME_SIZE = 32;
export const HERO_FRAME_COUNT = 8;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

/* ------------------------------------------------------------------ tiles */

function drawDirt(ctx: Ctx): void {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 0, 32, 32);

  // subtle banding so large ground masses do not look flat
  ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
  ctx.fillRect(0, 22, 32, 10);

  const rand = seededRandom(7);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 10 + Math.floor(rand() * 20), 3, 2);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 4 + Math.floor(rand() * 16), 2, 2);
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawGrassTop(ctx: Ctx): void {
  drawDirt(ctx);

  ctx.fillStyle = '#4fae56';
  ctx.fillRect(0, 0, 32, 9);
  ctx.fillStyle = '#6fd272';
  ctx.fillRect(0, 0, 32, 4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(0, 9, 32, 2);

  // little blades poking down into the dirt
  ctx.fillStyle = '#4fae56';
  for (let i = 0; i < 4; i++) {
    const x = 3 + i * 8;
    ctx.fillRect(x, 9, 3, 3);
    ctx.fillRect(x + 1, 12, 1, 2);
  }
}

function drawOneway(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#c98a4b';
  ctx.fillRect(0, 6, 32, 8);
  ctx.fillStyle = '#e8ab63';
  ctx.fillRect(0, 6, 32, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(0, 12, 32, 2);
  // a hint of support so the platform reads as solid
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(6, 14, 3, 4);
  ctx.fillRect(23, 14, 3, 4);
}

function drawFrostDirt(ctx: Ctx): void {
  ctx.fillStyle = '#2d4059';
  ctx.fillRect(0, 0, 32, 32);

  ctx.fillStyle = 'rgba(15, 25, 42, 0.28)';
  ctx.fillRect(0, 22, 32, 10);

  const rand = seededRandom(19);
  ctx.fillStyle = 'rgba(147, 213, 255, 0.16)';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(Math.floor(rand() * 26), 6 + Math.floor(rand() * 22), 4, 2);
  }
  ctx.fillStyle = 'rgba(10, 20, 35, 0.24)';
  for (let i = 0; i < 7; i++) {
    ctx.fillRect(Math.floor(rand() * 27), 8 + Math.floor(rand() * 20), 3, 2);
  }

  ctx.strokeStyle = 'rgba(130, 185, 230, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawFrostTop(ctx: Ctx): void {
  drawFrostDirt(ctx);

  // crisp snow drift cap
  ctx.fillStyle = '#d8efff';
  ctx.fillRect(0, 0, 32, 9);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 32, 5);
  ctx.fillStyle = '#8ccdf2';
  ctx.fillRect(0, 8, 32, 2);

  // icicle / snow overhang teeth
  ctx.fillStyle = '#d8efff';
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 8;
    ctx.fillRect(x, 9, 4, 3);
    ctx.fillStyle = '#9dd8ff';
    ctx.fillRect(x + 1, 12, 2, 2);
    ctx.fillStyle = '#d8efff';
  }
}

function drawFrostOneway(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#4e7ca0';
  ctx.fillRect(0, 6, 32, 8);
  ctx.fillStyle = '#e8f6ff';
  ctx.fillRect(0, 5, 32, 3);
  ctx.fillStyle = '#8ad4ff';
  ctx.fillRect(0, 8, 32, 2);
  ctx.fillStyle = 'rgba(10, 20, 35, 0.32)';
  ctx.fillRect(0, 12, 32, 2);
  ctx.fillRect(5, 14, 3, 4);
  ctx.fillRect(24, 14, 3, 4);
}

function drawNightDirt(ctx: Ctx): void {
  ctx.fillStyle = '#182038';
  ctx.fillRect(0, 0, 32, 32);

  ctx.fillStyle = 'rgba(8, 12, 24, 0.35)';
  ctx.fillRect(0, 22, 32, 10);

  // faint cyan circuit traces inside dark stone
  ctx.fillStyle = 'rgba(72, 219, 251, 0.14)';
  ctx.fillRect(4, 14, 10, 1);
  ctx.fillRect(14, 14, 1, 8);
  ctx.fillRect(14, 22, 12, 1);
  ctx.fillRect(22, 8, 6, 1);

  ctx.strokeStyle = 'rgba(110, 145, 220, 0.2)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawNightTop(ctx: Ctx): void {
  drawNightDirt(ctx);

  // moonlit frost cap with cyan signal trim
  ctx.fillStyle = '#9fc5e8';
  ctx.fillRect(0, 0, 32, 8);
  ctx.fillStyle = '#d9eeff';
  ctx.fillRect(0, 0, 32, 4);
  ctx.fillStyle = '#48dbfb';
  ctx.fillRect(0, 8, 32, 2);

  ctx.fillStyle = '#9fc5e8';
  for (let i = 0; i < 4; i++) {
    const x = 3 + i * 8;
    ctx.fillRect(x, 9, 3, 2);
  }
}

function drawCaveDirt(ctx: Ctx): void {
  ctx.fillStyle = '#2b2d42';
  ctx.fillRect(0, 0, 32, 32);

  ctx.fillStyle = 'rgba(10, 10, 20, 0.28)';
  ctx.fillRect(0, 21, 32, 11);

  const rand = seededRandom(31);
  ctx.fillStyle = 'rgba(162, 142, 224, 0.14)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(Math.floor(rand() * 27), 6 + Math.floor(rand() * 22), 3, 2);
  }
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawCaveTop(ctx: Ctx): void {
  drawCaveDirt(ctx);

  ctx.fillStyle = '#53587a';
  ctx.fillRect(0, 0, 32, 8);
  ctx.fillStyle = '#757ca8';
  ctx.fillRect(0, 0, 32, 3);
  ctx.fillStyle = 'rgba(143, 123, 216, 0.45)';
  ctx.fillRect(4, 7, 6, 2);
  ctx.fillRect(19, 7, 8, 2);
}

function drawSpike(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#3d4450';
  ctx.fillRect(2, 26, 28, 5);
  ctx.fillStyle = '#c9d1d9';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 3.5, 12);
    ctx.lineTo(x + 7, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.fillRect(x + 3, 16, 1, 8);
  }
}

function drawSpring(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // base
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(3, 27, 26, 5);
  // coil
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(9, 26);
  ctx.lineTo(23, 23);
  ctx.lineTo(9, 20);
  ctx.lineTo(23, 17);
  ctx.stroke();
  // top plate
  ctx.fillStyle = '#ef476f';
  rounded(ctx, 4, 11, 24, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#ff7a99';
  ctx.fillRect(6, 11, 20, 3);
}

function drawPlatform(ctx: Ctx): void {
  ctx.clearRect(0, 0, 96, 24);
  ctx.fillStyle = '#b07a3c';
  rounded(ctx, 0, 2, 96, 18, 5);
  ctx.fill();
  ctx.fillStyle = '#d79a55';
  ctx.fillRect(2, 3, 92, 5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(2, 17, 92, 3);
  ctx.fillStyle = '#5d3d1c';
  [10, 48, 86].forEach((x) => {
    circle(ctx, x, 11, 2);
    ctx.fill();
  });
}

/* ------------------------------------------------------------------- items */

function drawCoin(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  circle(ctx, 12, 12, 10);
  ctx.fillStyle = '#c98a12';
  ctx.fill();
  circle(ctx, 12, 12, 8);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  circle(ctx, 12, 12, 5);
  ctx.fillStyle = '#f2b632';
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(9, 8, 3, Math.PI * 0.9, Math.PI * 1.7);
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#b8790a';
  ctx.fillRect(11, 7, 2, 10);
}

function drawGoal(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 96);
  // relay tower base
  ctx.fillStyle = '#334155';
  ctx.fillRect(6, 86, 20, 10);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(8, 86, 16, 3);
  // mast
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(13, 10, 6, 78);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(13, 10, 2, 78);
  // cross-bars
  ctx.fillStyle = '#475569';
  ctx.fillRect(9, 44, 14, 3);
  ctx.fillRect(10, 66, 12, 3);
  // signal beacon orb
  circle(ctx, 16, 8, 6);
  ctx.fillStyle = 'rgba(72, 219, 251, 0.35)';
  ctx.fill();
  circle(ctx, 16, 8, 3.8);
  ctx.fillStyle = '#64f4ff';
  ctx.fill();
  circle(ctx, 15, 7, 1.4);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // red relay pennant
  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.moveTo(19, 14);
  ctx.lineTo(31, 21);
  ctx.lineTo(19, 29);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff7582';
  ctx.beginPath();
  ctx.moveTo(19, 14);
  ctx.lineTo(26, 18);
  ctx.lineTo(19, 21);
  ctx.closePath();
  ctx.fill();
}

function drawNpc(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // antenna
  ctx.strokeStyle = '#9fb4cc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 7);
  ctx.lineTo(16, 3);
  ctx.stroke();
  circle(ctx, 16, 3, 2);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // body
  ctx.fillStyle = '#5aa9f2';
  rounded(ctx, 7, 7, 18, 20, 7);
  ctx.fill();
  ctx.fillStyle = '#8ac6ff';
  rounded(ctx, 9, 8, 14, 8, 5);
  ctx.fill();
  // visor
  ctx.fillStyle = '#122030';
  rounded(ctx, 9, 14, 14, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#7ef2d0';
  circle(ctx, 13, 17, 1.6);
  ctx.fill();
  circle(ctx, 19, 17, 1.6);
  ctx.fill();
  // feet
  ctx.fillStyle = '#2f5f8f';
  rounded(ctx, 8, 26, 6, 4, 2);
  ctx.fill();
  rounded(ctx, 18, 26, 6, 4, 2);
  ctx.fill();
}

function drawWalker(ctx: Ctx): void {
  // two 32×32 frames side by side
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, squash: number, footShift: number) => {
    const h = 18 + squash;
    const top = 30 - h;
    ctx.fillStyle = '#8f5cf7';
    rounded(ctx, ox + 6, top, 20, h, 8);
    ctx.fill();
    ctx.fillStyle = '#b58bff';
    rounded(ctx, ox + 8, top + 2, 16, 7, 5);
    ctx.fill();

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 12, top + 8, 3);
    ctx.fill();
    circle(ctx, ox + 20, top + 8, 3);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    circle(ctx, ox + 12.8, top + 8.4, 1.4);
    ctx.fill();
    circle(ctx, ox + 20.8, top + 8.4, 1.4);
    ctx.fill();

    // feet
    ctx.fillStyle = '#4a2f99';
    rounded(ctx, ox + 7 + footShift, 27, 7, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 18 - footShift, 27, 7, 4, 2);
    ctx.fill();
  };
  frame(0, 0, 1);
  frame(32, 2, -1);
}

function drawHero(ctx: Ctx): void {
  // Cipher: winter data-courier in dark slate parka, glowing cyan visor, antenna, and flowing red scarf
  const ink = '#101826';
  const parka = '#334b6b';
  const parkaLight = '#4c6d96';
  const parkaDark = '#1e2d42';
  const scarf = '#e63946';
  const scarfLight = '#ff6b78';
  const scarfDark = '#a61c28';
  const shoe = '#1a202c';

  const drawFrame = (index: number) => {
    const ox = index * HERO_FRAME_SIZE;
    ctx.save();
    ctx.clearRect(ox, 0, 32, 32);

    const isRun = index >= 1 && index <= 4;
    const phase = isRun ? index - 1 : 0;
    const bob = isRun && phase % 2 === 1 ? 1 : 0;
    const hurt = index === 7;

    let footA = 26;
    let footB = 26;
    let offA = -6;
    let offB = 2;

    if (isRun) {
      const swing = [0, 2, 0, -2][phase] ?? 0;
      const lift = [0, 1, 0, 1][phase] ?? 0;
      offA = -6 + swing;
      offB = 2 - swing;
      footA = 26 - lift;
      footB = 26 - (1 - lift);
    } else if (index === 5) {
      // jump: feet tucked
      footA = 24;
      footB = 24;
      offA = -5;
      offB = 1;
    } else if (index === 6) {
      // fall: feet spread
      offA = -8;
      offB = 4;
    } else if (hurt) {
      footA = 25;
      footB = 25;
      offA = -8;
      offB = 4;
    }

    // trailing red scarf tail (behind body, animated by movement)
    const tailLift = index === 6 ? -3 : index === 5 ? 2 : isRun ? (phase % 2 === 0 ? -1 : 1) : 0;
    const tailLen = isRun ? 7 : index === 5 || index === 6 ? 8 : 5;
    ctx.fillStyle = scarfDark;
    ctx.fillRect(ox + 9 - tailLen, 18 + bob + tailLift, tailLen, 3);
    ctx.fillStyle = scarf;
    ctx.fillRect(ox + 9 - tailLen, 17 + bob + tailLift, tailLen, 2);

    // courier signal antenna on hood
    const antTilt = isRun ? -1 : index === 6 ? -2 : 0;
    ctx.strokeStyle = '#9fb8d4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ox + 15, 7 + bob);
    ctx.lineTo(ox + 15 + antTilt, 3 + bob);
    ctx.stroke();
    circle(ctx, ox + 15 + antTilt, 2.6 + bob, 1.8);
    ctx.fillStyle = hurt ? '#ff6b6b' : '#64f4ff';
    ctx.fill();

    // boots
    ctx.fillStyle = shoe;
    rounded(ctx, ox + 16 + offA, footA, 6, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 16 + offB, footB, 6, 4, 2);
    ctx.fill();

    // parka body (same 16x20 silhouette as starter)
    ctx.fillStyle = parka;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.fill();
    ctx.fillStyle = parkaLight;
    rounded(ctx, ox + 10, 8 + bob, 12, 7, 5);
    ctx.fill();
    ctx.fillStyle = parkaDark;
    rounded(ctx, ox + 8, 21 + bob, 16, 6, 5);
    ctx.fill();

    // dark visor band
    ctx.fillStyle = '#0f172a';
    rounded(ctx, ox + 10, 10 + bob, 13, 6, 3);
    ctx.fill();

    // glowing visor eyes
    if (hurt) {
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 1.4;
      [14, 20].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(ox + x - 1.5, 11.4 + bob);
        ctx.lineTo(ox + x + 1.5, 14.4 + bob);
        ctx.moveTo(ox + x + 1.5, 11.4 + bob);
        ctx.lineTo(ox + x - 1.5, 14.4 + bob);
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = '#64f4ff';
      circle(ctx, ox + 14.5, 13 + bob, 1.6);
      ctx.fill();
      circle(ctx, ox + 20, 13 + bob, 1.6);
      ctx.fill();
      ctx.fillStyle = '#e0fcff';
      ctx.fillRect(ox + 14, 12 + bob, 1, 1);
      ctx.fillRect(ox + 19.5, 12 + bob, 1, 1);
    }

    // iconic red scarf wrap
    ctx.fillStyle = scarf;
    rounded(ctx, ox + 7, 16 + bob, 18, 4.5, 2);
    ctx.fill();
    ctx.fillStyle = scarfLight;
    ctx.fillRect(ox + 9, 16.5 + bob, 13, 1.5);
    ctx.fillStyle = scarfDark;
    ctx.fillRect(ox + 8, 19.5 + bob, 16, 1);
    // front scarf knot/drop
    ctx.fillStyle = scarf;
    ctx.fillRect(ox + 20, 19 + bob, 4, 4);
    ctx.fillStyle = scarfLight;
    ctx.fillRect(ox + 20, 19 + bob, 1.5, 3);

    // arms
    ctx.fillStyle = parkaLight;
    if (index === 5) {
      rounded(ctx, ox + 5, 10 + bob, 4, 8, 2);
      ctx.fill();
    } else {
      rounded(ctx, ox + 5, 16 + bob, 4, 6, 2);
      ctx.fill();
      rounded(ctx, ox + 23, 16 + bob, 4, 6, 2);
      ctx.fill();
    }

    // crisp outline
    ctx.strokeStyle = 'rgba(16, 24, 38, 0.72)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.stroke();
    ctx.strokeStyle = ink;

    ctx.restore();
  };

  for (let i = 0; i < HERO_FRAME_COUNT; i++) drawFrame(i);
}

/* ------------------------------------------------------------------- entry */

export function createGameTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, TEX.tileDirt, 32, 32, drawDirt);
  makeCanvas(scene, TEX.tileGrass, 32, 32, drawGrassTop);
  makeCanvas(scene, TEX.tileOneway, 32, 32, drawOneway);
  makeCanvas(scene, TEX.tileFrostDirt, 32, 32, drawFrostDirt);
  makeCanvas(scene, TEX.tileFrostTop, 32, 32, drawFrostTop);
  makeCanvas(scene, TEX.tileFrostOneway, 32, 32, drawFrostOneway);
  makeCanvas(scene, TEX.tileNightDirt, 32, 32, drawNightDirt);
  makeCanvas(scene, TEX.tileNightTop, 32, 32, drawNightTop);
  makeCanvas(scene, TEX.tileCaveDirt, 32, 32, drawCaveDirt);
  makeCanvas(scene, TEX.tileCaveTop, 32, 32, drawCaveTop);
  makeCanvas(scene, TEX.spike, 32, 32, drawSpike);
  makeCanvas(scene, TEX.spring, 32, 32, drawSpring);
  makeCanvas(scene, TEX.platform, 96, 24, drawPlatform);
  makeCanvas(scene, TEX.coin, 24, 24, drawCoin);
  makeCanvas(scene, TEX.goal, 32, 96, drawGoal);
  makeCanvas(scene, TEX.npc, 32, 32, drawNpc);
  makeCanvas(scene, TEX.walker, 64, 32, drawWalker);
  makeCanvas(scene, TEX.particle, 8, 8, (ctx) => {
    circle(ctx, 4, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });

  // Hero and walker are strips, so we slice them into frames manually.
  makeCanvas(scene, TEX.hero, HERO_FRAME_SIZE * HERO_FRAME_COUNT, HERO_FRAME_SIZE, (ctx) => {
    drawHero(ctx);
  });
  addStripFrames(scene, TEX.hero, HERO_FRAME_COUNT, HERO_FRAME_SIZE);

  addStripFrames(scene, TEX.walker, 2, 32);
}

function addStripFrames(scene: Phaser.Scene, key: string, count: number, size: number): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) {
    texture.add(i, 0, i * size, 0, size, size);
  }
}
