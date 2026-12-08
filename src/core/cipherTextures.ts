import type Phaser from 'phaser';

/**
 * Textures for the "Signal Lost" entities (docs/CONTRACT.md section 7).
 *
 * SCAFFOLD PLACEHOLDERS drawn with the canvas API, mirroring
 * src/core/textures.ts. Teammate A restyles the drawings; keep the keys.
 */
export const CIPHER_TEX = {
  block0: 'cipher-block0',
  block1: 'cipher-block1',
  blockGhost: 'cipher-block-ghost',
  shard: 'cipher-shard',
  gate: 'cipher-gate',
  checkpointOff: 'cipher-checkpoint-off',
  checkpointOn: 'cipher-checkpoint-on',
  glitch: 'cipher-glitch',
  pulse: 'cipher-pulse',
} as const;

export const PHASE_COLORS = { 0: '#3fe0ff', 1: '#ff9f3f' } as const;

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

function drawPhaseBlock(ctx: Ctx, color: string, glyph: string): void {
  ctx.fillStyle = '#14202e';
  ctx.fillRect(0, 0, 32, 32);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 30, 30);
  ctx.fillStyle = color;
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, 16, 17);
}

function drawGhost(ctx: Ctx): void {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(1, 1, 30, 30);
}

function drawShard(ctx: Ctx): void {
  ctx.fillStyle = '#7cf7d4';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(10, 1);
  ctx.lineTo(18, 10);
  ctx.lineTo(10, 23);
  ctx.lineTo(2, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawGate(ctx: Ctx): void {
  ctx.fillStyle = '#b3243b';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = '#ff5a6e';
  for (let y = 2; y < 32; y += 8) ctx.fillRect(2, y, 28, 3);
  ctx.strokeStyle = '#ffd0d6';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 30, 30);
}

function drawCheckpoint(ctx: Ctx, flag: string): void {
  ctx.fillStyle = '#d8dee9';
  ctx.fillRect(4, 2, 3, 46);
  ctx.fillStyle = '#5b6473';
  ctx.fillRect(1, 44, 10, 4);
  ctx.fillStyle = flag;
  ctx.beginPath();
  ctx.moveTo(7, 4);
  ctx.lineTo(28, 11);
  ctx.lineTo(7, 18);
  ctx.closePath();
  ctx.fill();
}

function drawGlitch(ctx: Ctx): void {
  ctx.fillStyle = '#c04cff';
  ctx.fillRect(4, 6, 24, 20);
  ctx.fillStyle = '#3fe0ff';
  ctx.fillRect(0, 10, 6, 4);
  ctx.fillRect(26, 18, 6, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9, 11, 5, 5);
  ctx.fillRect(18, 11, 5, 5);
  ctx.fillStyle = '#14202e';
  ctx.fillRect(11, 13, 2, 2);
  ctx.fillRect(20, 13, 2, 2);
}

function drawPulse(ctx: Ctx): void {
  ctx.fillStyle = 'rgba(150, 230, 255, 0.55)';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fillRect(14, 0, 4, 32);
}

/** Register every CIPHER_TEX key. Safe to call more than once. */
export function createCipherTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, CIPHER_TEX.block0, 32, 32, (c) => drawPhaseBlock(c, PHASE_COLORS[0], '0'));
  makeCanvas(scene, CIPHER_TEX.block1, 32, 32, (c) => drawPhaseBlock(c, PHASE_COLORS[1], '1'));
  makeCanvas(scene, CIPHER_TEX.blockGhost, 32, 32, drawGhost);
  makeCanvas(scene, CIPHER_TEX.shard, 20, 24, drawShard);
  makeCanvas(scene, CIPHER_TEX.gate, 32, 32, drawGate);
  makeCanvas(scene, CIPHER_TEX.checkpointOff, 32, 48, (c) => drawCheckpoint(c, '#6b7686'));
  makeCanvas(scene, CIPHER_TEX.checkpointOn, 32, 48, (c) => drawCheckpoint(c, '#3fe0ff'));
  makeCanvas(scene, CIPHER_TEX.glitch, 32, 32, drawGlitch);
  makeCanvas(scene, CIPHER_TEX.pulse, 32, 32, drawPulse);
}
