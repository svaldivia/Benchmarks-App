import { Timestamp } from 'firebase/firestore';

export const commonExerciseTags = [
  'Main',
  'Cardio',
  'Olympic Lift',
  'Workout',
] as const;

export type ExerciseTag = (typeof commonExerciseTags)[number];

export const commonEntryTags = [
  'pr',
  'strength',
  'technique',
  'explosive',
  'test',
  '1rm',
] as const;

export type EntryTag = (typeof commonEntryTags)[number];

/**
 * How an exercise is measured. Every entry for an exercise is recorded in the
 * exercise's unit. `lbs` keeps the spelling older entries were saved with.
 *
 * Two units are durations, stored as whole seconds, and differ only in which
 * result is better:
 * - `time`: "for time" workouts like Diane, where faster wins.
 * - `hold`: holds like a handstand, where longer wins.
 */
export const units = ['lbs', 'kg', 'time', 'hold', 'rounds', 'reps'] as const;

export type Unit = (typeof units)[number];

/**
 * Sentinel `ownerId` for the built-in movement catalog. Every user can read
 * these; nobody can write them (enforced in firestore.rules, not here).
 */
export const GLOBAL_OWNER = 'global';

export type Exercise = {
  name: string;
  tags: ExerciseTag[];
  link: string;
  description: string;
  /** `GLOBAL_OWNER` for built-ins, otherwise the creating user's uid. */
  ownerId: string;
  /**
   * What entries for this exercise are measured in. Exercises created before
   * units existed have none; read them with `exerciseUnit`, which defaults
   * them to lbs.
   */
  unit?: Unit;
  /**
   * Lowercased word prefixes of `name` and `tags`, queried with
   * `array-contains` by searchExercises. Written by addExercise/updateExercise;
   * older documents get it from scripts/backfill-search-keywords.mjs.
   */
  searchKeywords?: string[];
};

export type ExerciseId = string;

export type Entry = {
  exerciseId: string;
  /** Copied from the exercise when the entry is saved. */
  unit: Unit;
  /** In `unit`; seconds when the unit is `time` or `hold`. */
  value: number;
  /** Only for load units (lbs, kg). Absent on time, rounds and reps entries. */
  repMax?: number;
  createdDate: Timestamp;
  tags: EntryTag[];
  notes: string;
  /** Owning user's uid. Entries are never shared. */
  userId: string;
};

export type EntryId = string;
