// Firebase web configuration. These values identify the Firebase project;
// they are public client settings, not server credentials. Protect data with
// Firebase Authentication and Firestore/Storage Security Rules.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyB43o-l_56M_pwSRryNh4Hg7_wd9PBQoUc",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "hi-photos-9cc3d.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "hi-photos-9cc3d",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "hi-photos-9cc3d.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "461695541613",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:461695541613:web:b25612d01a4fe79b3b3a64",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-WMJY65TWHM",
};

export default firebaseConfig;
