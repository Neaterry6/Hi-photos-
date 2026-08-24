// Firebase Auth + Firestore initialization
// Replace firebase_config.ts with your real project config
import { initializeApp, FirebaseApp } from "firebase/app";
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile as fbUpdateProfile,
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  collection,
  onSnapshot,
  query,
  limit,
  serverTimestamp,
} from "firebase/firestore";
import firebaseConfig from "./firebase_config";

let app: FirebaseApp | null = null;
let auth: any = null;
let db: any = null;
let googleProvider: GoogleAuthProvider | null = null;

try {
  if (firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("YOUR_")) {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    googleProvider = new GoogleAuthProvider();
    console.info("Firebase initialized successfully");
  } else {
    console.warn("Firebase config not set — using mock auth fallback");
  }
} catch (err) {
  console.warn("Firebase init failed:", err);
}

// ========== AUTH METHODS ==========

export const isFirebaseReady = () => !!auth;

export const signInWithGoogle = async () => {
  if (!auth || !googleProvider) throw new Error("Firebase not configured");
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  // Save to Firestore
  await setDoc(doc(db, "users", user.uid), {
    id: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    isAdmin: false,
    isBanned: false,
    createdAt: new Date().toISOString(),
    lastLogin: new Date().toISOString(),
  }, { merge: true });
  return mapFirebaseUser(user);
};

export const signUpWithEmail = async (email: string, password: string, displayName?: string) => {
  if (!auth) throw new Error("Firebase not configured");
  const result = await createUserWithEmailAndPassword(auth, email, password);
  const user = result.user;
  if (displayName) {
    await fbUpdateProfile(user, { displayName });
  }
  // Save to Firestore
  await setDoc(doc(db, "users", user.uid), {
    id: user.uid,
    email: user.email,
    displayName: displayName || user.email?.split("@")[0],
    photoURL: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${(user.email || "user").split("@")[0]}`,
    isAdmin: false,
    isBanned: false,
    createdAt: new Date().toISOString(),
    lastLogin: new Date().toISOString(),
  }, { merge: true });
  return mapFirebaseUser(user);
};

export const signInWithEmail = async (email: string, password: string) => {
  if (!auth) throw new Error("Firebase not configured");
  const result = await signInWithEmailAndPassword(auth, email, password);
  // Update last login
  await setDoc(doc(db, "users", result.user.uid), {
    lastLogin: new Date().toISOString(),
  }, { merge: true });
  return mapFirebaseUser(result.user);
};

export const signOutFirebase = async () => {
  if (auth) await fbSignOut(auth);
};

export const onAuthChange = (callback: (user: any | null) => void) => {
  if (!auth) return () => {};
  return onAuthStateChanged(auth, (firebaseUser) => {
    callback(firebaseUser ? mapFirebaseUser(firebaseUser) : null);
  });
};

// ========== FIRESTORE METHODS ==========

export const savePin = async (pin: any) => {
  if (!db) return;
  await setDoc(doc(db, "pins", pin.id), { ...pin, updatedAt: serverTimestamp() }, { merge: true });
};

export const deletePin = async (pinId: string) => {
  if (!db) return;
  const { deleteDoc } = await import("firebase/firestore");
  await deleteDoc(doc(db, "pins", pinId));
};

export const saveBoard = async (board: any) => {
  if (!db) return;
  await setDoc(doc(db, "boards", board.id), { ...board, updatedAt: serverTimestamp() }, { merge: true });
};

export const getUserProfile = async (userId: string) => {
  if (!db) return null;
  const snap = await getDoc(doc(db, "users", userId));
  return snap.exists() ? snap.data() : null;
};

export const updateUserProfile = async (userId: string, data: any) => {
  if (!db) return;
  await updateDoc(doc(db, "users", userId), data);
};

export const listenToCollection = (colName: string, callback: (items: any[]) => void, maxItems = 200) => {
  if (!db) return () => {};
  const q = query(collection(db, colName), limit(maxItems));
  return onSnapshot(q, (snap) => {
    const items: any[] = [];
    snap.forEach(d => items.push({ id: d.id, ...d.data() }));
    callback(items);
  });
};

// ========== HELPERS ==========

function mapFirebaseUser(user: FirebaseUser) {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    emailVerified: user.emailVerified,
    providerData: user.providerData.map(p => ({
      providerId: p.providerId,
      email: p.email,
    })),
  };
}

export { db, auth, app };
