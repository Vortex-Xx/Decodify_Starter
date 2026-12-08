import Phaser from 'phaser';
import { aiEnabled } from '@/ai/client';
import { generateChallengeRoom, type GeneratedRoom } from '@/ai/rooms';
import { GAME } from '@/config/game';
import { sfx } from '@/systems/AudioManager';

/**
 * Challenge Room request box (opened with `G` on Level Select).
 *
 * The player types what they want ("hard frost room, lots of phase"). With AI
 * on, the model designs the room parameters from it; offline, the keyword
 * decoder does (`src/logic/roomRequest.ts`). Either way `buildRoom` makes the
 * geometry, so every room is valid and solvable.
 *
 * Typing is captured at the window in the CAPTURE phase and stopped there, so
 * no game hotkey (M mute, E world tab, U unlock...) fires while the box is
 * open. The listener is removed on close and on scene shutdown.
 */

export interface RoomPromptHandlers {
  /** The room is registered and ready to play. */
  onReady: (room: GeneratedRoom) => void;
  /** Closed without a room (Esc / Cancel). */
  onClose: () => void;
}

const MAX_CHARS = 60;
const EXAMPLES = ['easy dusk warm-up', 'hard frost, lots of phase', 'glitch swarm at night', 'long brutal cave'];
const DEPTH = 5000;

export function openRoomPrompt(scene: Phaser.Scene, handlers: RoomPromptHandlers): () => void {
  const W = GAME.WIDTH;
  const H = GAME.HEIGHT;
  const cx = W / 2;
  let text = '';
  let state: 'typing' | 'decoding' | 'closed' = 'typing';

  const objects: Phaser.GameObjects.GameObject[] = [];
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    (o as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(DEPTH);
    objects.push(o);
    return o;
  };
  const label = (x: number, y: number, s: string, size: number, color: string, bold = false) =>
    add(
      scene.add
        .text(x, y, s, {
          fontFamily: GAME.MONO,
          fontSize: `${size}px`,
          fontStyle: bold ? 'bold' : 'normal',
          color,
        })
        .setOrigin(0.5),
    );

  // Dim + swallow clicks on the cards underneath.
  add(scene.add.rectangle(cx, H / 2, W, H, 0x02060d, 0.78).setInteractive());
  add(scene.add.rectangle(cx, H / 2, 720, 320, 0x0d1a2e, 0.98).setStrokeStyle(2, 0x7ef2ff, 0.85));

  label(cx, 136, 'CHALLENGE ROOM  //  REQUEST', 18, '#7ef2ff', true);
  label(
    cx,
    164,
    aiEnabled()
      ? 'AI online: describe the room, the model designs it.'
      : 'Offline: the keyword decoder shapes the room.',
    12,
    '#9fb3c8',
  );

  add(scene.add.rectangle(cx, 214, 640, 44, 0x060d18, 1).setStrokeStyle(2, 0x3fe0ff, 0.7));
  const field = add(
    scene.add
      .text(cx - 306, 214, '', { fontFamily: GAME.MONO, fontSize: '16px', color: '#e6f4ff' })
      .setOrigin(0, 0.5),
  );

  label(cx, 256, 'try:', 11, '#6f86a0');
  // Example chips: click to fill the box (also the touch-friendly path).
  const chipY = 284;
  const chips = EXAMPLES.map((ex) =>
    add(
      scene.add
        .text(0, chipY, ex, {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: '#ffd166',
          backgroundColor: '#1d2c45',
          padding: { x: 8, y: 5 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true }),
    ),
  );
  const gap = 10;
  const total = chips.reduce((sum, c) => sum + c.width, 0) + gap * (chips.length - 1);
  let x = cx - total / 2;
  for (const chip of chips) {
    chip.setX(x + chip.width / 2);
    x += chip.width + gap;
    chip.on('pointerdown', () => {
      if (state !== 'typing') return;
      text = chip.text;
      sfx.play('select');
      render();
    });
  }

  const button = (bx: number, s: string, color: string, onClick: () => void) =>
    add(
      scene.add
        .text(bx, 340, s, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          fontStyle: 'bold',
          color,
          backgroundColor: '#16243d',
          padding: { x: 14, y: 8 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', onClick),
    );
  button(cx - 110, 'ENTER  generate', '#7ef2d0', () => submit());
  button(cx + 110, 'ESC  cancel', '#ff9fb0', () => close(true));

  const status = label(cx, 390, 'Leave it empty for a surprise room.', 12, '#9fb3c8');

  const caret = scene.time.addEvent({ delay: 450, loop: true, callback: () => render() });

  function render(): void {
    if (state === 'closed') return;
    const blink = state === 'typing' && Math.floor(scene.time.now / 450) % 2 === 0 ? '_' : ' ';
    if (text.length === 0 && state === 'typing') {
      field.setText(`${blink} e.g. hard frost room with lots of phase`).setColor('#4d6480');
    } else {
      field.setText(`${text}${blink}`).setColor('#e6f4ff');
    }
  }

  function submit(): void {
    if (state !== 'typing') return;
    state = 'decoding';
    sfx.play('select');
    render();
    status.setText(aiEnabled() ? 'decoding with AI...' : 'decoding...').setColor('#ffd166');
    void generateChallengeRoom({ prompt: text }).then((room) => {
      if (state !== 'decoding' || !scene.sys.isActive()) return;
      const how = room.source === 'ai' ? 'AI designed' : room.tags.length ? 'decoded' : 'surprise';
      const detail = room.tags.length ? `: ${room.tags.join(', ')}` : '';
      status.setText(`${room.name.toUpperCase()}  (${how}${detail})`).setColor('#7ef2d0');
      scene.time.delayedCall(700, () => {
        if (state !== 'decoding' || !scene.sys.isActive()) return;
        close(false);
        handlers.onReady(room);
      });
    });
  }

  function onKey(event: KeyboardEvent): void {
    if (state === 'closed') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === 'Escape') return close(true);
    if (state !== 'typing') return;
    if (event.key === 'Enter') return submit();
    if (event.key === 'Backspace') text = text.slice(0, -1);
    else if (event.key.length === 1 && /[\x20-\x7e]/.test(event.key) && !event.ctrlKey && !event.metaKey) {
      if (text.length < MAX_CHARS) text += event.key;
    }
    render();
  }

  function swallowUp(event: KeyboardEvent): void {
    if (state === 'closed') return;
    event.stopImmediatePropagation();
  }

  function close(cancelled: boolean): void {
    if (state === 'closed') return;
    state = 'closed';
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', swallowUp, true);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, shutdown);
    caret.remove(false);
    for (const o of objects) o.destroy();
    if (cancelled) {
      sfx.play('select');
      handlers.onClose();
    }
  }

  function shutdown(): void {
    // Scene is going away: drop listeners without calling handlers.
    if (state === 'closed') return;
    state = 'closed';
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', swallowUp, true);
  }

  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', swallowUp, true);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, shutdown);
  render();

  return () => close(true);
}
