// Fills the local Firebase emulators with a test user, a small exercise
// catalog covering every unit, and a few weeks of entries, so the app can be
// tried without touching the live project. Talks to the emulators' REST APIs
// directly, so it needs no extra packages. Re-running it wipes and reseeds.
//
// Usage (Node 22.18+, which runs the imported .ts file natively):
//   firebase emulators:start --only auth,firestore --project fit-benchmark-app
//   node scripts/seed-emulator.mjs
//   EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=localhost EXPO_PUBLIC_FIREBASE_API_KEY=demo npx expo start
// Then sign in as test@example.com / password123.

import { exerciseSearchKeywords } from "../data/firebase/searchKeywords.ts";

const PROJECT_ID = "fit-benchmark-app";
const HOST = process.env.EMULATOR_HOST ?? "127.0.0.1";
const DATABASE = `projects/${PROJECT_ID}/databases/(default)/documents`;
const FIRESTORE = `http://${HOST}:8080/v1/${DATABASE}`;
const AUTH = `http://${HOST}:9099`;
const EMAIL = "test@example.com";
const PASSWORD = "password123";

// "Bearer owner" is the emulator's admin token: it skips security rules, which
// is needed to write the read-only "global" catalog.
const ADMIN = { Authorization: "Bearer owner", "Content-Type": "application/json" };

async function call(url, init = {}) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${url}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

/** Plain JS value → Firestore REST typed value. */
function toValue(v) {
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  if (typeof v === "number") {
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  return { stringValue: String(v) };
}

const toFields = (obj) =>
  Object.fromEntries(
    Object.entries(obj)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, toValue(v)]),
  );

const createDoc = (collection, id, data) =>
  call(`${FIRESTORE}/${collection}?documentId=${id}`, {
    method: "POST",
    headers: ADMIN,
    body: JSON.stringify({ fields: toFields(data) }),
  });

// Start clean.
await call(`http://${HOST}:8080/emulator/v1/${DATABASE}`, { method: "DELETE" });
await call(`${AUTH}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: "DELETE" });

const { localId: userId } = await call(
  `${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`,
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD, returnSecureToken: true }),
  },
);

const exercises = {
  "clean": { name: "Clean", tags: ["Olympic Lift"], unit: "lbs", description: "Barbell from floor to front rack in one pull." },
  "back-squat": { name: "Back Squat", tags: ["Main"], unit: "kg", description: "High-bar back squat." },
  "handstand-hold": { name: "Handstand Hold", tags: [], unit: "hold", description: "Freestanding or against the wall, max hold." },
  "diane": { name: "Diane", tags: ["Workout"], unit: "time", description: "21-15-9 deadlifts (225/155) and handstand push-ups, for time." },
  "cindy": { name: "Cindy", tags: ["Workout"], unit: "rounds", description: "20 min AMRAP: 5 pull-ups, 10 push-ups, 15 air squats." },
  "pull-ups": { name: "Strict Pull-ups", tags: ["Main"], unit: "reps", description: "Max unbroken strict pull-ups." },
  // Saved before exercises had units, so the app reads it as lbs.
  "deadlift": { name: "Deadlift", tags: ["Main"], description: "Conventional deadlift." },
};

for (const [id, ex] of Object.entries(exercises)) {
  await createDoc("exercises", id, {
    ...ex,
    link: "",
    ownerId: "global",
    searchKeywords: exerciseSearchKeywords({ name: ex.name, tags: ex.tags }),
  });
}

const daysAgo = (n) => new Date(Date.now() - n * 86_400_000);
const entries = [
  ["clean", "lbs", 185, 1, 30, ["1rm"]],
  ["clean", "lbs", 205, 1, 9, ["pr", "1rm"]],
  ["back-squat", "kg", 120, 5, 21, ["strength"]],
  ["back-squat", "kg", 130, 3, 4, ["strength"]],
  ["handstand-hold", "hold", 42, undefined, 18, ["test"]],
  ["handstand-hold", "hold", 75, undefined, 2, ["pr"]],
  ["diane", "time", 9 * 60 + 12, undefined, 25, ["test"]],
  ["diane", "time", 7 * 60 + 48, undefined, 6, ["pr"]],
  ["cindy", "rounds", 18, undefined, 12, ["test"]],
  ["pull-ups", "reps", 14, undefined, 8, []],
  ["deadlift", "lbs", 315, 3, 15, ["strength"]],
];

let n = 0;
for (const [exerciseId, unit, value, repMax, ago, tags] of entries) {
  await createDoc("entries", `seed-${++n}`, {
    exerciseId,
    unit,
    value,
    repMax,
    createdDate: daysAgo(ago),
    tags,
    notes: "",
    userId,
  });
}

console.log(`Seeded ${Object.keys(exercises).length} exercises and ${entries.length} entries.`);
console.log(`Sign in as ${EMAIL} / ${PASSWORD}`);
