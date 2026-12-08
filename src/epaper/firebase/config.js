import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getAuth } from 'firebase/auth';

// The e-paper keeps its own Firebase project (editions, pages, e-paper admins),
// so it runs as a second, named Firebase app next to the English portal's app.
const firebaseConfig = {
    apiKey: import.meta.env.VITE_EPAPER_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_EPAPER_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_EPAPER_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_EPAPER_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_EPAPER_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_EPAPER_FIREBASE_APP_ID,
    measurementId: import.meta.env.VITE_EPAPER_FIREBASE_MEASUREMENT_ID
};

const APP_NAME = 'epaper';
const app = getApps().some(a => a.name === APP_NAME) ? getApp(APP_NAME) : initializeApp(firebaseConfig, APP_NAME);

const db = getFirestore(app);
const storage = getStorage(app);
const auth = getAuth(app);

export { db, storage, auth };
