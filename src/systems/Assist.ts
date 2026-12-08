import { bus } from '@/core/EventBus';
import { parseAssistFlag } from '@/logic/assist';

/** localStorage key for the assist flag (separate from the save file). */
export const ASSIST_KEY = 'decodify.assist.v1';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * Assist mode toggle (rules in `src/logic/assist.ts`). Persisted across
 * sessions; emits `assist:changed`. Safe without a browser (tests).
 */
class AssistMode {
  private on = parseAssistFlag(storage()?.getItem(ASSIST_KEY));

  get enabled(): boolean {
    return this.on;
  }

  set(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    try {
      storage()?.setItem(ASSIST_KEY, on ? '1' : '0');
    } catch {
      // storage full or blocked: keep the in-memory value
    }
    bus.emit('assist:changed', { on });
  }

  toggle(): boolean {
    this.set(!this.on);
    return this.on;
  }
}

export const assist = new AssistMode();
