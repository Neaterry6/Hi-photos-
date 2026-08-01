export interface UserProfile {
  id: string; // matches Supabase auth user ID
  displayName: string;
  username?: string;
  usernameLower?: string;
  dateOfBirth?: string;
  gender?: string;
  location?: string;
  profileCompletedAt?: string;
  profileDetailsLocked?: boolean;
  photoURL?: string;
  bio?: string;
  email?: string;
  emailVerified?: boolean;
  authProvider?: string;
  lastLoginAt?: string;
  pinterestUrl?: string;
  createdAt: string; // ISO String
  isVerified?: boolean;
  isSuspended?: boolean;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  followerBoost?: number;
  followingBoost?: number;
}

export interface PrivateUserInfo {
  email: string;
  emailVerified?: boolean;
  updatedAt: string; // ISO String
}

export interface Pin {
  id: string;
  title: string;
  description?: string;
  imageUrl: string;
  category?: string;
  tags?: string[];
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  likesCount: number;
  likedBy: string[]; // array of user UIDs
  createdAt: string; // ISO String
  videoUrl?: string;
  audioUrl?: string;
  mediaType?: "image" | "video" | "audio" | "text";
  commentBoostCount?: number;
  isPublic?: boolean;
  circulatedAt?: string;
  taggedUserIds?: string[];
  taggedUsers?: { id: string; displayName: string; photoURL?: string }[];
  // Shopping
  price?: number;
  currency?: string;
  shopUrl?: string;
  // Analytics
  viewsCount?: number;
  savesCount?: number;
  // Color palette
  palette?: string[];
  // AI generated
  aiGenerated?: boolean;
}

export interface PinComment {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  text: string;
  createdAt: string; // ISO String
}

export interface Board {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  pinCount: number;
  pinIds: string[]; // array of saved pin IDs
  createdAt: string; // ISO String
}

export interface ChatMessage {
  id: string;
  text: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  createdAt: string; // ISO String
  attachedImage?: string; // Base64 or Unsplash media attachments
  voiceDuration?: string; // e.g. "0:14" to render voice tracks
  replyTo?: {
    id: string;
    authorName: string;
    text: string;
  };
}

export interface AIChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string; // ISO String
  attachedImage?: string; // Supporting imagery in AI Chat
  generatedImageUrl?: string; // AI generated image output
  voiceDuration?: string; 
  replyTo?: {
    id: string;
    authorName: string;
    text: string;
  };
}

export enum Tab {
  EXPLORE = "explore",
  BOARDS = "boards",
  CREATE = "create",
  CHATROOM = "chatroom",
  AI_INSPIRE = "ai_inspire",
  PROFILE = "profile",
  IMAGE_SEARCH = "image_search",
  SETTINGS = "settings",
  ABOUT = "about",
  ADMIN_DASHBOARD = "admin_dashboard"
}
