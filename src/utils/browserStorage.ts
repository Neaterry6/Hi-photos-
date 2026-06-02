const memoryStorage = new Map<string, string>();

const canUseLocalStorage = () => {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    const testKey = "__hi_photos_storage_test__";
    window.localStorage.setItem(testKey, testKey);
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
};

let localStorageAvailable: boolean | null = null;

const getStorageAvailable = () => {
  if (localStorageAvailable === null) {
    localStorageAvailable = canUseLocalStorage();
  }
  return localStorageAvailable;
};

export const safeStorage = {
  getItem(key: string) {
    try {
      if (getStorageAvailable()) {
        return window.localStorage.getItem(key);
      }
    } catch {
      localStorageAvailable = false;
    }
    return memoryStorage.get(key) ?? null;
  },

  setItem(key: string, value: string) {
    memoryStorage.set(key, value);
    try {
      if (getStorageAvailable()) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      localStorageAvailable = false;
    }
  },

  removeItem(key: string) {
    memoryStorage.delete(key);
    try {
      if (getStorageAvailable()) {
        window.localStorage.removeItem(key);
      }
    } catch {
      localStorageAvailable = false;
    }
  },

  key(index: number) {
    try {
      if (getStorageAvailable()) {
        return window.localStorage.key(index);
      }
    } catch {
      localStorageAvailable = false;
    }
    return Array.from(memoryStorage.keys())[index] ?? null;
  },

  keys() {
    try {
      if (getStorageAvailable()) {
        return Object.keys(window.localStorage);
      }
    } catch {
      localStorageAvailable = false;
    }
    return Array.from(memoryStorage.keys());
  }
};

export const safeParseJson = <T,>(value: string | null, fallback: T): T => {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
};
