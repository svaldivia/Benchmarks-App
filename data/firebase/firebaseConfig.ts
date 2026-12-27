import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

import { connectEmulatorsIfConfigured } from './emulators';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: 'fit-benchmark-app.firebaseapp.com',
  projectId: 'fit-benchmark-app',
  storageBucket: 'fit-benchmark-app.firebasestorage.app',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);

console.log('firebaseConfig web config');
export const auth = getAuth(app);

connectEmulatorsIfConfigured(db, auth);
