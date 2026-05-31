const supabaseUrl = import.meta.env.EXPO_PUBLIC_SUPABASE_URL || import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn("Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to your environment.");
}

const SUPABASE_URL = (supabaseUrl || "https://example.supabase.co").replace(/\/$/, "");
const SUPABASE_ANON_KEY = supabaseAnonKey || "missing-anon-key";
const SESSION_KEY = "hi_photos_supabase_session";

type StoredSession = {
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  user?: SupabaseAuthUser;
};

type SupabaseAuthUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  user_metadata?: Record<string, any>;
  identities?: { provider?: string }[];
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

const readSession = (): StoredSession | null => {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeSession = (session: StoredSession | null) => {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
};

const toCompatUser = (user: SupabaseAuthUser | null | undefined): SupabaseCompatUser | null => {
  if (!user) return null;
  const metadata = user.user_metadata || {};
  return {
    uid: user.id,
    id: user.id,
    email: user.email || null,
    emailVerified: Boolean(user.email_confirmed_at),
    displayName: metadata.displayName || metadata.full_name || metadata.name || null,
    photoURL: metadata.photoURL || metadata.avatar_url || null,
    isAnonymous: false,
    tenantId: null,
    providerData: (user.identities || []).map(identity => ({
      providerId: identity.provider,
      email: user.email || null,
    })),
  };
};

export const auth: { currentUser: SupabaseCompatUser | null } = { currentUser: toCompatUser(readSession()?.user) };

const notifyAuth = () => {
  authListeners.forEach(listener => void listener(auth.currentUser));
};

const authHeaders = (token?: string) => ({
  apikey: SUPABASE_ANON_KEY,
  Authorization: `Bearer ${token || readSession()?.access_token || SUPABASE_ANON_KEY}`,
  "Content-Type": "application/json",
});

const restHeaders = (prefer?: string) => ({
  apikey: SUPABASE_ANON_KEY,
  Authorization: `Bearer ${readSession()?.access_token || SUPABASE_ANON_KEY}`,
  "Content-Type": "application/json",
  ...(prefer ? { Prefer: prefer } : {}),
});

const parseResponse = async (response: Response) => {
  const text = await response.text();
  const body = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(body?.error_description || body?.msg || body?.message || response.statusText);
  }
  return body;
};

const hydrateCurrentUser = async () => {
  const session = readSession();
  if (!session?.access_token) {
    auth.currentUser = null;
    return null;
  }
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: authHeaders(session.access_token) });
    const user = await parseResponse(response) as SupabaseAuthUser;
    writeSession({ ...session, user });
    auth.currentUser = toCompatUser(user);
    return auth.currentUser;
  } catch {
    writeSession(null);
    auth.currentUser = null;
    return null;
  }
};

void hydrateCurrentUser().then(notifyAuth);

export const onAuthStateChanged = (
  _auth: typeof auth,
  callback: (user: SupabaseCompatUser | null) => void | Promise<void>
) => {
  authListeners.add(callback);
  void hydrateCurrentUser().then(() => callback(auth.currentUser));
  return () => {
    authListeners.delete(callback);
  };
};

export const signOut = async (_auth: typeof auth) => {
  const session = readSession();
  if (session?.access_token) {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: "POST", headers: authHeaders(session.access_token) }).catch(() => undefined);
  }
  writeSession(null);
  auth.currentUser = null;
  notifyAuth();
};

const saveAuthPayload = (payload: any) => {
  const session = payload?.access_token ? {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: payload.expires_at,
    user: payload.user,
  } : null;

  if (session) {
    writeSession(session);
    auth.currentUser = toCompatUser(payload?.user);
  } else {
    auth.currentUser = null;
  }

  notifyAuth();
  return { user: session ? auth.currentUser : toCompatUser(payload?.user), session };
};

export const signInWithEmailAndPassword = async (_auth: typeof auth, email: string, password: string) => {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ email, password }),
  });
  return saveAuthPayload(await parseResponse(response));
};

export const createUserWithEmailAndPassword = async (_auth: typeof auth, email: string, password: string, displayName?: string) => {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      email,
      password,
      data: {
        displayName: displayName || email.split("@")[0],
        photoURL: `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(email)}`,
      },
    }),
  });
  return saveAuthPayload(await parseResponse(response));
};

export const updateProfile = async (user: SupabaseCompatUser | null, profile: { displayName?: string; photoURL?: string }) => {
  if (!user) throw new Error("No authenticated user available to update.");
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify({
      data: {
        displayName: profile.displayName ?? user.displayName,
        photoURL: profile.photoURL ?? user.photoURL,
      },
    }),
  });
  const updatedUser = await parseResponse(response) as SupabaseAuthUser;
  const session = readSession();
  if (session) writeSession({ ...session, user: updatedUser });
  auth.currentUser = toCompatUser(updatedUser);
  notifyAuth();
};

type Constraint =
  | { type: "where"; field: string; op: string; value: unknown }
  | { type: "orderBy"; field: string; direction?: "asc" | "desc" }
  | { type: "limit"; count: number };

type Ref = { path: string[]; table: string; id?: string; parentFilters: Record<string, unknown>; constraints: Constraint[] };

export const db = { provider: "supabase" };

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

const encodeValue = (value: unknown) => String(value);

const urlForRef = (ref: Ref, single = false) => {
  const url = new URL(`${SUPABASE_URL}/rest/v1/${ref.table}`);
  url.searchParams.set("select", "*");
  Object.entries(ref.parentFilters).forEach(([field, value]) => url.searchParams.set(field, `eq.${encodeValue(value)}`));
  if (ref.id) url.searchParams.set("id", `eq.${encodeValue(ref.id)}`);
  ref.constraints.forEach((constraint) => {
    if (constraint.type === "where") {
      const opMap: Record<string, string> = { "==": "eq", "!=": "neq", ">": "gt", ">=": "gte", "<": "lt", "<=": "lte", "array-contains": "cs" };
      const op = opMap[constraint.op] || "eq";
      const value = constraint.op === "array-contains" ? JSON.stringify([constraint.value]) : constraint.value;
      url.searchParams.set(constraint.field, `${op}.${encodeValue(value)}`);
    } else if (constraint.type === "orderBy") {
      url.searchParams.set("order", `${constraint.field}.${constraint.direction || "asc"}`);
    } else if (constraint.type === "limit") {
      url.searchParams.set("limit", String(constraint.count));
    }
  });
  if (single) url.searchParams.set("limit", "1");
  return url;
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

export const getDoc = async (ref: Ref) => {
  const response = await fetch(urlForRef(ref, true), { headers: { ...restHeaders(), Accept: "application/vnd.pgrst.object+json" } });
  if (response.status === 406 || response.status === 404) return { id: ref.id, data: () => null, exists: () => false };
  const data = await parseResponse(response);
  return { id: ref.id, data: () => data, exists: () => Boolean(data) };
};

export const getDocs = async (ref: Ref) => {
  const response = await fetch(urlForRef(ref), { headers: restHeaders() });
  const data = await parseResponse(response);
  return snapshotFromRows(Array.isArray(data) ? data : []);
};

export const setDoc = async (ref: Ref, data: Record<string, any>, options?: { merge?: boolean }) => {
  let payload = dataWithPathFields(ref, data);
  if (options?.merge && ref.id) {
    const existing = await getDoc(ref);
    payload = { ...(existing.exists() ? existing.data() : {}), ...payload };
  }
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${ref.table}`, {
    method: "POST",
    headers: restHeaders("resolution=merge-duplicates"),
    body: JSON.stringify(payload),
  });
  await parseResponse(response);
};

export const updateDoc = async (ref: Ref, data: Record<string, any>) => {
  const url = new URL(`${SUPABASE_URL}/rest/v1/${ref.table}`);
  url.searchParams.set("id", `eq.${encodeValue(ref.id)}`);
  const response = await fetch(url, { method: "PATCH", headers: restHeaders(), body: JSON.stringify(cleanData(data)) });
  await parseResponse(response);
};

export const deleteDoc = async (ref: Ref) => {
  const url = new URL(`${SUPABASE_URL}/rest/v1/${ref.table}`);
  url.searchParams.set("id", `eq.${encodeValue(ref.id)}`);
  const response = await fetch(url, { method: "DELETE", headers: restHeaders() });
  await parseResponse(response);
};

export const addDoc = async (ref: Ref, data: Record<string, any>) => {
  const id = data.id || `${ref.table}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  await setDoc({ ...ref, id }, { ...data, id });
  return { id };
};

export const onSnapshot = (ref: Ref, next: (snapshot: ReturnType<typeof snapshotFromRows>) => void, error?: (err: unknown) => void) => {
  let active = true;
  let lastPayload = "";
  const emit = async () => {
    try {
      const snap = await getDocs(ref);
      const payload = JSON.stringify(snap.docs.map(doc => doc.data()));
      if (active && payload !== lastPayload) {
        lastPayload = payload;
        next(snap);
      }
    } catch (err) {
      if (active) error?.(err);
    }
  };
  void emit();
  const interval = window.setInterval(emit, 5000);
  return () => {
    active = false;
    window.clearInterval(interval);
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

  console.error("Supabase exception thrown:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

