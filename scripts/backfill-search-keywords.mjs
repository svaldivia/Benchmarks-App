// Writes `searchKeywords` onto every existing exercise, so exercises created
// before search existed show up in it (and their entries with them). Safe to
// re-run: keywords are recomputed from the current name and tags each time.
// Only needed once; new and updated exercises get keywords on write.
//
// Uses the Admin SDK because the built-in catalog (ownerId "global") is not
// writable from the client by design (see firestore.rules).
//
// Usage (Node 22.18+, which runs the imported .ts file natively):
//   yarn add -D firebase-admin
//   GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json \
//     node scripts/backfill-search-keywords.mjs [--dry-run]

import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

import { exerciseSearchKeywords } from "../data/firebase/searchKeywords.ts";

const PROJECT_ID = "fit-benchmark-app";
const BATCH_SIZE = 400; // Firestore caps a batch at 500 writes.
const dryRun = process.argv.includes("--dry-run");

initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
const db = getFirestore();

const sameKeywords = (a = [], b) =>
  a.length === b.length && a.every((k, i) => k === b[i]);

async function writeAll(updates) {
  if (dryRun) return;
  for (let i = 0; i < updates.length; i += BATCH_SIZE) {
    const batch = db.batch();
    for (const { ref, searchKeywords } of updates.slice(i, i + BATCH_SIZE)) {
      batch.update(ref, { searchKeywords });
    }
    await batch.commit();
  }
}

const exercisesSnap = await db.collection("exercises").get();
const exerciseUpdates = [];
for (const doc of exercisesSnap.docs) {
  const data = doc.data();
  const searchKeywords = exerciseSearchKeywords({
    name: data.name ?? "",
    tags: data.tags ?? [],
  });
  if (!sameKeywords(data.searchKeywords, searchKeywords)) {
    exerciseUpdates.push({ ref: doc.ref, searchKeywords });
  }
}
await writeAll(exerciseUpdates);
console.log(
  `exercises: ${exerciseUpdates.length}/${exercisesSnap.size} updated`
);

if (dryRun) console.log("(dry run: nothing written)");
