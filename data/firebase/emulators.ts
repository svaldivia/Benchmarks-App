import { Auth, connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator, Firestore } from 'firebase/firestore';

/**
 * Points the app at the local Firebase emulators instead of the live project
 * when EXPO_PUBLIC_FIREBASE_EMULATOR_HOST is set (e.g. "localhost", or the
 * computer's LAN IP for a phone). Ports match the `emulators` block in
 * firebase.json. Seed it with scripts/seed-emulator.mjs.
 */
export function connectEmulatorsIfConfigured(db: Firestore, auth: Auth) {
  const host = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST;
  if (!host) return;
  connectFirestoreEmulator(db, host, 8080);
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
}
