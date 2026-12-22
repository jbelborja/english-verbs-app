import { initExpoFirebase } from '@jbelborja/expo-kit/firebase';
import { getDatabase } from 'firebase/database';

const projectId = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
const databaseURL =
  process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL ||
  (projectId ? `https://${projectId}-default-rtdb.firebaseio.com` : undefined);

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId,
  databaseURL,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const { app, auth, isFirebaseConfigured } = initExpoFirebase({
  config: firebaseConfig,
});

// Use Firebase Realtime Database (Spark free tier, no billing required).
export const rtdb = getDatabase(app, databaseURL);
