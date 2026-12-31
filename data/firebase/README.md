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

## Login sessions

Firebase Auth holds the login on every platform. On the website, a server-set
cookie backs it up so that people stay logged in when they install the site.
See [docs/auth.md](../../docs/auth.md) for the flow, session lengths and setup.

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
