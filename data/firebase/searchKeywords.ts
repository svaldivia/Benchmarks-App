/**
 * Firestore has no full-text search, so search is done against a precomputed
 * `searchKeywords` array stored on each exercise and matched server-side with
 * `array-contains`. The array holds every prefix of every word (and of the
 * whole phrase), lowercased and accent-stripped, so typing "squ", "back sq" or
 * "squat" all hit a "Back Squat" exercise without reading anything else.
 * Entries are searched through the matching exercises (see searchEntries).
 *
 * This file has no imports on purpose: scripts/backfill-search-keywords.mjs
 * runs it directly under Node, outside the Metro bundle.
 */

/** Longest prefix stored. Search terms are truncated to the same length. */
export const MAX_KEYWORD_LENGTH = 24;

/** Cap per document; Firestore indexes every array element. */
const MAX_KEYWORDS = 300;

export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The value queried with `array-contains`, or null when there is nothing to search. */
export function toSearchTerm(input: string): string | null {
  const searchTerm = normalizeSearchText(input)
    .slice(0, MAX_KEYWORD_LENGTH)
    .trim();
  return searchTerm.length > 0 ? searchTerm : null;
}

/** "back squat to box" -> ["back squat to box", "squat to box", "to box", "box"] */
function phrasesStartingAtEachWord(phrase: string): string[] {
  const words = phrase.split(" ");
  return words.map((_, i) => words.slice(i).join(" "));
}

function addPrefixes(into: Set<string>, text: string) {
  const limit = Math.min(text.length, MAX_KEYWORD_LENGTH);
  for (let i = 1; i <= limit; i++) {
    const prefix = text.slice(0, i).trim();
    if (prefix) into.add(prefix);
  }
}

/**
 * Builds the keyword array for a set of searchable strings. Earlier inputs win
 * when the cap is reached, so pass the most important text (a name) first.
 */
export function buildSearchKeywords(
  ...sources: (string | null | undefined)[]
): string[] {
  const keywords = new Set<string>();

  for (const source of sources) {
    if (!source) continue;
    const phrase = normalizeSearchText(source);
    if (!phrase) continue;

    for (const subPhrase of phrasesStartingAtEachWord(phrase)) {
      addPrefixes(keywords, subPhrase);
    }
  }

  return Array.from(keywords).slice(0, MAX_KEYWORDS);
}

export function exerciseSearchKeywords(exercise: {
  name: string;
  tags: readonly string[];
}): string[] {
  return buildSearchKeywords(exercise.name, ...exercise.tags);
}
