/** Client helpers for new Hi Photos features */

export const FOLLOWED_TAGS_KEY = "hi_photo_followed_tags";
export const HIGHLIGHTS_KEY = "hi_photo_highlights";
export const REPORTS_KEY = "hi_photo_reports_local";

export function getFollowedTags(): string[] {
  try {
    return JSON.parse(localStorage.getItem(FOLLOWED_TAGS_KEY) || "[]");
  } catch {
    return [];
  }
}

export function toggleFollowTag(tag: string): string[] {
  const t = tag.replace(/^#/, "").trim().toLowerCase();
  if (!t) return getFollowedTags();
  let list = getFollowedTags();
  if (list.includes(t)) list = list.filter((x) => x !== t);
  else list = [t, ...list].slice(0, 40);
  localStorage.setItem(FOLLOWED_TAGS_KEY, JSON.stringify(list));
  return list;
}

export async function downloadWithWatermark(
  imageUrl: string,
  filename: string,
  watermark = "Hi Photos"
): Promise<void> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = imageUrl;
  });
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");
  ctx.drawImage(img, 0, 0);
  const pad = Math.max(12, Math.round(canvas.width * 0.02));
  ctx.font = `bold ${Math.max(14, Math.round(canvas.width * 0.035))}px system-ui, sans-serif`;
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  const text = watermark;
  const tw = ctx.measureText(text).width;
  ctx.fillRect(canvas.width - tw - pad * 2, canvas.height - pad * 3, tw + pad * 1.5, pad * 2.2);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.fillText(text, canvas.width - tw - pad * 1.25, canvas.height - pad * 1.4);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.92));
  if (!blob) throw new Error("Export failed");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename.endsWith(".jpg") ? filename : `${filename}.jpg`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function extractHashtags(text: string): string[] {
  const m = text.match(/#[\w]+/g) || [];
  return [...new Set(m.map((x) => x.slice(1).toLowerCase()))];
}
