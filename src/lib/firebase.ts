import { getApp, getApps, initializeApp } from "firebase/app";
import { browserLocalPersistence, connectAuthEmulator, getAuth, indexedDBLocalPersistence, initializeAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

const existingApp = getApps().length > 0;
export const firebaseApp = existingApp ? getApp() : initializeApp(firebaseConfig);
const authPort = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_PORT;
const firestorePort = process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_PORT;
const localEmulation = firebaseConfig.projectId?.startsWith("demo-") && authPort && firestorePort;
export const auth = !existingApp && localEmulation
  ? initializeAuth(firebaseApp, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })
  : getAuth(firebaseApp);
export const storage = getStorage(firebaseApp);
export const db = getFirestore(firebaseApp);

// An explicit local demo project may opt in to the Firebase emulators.
if (!existingApp && localEmulation) {
  connectAuthEmulator(auth, "http://127.0.0.1:" + authPort, { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", Number(firestorePort));
}
