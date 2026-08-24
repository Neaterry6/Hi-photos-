import React, { useState, useEffect } from "react";
import { auth } from "../supabase";
import { isFirebaseReady, signInWithGoogle, signUpWithEmail, signInWithEmail, onAuthChange } from "../firebase_auth";
import hiPhotoLogo from "../assets/images/hi_photo_logo_1779652786707.png";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type Mode = "login" | "signup";

const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [firebaseReady, setFirebaseReady] = useState(false);

  useEffect(() => {
    setFirebaseReady(isFirebaseReady());
  }, []);

  if (!isOpen) return null;

  const reset = () => { setError(null); setEmail(""); setPassword(""); setDisplayName(""); setShowPassword(false); };
  const close = () => { reset(); onClose(); };

  const handleGoogleLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      // redirect-based auth will navigate away automatically
    } catch (err: any) {
      setError(err?.message || "Google sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.includes("@")) { setError("Please enter a valid email."); return; }
    if (password.length < 6) { setError("Password must be at least 6 characters."); return; }

    setBusy(true);
    try {
      if (firebaseReady) {
        if (mode === "login") {
          await signInWithEmail(email.trim(), password);
        } else {
          const username = displayName.trim() || email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "").toLowerCase();
          await signUpWithEmail(email.trim(), password, username);
        }
      } else {
        if (mode === "login") {
          await auth.signIn(email.trim(), password);
        } else {
          const username = displayName.trim() || email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "").toLowerCase();
          await auth.signUp(email.trim(), password, username);
        }
      }
      close();
    } catch (err: any) {
      setError(err?.message || err?.error_description || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" onClick={close}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-xl" />

      <div
        className="relative w-full max-w-[400px] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Main Card */}
        <div className="relative bg-white rounded-[2rem] shadow-[0_25px_80px_-12px_rgba(0,0,0,0.35)] overflow-hidden">

          {/* Hero Section */}
          <div className="relative bg-gradient-to-br from-[#E11D48] via-[#BE123C] to-[#9F1239] px-8 pt-10 pb-16 text-center overflow-hidden">
            {/* Decorative circles */}
            <div className="absolute -top-20 -right-20 w-48 h-48 bg-white/5 rounded-full" />
            <div className="absolute -bottom-16 -left-16 w-40 h-40 bg-white/5 rounded-full" />
            <div className="absolute top-8 left-1/2 -translate-x-1/2 w-64 h-64 bg-white/3 rounded-full blur-2xl" />

            <div className="relative">
              {/* Logo */}
              <div className="w-[72px] h-[72px] mx-auto mb-5 bg-white rounded-[1.25rem] shadow-xl flex items-center justify-center p-2">
                <img
                  src={hiPhotoLogo}
                  alt="Hi Photos"
                  className="w-full h-full object-contain rounded-lg"
                  onError={(e) => {
                    // Fallback to SVG icon if image fails
                    (e.target as HTMLImageElement).style.display = "none";
                    (e.target as HTMLImageElement).nextElementSibling?.classList.remove("hidden");
                  }}
                />
                <div className="hidden">
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#E11D48" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                    <circle cx="8.5" cy="8.5" r="1.5"/>
                    <polyline points="21 15 16 10 5 21"/>
                  </svg>
                </div>
              </div>

              <h2 className="text-[1.65rem] font-black text-white tracking-tight leading-tight">
                {mode === "login" ? "Welcome back" : "Create your account"}
              </h2>
              <p className="text-white/60 text-[13px] mt-1.5 font-medium">
                {mode === "login" ? "Sign in to continue to Hi Photos" : "Join the creative community"}
              </p>
            </div>
          </div>

          {/* Close button */}
          <button
            type="button"
            onClick={close}
            className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 text-white backdrop-blur-sm cursor-pointer transition-colors"
            aria-label="Close"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>

          {/* Form Section */}
          <div className="px-7 py-7 -mt-8 relative bg-white rounded-t-[2rem]">

            {/* Google Sign-In */}
            {firebaseReady && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={busy}
                  className="w-full flex items-center justify-center gap-3 py-3 px-4 border-[1.5px] border-gray-200 rounded-[1rem] hover:bg-gray-50 hover:border-gray-300 hover:shadow-sm disabled:opacity-50 transition-all font-semibold text-gray-700 cursor-pointer text-[14px]"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                  {busy ? "Please wait..." : "Continue with Google"}
                </button>

                {/* Divider */}
                <div className="flex items-center gap-3 my-5">
                  <div className="flex-1 h-px bg-gray-100"/>
                  <span className="text-[11px] font-bold text-gray-300 uppercase tracking-[0.15em]">or</span>
                  <div className="flex-1 h-px bg-gray-100"/>
                </div>
              </>
            )}

            {/* Email/Password Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "signup" && (
                <div>
                  <label className="block text-[11px] font-bold text-gray-400 mb-1.5 uppercase tracking-[0.1em]">Display name</label>
                  <div className="relative">
                    <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-300">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                        <circle cx="12" cy="7" r="4"/>
                      </svg>
                    </div>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your name (optional)"
                      className="w-full pl-10 pr-4 py-3 bg-gray-50/80 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#E11D48]/20 focus:border-[#E11D48] transition-all placeholder:text-gray-300"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-gray-400 mb-1.5 uppercase tracking-[0.1em]">Email</label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-300">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
                    </svg>
                  </div>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-3 bg-gray-50/80 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#E11D48]/20 focus:border-[#E11D48] transition-all placeholder:text-gray-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-400 mb-1.5 uppercase tracking-[0.1em]">Password</label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-300">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                    </svg>
                  </div>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full pl-10 pr-11 py-3 bg-gray-50/80 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#E11D48]/20 focus:border-[#E11D48] transition-all placeholder:text-gray-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500 transition-colors cursor-pointer"
                    tabIndex={-1}
                  >
                    {showPassword ? (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                        <line x1="1" y1="1" x2="23" y2="23"/>
                      </svg>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                        <circle cx="12" cy="12" r="3"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              {/* Error */}
              {error && (
                <div className="flex items-center gap-2.5 p-3 bg-red-50 border border-red-100 rounded-xl">
                  <div className="w-5 h-5 flex-shrink-0 rounded-full bg-red-100 flex items-center justify-center">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="3" strokeLinecap="round">
                      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                  </div>
                  <span className="text-[12px] font-medium text-red-600">{error}</span>
                </div>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3.5 bg-gradient-to-r from-[#E11D48] to-[#BE123C] hover:from-[#BE123C] hover:to-[#9F1239] disabled:opacity-50 text-white rounded-xl font-bold text-[14px] shadow-lg shadow-rose-500/20 hover:shadow-xl hover:shadow-rose-500/30 active:scale-[0.98] transition-all cursor-pointer"
              >
                {busy ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                    </svg>
                    {mode === "login" ? "Signing in..." : "Creating account..."}
                  </span>
                ) : mode === "login" ? "Sign In" : "Create Account"}
              </button>
            </form>

            {/* Toggle mode */}
            <div className="mt-5 pt-5 border-t border-gray-100">
              <p className="text-center text-[13px] text-gray-400">
                {mode === "login" ? (
                  <>Don't have an account?{" "}
                    <button type="button" onClick={() => { setError(null); setMode("signup"); }} className="text-[#E11D48] font-bold hover:text-[#BE123C] cursor-pointer transition-colors">
                      Sign up
                    </button>
                  </>
                ) : (
                  <>Already have an account?{" "}
                    <button type="button" onClick={() => { setError(null); setMode("login"); }} className="text-[#E11D48] font-bold hover:text-[#BE123C] cursor-pointer transition-colors">
                      Sign in
                    </button>
                  </>
                )}
              </p>
            </div>

            {/* Footer */}
            <p className="text-center text-[10px] text-gray-300 mt-3 pb-1">
              By continuing, you agree to our Terms of Service and Privacy Policy
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthModal;
