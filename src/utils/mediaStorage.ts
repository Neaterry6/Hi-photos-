import { useEffect, useState } from "react";

const DB_NAME = "hi_photos_media_assets";
const DB_VERSION = 1;
const STORE_NAME = "media";
export const LOCAL_MEDIA_URL_PREFIX = "hi-photos-media://";

type StoredMediaAsset = {
  id: string;
  blob: Blob;
  name: string;
  type: string;
  size: number;
  createdAt: string;
};

const openMediaDb = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  if (typeof indexedDB === "undefined") {
    reject(new Error("Large local media storage is not available in this browser."));
    return;
  }

  const request = indexedDB.open(DB_NAME, DB_VERSION);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.createObjectStore(STORE_NAME, { keyPath: "id" });
    }
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error("Could not open local media storage."));
});

const runMediaTransaction = async <T,>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> => {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode);
    const store = transaction.objectStore(STORE_NAME);
    const request = action(store);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Local media storage request failed."));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => {
      db.close();
      reject(transaction.error || new Error("Local media storage transaction failed."));
    };
    transaction.onabort = () => {
      db.close();
      reject(transaction.error || new Error("Local media storage transaction was aborted."));
    };
  });
};

export const isLocalMediaUrl = (value?: string | null) => Boolean(value?.startsWith(LOCAL_MEDIA_URL_PREFIX));


export const uploadMediaFile = async (file: File): Promise<string> => {
  const response = await fetch("/api/uploads", {
    method: "POST",
    headers: {
      "content-type": file.type || "application/octet-stream",
      "x-file-name": encodeURIComponent(file.name),
    },
    body: file,
  });

  let payload: { url?: string; error?: string } = {};
  try {
    payload = await response.json();
  } catch {
    // Keep the original HTTP error below when a proxy returns non-JSON.
  }

  if (!response.ok || !payload.url) {
    throw new Error(payload.error || "Server upload failed.");
  }

  return payload.url;
};

export const saveMediaFile = async (file: File): Promise<string> => {
  const id = `asset_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const asset: StoredMediaAsset = {
    id,
    blob: file,
    name: file.name,
    type: file.type,
    size: file.size,
    createdAt: new Date().toISOString(),
  };

  await runMediaTransaction("readwrite", (store) => store.put(asset));
  return `${LOCAL_MEDIA_URL_PREFIX}${id}`;
};

export const getMediaAsset = async (mediaUrl: string): Promise<StoredMediaAsset | null> => {
  if (!isLocalMediaUrl(mediaUrl)) return null;
  const id = mediaUrl.replace(LOCAL_MEDIA_URL_PREFIX, "");
  return await runMediaTransaction<StoredMediaAsset | undefined>("readonly", (store) => store.get(id)) || null;
};

export const useResolvedMediaUrl = (source?: string | null) => {
  const [resolvedUrl, setResolvedUrl] = useState(source || "");

  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";

    const resolveSource = async () => {
      if (!source) {
        setResolvedUrl("");
        return;
      }

      if (!isLocalMediaUrl(source)) {
        setResolvedUrl(source);
        return;
      }

      try {
        const asset = await getMediaAsset(source);
        if (!asset || cancelled) return;
        objectUrl = URL.createObjectURL(asset.blob);
        setResolvedUrl(objectUrl);
      } catch (error) {
        console.error("Unable to resolve local media asset:", error);
        if (!cancelled) setResolvedUrl("");
      }
    };

    resolveSource();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [source]);

  return resolvedUrl;
};

export const formatMediaSize = (bytes: number) => {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};
