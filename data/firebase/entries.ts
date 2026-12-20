import { db } from "@/data/firebase/firebaseConfig";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  QuerySnapshot,
  startAfter,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { isPermissionDenied } from "./helpers";
import { searchExercises } from "./exercises";
import { toSearchTerm } from "./searchKeywords";
import {
  commonEntryTags,
  Entry,
  EntryId,
  EntryTag,
  ExerciseId,
} from "./types";

const ENTRIES_COLLECTION = "entries";

const MAX_SEARCH_RESULTS = 50;
/** Firestore's cap on the number of values in an `in` filter. */
const MAX_IN_FILTER_VALUES = 30;

export type EntryWithId = { id: EntryId } & Entry;

/** Where the next page starts: the last document of the previous page. */
export type EntriesPageCursor = QueryDocumentSnapshot<DocumentData>;

export type EntriesPage = {
  entries: EntryWithId[];
  /** Pass to the next call; null when this was the last page. */
  nextCursor: EntriesPageCursor | null;
};

/**
 * One page of the user's entries, newest first, starting after `cursor`.
 * Reads one document past the page to learn whether another page exists, so
 * the last page never costs an extra empty request.
 */
export const getEntriesPage = async (
  userId: string,
  pageSize: number,
  cursor: EntriesPageCursor | null,
): Promise<EntriesPage> => {
  try {
    // Composite query (equality + orderBy) — needs the userId/createdDate
    // index declared in firestore.indexes.json.
    const q = query(
      collection(db, ENTRIES_COLLECTION),
      where("userId", "==", userId),
      orderBy("createdDate", "desc"),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(pageSize + 1),
    );
    const querySnapshot = await getDocs(q);
    const docs = querySnapshot.docs.slice(0, pageSize);
    const hasMore = querySnapshot.docs.length > pageSize;

    return {
      entries: docs.map((doc) => ({ id: doc.id, ...(doc.data() as Entry) })),
      nextCursor: hasMore ? docs[docs.length - 1] : null,
    };
  } catch (error) {
    console.error("Error getting entries:", error);
    throw new Error("Failed to fetch entries");
  }
};

/** The user's `count` most recent entries, newest first. */
export const getRecentEntries = async (
  userId: string,
  count: number,
): Promise<EntryWithId[]> => {
  try {
    const q = query(
      collection(db, ENTRIES_COLLECTION),
      where("userId", "==", userId),
      orderBy("createdDate", "desc"),
      limit(count),
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...(doc.data() as Entry),
    }));
  } catch (error) {
    console.error("Error getting recent entries:", error);
    throw new Error("Failed to fetch recent entries");
  }
};

/**
 * How many of the user's entries were created at or after `since`, counted by
 * Firestore without downloading them (billed as one read per 1,000 matches).
 * The orderBy matches getEntriesPage so both use the same composite index.
 */
export const countEntriesSince = async (
  userId: string,
  since: Date,
): Promise<number> => {
  try {
    const q = query(
      collection(db, ENTRIES_COLLECTION),
      where("userId", "==", userId),
      where("createdDate", ">=", Timestamp.fromDate(since)),
      orderBy("createdDate", "desc"),
    );
    const snapshot = await getCountFromServer(q);
    return snapshot.data().count;
  } catch (error) {
    console.error("Error counting entries:", error);
    throw new Error("Failed to count entries");
  }
};

const chunk = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );

const isEntryTag = (searchTerm: string): searchTerm is EntryTag =>
  (commonEntryTags as readonly string[]).includes(searchTerm);

/** Each query is already newest-first; this keeps that order across all of them. */
const mergeNewestFirst = (snapshots: QuerySnapshot<DocumentData>[]) => {
  const entriesById = new Map<EntryId, EntryWithId>();
  for (const snapshot of snapshots) {
    for (const doc of snapshot.docs) {
      entriesById.set(doc.id, { id: doc.id, ...(doc.data() as Entry) });
    }
  }
  return Array.from(entriesById.values()).sort(
    (a, b) => b.createdDate.toMillis() - a.createdDate.toMillis(),
  );
};

/**
 * Firestore cannot join, so this runs in two steps: find the exercises whose
 * keywords match, then fetch this user's entries for those exercise IDs. A
 * search term that is exactly an entry tag ("pr", "1rm") also matches on `tags`.
 */
export const searchEntries = async (
  userId: string,
  rawSearchTerm: string,
): Promise<EntryWithId[]> => {
  const searchTerm = toSearchTerm(rawSearchTerm);
  if (!searchTerm) return [];

  try {
    const exercises = await searchExercises(userId, searchTerm);
    const exerciseIds = exercises.map((exercise) => exercise.id);

    const queries = chunk(exerciseIds, MAX_IN_FILTER_VALUES).map((ids) =>
      query(
        collection(db, ENTRIES_COLLECTION),
        where("userId", "==", userId),
        where("exerciseId", "in", ids),
        orderBy("createdDate", "desc"),
        limit(MAX_SEARCH_RESULTS),
      ),
    );
    if (isEntryTag(searchTerm)) {
      queries.push(
        query(
          collection(db, ENTRIES_COLLECTION),
          where("userId", "==", userId),
          where("tags", "array-contains", searchTerm),
          orderBy("createdDate", "desc"),
          limit(MAX_SEARCH_RESULTS),
        ),
      );
    }

    const snapshots = await Promise.all(queries.map((q) => getDocs(q)));
    return mergeNewestFirst(snapshots).slice(0, MAX_SEARCH_RESULTS);
  } catch (error) {
    console.error("Error searching entries:", error);
    throw new Error("Failed to search entries");
  }
};

export const getEntriesForExercise = async (
  exerciseId: ExerciseId,
  userId: string,
): Promise<EntryWithId[]> => {
  try {
    // Needs the userId/exerciseId/createdDate composite index declared in
    // firestore.indexes.json.
    const q = query(
      collection(db, ENTRIES_COLLECTION),
      where("userId", "==", userId),
      where("exerciseId", "==", exerciseId),
      orderBy("createdDate", "desc"),
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({
      id: doc.id,
      ...(doc.data() as Entry),
    }));
  } catch (error) {
    console.error("Error getting entries for exercise:", error);
    throw new Error(`Failed to fetch entries for exercise: ${exerciseId}`);
  }
};

export const getEntryById = async (
  entryId: EntryId,
  userId: string,
): Promise<Entry | null> => {
  try {
    const docRef = doc(db, ENTRIES_COLLECTION, entryId);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) return null;

    // A document read bypasses any `where` clause, so ownership is checked
    // here as well. Reported as "not found" rather than "forbidden" so a
    // guessed ID cannot confirm that someone else's entry exists.
    const entry = docSnap.data() as Entry;
    return entry.userId === userId ? entry : null;
  } catch (error) {
    if (isPermissionDenied(error)) return null;
    console.error("Error getting entry:", error);
    throw new Error(`Failed to fetch entry with ID: ${entryId}`);
  }
};

export const addEntry = async (entry: Entry): Promise<EntryId> => {
  try {
    const docRef = await addDoc(collection(db, ENTRIES_COLLECTION), entry);
    return docRef.id;
  } catch (error) {
    console.error("Error adding entry:", error);
    throw new Error("Failed to add entry");
  }
};

export const updateEntry = async (
  entryId: EntryId,
  entry: Partial<Entry>,
): Promise<void> => {
  try {
    const docRef = doc(db, ENTRIES_COLLECTION, entryId);
    await updateDoc(docRef, entry);
  } catch (error) {
    console.error("Error updating entry:", error);
    throw new Error(`Failed to update entry with ID: ${entryId}`);
  }
};

export const deleteEntry = async (entryId: EntryId): Promise<void> => {
  try {
    const docRef = doc(db, ENTRIES_COLLECTION, entryId);
    await deleteDoc(docRef);
  } catch (error) {
    console.error("Error deleting entry:", error);
    throw new Error(`Failed to delete entry with ID: ${entryId}`);
  }
};
