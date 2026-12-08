import type Phaser from 'phaser';

/**
 * Procedural canvas art for the "Signal Lost" entities (docs/CONTRACT.md section 7).
 * Colour-blind safe: phase 0/1 blocks pair distinct hues with corner motifs and bold 0/1 glyphs.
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
  oracle: 'cipher-oracle',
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

function drawPhaseBlock(ctx: Ctx, phase: 0 | 1): void {
  const isZero = phase === 0;
  const border = isZero ? PHASE_COLORS[0] : PHASE_COLORS[1];
  const bg = isZero ? '#0b2236' : '#301809';
  const bevel = isZero ? '#164566' : '#5e2f0f';
  const hi = isZero ? '#b8f6ff' : '#ffe0ba';

  // Dark outer backing for contrast against snow or sky
  ctx.fillStyle = '#070e18';
  ctx.fillRect(0, 0, 32, 32);

  // Core plate
  ctx.fillStyle = bg;
  ctx.fillRect(2, 2, 28, 28);

  // Inner bevel top/left
  ctx.fillStyle = bevel;
  ctx.fillRect(3, 3, 26, 4);
  ctx.fillRect(3, 3, 4, 26);

  // Subtle scanlines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  for (let y = 6; y < 28; y += 4) {
    ctx.fillRect(4, y, 24, 1);
  }

  // Glowing perimeter frame
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, 28, 28);

  // Distinct corner accents (square brackets for 0, corner pips for 1)
  ctx.fillStyle = hi;
  if (isZero) {
    ctx.fillRect(2, 2, 6, 2);
    ctx.fillRect(2, 2, 2, 6);
    ctx.fillRect(24, 2, 6, 2);
    ctx.fillRect(28, 2, 2, 6);
    ctx.fillRect(2, 28, 6, 2);
    ctx.fillRect(2, 24, 2, 6);
    ctx.fillRect(24, 28, 6, 2);
    ctx.fillRect(28, 24, 2, 6);
  } else {
    ctx.fillRect(4, 4, 3, 3);
    ctx.fillRect(25, 4, 3, 3);
    ctx.fillRect(4, 25, 3, 3);
    ctx.fillRect(25, 25, 3, 3);
  }

  // Crisp centered binary glyph with shadow
  ctx.font = 'bold 19px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#050b14';
  ctx.fillText(String(phase), 17, 18);
  ctx.fillStyle = hi;
  ctx.fillText(String(phase), 16, 17);
}

function drawGhost(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // Subtle translucent blueprint fill + dark outer shadow so it reads on bright snow & dark night
  ctx.fillStyle = 'rgba(15, 28, 48, 0.22)';
  ctx.fillRect(2, 2, 28, 28);

  ctx.strokeStyle = 'rgba(10, 18, 30, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(2.5, 2.5, 27, 27);

  ctx.strokeStyle = 'rgba(220, 245, 255, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(2.5, 2.5, 27, 27);
  ctx.setLineDash([]);

  // Corner ticks
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(2, 2, 4, 2);
  ctx.fillRect(26, 2, 4, 2);
  ctx.fillRect(2, 28, 4, 2);
  ctx.fillRect(26, 28, 4, 2);
}

function drawShard(ctx: Ctx): void {
  ctx.clearRect(0, 0, 20, 24);

  // Dark aura outline so crystal pops on snow
  ctx.fillStyle = '#09202b';
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(19, 10);
  ctx.lineTo(10, 24);
  ctx.lineTo(1, 10);
  ctx.closePath();
  ctx.fill();

  // Main emerald-cyan crystal body
  ctx.fillStyle = '#25d9b8';
  ctx.beginPath();
  ctx.moveTo(10, 2);
  ctx.lineTo(17, 10);
  ctx.lineTo(10, 22);
  ctx.lineTo(3, 10);
  ctx.closePath();
  ctx.fill();

  // Left bright highlight facet
  ctx.fillStyle = '#8efce8';
  ctx.beginPath();
  ctx.moveTo(10, 2);
  ctx.lineTo(10, 12);
  ctx.lineTo(3, 10);
  ctx.closePath();
  ctx.fill();

  // Lower right deep facet
  ctx.fillStyle = '#129e88';
  ctx.beginPath();
  ctx.moveTo(10, 12);
  ctx.lineTo(17, 10);
  ctx.lineTo(10, 22);
  ctx.closePath();
  ctx.fill();

  // Inner white sparkle core
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9, 7, 2, 5);
  ctx.fillRect(7, 9, 6, 1);
}

function drawGate(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);

  // Dark metallic side rails
  ctx.fillStyle = '#2a0f18';
  ctx.fillRect(0, 0, 32, 32);

  // Inner glowing firewall barrier
  ctx.fillStyle = '#b81d38';
  ctx.fillRect(4, 0, 24, 32);

  // Hot laser scan-bars
  for (let y = 2; y < 32; y += 6) {
    ctx.fillStyle = '#ff4d6d';
    ctx.fillRect(5, y, 22, 3);
    ctx.fillStyle = '#ffd6de';
    ctx.fillRect(8, y + 1, 16, 1);
  }

  // Side emitter rails with amber warning pips
  ctx.fillStyle = '#471926';
  ctx.fillRect(0, 0, 4, 32);
  ctx.fillRect(28, 0, 4, 32);
  ctx.fillStyle = '#ff9f3f';
  ctx.fillRect(1, 5, 2, 4);
  ctx.fillRect(29, 5, 2, 4);
  ctx.fillRect(1, 21, 2, 4);
  ctx.fillRect(29, 21, 2, 4);

  // Subtle tile divider line
  ctx.fillStyle = 'rgba(255, 214, 222, 0.35)';
  ctx.fillRect(4, 0, 24, 1);
}

function drawCheckpoint(ctx: Ctx, active: boolean): void {
  ctx.clearRect(0, 0, 32, 48);

  // Base pedestal
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(2, 42, 12, 6);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(3, 42, 10, 2);

  // Mast with highlight
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(6, 5, 4, 38);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(6, 5, 1, 38);

  // Top beacon tip
  ctx.fillStyle = active ? '#64f4ff' : '#475569';
  ctx.fillRect(5, 2, 6, 4);
  if (active) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(7, 3, 2, 2);
  }

  // Pennant flag
  const flagMain = active ? '#2dd4bf' : '#64748b';
  const flagHi = active ? '#99f6e4' : '#94a3b8';
  const flagEdge = active ? '#0f766e' : '#334155';

  ctx.fillStyle = flagEdge;
  ctx.beginPath();
  ctx.moveTo(10, 7);
  ctx.lineTo(31, 14);
  ctx.lineTo(10, 23);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = flagMain;
  ctx.beginPath();
  ctx.moveTo(10, 8);
  ctx.lineTo(29, 14);
  ctx.lineTo(10, 21);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = flagHi;
  ctx.beginPath();
  ctx.moveTo(10, 8);
  ctx.lineTo(22, 12);
  ctx.lineTo(10, 14);
  ctx.closePath();
  ctx.fill();

  // Signal wave arcs when active
  if (active) {
    ctx.strokeStyle = 'rgba(100, 244, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(8, 4, 6, -Math.PI * 0.35, Math.PI * 0.15);
    ctx.stroke();
  }
}

function drawGlitch(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);

  // Chromatic aberration glitch slices (cyan left, magenta right)
  ctx.fillStyle = '#3fe0ff';
  ctx.fillRect(1, 9, 6, 4);
  ctx.fillRect(3, 19, 5, 3);
  ctx.fillStyle = '#ff3fa4';
  ctx.fillRect(25, 11, 6, 4);
  ctx.fillRect(23, 20, 6, 3);

  // Dark outline + jagged cyber-bug hull
  ctx.fillStyle = '#140b24';
  ctx.fillRect(5, 5, 22, 22);
  ctx.fillStyle = '#7e22ce';
  ctx.fillRect(6, 6, 20, 20);
  ctx.fillStyle = '#a855f7';
  ctx.fillRect(7, 7, 18, 7);

  // Corrupt scanline notch across torso
  ctx.fillStyle = '#1e1033';
  ctx.fillRect(6, 17, 10, 2);
  ctx.fillRect(18, 21, 8, 2);

  // Fierce digital visor eyes
  ctx.fillStyle = '#0f0720';
  ctx.fillRect(8, 10, 16, 6);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(10, 11, 4, 4);
  ctx.fillRect(18, 11, 4, 4);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(12, 12, 2, 2);
  ctx.fillRect(20, 12, 2, 2);

  // Little jagged antenna horns
  ctx.fillStyle = '#d8b4fe';
  ctx.fillRect(8, 3, 2, 3);
  ctx.fillRect(22, 3, 2, 3);
}

function drawPulse(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);

  // Outer icy plasma aura
  ctx.fillStyle = 'rgba(56, 189, 248, 0.38)';
  ctx.fillRect(2, 0, 28, 32);

  // Mid frost-laser column
  ctx.fillStyle = 'rgba(103, 232, 249, 0.68)';
  ctx.fillRect(7, 0, 18, 32);

  // Hot white-cyan core filament
  ctx.fillStyle = 'rgba(240, 253, 255, 0.94)';
  ctx.fillRect(13, 0, 6, 32);

  // Crisp frost-pulse horizontal energy rings
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillRect(4, 6, 24, 2);
  ctx.fillRect(4, 22, 24, 2);

  // Outer vertical danger edges
  ctx.fillStyle = 'rgba(224, 242, 254, 0.7)';
  ctx.fillRect(2, 0, 1, 32);
  ctx.fillRect(29, 0, 1, 32);
}

function drawOracle(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);

  // Floating cyan hologram data-ring at base
  ctx.fillStyle = 'rgba(63, 224, 255, 0.35)';
  ctx.fillRect(8, 28, 16, 2);
  ctx.fillStyle = '#64f4ff';
  ctx.fillRect(10, 29, 12, 1);

  // Overhead signal diamond halo
  ctx.fillStyle = '#3fe0ff';
  ctx.fillRect(15, 1, 2, 4);
  ctx.fillRect(14, 2, 4, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(15, 2, 2, 2);

  // Hooded sysadmin hologram cloak (outer glow + deep slate shell)
  ctx.fillStyle = '#071320';
  ctx.fillRect(6, 7, 20, 19);
  ctx.fillRect(8, 5, 16, 2);

  ctx.fillStyle = '#123954';
  ctx.fillRect(7, 8, 18, 17);
  ctx.fillRect(9, 6, 14, 2);

  // Cyan holographic shoulder/hood highlight
  ctx.fillStyle = '#3fe0ff';
  ctx.fillRect(9, 6, 14, 1);
  ctx.fillRect(7, 8, 2, 15);
  ctx.fillRect(23, 8, 2, 15);
  ctx.fillStyle = '#9be8ff';
  ctx.fillRect(10, 7, 12, 1);

  // Dark CRT visor screen inside hood
  ctx.fillStyle = '#060d18';
  ctx.fillRect(10, 10, 12, 8);

  // Glowing mint-cyan terminal eyes
  ctx.fillStyle = '#7ef2d0';
  ctx.fillRect(12, 13, 3, 2);
  ctx.fillRect(17, 13, 3, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(12, 13, 1, 1);
  ctx.fillRect(17, 13, 1, 1);

  // Holographic scanlines across lower cloak
  ctx.fillStyle = 'rgba(126, 242, 208, 0.38)';
  ctx.fillRect(10, 20, 12, 1);
  ctx.fillRect(11, 23, 10, 1);

  // Trailing pixelated ghost hem
  ctx.fillStyle = '#256c91';
  ctx.fillRect(8, 25, 4, 2);
  ctx.fillRect(14, 25, 4, 2);
  ctx.fillRect(20, 25, 4, 2);
}

/** Register every CIPHER_TEX key. Safe to call more than once. */
export function createCipherTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, CIPHER_TEX.block0, 32, 32, (c) => drawPhaseBlock(c, 0));
  makeCanvas(scene, CIPHER_TEX.block1, 32, 32, (c) => drawPhaseBlock(c, 1));
  makeCanvas(scene, CIPHER_TEX.blockGhost, 32, 32, drawGhost);
  makeCanvas(scene, CIPHER_TEX.shard, 20, 24, drawShard);
  makeCanvas(scene, CIPHER_TEX.gate, 32, 32, drawGate);
  makeCanvas(scene, CIPHER_TEX.checkpointOff, 32, 48, (c) => drawCheckpoint(c, false));
  makeCanvas(scene, CIPHER_TEX.checkpointOn, 32, 48, (c) => drawCheckpoint(c, true));
  makeCanvas(scene, CIPHER_TEX.glitch, 32, 32, drawGlitch);
  makeCanvas(scene, CIPHER_TEX.pulse, 32, 32, drawPulse);
  makeCanvas(scene, CIPHER_TEX.oracle, 32, 32, drawOracle);
}
