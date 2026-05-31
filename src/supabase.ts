const SESSION_KEY = "hi_photos_local_session";
const ACCOUNTS_KEY = "hi_photos_local_accounts";
const TABLE_PREFIX = "hi_photos_local_table_";
const LOCAL_CHANGE_EVENT = "hi-photos-local-db-change";

type LocalAuthUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  user_metadata?: Record<string, any>;
  identities?: { provider?: string }[];
};

type StoredSession = {
  user: LocalAuthUser;
  created_at: string;
};

type StoredAccount = {
  user: LocalAuthUser;
  passwordHash: string;
  createdAt: string;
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
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
};

const readSession = (): StoredSession | null => safeParse<StoredSession | null>(localStorage.getItem(SESSION_KEY), null);

const writeSession = (session: StoredSession | null) => {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
};

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const readAccounts = (): StoredAccount[] => safeParse<StoredAccount[]>(localStorage.getItem(ACCOUNTS_KEY), []);

const writeAccounts = (accounts: StoredAccount[]) => {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
};

const hashPassword = async (password: string) => {
  if (window.crypto?.subtle) {
    const bytes = new TextEncoder().encode(password);
    const digest = await window.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }
  return btoa(unescape(encodeURIComponent(password)));
};

const toCompatUser = (user: LocalAuthUser | null | undefined): SupabaseCompatUser | null => {
  if (!user) return null;
  const metadata = user.user_metadata || {};
  return {
    uid: user.id,
    id: user.id,
    email: user.email || null,
    emailVerified: true,
    displayName: metadata.displayName || metadata.full_name || metadata.name || null,
    photoURL: metadata.photoURL || metadata.avatar_url || null,
    isAnonymous: false,
    tenantId: null,
    providerData: (user.identities || [{ provider: "local" }]).map(identity => ({
      providerId: identity.provider,
      email: user.email || null,
    })),
  };
};

export const auth: { currentUser: SupabaseCompatUser | null } = { currentUser: toCompatUser(readSession()?.user) };

const notifyAuth = () => {
  authListeners.forEach(listener => void listener(auth.currentUser));
};

export const onAuthStateChanged = (
  _auth: typeof auth,
  callback: (user: SupabaseCompatUser | null) => void | Promise<void>
) => {
  authListeners.add(callback);
  void callback(auth.currentUser);
  return () => {
    authListeners.delete(callback);
  };
};

export const signOut = async (_auth: typeof auth) => {
  writeSession(null);
  auth.currentUser = null;
  notifyAuth();
};

export const signInWithEmailAndPassword = async (_auth: typeof auth, email: string, password: string) => {
  const cleanEmail = normalizeEmail(email);
  const passwordHash = await hashPassword(password);
  const account = readAccounts().find(item => normalizeEmail(item.user.email || "") === cleanEmail);

  if (!account || account.passwordHash !== passwordHash) {
    throw new Error("Invalid email or password.");
  }

  writeSession({ user: account.user, created_at: new Date().toISOString() });
  auth.currentUser = toCompatUser(account.user);
  notifyAuth();
  return { user: auth.currentUser, session: readSession() };
};

export const createUserWithEmailAndPassword = async (_auth: typeof auth, email: string, password: string, displayName?: string) => {
  const cleanEmail = normalizeEmail(email);
  if (password.length < 6) throw new Error("The password must be at least 6 characters.");

  const accounts = readAccounts();
  if (accounts.some(item => normalizeEmail(item.user.email || "") === cleanEmail)) {
    throw new Error("This email already has a local account.");
  }

  const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const user: LocalAuthUser = {
    id,
    email: cleanEmail,
    email_confirmed_at: new Date().toISOString(),
    identities: [{ provider: "local" }],
    user_metadata: {
      displayName: displayName || cleanEmail.split("@")[0],
      photoURL: `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(id)}`,
    },
  };

  const account: StoredAccount = {
    user,
    passwordHash: await hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  writeAccounts([...accounts, account]);
  writeSession({ user, created_at: new Date().toISOString() });
  auth.currentUser = toCompatUser(user);
  notifyAuth();
  return { user: auth.currentUser, session: readSession() };
};

export const updateProfile = async (user: SupabaseCompatUser | null, profile: { displayName?: string; photoURL?: string }) => {
  if (!user) throw new Error("No authenticated user available to update.");
  const accounts = readAccounts();
  const nextAccounts = accounts.map(account => {
    if (account.user.id !== user.uid) return account;
    return {
      ...account,
      user: {
        ...account.user,
        user_metadata: {
          ...(account.user.user_metadata || {}),
          displayName: profile.displayName ?? user.displayName,
          photoURL: profile.photoURL ?? user.photoURL,
        },
      },
    };
  });
  writeAccounts(nextAccounts);
  const updated = nextAccounts.find(account => account.user.id === user.uid)?.user || readSession()?.user;
  if (updated) writeSession({ user: updated, created_at: readSession()?.created_at || new Date().toISOString() });
  auth.currentUser = toCompatUser(updated);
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

const readTable = (table: string): Record<string, any> => safeParse<Record<string, any>>(localStorage.getItem(tableKey(table)), {});

const writeTable = (table: string, rows: Record<string, any>) => {
  localStorage.setItem(tableKey(table), JSON.stringify(rows));
  window.dispatchEvent(new CustomEvent(LOCAL_CHANGE_EVENT, { detail: { table } }));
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
  window.addEventListener(LOCAL_CHANGE_EVENT, handleLocalChange);
  window.addEventListener("storage", handleStorage);
  return () => {
    active = false;
    window.removeEventListener(LOCAL_CHANGE_EVENT, handleLocalChange);
    window.removeEventListener("storage", handleStorage);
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
