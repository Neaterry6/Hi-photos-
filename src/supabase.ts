import { createClient, SupabaseClient, User, AuthResponse } from "@supabase/supabase-js";
import { safeParseJson, safeStorage } from "./utils/browserStorage";

// Fallback values — empty forces local mock auth when Supabase project is unavailable
const _SUPABASE_URL = "";
const _SUPABASE_ANON_KEY = "";

const supabaseUrl = (import.meta.env.EXPO_PUBLIC_SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL || _SUPABASE_URL).replace(/\/$/, "");
const supabaseAnonKey = import.meta.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || _SUPABASE_ANON_KEY;

const LOCAL_CHANGE_EVENT = "hi-photos-local-db-change";

// REAL SUPABASE CLIENT
let supabase: SupabaseClient | null = null;

try {
  if (supabaseUrl && supabaseAnonKey) {
    supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    });
  }
} catch (err) {
  console.warn("Supabase client init failed, falling back to local storage:", err);
}

export const getSupabase = () => supabase;

// AUTH WRAPPER (backward-compatible)
export type SupabaseCompatUser = {
  uid: string;
  id: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  photoURL: string | null;
  isAnonymous: boolean;
  tenantId: string | null;
  providerData: { providerId?: string | null; email?: string | null }[];
};

// Auto-seed admin account on first load
const seedAdminAccount = () => {
  const adminEmail = "akewusholaabdulbakri101@gmail.com";
  const adminPassword = "temivzn11";
  try {
    const accounts = safeParseJson<Record<string, any>>(safeStorage.getItem("hi_photos_local_auth_accounts") || "{}", {});
    const normEmail = adminEmail.trim().toLowerCase();
    if (!accounts[normEmail]) {
      accounts[normEmail] = {
        id: "admin",
        email: normEmail,
        password: adminPassword,
        displayName: "Abdulbakri Admin (Hi Photos)",
        photoURL: "https://api.dicebear.com/7.x/adventurer/svg?seed=admin",
        isAdmin: true,
        isSuperAdmin: true,
      };
      safeStorage.setItem("hi_photos_local_auth_accounts", JSON.stringify(accounts));
    } else {
      accounts[normEmail] = {
        ...accounts[normEmail],
        id: "admin",
        email: normEmail,
        password: adminPassword,
        displayName: accounts[normEmail].displayName || "Abdulbakri Admin (Hi Photos)",
        photoURL: accounts[normEmail].photoURL || "https://api.dicebear.com/7.x/adventurer/svg?seed=admin",
        isAdmin: true,
        isSuperAdmin: true,
      };
      safeStorage.setItem("hi_photos_local_auth_accounts", JSON.stringify(accounts));
    }
  } catch {}
};

if (typeof window !== "undefined") seedAdminAccount();

const authListeners = new Set<(user: SupabaseCompatUser | null) => void | Promise<void>>();

const notifyAuth = () => {
  authListeners.forEach((handler) => handler(auth.currentUser));
};

const mapSupabaseUser = (user: User | null): SupabaseCompatUser | null => {
  if (!user) return null;
  return {
    uid: user.id,
    id: user.id,
    email: user.email || null,
    emailVerified: !!user.email_confirmed_at,
    displayName: user.user_metadata?.displayName || user.user_metadata?.full_name || user.email?.split("@")[0] || null,
    photoURL: user.user_metadata?.photoURL || user.user_metadata?.avatar_url || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.id}`,
    isAnonymous: user.is_anonymous || false,
    tenantId: null,
    providerData: user.identities?.map((id) => ({ providerId: (id as any).provider, email: (id as any).email })) || [],
  };
};

if (supabase) {
  supabase.auth.onAuthStateChange((_event, session) => {
    const mappedUser = mapSupabaseUser(session?.user || null);
    auth.currentUser = mappedUser;
    notifyAuth();
  });
}

export const auth = {
  currentUser: null as SupabaseCompatUser | null,

  onAuthStateChanged: (handler: (user: SupabaseCompatUser | null) => void) => {
    authListeners.add(handler);
    if (auth.currentUser) handler(auth.currentUser);
    return () => { authListeners.delete(handler); };
  },

  signUp: async (email: string, password: string, displayName?: string) => {
    if (!supabase) return mockSignUp(email, password, displayName);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            displayName: displayName || email.split("@")[0],
            full_name: displayName || email.split("@")[0],
            photoURL: `https://api.dicebear.com/7.x/adventurer/svg?seed=${email.split("@")[0]}`,
          },
        },
      });
      if (error) throw error;
      if (data.user) {
        mirrorLocalAuthAccount(email, password, displayName || data.user.user_metadata?.displayName || data.user.email?.split("@")[0], data.user.id, data.user.user_metadata?.photoURL);
      }
      return { user: data.user, session: data.session };
    } catch (err) {
      console.error("Sign up failed:", err);
      throw err instanceof Error ? err : new Error("Sign up failed. Please check your connection and try again.");
    }
  },

  signIn: async (email: string, password: string) => {
    if (!supabase) return mockSignIn(email, password);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.user) {
        mirrorLocalAuthAccount(email, password, data.user.user_metadata?.displayName || data.user.email?.split("@")[0], data.user.id, data.user.user_metadata?.photoURL);
        saveLastSession(email, password, data.user.user_metadata?.displayName || data.user.email?.split("@")[0], data.user.id);
      }
      return { user: data.user, session: data.session };
    } catch (err) {
      console.error("Sign in failed:", err);
      throw err instanceof Error ? err : new Error("Sign in failed. Please check your credentials and try again.");
    }
  },

  signOut: async () => {
    if (supabase) await supabase.auth.signOut();
    else mockSignOut();
    auth.currentUser = null;
    notifyAuth();
  },

  sendEmailVerification: async () => {
    if (!supabase || !auth.currentUser?.email) return;
    const { error } = await supabase.auth.resend({ type: "signup", email: auth.currentUser.email });
    if (error) throw error;
  },

  updateProfile: async (updates: { displayName?: string; photoURL?: string }) => {
    if (!supabase) return;
    const { error } = await supabase.auth.updateUser({ data: updates });
    if (error) throw error;
  },

  // Email OTP verification
  verifyOtp: async (email: string, token: string) => {
    if (!supabase) throw new Error("Supabase not available for OTP verification");
    const { data, error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: "email",
    });
    if (error) throw error;
    return data;
  },

  signInWithOtp: async (email: string) => {
    if (!supabase) throw new Error("Supabase not available for OTP sign in");
    const { data, error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    if (error) throw error;
    return data;
  },

  // Password reset
  resetPassword: async (email: string, newPassword: string) => {
    if (!supabase) {
      // Mock: update password in local accounts
      const normalizedEmail = email.trim().toLowerCase();
      const readLocalAccountsFn = () => safeParseJson(safeStorage.getItem("hi_photos_local_auth_accounts") || "{}", {});
      const accounts = readLocalAccountsFn();
      if (!accounts[normalizedEmail]) throw new Error("No account found with this email");
      accounts[normalizedEmail].password = newPassword;
      safeStorage.setItem("hi_photos_local_auth_accounts", JSON.stringify(accounts));
      return;
    }
    // For real Supabase: send password reset email via Supabase
    // Since SMTP might not be configured, we update the password directly via admin API
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) throw error;
    return data;
  },
};

// Local session persistence fallback — restores session from localStorage when Supabase session expires
const LAST_SESSION_KEY = "hi_photos_last_session";
const saveLastSession = (email: string, password: string, displayName?: string, userId?: string) => {
  try { safeStorage.setItem(LAST_SESSION_KEY, JSON.stringify({ email, password, displayName, userId, ts: Date.now() })); } catch {}
};
const restoreLastSession = async () => {
  try {
    // Try LAST_SESSION_KEY first, then fall back to existing SESSION_KEY
    let raw = safeStorage.getItem(LAST_SESSION_KEY);
    let data: any = raw ? JSON.parse(raw) : null;
    if (!data?.email || !data?.password) {
      raw = safeStorage.getItem(SESSION_KEY);
      data = raw ? JSON.parse(raw) : null;
    }
    if (!data?.email || !data?.password) return;
    if (data.ts && Date.now() - data.ts > 30 * 24 * 60 * 60 * 1000) { safeStorage.removeItem(LAST_SESSION_KEY); return; }
    const result = await auth.signIn(data.email, data.password);
    if (result?.user) console.info("Session restored from local fallback for:", data.email);
  } catch (err) {
    console.warn("Local session restore failed:", err);
  }
};

if (supabase) {
  void supabase.auth.getSession().then(({ data }) => {
    auth.currentUser = mapSupabaseUser(data.session?.user || null);
    notifyAuth();
    if (!data.session) restoreLastSession();
  }).catch((err) => {
    console.warn("Supabase session restore failed:", err);
    restoreLastSession();
  });
} else {
  restoreLastSession();
}

// LOCAL STORAGE MOCK DB (backward-compatible fallback)
const TABLE_PREFIX = "hi_photos_local_table_";

type Ref = { table: string; id?: string; constraints?: Constraint[] };
type Constraint = 
  | { type: "where"; field: string; op: string; value: unknown }
  | { type: "orderBy"; field: string; direction?: "asc" | "desc" }
  | { type: "limit"; count: number };

const tableKey = (table: string) => `${TABLE_PREFIX}${table}`;
const readTable = (table: string): Record<string, any>[] => {
  try { return JSON.parse(safeStorage.getItem(tableKey(table)) || "[]"); }
  catch { return []; }
};
const writeTable = (table: string, rows: Record<string, any>[]) => {
  safeStorage.setItem(tableKey(table), JSON.stringify(rows));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(LOCAL_CHANGE_EVENT, { detail: { table } }));
  }
};

export const where = (field: string, op: string, value: unknown): Constraint => ({ type: "where", field, op, value });
export const orderBy = (field: string, direction: "asc" | "desc" = "asc"): Constraint => ({ type: "orderBy", field, direction });
export const query = (ref: Ref, ...constraints: Constraint[]): Ref => ({ ...ref, constraints: [...(ref.constraints || []), ...constraints] });

// Firestore-compatible doc: accepts variable args
// doc(db, "collection", "id") or doc(db, "collection", "id", "subcollection", "subid")
// also: doc(ref, "id")
export function doc(refOrDb: any, colOrId: string, id?: string, ...rest: string[]): Ref {
  if (id) {
    // Build key from all path segments
    const tablePath = rest.length > 0 ? `${colOrId}_${id}_${rest.join("_")}` : colOrId;
    return { table: tablePath, id: id || colOrId };
  }
  return { ...refOrDb, id: colOrId };
}

export const collection = (refOrDb: any, table?: string, ...rest: string[]): Ref => ({ table: table || refOrDb.toString(), constraints: [] });

const snapshotFromRows = (rows: any[]) => ({
  forEach: (fn: (doc: { id: string; data: () => any; exists: () => boolean }) => void) => {
    rows.forEach((row) => fn({ id: row.id, data: () => ({ ...row }), exists: () => true }));
  },
  docs: rows.map((row) => ({ id: row.id, data: () => ({ ...row }), exists: () => true })),
  size: rows.length,
  empty: rows.length === 0,
});

// Single doc result with callable exists()
const singleDocResult = (row: any | null) => ({
  id: row?.id,
  data: () => ({ ...row }),
  exists: () => !!row,
});

const rowsForRef = (ref: Ref) => {
  let rows = readTable(ref.table);
  (ref.constraints || []).forEach((constraint) => {
    if (constraint.type === "where" && constraint.op === "==") {
      rows = rows.filter((row) => {
        const rowVal = String(row[constraint.field] || "");
        const searchVal = String(constraint.value || "");
        return rowVal.toLowerCase() === searchVal.toLowerCase() || row[constraint.field] === constraint.value;
      });
    } else if (constraint.type === "orderBy") {
      const dir = constraint.direction === "desc" ? -1 : 1;
      rows = [...rows].sort((a, b) => {
        const valA = a[constraint.field] || "";
        const valB = b[constraint.field] || "";
        return String(valA).localeCompare(String(valB)) * dir;
      });
    }
  });
  return rows;
};

export const setDoc = async (ref: Ref, data: Record<string, any>, options?: { merge?: boolean }) => {
  const rows = readTable(ref.table);
  const existingIdx = rows.findIndex((row) => row.id === ref.id);
  const existingRow = existingIdx >= 0 ? rows[existingIdx] : {};
  const row = options?.merge ? { ...existingRow, ...data, id: ref.id } : { ...data, id: ref.id };
  if (existingIdx >= 0) rows[existingIdx] = row;
  else rows.push(row);
  writeTable(ref.table, rows);

  if (supabase) {
    try { await supabase.from(ref.table).upsert(row).maybeSingle(); }
    catch { /* local fallback */ }
  }
};

export const getDoc = async (ref: Ref) => {
  const rows = rowsForRef(ref);
  return singleDocResult(rows[0] || null);
};

export const getDocs = async (ref: Ref) => snapshotFromRows(rowsForRef(ref));

export const addDoc = async (ref: Ref, data: Record<string, any>) => {
  const id = data.id || `${ref.table}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  await setDoc({ ...ref, id }, { ...data, id });
  return { id };
};

export const onSnapshot = (ref: Ref, next: (snapshot: ReturnType<typeof snapshotFromRows>) => void, error?: (err: unknown) => void) => {
  let active = true;
  const emit = () => {
    try { if (active) next(snapshotFromRows(rowsForRef(ref))); }
    catch (err) { if (active) error?.(err); }
  };
  emit();
  const handleLocalChange = (event: Event) => {
    const table = (event as CustomEvent<{ table?: string }>).detail?.table;
    if (!table || table === ref.table) emit();
  };
  const handleStorage = (event: StorageEvent) => {
    if (event.key === tableKey(ref.table)) emit();
  };
  if (typeof window !== "undefined") {
    window.addEventListener(LOCAL_CHANGE_EVENT, handleLocalChange);
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    active = false;
    if (typeof window !== "undefined") {
      window.removeEventListener(LOCAL_CHANGE_EVENT, handleLocalChange);
      window.removeEventListener("storage", handleStorage);
    }
  };
};

// MOCK AUTH FALLBACKS
const LOCAL_AUTH_ACCOUNTS_KEY = "hi_photos_local_auth_accounts";
const SESSION_KEY = "hi_photos_supabase_session";
const ADMIN_EMAIL = "akewusholaabdulbakri101@gmail.com";
const ADMIN_PASSWORD = "temivzn11";

type StoredLocalAccount = {
  id: string;
  email: string;
  password: string;
  displayName: string;
  photoURL: string;
  isAdmin?: boolean;
};

const readLocalAccounts = (): Record<string, StoredLocalAccount> =>
  safeParseJson(safeStorage.getItem(LOCAL_AUTH_ACCOUNTS_KEY) || "{}", {});

const writeLocalAccounts = (accounts: Record<string, StoredLocalAccount>) => {
  safeStorage.setItem(LOCAL_AUTH_ACCOUNTS_KEY, JSON.stringify(accounts));
};

const mirrorLocalAuthAccount = (email: string, password: string, displayName?: string, id?: string, photoURL?: string) => {
  const normalizedEmail = email.trim().toLowerCase();
  const accounts = readLocalAccounts();
  accounts[normalizedEmail] = {
    ...(accounts[normalizedEmail] || {}),
    id: id || accounts[normalizedEmail]?.id || (normalizedEmail === ADMIN_EMAIL ? "admin" : `local_${normalizedEmail.replace(/[^a-z0-9]/g, "_")}`),
    email: normalizedEmail,
    password,
    displayName: displayName || accounts[normalizedEmail]?.displayName || normalizedEmail.split("@")[0],
    photoURL: photoURL || accounts[normalizedEmail]?.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${normalizedEmail.split("@")[0]}`
  };
  writeLocalAccounts(accounts);
  safeStorage.setItem(SESSION_KEY, JSON.stringify(accounts[normalizedEmail]));
};

const localAccountToCompatUser = (account: Partial<StoredLocalAccount> | null): SupabaseCompatUser | null => {
  if (!account?.email) return null;
  const normalizedEmail = account.email.trim().toLowerCase();
  const storedAccount = readLocalAccounts()[normalizedEmail];
  const resolvedAccount = { ...storedAccount, ...account };
  const fallbackId = normalizedEmail === ADMIN_EMAIL ? "admin" : `local_${normalizedEmail.replace(/[^a-z0-9]/g, "_")}`;

  return {
    uid: resolvedAccount.id || fallbackId,
    id: resolvedAccount.id || fallbackId,
    email: normalizedEmail,
    emailVerified: true,
    displayName: resolvedAccount.displayName || normalizedEmail.split("@")[0],
    photoURL: resolvedAccount.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${resolvedAccount.id || fallbackId}`,
    isAnonymous: false,
    tenantId: null,
    providerData: [{ providerId: "local", email: normalizedEmail }],
  };
};

function restoreStoredLocalAuthSession(): SupabaseCompatUser | null {
  const storedSession = safeParseJson<Partial<StoredLocalAccount> | null>(safeStorage.getItem(SESSION_KEY) || "null", null);
  return localAccountToCompatUser(storedSession);
}

if (!supabase) {
  auth.currentUser = restoreStoredLocalAuthSession();
  notifyAuth();
}

const mockSignUp = async (email: string, password: string, displayName?: string) => {
  const accounts = readLocalAccounts();
  const normalizedEmail = email.trim().toLowerCase();
  if (accounts[normalizedEmail]) throw new Error("User already registered");
  
  const account: StoredLocalAccount = {
    id: `local_${normalizedEmail.replace(/[^a-z0-9]/g, "_")}`,
    email: normalizedEmail,
    password,
    displayName: displayName || normalizedEmail.split("@")[0],
    photoURL: `https://api.dicebear.com/7.x/adventurer/svg?seed=${normalizedEmail.split("@")[0]}`,
  };
  accounts[normalizedEmail] = account;
  writeLocalAccounts(accounts);

  // Register with server so admin can see this user
  fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: account.id, email: account.email, displayName: account.displayName, photoURL: account.photoURL }),
  }).catch(() => {});

  const user: User = {
    id: account.id,
    email: account.email,
    email_confirmed_at: new Date().toISOString(),
    user_metadata: { displayName: account.displayName, photoURL: account.photoURL },
    app_metadata: {},
    aud: "authenticated",
    created_at: new Date().toISOString(),
    role: "",
    identities: [{ id: account.id, provider: "email", email: account.email, created_at: new Date().toISOString(), identity_data: {}, last_sign_in_at: null, updated_at: new Date().toISOString() }],
    is_anonymous: false,
  } as unknown as User;

  safeStorage.setItem(SESSION_KEY, JSON.stringify(account));
  const mapped = mapSupabaseUser(user);
  if (mapped) { auth.currentUser = mapped; notifyAuth(); }
  return { user, session: null };
};

const mockSignIn = async (email: string, password: string) => {
  const normalizedEmail = email.trim().toLowerCase();
  
  if (normalizedEmail === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
    const user: User = { id: "admin", email: ADMIN_EMAIL, email_confirmed_at: new Date().toISOString(), user_metadata: { displayName: "Abdulbakri Admin (Hi Photos)", isAdmin: true }, app_metadata: {}, aud: "authenticated", created_at: new Date().toISOString(), role: "", identities: [{ id: "admin", provider: "email", email: ADMIN_EMAIL, created_at: new Date().toISOString(), identity_data: {}, last_sign_in_at: null, updated_at: new Date().toISOString() }], is_anonymous: false } as unknown as User;
    safeStorage.setItem(SESSION_KEY, JSON.stringify({ email: ADMIN_EMAIL, isAdmin: true, password: ADMIN_PASSWORD }));
    const mapped = mapSupabaseUser(user);
    if (mapped) { auth.currentUser = mapped; notifyAuth(); }
    return { user, session: null };
  }

  const accounts = readLocalAccounts();
  const account = accounts[normalizedEmail];
  if (!account || account.password !== password) throw new Error("Invalid login credentials");

  const user: User = { id: account.id, email: account.email, email_confirmed_at: new Date().toISOString(), user_metadata: { displayName: account.displayName, photoURL: account.photoURL }, app_metadata: {}, aud: "authenticated", created_at: new Date().toISOString(), role: "", identities: [{ id: account.id, provider: "email", email: account.email, created_at: new Date().toISOString(), identity_data: {}, last_sign_in_at: null, updated_at: new Date().toISOString() }], is_anonymous: false } as unknown as User;
  safeStorage.setItem(SESSION_KEY, JSON.stringify(account));
  const mapped = mapSupabaseUser(user);
  if (mapped) { auth.currentUser = mapped; notifyAuth(); }
  return { user, session: null };
};

const mockSignOut = () => {
  safeStorage.removeItem(SESSION_KEY);
};


// Bridge Firebase Authentication users into the app's existing auth facade.
// Google/Firebase auth and the legacy Supabase-compatible facade must expose
// the same current user to App.tsx, otherwise Firebase login succeeds while
// the profile layer still thinks the visitor is signed out.
export const setExternalAuthUser = (externalUser: {
  uid: string;
  id?: string;
  email?: string | null;
  emailVerified?: boolean;
  displayName?: string | null;
  photoURL?: string | null;
  providerData?: { providerId?: string | null; email?: string | null }[];
  isAdmin?: boolean;
}) => {
  const providerData = externalUser.providerData || [{ providerId: "firebase", email: externalUser.email || null }];
  auth.currentUser = {
    uid: externalUser.uid,
    id: externalUser.id || externalUser.uid,
    email: externalUser.email || null,
    emailVerified: !!externalUser.emailVerified,
    displayName: externalUser.displayName || externalUser.email?.split("@")[0] || null,
    photoURL: externalUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${externalUser.uid}`,
    isAnonymous: false,
    tenantId: null,
    providerData,
  };
  notifyAuth();
};

export const clearExternalAuthUser = () => {
  const current = auth.currentUser;
  const isFirebaseUser = !!current?.providerData?.some(
    (provider) => provider.providerId === "google.com" || provider.providerId === "firebase"
  );
  if (isFirebaseUser) {
    auth.currentUser = null;
    notifyAuth();
  }
};

export const db = "local_db";

export const sendEmailVerification = auth.sendEmailVerification.bind(auth);
export const verifyOtp = auth.verifyOtp.bind(auth);
export const signInWithOtp = auth.signInWithOtp.bind(auth);
export const resetPassword = auth.resetPassword.bind(auth);

export const removeLocalAccount = (email: string) => {
  const normalizedEmail = email.trim().toLowerCase();
  const accounts = readLocalAccounts();
  delete accounts[normalizedEmail];
  writeLocalAccounts(accounts);
};

export const getStoredLocalAuthUsers = () => {
  const accounts = readLocalAccounts();
  return Object.values(accounts).map((account) => ({
    id: account.id,
    displayName: account.displayName,
    photoURL: account.photoURL,
    email: account.email,
    authProvider: "local",
    emailVerified: true,
    createdAt: new Date().toISOString(),
  }));
};

// Backward-compatibility exports for App.tsx
export const onAuthStateChanged = (authObjOrHandler: any, handler?: any) => {
  const actualHandler = handler || authObjOrHandler;
  return auth.onAuthStateChanged(actualHandler);
};
export const signOut = auth.signOut.bind(auth);

export const updateDoc = async (ref: Ref, data: Record<string, any>) => {
  await setDoc(ref, data, { merge: true });
};

export const deleteDoc = async (ref: Ref) => {
  const rows = readTable(ref.table);
  writeTable(ref.table, rows.filter((row) => row.id !== ref.id));
  if (supabase) {
    try { await supabase.from(ref.table).delete().eq("id", ref.id || ""); }
    catch { /* silent */ }
  }
};

export const limit = (count: number) => ({ type: "limit", count } as Constraint);

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export function handleSupabaseError(error: unknown, operationType: OperationType, path: string | null) {
  console.error("Data operation exception:", { error, operationType, path });
  throw error instanceof Error ? error : new Error(String(error));
}


// Missing exports for AuthModal.tsx, PinDetailModal.tsx, AdminDashboard.tsx etc.
export const signInWithEmailAndPassword = async (_auth: any, email: string, password: string) => {
  const result = await auth.signIn(email, password);
  const user = result?.user;
  if (!user) throw new Error("Sign in failed - no user returned");
  const fbUser = {
    uid: user.id,
    email: user.email,
    emailVerified: !!user.email_confirmed_at,
    providerData: (user.identities || []).map((id: any) => ({ providerId: id.provider, email: id.email })),
    displayName: user.user_metadata?.displayName || user.email?.split("@")[0] || null,
    photoURL: user.user_metadata?.photoURL || user.user_metadata?.avatar_url || "",
  } as any;
  return { user: fbUser, session: result?.session };
};
export const createUserWithEmailAndPassword = async (_auth: any, email: string, password: string, displayName?: string) => {
  const result = await auth.signUp(email, password, displayName);
  const user = result?.user;
  if (!user) throw new Error("Sign up failed - no user returned");
  const fbUser = {
    uid: user.id,
    email: user.email,
    emailVerified: !!user.email_confirmed_at,
    providerData: (user.identities || []).map((id: any) => ({ providerId: id.provider, email: id.email })),
    displayName: user.user_metadata?.displayName || user.email?.split("@")[0] || null,
    photoURL: user.user_metadata?.photoURL || user.user_metadata?.avatar_url || "",
  } as any;
  return { user: fbUser, session: result?.session };
};
export const updateProfile = async (_firebaseUser: any, updates: { displayName?: string; photoURL?: string }) => {
  await auth.updateProfile(updates);
};

// query overloads for multi-arg Firestore style: query(collection(db, "table"), where(...), orderBy(...), limit(...))
// Already supported via spread.

// deleteField mock
export const deleteField = () => undefined;

// serverTimestamp mock
export const serverTimestamp = () => new Date().toISOString();

// arrayUnion / arrayRemove simulators
export const arrayUnion = (...items: any[]) => items;
export const arrayRemove = (...items: any[]) => items;

// Timestamp class mock
export class Timestamp {
  constructor(public seconds: number, public nanoseconds: number) {}
  static now() { return new Timestamp(Math.floor(Date.now() / 1000), 0); }
  static fromDate(date: Date) { return new Timestamp(Math.floor(date.getTime() / 1000), 0); }
  toDate() { return new Date(this.seconds * 1000); }
  toMillis() { return this.seconds * 1000; }
}

// FieldValue mock
export const FieldValue = {
  serverTimestamp: () => new Date().toISOString(),
  delete: () => undefined,
  arrayUnion: (...items: any[]) => items,
  arrayRemove: (...items: any[]) => items,
};

// enableMultiTabIndexedDbPersistence mock
export const enableMultiTabIndexedDbPersistence = async () => {};

// connectFirestoreEmulator mock
export const connectFirestoreEmulator = () => {};
