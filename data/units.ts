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

/** Time values are seconds; a lower time is the better result. */
export const isTimeUnit = (unit: Unit) => unit === 'time';

/** Short suffix shown after a value: "lb", "kg", "rounds", "reps"; none for time. */
export const unitSuffix = (unit: Unit): string =>
  unit === 'lbs' ? 'lb' : unit === 'time' ? '' : unit;

/**
 * 75 → "1:15", 3725 → "1:02:05". Lets Date do the clock arithmetic: the
 * ISO string of `seconds` after the epoch holds "hh:mm:ss" at 11–19 (UTC, so
 * no time-zone shift), and the leading zeros are trimmed down to "m:ss".
 * Good for anything under 24 hours.
 */
export const formatSeconds = (totalSeconds: number): string =>
  new Date(Math.round(totalSeconds) * 1000)
    .toISOString()
    .slice(11, 19)
    .replace(/^0(?:0:0?)?/, '');

/**
 * Reads "ss", "m:ss" or "h:mm:ss" into seconds, or null if the text is not
 * one of those. JavaScript has no built-in duration parser.
 */
export const parseDuration = (text: string): number | null => {
  if (!/^\d+(:[0-5]\d){0,2}$/.test(text.trim())) return null;
  const seconds = text
    .trim()
    .split(':')
    .reduce((total, part) => total * 60 + Number(part), 0);
  return seconds > 0 ? seconds : null;
};

/** The value as it should read on screen, without the suffix. */
export const formatValue = (value: number, unit: Unit): string =>
  unit === 'time' ? formatSeconds(value) : String(value);
