// Firebase Auth + Firestore initialization
// Replace firebase_config.ts with your real project config
import { initializeApp, FirebaseApp } from "firebase/app";
import {
  getAuth,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile as fbUpdateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut as fbSignOut,
  onAuthStateChanged as onFirebaseAuthStateChanged,
  User as FirebaseUser,
} from "firebase/auth";
// ========== PASSWORD RESET ==========
export const resetPassword = async (email: string) => {
  if (!auth) throw new Error("Firebase not configured");
  await sendPasswordResetEmail(auth, email, {
    url: window.location.origin,
  });
};

export const updatePassword = async (newPassword: string) => {
  if (!auth || !auth.currentUser) throw new Error("Not signed in");
  await auth.currentUser.updatePassword(newPassword);
};

// ========== FIRESTORE METHODS ==========
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  collection,
  onSnapshot,
  query,
  limit,
  serverTimestamp,
  addDoc,
  deleteDoc,
  arrayUnion,
  arrayRemove,
  orderBy,
  where,
} from "firebase/firestore";
import firebaseConfig from "./firebase_config";
import { getStorage, getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";

// Admin emails — these users get admin access automatically
const ADMIN_EMAILS = ["akewusholaabdulbakri101@gmail.com"];
const isAdminEmail = (email: string | null) => !!email && ADMIN_EMAILS.includes(email.toLowerCase());

let app: FirebaseApp | null = null;
let auth: any = null;
let db: any = null;
let storage: any = null;
let googleProvider: GoogleAuthProvider | null = null;

try {
  if (firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("YOUR_")) {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
    storage = getStorage(app);
    googleProvider = new GoogleAuthProvider();
    console.info("Firebase initialized successfully");
  } else {
    console.warn("Firebase config is not configured.");
  }
} catch (err) {
  console.warn("Firebase init failed:", err);
}

// ========== AUTH METHODS ==========

export const isFirebaseReady = () => !!auth;

export const signInWithGoogle = async () => {
  if (!auth || !googleProvider) throw new Error("Firebase not configured");
  // Use redirect instead of popup — works on mobile browsers and in-app webviews
  await signInWithRedirect(auth, googleProvider);
};

// Handle redirect result on page load (call this once at app init)
export const handleGoogleRedirectResult = async (): Promise<any | null> => {
  if (!auth) return null;
  try {
    const result = await getRedirectResult(auth);
    if (!result) return null;
    const user = result.user;
    const admin = isAdminEmail(user.email);
    await setDoc(doc(db, "users", user.uid), {
      id: user.uid,
      email: user.email,
      displayName: user.displayName,
      photoURL: user.photoURL,
      isAdmin: admin,
      isBanned: false,
      createdAt: new Date().toISOString(),
      lastLogin: new Date().toISOString(),
    }, { merge: true });
    return mapFirebaseUser(user, admin);
  } catch (err) {
    console.warn("Google redirect result error:", err);
    return null;
  }
};

export const signUpWithEmail = async (email: string, password: string, displayName?: string) => {
  if (!auth) throw new Error("Firebase not configured");
  const result = await createUserWithEmailAndPassword(auth, email, password);
  const user = result.user;
  if (displayName) {
    await fbUpdateProfile(user, { displayName });
  }
  const admin = isAdminEmail(user.email);
  await setDoc(doc(db, "users", user.uid), {
    id: user.uid,
    email: user.email,
    displayName: displayName || user.email?.split("@")[0],
    photoURL: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${(user.email || "user").split("@")[0]}`,
    isAdmin: admin,
    isBanned: false,
    createdAt: new Date().toISOString(),
    lastLogin: new Date().toISOString(),
  }, { merge: true });
  // Send verification email
  try {
    await sendEmailVerification(user, {
      url: window.location.origin,
    });
  } catch (vErr) {
    console.warn("Could not send verification email:", vErr);
  }
  return mapFirebaseUser(user, admin);
};

export const signInWithEmail = async (email: string, password: string) => {
  if (!auth) throw new Error("Firebase not configured");
  const result = await signInWithEmailAndPassword(auth, email, password);
  const admin = isAdminEmail(result.user.email);
  // Update last login
  await setDoc(doc(db, "users", result.user.uid), {
    isAdmin: admin,
    lastLogin: new Date().toISOString(),
  }, { merge: true });
  // If email not verified, send a reminder
  if (!result.user.emailVerified) {
    try {
      await sendEmailVerification(result.user, {
        url: window.location.origin,
      });
    } catch (vErr) {
      console.warn("Could not send verification email:", vErr);
    }
  }
  return mapFirebaseUser(result.user, admin);
};

export const signOutFirebase = async () => {
  if (auth) await fbSignOut(auth);
};
export const signOut = signOutFirebase;

export const onAuthChange = (callback: (user: any | null) => void) => {
  if (!auth) return () => {};
  return onFirebaseAuthStateChanged(auth, async (firebaseUser) => {
    if (!firebaseUser) { callback(null); return; }
    // Check Firestore for admin status
    let admin = isAdminEmail(firebaseUser.email);
    if (db) {
      try {
        const snap = await getDoc(doc(db, "users", firebaseUser.uid));
        if (snap.exists() && snap.data().isAdmin === true) admin = true;
      } catch {}
    }
    callback(mapFirebaseUser(firebaseUser, admin));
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

function mapFirebaseUser(user: FirebaseUser, adminOverride?: boolean) {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    emailVerified: user.emailVerified,
    isAdmin: !!adminOverride,
    providerData: user.providerData.map(p => ({
      providerId: p.providerId,
      email: p.email,
    })),
  };
}

export { db, auth, app, storage };


export const onAuthStateChanged = onFirebaseAuthStateChanged;
export { addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where };
export enum OperationType { CREATE = "create", UPDATE = "update", DELETE = "delete", LIST = "list", GET = "get", WRITE = "write" }
export function handleFirebaseError(error: unknown, operationType: OperationType, path: string | null) {
  console.error("Firebase data operation failed:", { error, operationType, path });
  throw error instanceof Error ? error : new Error(String(error));
}

export { getDownloadURL, storageRef, uploadBytes };
