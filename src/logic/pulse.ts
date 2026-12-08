/**
 * Pure timing for `hazard.pulse` (docs/CONTRACT.md section 4).
 *
 * The cycle starts ON: for `on` ms out of every `period` ms the beam kills.
 * The last TELEGRAPH_MS of the OFF window flickers as a warning. Everything is
 * a function of time, so the pattern is deterministic and testable.
 */

export const PULSE_TELEGRAPH_MS = 400;

export interface PulseParams {
  period: number;
  on: number;
  offset: number;
}

/** Position inside the cycle, 0 <= local < period. */
function local(t: number, period: number, offset: number): number {
  return (((t - offset) % period) + period) % period;
}

/** Is the beam ON (deadly) at time `t`? */
export function isOn(t: number, period: number, on: number, offset = 0): boolean {
  if (on <= 0) return false;
  if (on >= period) return true;
  return local(t, period, offset) < on;
}

/** Is the beam in its warning flicker (just before turning ON)? */
export function isTelegraphing(t: number, period: number, on: number, offset = 0): boolean {
  if (on <= 0 || on >= period) return false;
  const off = period - on;
  const window = Math.min(PULSE_TELEGRAPH_MS, off);
  return local(t, period, offset) >= period - window;
}

/** Coerce level JSON into safe pulse timing (never throws). */
export function pulseParams(spec: Record<string, unknown>): PulseParams {
  const rawPeriod = Number(spec.period ?? 2400);
  const period = Number.isFinite(rawPeriod) && rawPeriod >= 200 ? rawPeriod : 2400;
  const rawOn = Number(spec.on ?? period / 2);
  const on = Number.isFinite(rawOn) ? Math.min(Math.max(rawOn, 0), period) : period / 2;
  const rawOffset = Number(spec.offset ?? 0);
  const offset = Number.isFinite(rawOffset) ? rawOffset : 0;
  return { period, on, offset };
}
