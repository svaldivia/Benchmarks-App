import { Exercise, Unit } from '@/data/firebase/types';

export const unitLabels: Record<Unit, string> = {
  lbs: 'Weight (lb)',
  kg: 'Weight (kg)',
  time: 'Time',
  rounds: 'Rounds',
  reps: 'Reps',
};

/** Exercises saved before units existed were all logged in pounds. */
export const DEFAULT_UNIT: Unit = 'lbs';

export const exerciseUnit = (exercise: Pick<Exercise, 'unit'> | undefined) =>
  exercise?.unit ?? DEFAULT_UNIT;

/** Rep max only means something for a lift. */
export const isLoadUnit = (unit: Unit) => unit === 'lbs' || unit === 'kg';

/** For time a faster result is better; for everything else, more is better. */
export const lowerIsBetter = (unit: Unit) => unit === 'time';

/** Short suffix shown after a value: "lb", "kg", "rounds", "reps"; none for time. */
export const unitSuffix = (unit: Unit): string =>
  unit === 'lbs' ? 'lb' : unit === 'time' ? '' : unit;

/** 75 → "1:15", 3725 → "1:02:05". */
export const formatSeconds = (totalSeconds: number): string => {
  const s = Math.round(totalSeconds);
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = String(s % 60).padStart(2, '0');
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`;
};

/**
 * Reads "ss", "m:ss" or "h:mm:ss" into seconds. Returns null for anything
 * else, including seconds or minutes of 60 or more after the first part.
 */
export const parseDuration = (text: string): number | null => {
  const parts = text.trim().split(':');
  if (parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n >= 60)) return null;
  const seconds = nums.reduce((total, n) => total * 60 + n, 0);
  return seconds > 0 ? seconds : null;
};

/** The value as it should read on screen, without the suffix. */
export const formatValue = (value: number, unit: Unit): string =>
  unit === 'time' ? formatSeconds(value) : String(value);
