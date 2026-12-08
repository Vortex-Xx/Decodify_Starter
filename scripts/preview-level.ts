import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * ASCII level preview and platforming sanity checker (plain Node, no Phaser).
 *
 * Usage:
 *   npx tsx scripts/preview-level.ts src/levels/world2/2-1.json
 */

interface RawObject {
  type?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  phase?: number;
  need?: number;
  dx?: number;
  dy?: number;
  axis?: string;
  range?: number;
  [key: string]: unknown;
}

interface RawLevel {
  id?: string;
  world?: number;
  name?: string;
  theme?: string;
  hint?: string;
  playerStart?: { x?: number; y?: number };
  legend?: Record<string, string>;
  map?: string[];
  objects?: RawObject[];
}

function tileKind(level: RawLevel, ch: string): string {
  if (ch === '.' || ch === ' ') return 'empty';
  return level.legend?.[ch] ?? 'unknown';
}

function overlayCharForObject(obj: RawObject): string {
  const type = obj.type ?? '';
  if (type === 'goal') return 'G';
  if (type === 'coin') return 'c';
  if (type === 'checkpoint') return 'k';
  if (type === 'shard') return 's';
  if (type === 'block.phase') return obj.phase === 1 ? '1' : '0';
  if (type === 'gate.firewall') return 'F';
  if (type === 'hazard.pulse') return '~';
  if (type === 'npc.oracle') return 'O';
  if (type.startsWith('npc.')) return 'N';
  if (type.startsWith('enemy.')) return 'E';
  if (type === 'platform.moving') return 'M';
  return '?';
}

function previewLevel(filePath: string): number {
  const abs = resolve(process.cwd(), filePath);
  const raw = JSON.parse(readFileSync(abs, 'utf8')) as RawLevel;
  const rows = raw.map ?? [];
  const height = rows.length;
  const expectedWidth = rows[0]?.length ?? 0;

  const warnings: string[] = [];
  const notes: string[] = [];

  if (height === 0 || expectedWidth === 0) {
    console.error(`[ERROR] ${filePath}: map is empty`);
    return 1;
  }

  if (expectedWidth < 40) {
    warnings.push(`Map width is ${expectedWidth} (contract requires >= 40).`);
  }

  let maxWidth = expectedWidth;
  rows.forEach((row, y) => {
    if (row.length !== expectedWidth) {
      warnings.push(`Row ${y} length is ${row.length}, expected ${expectedWidth}.`);
    }
    if (row.length > maxWidth) maxWidth = row.length;
  });

  // Build mutable overlay grid
  const grid: string[][] = rows.map((row) => {
    const padded = row.padEnd(maxWidth, ' ');
    return padded.split('');
  });

  // Track standable surfaces (base map vs map + phase blocks / moving platforms)
  const isSolid = (x: number, y: number): boolean => {
    if (y < 0 || y >= height || x < 0 || x >= (rows[y]?.length ?? 0)) return false;
    return tileKind(raw, rows[y][x]) === 'solid';
  };

  const isStandableBase = (x: number, y: number): boolean => {
    if (y < 0 || y >= height || x < 0 || x >= (rows[y]?.length ?? 0)) return false;
    const kind = tileKind(raw, rows[y][x]);
    if (kind !== 'solid' && kind !== 'oneway') return false;
    return !isSolid(x, y - 1);
  };

  const isSpring = (x: number, y: number): boolean => {
    if (y < 0 || y >= height || x < 0 || x >= (rows[y]?.length ?? 0)) return false;
    return tileKind(raw, rows[y][x]) === 'spring';
  };

  const phaseStandable = new Set<string>();
  const movingStandable = new Set<string>();
  const objects = raw.objects ?? [];
  const counts = new Map<string, number>();

  let shardCount = 0;
  let goalCount = 0;

  const placeArea = (obj: RawObject, ch: string) => {
    const x0 = Math.floor(obj.x ?? -1);
    const y0 = Math.floor(obj.y ?? -1);
    const w = Math.max(1, Math.floor(typeof obj.w === 'number' ? obj.w : 1));
    const h = Math.max(1, Math.floor(typeof obj.h === 'number' ? obj.h : 1));
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const x = x0 + dx;
        const y = y0 + dy;
        if (x < 0 || x >= maxWidth || y < 0 || y >= height) {
          warnings.push(`Object ${obj.type} at (${x0},${y0}) extends outside map at (${x},${y}).`);
          continue;
        }
        if (isSolid(x, y)) {
          warnings.push(`Object ${obj.type} overlaps solid tile at (${x},${y}).`);
        }
        grid[y][x] = ch;
        if (obj.type === 'block.phase' && dy === 0 && !isSolid(x, y - 1)) {
          phaseStandable.add(`${x},${y}`);
        }
      }
    }
  };

  // Pass 1: area objects first so point markers remain readable on top
  for (const obj of objects) {
    const type = obj.type ?? 'unknown';
    counts.set(type, (counts.get(type) ?? 0) + 1);
    if (type === 'shard') shardCount++;
    if (type === 'goal') goalCount++;

    if (type === 'block.phase' || type === 'gate.firewall' || type === 'hazard.pulse') {
      placeArea(obj, overlayCharForObject(obj));
    } else if (type === 'platform.moving') {
      const x0 = Math.floor(obj.x ?? -1);
      const y0 = Math.floor(obj.y ?? -1);
      if (x0 >= 0 && x0 < maxWidth && y0 >= 0 && y0 < height) {
        grid[y0][x0] = 'M';
        if (typeof obj.dx === 'number' || typeof obj.dy === 'number') {
          const dx = Math.round(obj.dx ?? 0);
          const dy = Math.round(obj.dy ?? 0);
          const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
          for (let s = 0; s <= steps; s++) {
            const mx = Math.round(x0 + (dx * s) / steps);
            const my = Math.round(y0 + (dy * s) / steps);
            movingStandable.add(`${mx},${my}`);
            movingStandable.add(`${mx - 1},${my}`);
            movingStandable.add(`${mx + 1},${my}`);
          }
        } else {
          const range = typeof obj.range === 'number' ? Math.ceil(obj.range) : 3;
          const axis = obj.axis === 'y' ? 'y' : 'x';
          for (let d = -range; d <= range; d++) {
            const mx = axis === 'x' ? x0 + d : x0;
            const my = axis === 'y' ? y0 + d : y0;
            movingStandable.add(`${mx},${my}`);
          }
        }
      }
    }
  }

  // Pass 2: point objects
  for (const obj of objects) {
    const type = obj.type ?? 'unknown';
    if (
      type === 'block.phase' ||
      type === 'gate.firewall' ||
      type === 'hazard.pulse' ||
      type === 'platform.moving'
    ) {
      continue;
    }
    const x = Math.floor(obj.x ?? -1);
    const y = Math.floor(obj.y ?? -1);
    if (x < 0 || x >= maxWidth || y < 0 || y >= height) {
      warnings.push(`Object ${type} at (${x},${y}) is outside the map.`);
      continue;
    }
    if (isSolid(x, y)) {
      warnings.push(`Object ${type} at (${x},${y}) is inside a solid tile.`);
    }
    grid[y][x] = overlayCharForObject(obj);

    if (type === 'goal' && !isSolid(x, y + 1)) {
      warnings.push(`Goal at (${x},${y}) has no solid ground directly beneath it.`);
    }
    if (type === 'checkpoint') {
      if (!isSolid(x, y + 1)) {
        warnings.push(`Checkpoint at (${x},${y}) has no solid ground directly beneath it.`);
      }
      if (grid[y][x] === '1') {
        warnings.push(`Checkpoint at (${x},${y}) overlaps a phase-1 block.`);
      }
    }
  }

  // Pass 3: playerStart
  if (raw.playerStart && typeof raw.playerStart.x === 'number' && typeof raw.playerStart.y === 'number') {
    const px = Math.floor(raw.playerStart.x);
    const py = Math.floor(raw.playerStart.y);
    if (px < 0 || px >= maxWidth || py < 0 || py >= height) {
      warnings.push(`playerStart (${px},${py}) is outside the map.`);
    } else {
      if (isSolid(px, py)) {
        warnings.push(`playerStart (${px},${py}) is inside a solid tile.`);
      }
      grid[py][px] = 'P';
    }
  } else {
    warnings.push('Missing valid playerStart.');
  }

  // Gate / goal contract checks
  if (goalCount !== 1) {
    warnings.push(`Expected exactly 1 goal, found ${goalCount}.`);
  }
  for (const obj of objects) {
    if (obj.type === 'gate.firewall') {
      const need = typeof obj.need === 'number' ? obj.need : 3;
      if (need > shardCount) {
        warnings.push(
          `gate.firewall at (${obj.x},${obj.y}) requires ${need} shards, but level only has ${shardCount}.`,
        );
      }
    }
    if (obj.type === 'block.phase' && obj.phase !== 0 && obj.phase !== 1) {
      warnings.push(`block.phase at (${obj.x},${obj.y}) has invalid phase "${String(obj.phase)}".`);
    }
  }

  // ---- Platforming geometry checks --------------------------------------
  const isStandableAny = (x: number, y: number): boolean =>
    isStandableBase(x, y) || phaseStandable.has(`${x},${y}`) || movingStandable.has(`${x},${y}`);

  // 1. Check horizontal gaps > 4 between standable ground at the same height
  for (let y = 1; y < height; y++) {
    let lastStandX = -1;
    for (let x = 0; x < maxWidth; x++) {
      if (isStandableBase(x, y)) {
        if (lastStandX !== -1) {
          const gap = x - lastStandX - 1;
          if (gap > 4) {
            // Check whether intermediate ledges, phase blocks, or moving platforms break the gap
            let maxSubGap = 0;
            let prevBridgeX = lastStandX;
            let usedDynamic = false;
            for (let gx = lastStandX + 1; gx < x; gx++) {
              let hasSupport = false;
              for (let gy = Math.max(0, y - 3); gy <= Math.min(height - 1, y + 3); gy++) {
                if (isStandableAny(gx, gy) || isSpring(gx, gy)) {
                  hasSupport = true;
                  if (phaseStandable.has(`${gx},${gy}`) || movingStandable.has(`${gx},${gy}`)) {
                    usedDynamic = true;
                  }
                  break;
                }
              }
              if (hasSupport) {
                maxSubGap = Math.max(maxSubGap, gx - prevBridgeX - 1);
                prevBridgeX = gx;
              }
            }
            maxSubGap = Math.max(maxSubGap, x - prevBridgeX - 1);

            if (maxSubGap > 4) {
              // Ignore unrelated elevated shelves far apart when solid ground runs beneath them
              let hasPitBelow = false;
              for (let gx = lastStandX + 1; gx < x; gx++) {
                let floorBelow = false;
                for (let fy = y + 1; fy < height; fy++) {
                  if (isStandableBase(gx, fy)) {
                    floorBelow = true;
                    break;
                  }
                }
                if (!floorBelow) {
                  hasPitBelow = true;
                  break;
                }
              }
              if (hasPitBelow || gap <= 12) {
                warnings.push(
                  `Row ${y}: gap of ${gap} tiles between x=${lastStandX} and x=${x} (largest unbridged span is ${maxSubGap} > 4).`,
                );
              }
            } else if (usedDynamic) {
              notes.push(
                `Row ${y}: ${gap}-tile gap (x=${lastStandX + 1}..${x - 1}) is bridged by phase/moving platforms (max sub-gap ${maxSubGap}).`,
              );
            }
          }
        }
        lastStandX = x;
      }
    }
  }

  // 2. Check platform rises > 3 tiles (comparing adjacent standable ledges)
  interface Ledge {
    y: number;
    x0: number;
    x1: number;
  }
  const ledges: Ledge[] = [];
  for (let y = 1; y < height; y++) {
    let x = 0;
    while (x < maxWidth) {
      if (isStandableAny(x, y)) {
        const x0 = x;
        while (x < maxWidth && isStandableAny(x, y)) x++;
        ledges.push({ y, x0, x1: x - 1 });
      } else {
        x++;
      }
    }
  }

  for (const upper of ledges) {
    // Skip rise warning if another ledge at the same or slightly higher elevation is already within horizontal reach
    let hasLateralAccess = false;
    for (const neighbor of ledges) {
      if (neighbor === upper) continue;
      if (neighbor.y <= upper.y && upper.y - neighbor.y <= 3) {
        const horizGap = Math.max(0, upper.x0 - neighbor.x1 - 1, neighbor.x0 - upper.x1 - 1);
        if (horizGap <= 4) {
          hasLateralAccess = true;
          break;
        }
      }
    }
    if (hasLateralAccess) continue;

    // Find nearest lower ledge within horizontal reach (<= 4 tiles)
    let bestRise = Infinity;
    let hasSpringNear = false;
    for (const lower of ledges) {
      if (lower.y <= upper.y) continue;
      const horizGap = Math.max(0, upper.x0 - lower.x1 - 1, lower.x0 - upper.x1 - 1);
      if (horizGap <= 4) {
        const rise = lower.y - upper.y;
        if (rise < bestRise) bestRise = rise;
        // Check for spring on or above lower ledge near the jump point
        for (let sx = Math.max(0, lower.x0 - 1); sx <= Math.min(maxWidth - 1, lower.x1 + 1); sx++) {
          if (isSpring(sx, lower.y - 1)) hasSpringNear = true;
        }
      }
    }
    if (bestRise !== Infinity && bestRise > 3 && !hasSpringNear) {
      warnings.push(
        `Ledge at y=${upper.y} (x=${upper.x0}..${upper.x1}) rises ${bestRise} tiles above nearest lower ledge (> 3 tiles, no spring nearby).`,
      );
    }
  }

  // ---- Print output -----------------------------------------------------
  console.log(`\n=== ${raw.id ?? '?'} "${raw.name ?? 'Untitled'}" | theme=${raw.theme ?? '?'} | ${expectedWidth}x${height} ===`);
  if (raw.hint) console.log(`Hint: ${raw.hint}`);
  const summary = [...counts.entries()].map(([k, v]) => `${k}:${v}`).join(', ');
  console.log(`Objects (${objects.length}): ${summary || 'none'}\n`);

  // Column rulers
  let tensLine = '     ';
  let onesLine = '     ';
  for (let x = 0; x < maxWidth; x++) {
    if (x % 10 === 0) {
      const label = String(x);
      tensLine += label;
      // Skip characters covered by multi-digit label
      if (label.length > 1) {
        // Handled by trimming below
      }
    } else if (tensLine.length <= 5 + x) {
      tensLine += ' ';
    }
    onesLine += String(x % 10);
  }
  console.log(tensLine.slice(0, 5 + maxWidth));
  console.log(onesLine);
  console.log('    +' + '-'.repeat(maxWidth));

  for (let y = 0; y < height; y++) {
    const rowLabel = String(y).padStart(2, ' ');
    console.log(` ${rowLabel} |${grid[y].join('')}`);
  }
  console.log('    +' + '-'.repeat(maxWidth));
  console.log(
    'Legend: # solid  = oneway  ^ spike  S spring  P start  G goal  c coin  k checkpoint  s shard  0/1 phase  F gate  E enemy  O oracle  ~ pulse  M moving\n',
  );

  if (notes.length > 0) {
    console.log('Notes:');
    notes.forEach((n) => console.log(`  [i] ${n}`));
  }

  if (warnings.length > 0) {
    console.log(`Warnings (${warnings.length}):`);
    warnings.forEach((w) => console.log(`  [!] ${w}`));
    return 1;
  }

  console.log('Warnings (0): clean!');
  return 0;
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('Usage: npx tsx scripts/preview-level.ts <level.json> [...]');
  process.exit(1);
}

let exitCode = 0;
for (const arg of args) {
  const code = previewLevel(arg);
  if (code !== 0) exitCode = code;
}
process.exit(exitCode);
