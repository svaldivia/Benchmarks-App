# Firebase Data Layer

This directory contains the Firebase data services for managing exercises and entries in Firestore.

## Structure

```
data/firebase/
├── index.ts        # Main exports
├── types.ts        # Firebase-compatible type definitions
├── exercises.ts    # Exercise CRUD operations
├── entries.ts      # Entry CRUD operations
└── README.md       # This file
```

## Types

### Exercise

- `name: string` - Name of the exercise
- `tags: string[]` - Array of tags for categorization
- `link: string` - Optional link to exercise instructions/video
- `description: string` - Exercise description
- `unit?: Unit` - What entries are measured in: `lbs`, `kg`, `time` (for time, faster wins), `hold` (longer wins), `rounds` or `reps`. Exercises saved before units existed have none and are read as `lbs` (see `exerciseUnit` in `data/units.ts`)

### Entry

- `exerciseId: string` - Reference to exercise document ID
- `unit: Unit` - Copied from the exercise when the entry is saved
- `value: number` - The result in `unit`; seconds for `time` and `hold`
- `repMax?: number` - Rep max, only for `lbs` and `kg`
- `createdDate: Timestamp` - Firestore timestamp of entry creation
- `tags: string[]` - Array of tags for the entry
- `notes: string` - Additional notes about the entry

## Usage

```typescript
import {
  getExercises,
  addExercise,
  getEntriesPage,
  addEntry,
  dateToTimestamp,
} from '@/data/firebase';

// Get all exercises
const exercises = await getExercises();

// Add a new exercise
const exerciseId = await addExercise({
  name: 'Bench Press',
  tags: ['compound', 'upper body'],
  link: '',
  description: 'Chest exercise...',
});

// Add a new entry
const entryId = await addEntry({
  exerciseId: 'some-exercise-id',
  unit: 'lbs',
  value: 185,
  repMax: 5,
  createdDate: dateToTimestamp(new Date()),
  tags: ['pr'],
  notes: 'New personal record!',
});
```

## Collections

- **exercises**: Stores exercise definitions
- **entries**: Stores workout entries/records

Each document is automatically assigned a unique ID by Firestore.

## Staying logged in on the website

Firebase keeps its login in IndexedDB. Adding the site to an iPhone's home
screen copies Safari's cookies into the new app but no other storage, so the
login was lost. The website therefore also keeps a login cookie:

- Logging in, opening the site, or coming back to it (at most hourly) sends the
  Firebase ID token to `app/api/session+api.ts`, which sets a signed HttpOnly
  cookie good for 3 days (`constants/session.ts`).
- With no Firebase login in storage, the cookie is exchanged for one at startup.
- After 3 days without a visit the cookie expires, and a login still in storage
  is signed out on the next visit (`session.ts`). Logging out, disabling the
  account or changing its password also ends it.
- The installed app (home screen or app launcher) has no 3-day limit. Its cookie
  lasts 400 days, the most browsers allow, and renews on use. Outside iOS it
  shares storage with the browser, so tabs there drop the limit too until
  logout. On iOS the copied cookie still has Safari's 3 days until the app is
  first opened.

The native apps don't use any of this (`session.native.ts`).

**Setup:** the API route needs `FIREBASE_SERVICE_ACCOUNT`, the full JSON of a
service account key (Firebase console → Project settings → Service accounts →
Generate new private key). Add it to the EAS `production` environment with
**Sensitive** visibility: EAS Hosting cannot read **Secret** variables. Never
prefix it with `EXPO_PUBLIC_` or commit it. Redeploy after changing it; a new
key ends every cookie session. Without it the site works, but has no cookie.

To try it with the emulators, put any RSA key in `.env.local`, e.g.
`node -e 'const {privateKey}=crypto.generateKeyPairSync("rsa",{modulusLength:2048,privateKeyEncoding:{type:"pkcs8",format:"pem"},publicKeyEncoding:{type:"spki",format:"pem"}});console.log("FIREBASE_SERVICE_ACCOUNT="+JSON.stringify({client_email:"dev@example.com",private_key:privateKey}))' >> .env.local`

## Local emulators

To run the app against local test data instead of the live project:

```bash
npm i -g firebase-tools   # needs Java
firebase emulators:start --only auth,firestore --project fit-benchmark-app
node scripts/seed-emulator.mjs   # in another terminal; wipes and reseeds
EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=localhost EXPO_PUBLIC_FIREBASE_API_KEY=demo npx expo start
```

Sign in as `test@example.com` / `password123`. On a phone, set the host to your
computer's LAN IP instead of `localhost`. See `emulators.ts`.
