import { initExpoFirebase } from '@jbelborja/expo-kit/firebase';

export const { app, auth, db, storage, isFirebaseConfigured } = initExpoFirebase();
