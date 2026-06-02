import { Pin } from "../types";

export const FALLBACK_PIN_AUTHOR_NAME = "Hi Photos Creator";
export const FALLBACK_PIN_TITLE = "Untitled Hi Photos post";
export const FALLBACK_PIN_IMAGE = "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=900&q=80";

export function getSafeDisplayName(value: unknown, fallback = FALLBACK_PIN_AUTHOR_NAME): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed || fallback;
}

export function getSafeInitial(value: unknown, fallback = FALLBACK_PIN_AUTHOR_NAME): string {
  return getSafeDisplayName(value, fallback).charAt(0).toUpperCase();
}

export function normalizePin(pin: Pin): Pin {
  const title = getSafeDisplayName(pin.title, FALLBACK_PIN_TITLE);
  const authorName = getSafeDisplayName(pin.authorName);
  const authorId = getSafeDisplayName(pin.authorId, `author_${authorName.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`);
  const mediaType = pin.mediaType || (pin.videoUrl ? "video" : pin.audioUrl ? "audio" : "image");

  return {
    ...pin,
    id: getSafeDisplayName(pin.id, `pin_${Date.now()}_${Math.random().toString(36).slice(2)}`),
    title,
    imageUrl: getSafeDisplayName(pin.imageUrl, FALLBACK_PIN_IMAGE),
    authorId,
    authorName,
    likesCount: Number.isFinite(pin.likesCount) ? pin.likesCount : 0,
    likedBy: Array.isArray(pin.likedBy) ? pin.likedBy : [],
    createdAt: getSafeDisplayName(pin.createdAt, new Date().toISOString()),
    mediaType,
    tags: Array.isArray(pin.tags) ? pin.tags.filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 0) : [],
    taggedUsers: Array.isArray(pin.taggedUsers)
      ? pin.taggedUsers.map((tagged) => ({
          ...tagged,
          id: getSafeDisplayName(tagged.id, `tagged_${Math.random().toString(36).slice(2)}`),
          displayName: getSafeDisplayName(tagged.displayName, "Hi Photos user"),
        }))
      : [],
  };
}
