import React, { useState } from "react";
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  updateProfile,
  doc,
  setDoc,
  auth,
  db
} from "../supabase";
import { Mail, Lock, User, CheckCircle2 } from "lucide-react";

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
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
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
        const userCredential = await createUserWithEmailAndPassword(auth, email, password, name);
        const user = userCredential.user;
        
        if (user && userCredential.session) {
          await updateProfile(user, {
            displayName: name,
            photoURL: `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`
          });

          await setDoc(doc(db, "users", user.uid), {
            id: user.uid,
            displayName: name,
            photoURL: `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
            bio: "Just exploring beautiful inspirations on Pin.",
            createdAt: new Date().toISOString()
          });

          await setDoc(doc(db, "users", user.uid, "private", "info"), {
            email: email,
            emailVerified: user.emailVerified,
            updatedAt: new Date().toISOString()
          });
        }

        setSuccess("Account created. Check your email for the Supabase confirmation code or link, confirm your account, then log in here.");
        setIsSignUp(false);
        setPassword("");
        return;

      } else {
        // Sign In
        await signInWithEmailAndPassword(auth, email, password);
      }
      onClose();
    } catch (err: any) {
      console.error("Email Auth Error:", err);
      const message = err.message || "An authentication error occurred.";
      if (message.toLowerCase().includes("password")) {
        setError("The password must be at least 6 characters.");
      } else if (message.toLowerCase().includes("already")) {
        setError("This email already has an account. Please log in or confirm your email first.");
      } else if (message.toLowerCase().includes("invalid") || message.toLowerCase().includes("confirm")) {
        setError("Invalid credentials or unconfirmed email. Confirm your account from your email code/link, then log in.");
      } else {
        setError(message);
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
            <span className="text-white font-display text-2xl font-bold italic tracking-tighter">H</span>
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

        {success && (
          <div className="w-full bg-emerald-50 text-emerald-700 text-xs rounded-xl p-3 mb-4 leading-relaxed border border-emerald-100 flex gap-2">
            <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block">Confirm your email</span>
              <span>{success}</span>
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

        {/* Email confirmation notice */}
        <div className="mt-5 flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 p-3 rounded-xl border border-emerald-100">
          <CheckCircle2 size={14} className="shrink-0" />
          <span>Sign up with email and password. Supabase will send a confirmation code/link before you can log in.</span>
        </div>

        {/* Toggle Trigger */}
        <button
          id="auth-toggle-btn"
          onClick={() => {
            setIsSignUp(!isSignUp);
            setError(null);
            setSuccess(null);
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
