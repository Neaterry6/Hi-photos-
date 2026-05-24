import React, { useState } from "react";
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  updateProfile
} from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { LogIn, Mail, Lock, User, HelpCircle } from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      const now = new Date().toISOString();

      // Close immediately so successful Google auth routes to home without needing a refresh.
      onClose();

      // Firestore profile writes should never block successful auth navigation.
      try {
        const userDocRef = doc(db, "users", user.uid);
        await setDoc(userDocRef, {
          id: user.uid,
          displayName: user.displayName || "Hi Photos Explorer",
          photoURL: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
          bio: "Just exploring beautiful inspirations.",
          createdAt: now,
          updatedAt: now
        }, { merge: true });
      } catch (profileErr) {
        console.warn("Google sign-in succeeded but profile sync failed:", profileErr);
      }

      // Private info write can be blocked by Firestore rules in some environments; ignore safely.
      try {
        await setDoc(doc(db, "users", user.uid, "private", "info"), {
          email: user.email || "",
          emailVerified: user.emailVerified,
          provider: "google.com",
          updatedAt: now
        }, { merge: true });
      } catch (privateErr) {
        console.warn("Google sign-in succeeded but private info sync failed:", privateErr);
      }
    } catch (err: any) {
      console.error("Google Auth Error:", err);
      // Fallback hint for iframes
      setError(
        err.code === "auth/popup-blocked" 
          ? "The login popup was blocked by your browser. Please try signing in using the Email & Password option instead, which works perfectly inside the sandbox!"
          : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (!email || !password) {
      setError("Please fill in all email and password fields.");
      setLoading(false);
      return;
    }

    if (isSignUp && !name) {
      setError("Please provide a display name.");
      setLoading(false);
      return;
    }

    try {
      if (isSignUp) {
        // Sign Up
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        
        await updateProfile(user, {
          displayName: name,
          photoURL: `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`
        });

        // Save public user info
        await setDoc(doc(db, "users", user.uid), {
          id: user.uid,
          displayName: name,
          photoURL: `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
          bio: "Just exploring beautiful inspirations on Hi Photos.",
          createdAt: new Date().toISOString()
        });

        // Save private email PII safely isolated
        await setDoc(doc(db, "users", user.uid, "private", "info"), {
          email: email,
          emailVerified: false,
          updatedAt: new Date().toISOString()
        });

      } else {
        // Sign In
        await signInWithEmailAndPassword(auth, email, password);
      }
      onClose();
    } catch (err: any) {
      console.error("Email Auth Error:", err);
      if (err.code === "auth/weak-password") {
        setError("The password must be at least 6 characters.");
      } else if (err.code === "auth/email-already-in-use") {
        setError("This email represents a pre-registered account.");
      } else if (err.code === "auth/invalid-credential" || err.code === "auth/user-not-found" || err.code === "auth/wrong-password") {
        setError("Invalid credentials. Please verify your email and password.");
      } else {
        setError(err.message || "An authentication error occurred.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div 
        id="auth-card"
        className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl p-8 flex flex-col items-center animate-fade-in border border-gray-100"
      >
        {/* Banner with Logo */}
        <div className="flex flex-col items-center mb-6">
          <div className="w-12 h-12 bg-red-600 rounded-full flex items-center justify-center shadow-md shadow-red-200">
            <span className="text-white font-display text-2xl font-bold italic tracking-tighter">P</span>
          </div>
          <h2 className="text-2xl font-display font-bold text-gray-900 mt-3 tracking-tight">
            Welcome to Hi Photos
          </h2>
          <p className="text-sm text-gray-500 mt-1 text-center font-sans">
            Find and collect ideas to create custom visual boards
          </p>
        </div>

        {/* Error Info Banner */}
        {error && (
          <div className="w-full bg-red-50 text-red-600 text-xs rounded-xl p-3 mb-4 leading-relaxed border border-red-100 flex gap-2">
            <div>
              <span className="font-semibold block">A connection issue occurred:</span>
              <span>{error}</span>
            </div>
          </div>
        )}

        {/* Auth Provider Form */}
        <form onSubmit={handleEmailAuth} className="w-full space-y-4">
          {isSignUp && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-widest mb-1.5 pl-1">
                Display Name
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                  <User size={16} />
                </span>
                <input
                  id="auth-name-input"
                  type="text"
                  placeholder="What should we call you?"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-2xl border border-gray-200 focus:outline-hidden focus:ring-2 focus:ring-red-600/50 focus:border-red-600 transition-colors text-sm text-gray-900"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-widest mb-1.5 pl-1">
              Email Address
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                <Mail size={16} />
              </span>
              <input
                id="auth-email-input"
                type="email"
                placeholder="yours@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-3 rounded-2xl border border-gray-200 focus:outline-hidden focus:ring-2 focus:ring-red-600/50 focus:border-red-600 transition-colors text-sm text-gray-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-widest mb-1.5 pl-1">
              Password
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                <Lock size={16} />
              </span>
              <input
                id="auth-password-input"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-3 rounded-2xl border border-gray-200 focus:outline-hidden focus:ring-2 focus:ring-red-600/50 focus:border-red-600 transition-colors text-sm text-gray-900"
              />
            </div>
          </div>

          <button
            id="auth-submit-btn"
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-red-600 text-white font-semibold text-sm rounded-2xl hover:bg-red-700 transition-colors shadow-lg shadow-red-200 disabled:bg-gray-400 cursor-pointer flex justify-center items-center gap-2"
          >
            {loading ? (
              <span className="inline-block w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin"></span>
            ) : isSignUp ? (
              "Sign Up"
            ) : (
              "Log In"
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="w-full flex items-center my-6">
          <hr className="grow border-gray-200" />
          <span className="px-3 text-xs uppercase text-gray-400 tracking-wider font-semibold">
            or
          </span>
          <hr className="grow border-gray-200" />
        </div>

        {/* Google Authentication Option */}
        <button
          id="auth-google-btn"
          onClick={handleGoogleSignIn}
          disabled={loading}
          type="button"
          className="w-full py-3 border border-gray-300 rounded-2xl text-sm font-semibold text-gray-700 bg-white hover:bg-gray-50 hover:border-gray-400 transition-all cursor-pointer flex items-center justify-center gap-2"
        >
          <svg className="w-4 h-4 mr-1" viewBox="0 0 24 24">
            <path
              fill="#EA4335"
              d="M12 5.04c1.8 0 3.42.62 4.69 1.83l3.51-3.51C17.93 1.13 15.17.2 12 .2c-4.75 0-8.81 2.68-10.84 6.6l4.14 3.2C6.28 6.94 8.92 5.04 12 5.04z"
            />
            <path
              fill="#4285F4"
              d="M23.5 12.28c0-.8-.07-1.57-.2-2.31H12v4.4h6.47c-.28 1.48-1.12 2.73-2.38 3.58l3.71 2.88c2.17-2 3.42-4.94 3.42-8.55z"
            />
            <path
              fill="#FBBC05"
              d="M5.3 14.15c-.24-.71-.38-1.47-.38-2.26s.14-1.55.38-2.26L1.16 6.43C.42 7.94 0 9.63 0 11.4s.42 3.46 1.16 4.97l4.14-3.22z"
            />
            <path
              fill="#34A853"
              d="M12 23.5c3.24 0 5.97-1.07 7.96-2.91l-3.71-2.88c-1.11.75-2.52 1.19-4.25 1.19-3.08 0-5.72-1.9-6.7-4.96l-4.14 3.22c2.03 3.92 6.09 6.6 10.84 6.6z"
            />
          </svg>
          Continue with Google
        </button>

        {/* Sandbox tip for iframe */}
        <div className="mt-4 flex items-center gap-1.5 text-xs text-amber-600 bg-amber-50 p-2 rounded-xl">
          <HelpCircle size={14} className="shrink-0" />
          <span>If Google popups are blocked in the iframe sandbox, please use Email option.</span>
        </div>

        {/* Toggle Trigger */}
        <button
          id="auth-toggle-btn"
          onClick={() => {
            setIsSignUp(!isSignUp);
            setError(null);
          }}
          type="button"
          className="mt-6 text-xs font-semibold text-gray-500 hover:text-red-600 transition-colors cursor-pointer"
        >
          {isSignUp ? (
            <span>Already a member? <strong className="text-red-500">Log In</strong></span>
          ) : (
            <span>Not on Hi Photos yet? <strong className="text-red-500">Sign Up</strong></span>
          )}
        </button>

        {/* Close Button in absolute top right */}
        <button
          id="auth-close-btn"
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 cursor-pointer p-1.5 rounded-full hover:bg-gray-100 transition-colors"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
