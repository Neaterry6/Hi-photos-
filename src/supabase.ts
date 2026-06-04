import { safeParseJson, safeStorage } from "./utils/browserStorage";

const SESSION_KEY = "hi_photos_supabase_session";
const LEGACY_SESSION_KEY = "hi_photos_local_session";
const LOCAL_AUTH_ACCOUNTS_KEY = "hi_photos_local_auth_accounts";
const ADMIN_EMAIL = "akewusholaabdulbakri101@gmail.com";
const ADMIN_PASSWORD = "Makemoney@11";
const TABLE_PREFIX = "hi_photos_local_table_";
const LOCAL_CHANGE_EVENT = "hi-photos-local-db-change";
const LOCAL_AUTH_CHANGE_EVENT = "hi-photos-local-auth-change";

const supabaseUrl = (import.meta.env.EXPO_PUBLIC_SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
const supabaseAnonKey = import.meta.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || "";

type SupabaseAuthUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: Record<string, any>;
  identities?: { provider?: string }[];
  app_metadata?: Record<string, any>;
};

type StoredSession = {
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  provider?: "supabase" | "local" | "admin";
  user: SupabaseAuthUser;
};

type StoredLocalAccount = {
  id: string;
  email: string;
  password: string;
  displayName: string;
  photoURL: string;
  isAdmin?: boolean;
};

type AuthResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: SupabaseAuthUser;
  error?: string;
  error_description?: string;
  msg?: string;
  message?: string;
};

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

const authListeners = new Set<(user: SupabaseCompatUser | null) => void | Promise<void>>();

const safeParse = <T,>(value: string | null, fallback: T): T => {
  if (!value) return fallback;
  try {
    return safeParseJson<T>(value, fallback);
  } catch {
    return fallback;
  }
};

const assertSupabaseConfig = () => {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error("Supabase auth is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to your environment.");
  }
};

const readSession = (): StoredSession | null => safeParse<StoredSession | null>(safeStorage.getItem(SESSION_KEY), null);

const writeSession = (session: StoredSession | null) => {
  if (!session) {
    safeStorage.removeItem(SESSION_KEY);
    safeStorage.removeItem(LEGACY_SESSION_KEY);
    return;
  }
  safeStorage.setItem(SESSION_KEY, JSON.stringify(session));
};

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const localAccountId = (email: string) => `local_${normalizeEmail(email).replace(/[^a-z0-9]/g, "_")}`;

const readLocalAccounts = (): Record<string, StoredLocalAccount> => (
  safeParse<Record<string, StoredLocalAccount>>(safeStorage.getItem(LOCAL_AUTH_ACCOUNTS_KEY), {})
);

const writeLocalAccounts = (accounts: Record<string, StoredLocalAccount>) => {
  safeStorage.setItem(LOCAL_AUTH_ACCOUNTS_KEY, JSON.stringify(accounts));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(LOCAL_AUTH_CHANGE_EVENT));
    window.dispatchEvent(new CustomEvent(LOCAL_CHANGE_EVENT, { detail: { table: "users" } }));
  }
};

const adminAccount = (): StoredLocalAccount => ({
  id: "admin",
  email: ADMIN_EMAIL,
  password: ADMIN_PASSWORD,
  displayName: "Abdulbakri Admin (Hi Photos)",
  photoURL: "https://api.dicebear.com/7.x/adventurer/svg?seed=admin",
  isAdmin: true,
});

const toLocalAuthUser = (account: StoredLocalAccount): SupabaseAuthUser => ({
  id: account.id,
  email: account.email,
  email_confirmed_at: new Date().toISOString(),
  confirmed_at: new Date().toISOString(),
  identities: [{ provider: account.isAdmin ? "admin" : "local" }],
  app_metadata: { provider: account.isAdmin ? "admin" : "local" },
  user_metadata: {
    displayName: account.displayName,
    full_name: account.displayName,
    photoURL: account.photoURL,
    avatar_url: account.photoURL,
    isAdmin: account.isAdmin,
  },
});

const writeLocalSession = (account: StoredLocalAccount, provider: "local" | "admin" = account.isAdmin ? "admin" : "local") => {
  const session: StoredSession = {
    access_token: `${provider}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
    provider,
    user: toLocalAuthUser(account),
  };
  writeSession(session);
  auth.currentUser = toCompatUser(session.user);
  notifyAuth();
  return session;
};

const saveLocalAccount = (email: string, password: string, displayName?: string): StoredLocalAccount => {
  const normalizedEmail = normalizeEmail(email);
  const existing = readLocalAccounts();
  const account: StoredLocalAccount = {
    ...(existing[normalizedEmail] || {}),
    id: existing[normalizedEmail]?.id || localAccountId(normalizedEmail),
    email: normalizedEmail,
    password,
    displayName: displayName || existing[normalizedEmail]?.displayName || normalizedEmail.split("@")[0],
    photoURL: existing[normalizedEmail]?.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${localAccountId(normalizedEmail)}`,
  };
  existing[normalizedEmail] = account;
  writeLocalAccounts(existing);
  return account;
};

const getMatchingLocalAccount = (email: string, password: string): StoredLocalAccount | null => {
  const normalizedEmail = normalizeEmail(email);
  if (normalizedEmail === ADMIN_EMAIL && password === ADMIN_PASSWORD) return adminAccount();
  const account = readLocalAccounts()[normalizedEmail];
  return account && account.password === password ? account : null;
};

export const getStoredLocalAuthUsers = () => {
  const accounts = readLocalAccounts();
  const localUsers = Object.values(accounts).map((account) => ({
    id: account.id,
    displayName: account.displayName,
    photoURL: account.photoURL,
    email: account.email,
    authProvider: account.isAdmin ? "admin" : "local",
    emailVerified: true,
    createdAt: new Date().toISOString(),
    isAdmin: account.isAdmin || account.email === ADMIN_EMAIL,
    isSuperAdmin: account.email === ADMIN_EMAIL,
    isVerified: account.isAdmin || account.email === ADMIN_EMAIL,
  }));
  const admin = adminAccount();
  if (!localUsers.some((account) => account.id === admin.id)) {
    localUsers.unshift({
      id: admin.id,
      displayName: admin.displayName,
      photoURL: admin.photoURL,
      email: admin.email,
      authProvider: "admin",
      emailVerified: true,
      createdAt: new Date().toISOString(),
      isAdmin: true,
      isSuperAdmin: true,
      isVerified: true,
    });
  }
  return localUsers;
};

const authHeaders = (accessToken?: string) => ({
  apikey: supabaseAnonKey,
  Authorization: `Bearer ${accessToken || supabaseAnonKey}`,
  "Content-Type": "application/json",
});

const getAuthErrorMessage = (payload: AuthResponse, fallback: string) => (
  payload.error_description || payload.msg || payload.message || payload.error || fallback
);

const requestAuth = async <T extends AuthResponse>(path: string, init: RequestInit = {}, accessToken?: string): Promise<T> => {
  assertSupabaseConfig();
  const response = await fetch(`${supabaseUrl}/auth/v1${path}`, {
    ...init,
    headers: {
      ...authHeaders(accessToken),
      ...(init.headers || {}),
    },
  });

  const text = await response.text();
  const payload = text ? safeParse<T>(text, {} as T) : ({} as T);

  if (!response.ok) {
    throw new Error(getAuthErrorMessage(payload, "Supabase authentication request failed."));
  }

  return payload;
};

const sessionFromAuthResponse = (payload: AuthResponse): StoredSession => {
  if (!payload.access_token || !payload.user) {
    throw new Error("Supabase did not return a complete auth session.");
  }

  return {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: payload.expires_in ? Math.floor(Date.now() / 1000) + payload.expires_in : undefined,
    user: payload.user,
  };
};

const toCompatUser = (user: SupabaseAuthUser | null | undefined): SupabaseCompatUser | null => {
  if (!user) return null;
  const metadata = user.user_metadata || {};
  return {
    uid: user.id,
    id: user.id,
    email: user.email || null,
    emailVerified: Boolean(user.email_confirmed_at || user.confirmed_at),
    displayName: metadata.displayName || metadata.full_name || metadata.name || null,
    photoURL: metadata.photoURL || metadata.avatar_url || null,
    isAnonymous: false,
    tenantId: null,
    providerData: (user.identities || [{ provider: "email" }]).map(identity => ({
      providerId: identity.provider,
      email: user.email || null,
    })),
  };
};

export const auth: { currentUser: SupabaseCompatUser | null } = { currentUser: toCompatUser(readSession()?.user) };

const notifyAuth = () => {
  authListeners.forEach(listener => void listener(auth.currentUser));
};

const refreshCurrentUser = async () => {
  const session = readSession();
  if (!session?.access_token) return null;
  if (session.provider === "local" || session.provider === "admin") {
    auth.currentUser = toCompatUser(session.user);
    return auth.currentUser;
  }

  try {
    const user = await requestAuth<SupabaseAuthUser & AuthResponse>("/user", { method: "GET" }, session.access_token);
    const nextSession = { ...session, user };
    writeSession(nextSession);
    auth.currentUser = toCompatUser(user);
    return auth.currentUser;
  } catch (error) {
    console.warn("Unable to refresh Supabase auth user:", error);
    writeSession(null);
    auth.currentUser = null;
    return null;
  }
};

export const onAuthStateChanged = (
  _auth: typeof auth,
  callback: (user: SupabaseCompatUser | null) => void | Promise<void>
) => {
  authListeners.add(callback);
  void callback(auth.currentUser);
  void refreshCurrentUser().then(user => {
    if (authListeners.has(callback)) void callback(user);
  });
  return () => {
    authListeners.delete(callback);
  };
};

export const signOut = async (_auth: typeof auth) => {
  const session = readSession();
  if (session?.access_token && session.provider !== "local" && session.provider !== "admin") {
    try {
      await requestAuth<AuthResponse>("/logout", { method: "POST" }, session.access_token);
    } catch (error) {
      console.warn("Supabase logout request failed; clearing local session anyway:", error);
    }
  }
  writeSession(null);
  auth.currentUser = null;
  notifyAuth();
};

export const signInWithEmailAndPassword = async (_auth: typeof auth, email: string, password: string) => {
  const localAccount = getMatchingLocalAccount(email, password);
  if (localAccount?.isAdmin) {
    const session = writeLocalSession(localAccount, "admin");
    return { user: auth.currentUser, session };
  }

  try {
    const payload = await requestAuth<AuthResponse>("/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email: normalizeEmail(email), password }),
    });
    const session = sessionFromAuthResponse(payload);
    writeSession({ ...session, provider: "supabase" });
    auth.currentUser = toCompatUser(session.user);
    notifyAuth();
    return { user: auth.currentUser, session };
  } catch (error) {
    if (localAccount) {
      const session = writeLocalSession(localAccount);
      return { user: auth.currentUser, session };
    }
    throw error;
  }
};

export const createUserWithEmailAndPassword = async (_auth: typeof auth, email: string, password: string, displayName?: string) => {
  if (password.length < 6) throw new Error("The password must be at least 6 characters.");

  const localAccount = saveLocalAccount(email, password, displayName);

  try {
    const payload = await requestAuth<AuthResponse>("/signup", {
      method: "POST",
      body: JSON.stringify({
        email: normalizeEmail(email),
        password,
        data: {
          displayName: displayName || normalizeEmail(email).split("@")[0],
          full_name: displayName || normalizeEmail(email).split("@")[0],
        },
      }),
    });

    const session = payload.access_token && payload.user ? sessionFromAuthResponse(payload) : null;
    if (session) {
      writeSession({ ...session, provider: "supabase" });
      auth.currentUser = toCompatUser(session.user);
      notifyAuth();
      return { user: auth.currentUser, session };
    }
  } catch (error) {
    console.warn("Supabase signup unavailable; using local Hi Photos account fallback:", error);
  }

  const session = writeLocalSession(localAccount);
  return { user: auth.currentUser, session };
};

export const updateProfile = async (user: SupabaseCompatUser | null, profile: { displayName?: string; photoURL?: string }) => {
  if (!user) throw new Error("No authenticated user available to update.");
  const session = readSession();
  if (!session?.access_token) throw new Error("No Supabase session available to update.");
  if (session.provider === "local" || session.provider === "admin") {
    const nextUser: SupabaseAuthUser = {
      ...session.user,
      user_metadata: {
        ...(session.user.user_metadata || {}),
        displayName: profile.displayName ?? user.displayName,
        full_name: profile.displayName ?? user.displayName,
        photoURL: profile.photoURL ?? user.photoURL,
        avatar_url: profile.photoURL ?? user.photoURL,
      },
    };
    writeSession({ ...session, user: nextUser });
    auth.currentUser = toCompatUser(nextUser);
    notifyAuth();
    return;
  }

  const payload = await requestAuth<SupabaseAuthUser & AuthResponse>("/user", {
    method: "PUT",
    body: JSON.stringify({
      data: {
        displayName: profile.displayName ?? user.displayName,
        full_name: profile.displayName ?? user.displayName,
        photoURL: profile.photoURL ?? user.photoURL,
        avatar_url: profile.photoURL ?? user.photoURL,
      },
    }),
  }, session.access_token);

  const nextSession = { ...session, user: payload };
  writeSession(nextSession);
  auth.currentUser = toCompatUser(payload);
  notifyAuth();
};

type Constraint =
  | { type: "where"; field: string; op: string; value: unknown }
  | { type: "orderBy"; field: string; direction?: "asc" | "desc" }
  | { type: "limit"; count: number };

type Ref = { path: string[]; table: string; id?: string; parentFilters: Record<string, unknown>; constraints: Constraint[] };

export const db = { provider: "localStorage" };

const tableForPath = (path: string[]) => {
  if (path.length >= 4 && path[0] === "pins" && path[2] === "comments") return "pin_comments";
  if (path.length >= 4 && path[0] === "users" && path[2] === "private") return "user_private_info";
  return path[0];
};

const parentFiltersForPath = (path: string[]) => {
  if (path.length >= 3 && path[0] === "pins" && path[2] === "comments") return { pinId: path[1] };
  if (path.length >= 3 && path[0] === "users" && path[2] === "private") return { userId: path[1] };
  return {};
};

export const collection = (_dbOrRef: unknown, ...segments: string[]): Ref => ({
  path: segments,
  table: tableForPath(segments),
  parentFilters: parentFiltersForPath(segments),
  constraints: [],
});

const documentIdForPath = (segments: string[]) => {
  if (segments.length >= 4 && segments[0] === "users" && segments[2] === "private") return `${segments[1]}_${segments[segments.length - 1]}`;
  return segments[segments.length - 1];
};

export const doc = (_dbOrRef: unknown, ...segments: string[]): Ref => ({
  path: segments,
  table: tableForPath(segments),
  id: documentIdForPath(segments),
  parentFilters: parentFiltersForPath(segments),
  constraints: [],
});

export const where = (field: string, op: string, value: unknown): Constraint => ({ type: "where", field, op, value });
export const orderBy = (field: string, direction: "asc" | "desc" = "asc"): Constraint => ({ type: "orderBy", field, direction });
export const limit = (count: number): Constraint => ({ type: "limit", count });
export const query = (ref: Ref, ...constraints: Constraint[]): Ref => ({ ...ref, constraints: [...ref.constraints, ...constraints] });

const tableKey = (table: string) => `${TABLE_PREFIX}${table}`;

const readTable = (table: string): Record<string, any> => safeParse<Record<string, any>>(safeStorage.getItem(tableKey(table)), {});

const writeTable = (table: string, rows: Record<string, any>) => {
  safeStorage.setItem(tableKey(table), JSON.stringify(rows));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(LOCAL_CHANGE_EVENT, { detail: { table } }));
  }
};

const cleanData = (data: Record<string, any>) => JSON.parse(JSON.stringify(data));
const dataWithPathFields = (ref: Ref, data: Record<string, any>) => ({ ...cleanData(data), ...ref.parentFilters, ...(ref.id ? { id: data.id || ref.id } : {}) });
const snapshotDoc = (row: any) => ({ id: row.id, data: () => row, exists: () => Boolean(row) });
const snapshotFromRows = (rows: any[]) => ({
  docs: rows.map(snapshotDoc),
  forEach: (callback: (doc: ReturnType<typeof snapshotDoc>) => void) => rows.map(snapshotDoc).forEach(callback),
  empty: rows.length === 0,
  size: rows.length,
});

const compareValues = (actual: any, op: string, expected: unknown) => {
  if (op === "==") return actual === expected;
  if (op === "!=") return actual !== expected;
  if (op === ">") return actual > expected;
  if (op === ">=") return actual >= expected;
  if (op === "<") return actual < expected;
  if (op === "<=") return actual <= expected;
  if (op === "array-contains") return Array.isArray(actual) && actual.includes(expected);
  return actual === expected;
};

const rowsForRef = (ref: Ref) => {
  let rows = Object.values(readTable(ref.table));
  Object.entries(ref.parentFilters).forEach(([field, value]) => {
    rows = rows.filter((row: any) => row?.[field] === value);
  });
  if (ref.id) rows = rows.filter((row: any) => row?.id === ref.id);
  ref.constraints.forEach((constraint) => {
    if (constraint.type === "where") {
      rows = rows.filter((row: any) => compareValues(row?.[constraint.field], constraint.op, constraint.value));
    } else if (constraint.type === "orderBy") {
      rows = [...rows].sort((a: any, b: any) => {
        const result = String(a?.[constraint.field] ?? "").localeCompare(String(b?.[constraint.field] ?? ""));
        return constraint.direction === "desc" ? -result : result;
      });
    } else if (constraint.type === "limit") {
      rows = rows.slice(0, constraint.count);
    }
  });
  return rows;
};

export const getDoc = async (ref: Ref) => {
  const data = rowsForRef(ref)[0] || null;
  return { id: ref.id, data: () => data, exists: () => Boolean(data) };
};

export const getDocs = async (ref: Ref) => snapshotFromRows(rowsForRef(ref));

export const setDoc = async (ref: Ref, data: Record<string, any>, options?: { merge?: boolean }) => {
  const rows = readTable(ref.table);
  const id = ref.id || data.id || `${ref.table}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const payload = dataWithPathFields({ ...ref, id }, data);
  rows[id] = options?.merge ? { ...(rows[id] || {}), ...payload } : payload;
  writeTable(ref.table, rows);
};

export const updateDoc = async (ref: Ref, data: Record<string, any>) => {
  if (!ref.id) throw new Error("Cannot update a document without an id.");
  const rows = readTable(ref.table);
  rows[ref.id] = { ...(rows[ref.id] || { id: ref.id, ...ref.parentFilters }), ...cleanData(data) };
  writeTable(ref.table, rows);
};

export const deleteDoc = async (ref: Ref) => {
  if (!ref.id) return;
  const rows = readTable(ref.table);
  delete rows[ref.id];
  writeTable(ref.table, rows);
};

export const addDoc = async (ref: Ref, data: Record<string, any>) => {
  const id = data.id || `${ref.table}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  await setDoc({ ...ref, id }, { ...data, id });
  return { id };
};

export const onSnapshot = (ref: Ref, next: (snapshot: ReturnType<typeof snapshotFromRows>) => void, error?: (err: unknown) => void) => {
  let active = true;
  const emit = () => {
    try {
      if (active) next(snapshotFromRows(rowsForRef(ref)));
    } catch (err) {
      if (active) error?.(err);
    }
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

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface SupabaseErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function handleSupabaseError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: SupabaseErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData || [],
    },
    operationType,
    path,
  };

  console.error("Local storage data exception thrown:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
