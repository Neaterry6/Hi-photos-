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
  coverURL?: string;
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
  comments?: PinComment[];
  // Color palette
  palette?: string[];
  // AI generated
  aiGenerated?: boolean;
  sourcePlatform?: "tiktok" | "facebook" | "snapchat" | "direct";
  sourceUrl?: string;
  embedUrl?: string;
}

export interface PinComment {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  text: string;
  createdAt: string; // ISO String
}

export interface GroupMember {
  userId: string;
  displayName: string;
  photoURL?: string;
  role: "admin" | "member";
  joinedAt: string;
}

export interface SocialGroupMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
  replyTo?: { id: string; authorName: string; text: string };
  reactions?: Record<string, string[]>;
  document?: { name: string; url: string; type: string };
  poll?: { question: string; options: string[]; votes: Record<string, string> };
  event?: { title: string; date: string; location?: string };
  location?: { label: string; url: string };
}

export interface SocialGroup {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  admins: string[];
  memberIds: string[];
  members: GroupMember[];
  sharedPinIds: string[];
  messages?: SocialGroupMessage[];
  createdAt: string;
}

export interface Board {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  ownerName?: string;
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
  attachedDocument?: { name: string; url: string; type: string };
  poll?: { question: string; options: string[]; votes: Record<string, string> };
  event?: { title: string; date: string; location?: string };
  location?: { label: string; url: string };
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

export interface PinReport {
  id: string;
  pinId: string;
  pinTitle?: string;
  pinImage?: string;
  reporterId: string;
  reporterName?: string;
  reason: string;
  description?: string;
  status: "pending" | "reviewed" | "resolved" | "dismissed" | "removed";
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export enum Tab {
  EXPLORE = "explore",
  BOARDS = "boards",
  REELS = "reels",
  NOVELS = "novels",
  GROUPS = "groups",
  CREATE = "create",
  CHATROOM = "chatroom",
  AI_INSPIRE = "ai_inspire",
  PROFILE = "profile",
  IMAGE_SEARCH = "image_search",
  IMAGE_GEN = "image_gen",
  IMAGE_EDITOR = "image_editor",
  SETTINGS = "settings",
  ABOUT = "about",
  ADMIN_DASHBOARD = "admin_dashboard"
}
