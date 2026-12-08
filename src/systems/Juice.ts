import type Phaser from 'phaser';

/**
 * Game-feel helpers (docs/CONTRACT.md section 7).
 *
 * SCAFFOLD STUB: every call is a no-op. Teammate A fills these in. Keep the
 * exported shape exactly as is; engine code calls them freely.
 */
export const juice: {
  hitstop(scene: Phaser.Scene, ms: number): void;
  dust(scene: Phaser.Scene, x: number, y: number): void;
  popText(scene: Phaser.Scene, x: number, y: number, text: string, color?: string): void;
  ring(scene: Phaser.Scene, x: number, y: number, color: number): void;
} = {
  hitstop(_scene: Phaser.Scene, _ms: number): void {},
  dust(_scene: Phaser.Scene, _x: number, _y: number): void {},
  popText(_scene: Phaser.Scene, _x: number, _y: number, _text: string, _color?: string): void {},
  ring(_scene: Phaser.Scene, _x: number, _y: number, _color: number): void {},
};
