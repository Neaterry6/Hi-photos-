import React, { useState } from "react";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  verifyOtp,
  sendEmailVerification,
  resetPassword,
  doc,
  setDoc,
  auth,
  db
} from "../supabase";
import { Mail, Lock, CheckCircle2, CalendarDays, MapPin, AtSign } from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const normalizeUsername = (value: string) => value.trim().replace(/^@+/, "").replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 28);

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [location, setLocation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyEmail, setVerifyEmail] = useState("");
  const [showResendOption, setShowResendOption] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [resetNewPw, setResetNewPw] = useState("");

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

    const username = normalizeUsername(name);
    if (isSignUp && (!username || !dateOfBirth || !gender || !location.trim())) {
      setError("Please complete your username, date of birth, gender, and location before creating the account. These profile identity details are saved permanently.");
      setLoading(false);
      return;
    }

    try {
      if (isSignUp) {
        // Sign up with Supabase Auth. The username is the public name other users see and search.
        const userCredential = await createUserWithEmailAndPassword(auth, email, password, username);
        const user = userCredential.user;

        if (user) {
          const now = new Date().toISOString();
          const photoURL = `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`;
          await updateProfile(user, {
            displayName: username,
            photoURL
          });

          // Save the signup profile immediately, even when Supabase requires email confirmation
          // and does not return a session yet. The auth listener will reuse this row after login.
          await setDoc(doc(db, "users", user.uid), {
            id: user.uid,
            displayName: username,
            username,
            usernameLower: username.toLowerCase(),
            dateOfBirth,
            gender,
            location: location.trim(),
            profileCompletedAt: now,
            profileDetailsLocked: true,
            photoURL,
            bio: "Just exploring beautiful inspirations on Hi Photos.",
            email,
            emailVerified: user.emailVerified,
            authProvider: user.providerData?.[0]?.providerId || "email",
            lastLoginAt: now,
            createdAt: now
          });

          await setDoc(doc(db, "usernames", username.toLowerCase()), {
            id: username.toLowerCase(),
            username,
            userId: user.uid,
            createdAt: now
          }, { merge: true });

          await setDoc(doc(db, "users", user.uid, "private", "info"), {
            email,
            emailVerified: user.emailVerified,
            dateOfBirth,
            gender,
            location: location.trim(),
            updatedAt: now
          });
        }

        if (!userCredential.session) {
          // Email confirmation required — show OTP step
          setVerifyEmail(email);
          setNeedsVerification(true);
          setSuccess("Check your email for the verification code we sent.");
          return;
        }
        setSuccess("Account created. Your username and profile details are locked in and searchable now.");
        onClose();
        return;

      } else {
        // Sign In
        await signInWithEmailAndPassword(auth, email, password);
      }
      onClose();
    } catch (err: any) {
      console.error("Email Auth Error:", err);
      const message = err.message || "An authentication error occurred.";
      const lowerMsg = message.toLowerCase();
      if (lowerMsg.includes("not confirmed") || lowerMsg.includes("unconfirmed") || lowerMsg.includes("email not verified")) {
        setError("Please verify your email first. Check your inbox for the verification code, then enter it on the verification screen.");
      } else if (lowerMsg.includes("invalid") && lowerMsg.includes("password")) {
        setError("Invalid email or password. Please try again.");
      } else if (lowerMsg.includes("invalid")) {
        setError("Invalid email or password. Please try again.");
      } else if (lowerMsg.includes("password")) {
        setError("The password must be at least 6 characters.");
      } else if (lowerMsg.includes("already")) {
        setError("This email already has a Hi Photos account. Please log in instead.");
      } else if (lowerMsg.includes("user not found") || lowerMsg.includes("invalid login")) {
        setError("Invalid email or password. Please try again.");
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyCode.trim() || !verifyEmail) return;
    setLoading(true);
    setError(null);
    try {
      await verifyOtp(verifyEmail, verifyCode.trim());
      setNeedsVerification(false);
      setSuccess("Email verified! Please sign in with your password.");
      setVerifyCode("");
    } catch (err: any) {
      console.error("OTP verification error:", err);
      setError(err.message || "Invalid verification code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !resetNewPw || resetNewPw.length < 6) {
      setError("Enter your email and a new password (min 6 chars).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await resetPassword(email, resetNewPw);
      setSuccess("Password updated! You can now sign in with your new password.");
      setShowForgot(false);
      setResetNewPw("");
    } catch (err: any) {
      setError(err.message || "Password reset failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (!verifyEmail) return;
    setLoading(true);
    setError(null);
    try {
      await sendEmailVerification();
      setSuccess("Verification code resent to your email.");
    } catch (err: any) {
      console.error("Resend error:", err);
      setError(err.message || "Could not resend code. Try again.");
    } finally {
      setLoading(false);
    }
  };

  // Email verification step
  if (needsVerification) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
        <div className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl p-4 sm:p-8 flex flex-col items-center animate-fade-in border border-gray-100">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 cursor-pointer p-1.5 rounded-full hover:bg-gray-100 transition-colors"
          >✕</button>
          <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mb-4">
            <Mail size={20} className="text-red-600" />
          </div>
          <h3 className="text-lg font-black text-gray-900 mb-1">Check your email</h3>
          <p className="text-xs text-gray-500 text-center mb-6">
            We sent a verification code to <strong>{verifyEmail}</strong>
          </p>

          {error && (
            <div className="w-full bg-red-50 text-red-600 text-xs rounded-xl p-3 mb-4 border border-red-100">
              {error}
            </div>
          )}
          {success && !loading && (
            <div className="w-full bg-emerald-50 text-emerald-700 text-xs rounded-xl p-3 mb-4 border border-emerald-100">
              {success}
            </div>
          )}

          <form onSubmit={handleVerifyCode} className="w-full space-y-4">
            <div>
              <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5 block">
                Verification Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="000000"
                maxLength={6}
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/[^0-9]/g, ""))}
                className="w-full text-center text-2xl font-bold tracking-[0.5em] px-4 py-3 rounded-2xl border border-gray-200 focus:outline-hidden focus:ring-2 focus:ring-red-600/50 focus:border-red-600 transition-colors text-gray-900"
                autoFocus
              />
            </div>
            <button
              type="submit"
              disabled={loading || verifyCode.length < 6}
              className="w-full py-3.5 bg-red-600 text-white font-semibold text-sm rounded-2xl hover:bg-red-700 transition-colors shadow-lg shadow-red-200 disabled:bg-gray-400 cursor-pointer flex justify-center items-center gap-2"
            >
              {loading ? "Verifying..." : "Verify Code"}
            </button>
          </form>

          <p className="text-xs text-gray-400 mt-4">
            Didn't get it?{" "}
            <button
              onClick={handleResendCode}
              disabled={loading}
              className="text-red-600 hover:text-red-700 font-bold cursor-pointer disabled:opacity-50"
            >
              Resend code
            </button>
          </p>

          <p className="text-xs text-gray-400 mt-2">
            Already verified?{" "}
            <button
              onClick={() => setNeedsVerification(false)}
              className="text-gray-600 hover:text-gray-800 underline cursor-pointer"
            >
              Sign in instead
            </button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div
        id="auth-card"
        className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl p-4 sm:p-8 flex flex-col items-center animate-fade-in border border-gray-100 my-8"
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
            {showForgot ? "Reset your password without the login form getting in your way." : isSignUp ? "Choose the permanent username other users will see and search." : "Log in to continue to your inbox, profile, and boards."}
          </p>
        </div>

        {/* Error Info Banner */}
        {error && !showForgot && (
          <div className="w-full bg-red-50 text-red-600 text-xs rounded-xl p-3 mb-4 leading-relaxed border border-red-100 flex gap-2">
            <div>
              <span className="font-semibold block">Login issue:</span>
              <span>{error}</span>
            </div>
          </div>
        )}

        {success && (
          <div className="w-full bg-emerald-50 text-emerald-700 text-xs rounded-xl p-3 mb-4 leading-relaxed border border-emerald-100 flex gap-2">
            <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block">Hi Photos account ready</span>
              <span>{success}</span>
            </div>
          </div>
        )}

        {/* Auth Provider Form */}
        {!showForgot && <form onSubmit={handleEmailAuth} className="w-full space-y-4">
          {isSignUp && (
            <>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-widest mb-1.5 pl-1">
                  Username
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                    <AtSign size={16} />
                  </span>
                  <input
                    id="auth-name-input"
                    type="text"
                    placeholder="your_public_username"
                    value={name}
                    onChange={(e) => setName(normalizeUsername(e.target.value))}
                    className="w-full pl-10 pr-4 py-3 rounded-2xl border border-gray-200 focus:outline-hidden focus:ring-2 focus:ring-red-600/50 focus:border-red-600 transition-colors text-sm text-gray-900"
                  />
                </div>
                <p className="mt-1 text-[10px] text-gray-400 pl-1">This username becomes your public display name and cannot be changed later.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 uppercase tracking-widest mb-1.5 pl-1">
                    Date of birth
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                      <CalendarDays size={16} />
                    </span>
                    <input
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="w-full pl-10 pr-3 py-3 rounded-2xl border border-gray-200 focus:outline-hidden focus:ring-2 focus:ring-red-600/50 focus:border-red-600 transition-colors text-sm text-gray-900"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 uppercase tracking-widest mb-1.5 pl-1">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full px-4 py-3 rounded-2xl border border-gray-200 focus:outline-hidden focus:ring-2 focus:ring-red-600/50 focus:border-red-600 transition-colors text-sm text-gray-900 bg-white"
                  >
                    <option value="">Select</option>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Non-binary">Non-binary</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-widest mb-1.5 pl-1">
                  Location
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                    <MapPin size={16} />
                  </span>
                  <input
                    type="text"
                    placeholder="City, country"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-2xl border border-gray-200 focus:outline-hidden focus:ring-2 focus:ring-red-600/50 focus:border-red-600 transition-colors text-sm text-gray-900"
                  />
                </div>
              </div>
            </>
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
          {!isSignUp && !showForgot && (
            <button type="button" onClick={() => { setShowForgot(true); setError(null); setSuccess(null); }} className="w-full text-center text-[11px] text-blue-600 hover:text-blue-800 font-bold cursor-pointer mt-2">
              Forgot password?
            </button>
          )}
        </form>}

        {/* Forgot password */}
        {!isSignUp && (
          <>
            {showForgot && (
              <form onSubmit={handleForgotPassword} className="w-full p-4 bg-gray-50 rounded-2xl border border-gray-200 space-y-3">
                <h4 className="text-xs font-bold text-gray-800">Reset Password</h4>
                <p className="text-[10px] text-gray-500">Enter your email and a new password.</p>
                <input
                  type="email" required placeholder="Your email" readOnly
                  value={email} className="w-full text-xs px-3 py-2 rounded-xl border border-gray-200 bg-gray-100 cursor-not-allowed"
                />
                <input
                  type="password" required placeholder="New password (min 6 chars)"
                  value={resetNewPw}
                  onChange={(e) => setResetNewPw(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-2 focus:ring-red-600/50"
                />
                <button type="submit" disabled={loading} className="w-full py-2.5 bg-blue-600 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50">{loading ? "Resetting..." : "Update Password"}</button>
                <button type="button" onClick={() => { setShowForgot(false); setResetNewPw(""); }} className="w-full text-[10px] text-gray-400 cursor-pointer">Back to Login</button>
              </form>
            )}
          </>
        )}

        {/* Local account notice */}
        {!showForgot && <div className="mt-5 flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 p-3 rounded-xl border border-emerald-100">
          <CheckCircle2 size={14} className="shrink-0" />
          <span>{isSignUp ? "Your username, birth date, gender, and location are saved once so your profile stays consistent everywhere." : "Sign in with the email and password you used to sign up. The built-in admin email can log in directly without creating an account."}</span>
        </div>}

        {/* Toggle Trigger */}
        {!showForgot && <button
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
        </button>}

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
