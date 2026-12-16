import {
  infiniteQueryOptions,
  queryOptions,
  type InfiniteData,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";

import {
  countEntriesSince,
  EntriesPage,
  EntriesPageCursor,
  EntryWithId,
  getEntriesForExercise,
  getEntriesPage,
  getEntryById,
  getRecentEntries,
  searchEntries,
} from "./entries";
import {
  ExerciseWithId,
  getExerciseById,
  getExercises,
  searchExercises,
} from "./exercises";
import { toSearchTerm } from "./searchKeywords";
import { Entry, EntryId, Exercise, ExerciseId } from "./types";

/**
 * Firestore reads resolve through a long-lived stream. When that stream stalls
 * (flaky network, a backgrounded browser tab) `getDocs` neither resolves nor
 * rejects, and a promise that never settles parks a Suspense boundary on its
 * fallback with no way out — the infinite spinner. Racing every read against a
 * deadline turns that dead end into an error the boundary can retry.
 */
const READ_TIMEOUT_MS = 15_000;

function withTimeout<T>(label: string, promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} took too long to load. Check your connection.`)),
      READ_TIMEOUT_MS,
    );
  });

  return Promise.race([promise, deadline]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * How long fetched data counts as fresh, and the app's only freshness knob.
 * Tab screens stay mounted, so nothing refetches while you move between them;
 * a stale query is refreshed when the browser tab or app regains focus, when
 * the network reconnects, or when a mutation invalidates it.
 *
 * Keep this at or above one second: React Query clamps suspense queries to a
 * 1s minimum (`ensureSuspenseTimers`), so a smaller value here would silently
 * not be the value the observer uses.
 */
export const QUERY_STALE_TIME = 5 * 60_000;

/**
 * Every key is scoped by uid. Two users on one device must never share a cache
 * entry, and `queryClient.clear()` on sign-out (see app/settings.tsx) is a
 * belt-and-braces second line rather than the only defence.
 */
export const queryKeys = {
  entries: (userId: string) => ["entries", userId] as const,
  exercises: (userId: string) => ["exercises", userId] as const,
  // Nested under the user's entries key so invalidating the list also
  // refreshes any open detail view.
  entryDetail: (userId: string, entryId: EntryId) =>
    ["entries", userId, entryId, "detail"] as const,
  // The Entries tab's paged list, under the user's entries key so logging a
  // new entry refetches the pages loaded so far.
  entryPages: (userId: string) => ["entries", userId, "pages"] as const,
  // Also nested under the list keys, so a new entry or exercise invalidates
  // every cached search result along with the full list.
  entrySearch: (userId: string, searchTerm: string) =>
    ["entries", userId, "search", searchTerm] as const,
  exerciseSearch: (userId: string, searchTerm: string) =>
    ["exercises", userId, "search", searchTerm] as const,
  // Home's reads, under the user's entries key so logging a new entry
  // refreshes them.
  recentEntries: (userId: string, count: number) =>
    ["entries", userId, "recent", count] as const,
  entryCountLastWeek: (userId: string) =>
    ["entries", userId, "count", "last-7-days"] as const,
  // Also under the user's entries key, so logging a new entry refreshes it.
  entriesForExercise: (userId: string, exerciseId: ExerciseId) =>
    ["entries", userId, "exercise", exerciseId] as const,
  // Under the exercises key, so adding an exercise refreshes an open detail.
  exerciseDetail: (userId: string, exerciseId: ExerciseId) =>
    ["exercises", userId, exerciseId, "detail"] as const,
};

export const ENTRIES_PAGE_SIZE = 20;

/**
 * The Entries tab's list, newest first, one page of ENTRIES_PAGE_SIZE at a
 * time: the first page on open, the next when the list scrolls near its end.
 * Each page's cursor is the last document of the page before it.
 */
export const entryPagesQuery = (userId: string) =>
  infiniteQueryOptions({
    queryKey: queryKeys.entryPages(userId),
    queryFn: ({ pageParam }) =>
      withTimeout(
        "Entries",
        getEntriesPage(userId, ENTRIES_PAGE_SIZE, pageParam),
      ),
    initialPageParam: null as EntriesPageCursor | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

export const exercisesQuery = (userId: string) =>
  queryOptions({
    queryKey: queryKeys.exercises(userId),
    queryFn: () => withTimeout("Exercises", getExercises(userId)),
  });

/** The newest `count` entries, without loading the rest of the list. */
export const recentEntriesQuery = (userId: string, count: number) =>
  queryOptions({
    queryKey: queryKeys.recentEntries(userId, count),
    queryFn: () => withTimeout("Entries", getRecentEntries(userId, count)),
  });

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Entries logged in the last 7 days, counted by Firestore. The window ends
 * when the query runs, so each refetch slides it forward.
 */
export const entryCountLastWeekQuery = (userId: string) =>
  queryOptions({
    queryKey: queryKeys.entryCountLastWeek(userId),
    queryFn: () =>
      withTimeout(
        "Weekly count",
        countEntriesSince(userId, new Date(Date.now() - WEEK_MS)),
      ),
  });

/**
 * Entries matching `rawSearchTerm`, queried in Firestore and capped at the
 * search result limit, so it is not paged. Only for a non-blank term: with an
 * empty search box the Entries tab shows entryPagesQuery instead. Terms are
 * normalized before keying, so "Squat" and "squat " are one request.
 */
export const entrySearchQuery = (userId: string, rawSearchTerm: string) => {
  const searchTerm = toSearchTerm(rawSearchTerm) ?? "";
  return queryOptions({
    queryKey: queryKeys.entrySearch(userId, searchTerm),
    queryFn: () => withTimeout("Search", searchEntries(userId, searchTerm)),
  });
};

/**
 * Exercises matching `rawSearchTerm`. A blank search term is the full list and
 * shares its cache entry with exercisesQuery, so clearing the search box shows
 * the list instantly.
 */
export const exerciseSearchQuery = (userId: string, rawSearchTerm: string) => {
  const searchTerm = toSearchTerm(rawSearchTerm);
  return queryOptions<ExerciseWithId[], Error, ExerciseWithId[], QueryKey>(
    searchTerm
      ? {
          queryKey: queryKeys.exerciseSearch(userId, searchTerm),
          queryFn: () =>
            withTimeout("Search", searchExercises(userId, searchTerm)),
        }
      : {
          queryKey: queryKeys.exercises(userId),
          queryFn: () => withTimeout("Exercises", getExercises(userId)),
        },
  );
};

export type EntryDetail = (Entry & { exercise: Exercise }) | null;

async function fetchEntryDetail(
  entryId: EntryId,
  userId: string,
): Promise<EntryDetail> {
  const entry = await getEntryById(entryId, userId);
  if (!entry) return null;
  const exercise = await getExerciseById(entry.exerciseId, userId);
  return exercise ? { ...entry, exercise } : null;
}

/**
 * The entries in a cached query under the user's entries key: a plain list, or
 * the Entries tab's pages flattened. Undefined for anything else under that
 * prefix, such as detail queries and the weekly count.
 */
function asEntryList(data: unknown): EntryWithId[] | undefined {
  if (Array.isArray(data)) return data as EntryWithId[];
  const pages = (data as InfiniteData<EntriesPage> | undefined)?.pages;
  return Array.isArray(pages) ? pages.flatMap((page) => page.entries) : undefined;
}

/**
 * The entry and its exercise as already cached by whichever list the user
 * tapped through: Home, the Entries tab, a search result or an exercise's
 * entries. Undefined when neither is cached, as on a deep link.
 */
function findCachedEntryDetail(
  queryClient: QueryClient,
  userId: string,
  entryId: EntryId,
): { detail: EntryDetail; updatedAt: number } | undefined {
  const entryLists = queryClient.getQueriesData<unknown>({
    queryKey: ["entries", userId],
  });
  for (const [entryKey, data] of entryLists) {
    const entry = asEntryList(data)?.find((e) => e.id === entryId);
    if (!entry) continue;

    const exerciseCaches = queryClient.getQueriesData<unknown>({
      queryKey: ["exercises", userId],
    });
    for (const [exerciseKey, data] of exerciseCaches) {
      const exercise = Array.isArray(data)
        ? (data as ExerciseWithId[]).find((ex) => ex.id === entry.exerciseId)
        : exerciseKey[2] === entry.exerciseId && exerciseKey[3] === "detail"
          ? (data as Exercise | null)
          : undefined;
      if (!exercise) continue;

      // Age the copy by its older source, so a stale list still triggers a
      // background refresh of the detail.
      const updatedAt = Math.min(
        queryClient.getQueryState(entryKey)?.dataUpdatedAt ?? 0,
        queryClient.getQueryState(exerciseKey)?.dataUpdatedAt ?? 0,
      );
      return { detail: { ...entry, exercise }, updatedAt };
    }
  }
  return undefined;
}

/**
 * One entry with its exercise. Every list that links here has already loaded
 * the entry, so the query starts from that cached copy and the screen renders
 * without a request; Firestore is only read when nothing is cached, as on a
 * deep link. Opening an entry never loads the full entries or exercises list.
 */
export const entryDetailQuery = (
  queryClient: QueryClient,
  userId: string,
  entryId: EntryId,
) => {
  let cached: ReturnType<typeof findCachedEntryDetail> | null = null;
  const lookup = () =>
    (cached ??= findCachedEntryDetail(queryClient, userId, entryId));

  return queryOptions({
    queryKey: queryKeys.entryDetail(userId, entryId),
    queryFn: () => withTimeout("Entry", fetchEntryDetail(entryId, userId)),
    initialData: () => lookup()?.detail,
    initialDataUpdatedAt: () => lookup()?.updatedAt,
  });
};

export const exerciseDetailQuery = (userId: string, exerciseId: ExerciseId) =>
  queryOptions({
    queryKey: queryKeys.exerciseDetail(userId, exerciseId),
    queryFn: () =>
      withTimeout("Exercise", getExerciseById(exerciseId, userId)),
  });

export const entriesForExerciseQuery = (
  userId: string,
  exerciseId: ExerciseId,
) =>
  queryOptions({
    queryKey: queryKeys.entriesForExercise(userId, exerciseId),
    queryFn: () =>
      withTimeout("Entries", getEntriesForExercise(exerciseId, userId)),
  });
