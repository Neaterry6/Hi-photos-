import React, { useState, useEffect, useRef } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { 
  collection, 
  query, 
  orderBy, 
  where, 
  onSnapshot, 
  setDoc,
  getDoc,
  doc,
  updateDoc,
  deleteDoc
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "./firebase";
import { Pin, Board, Tab, UserProfile } from "./types";
import { INITIAL_PINS } from "./data";
import { generateInfinityPins } from "./utils/infinity";
import PinCard from "./components/PinCard";
import PinDetailModal from "./components/PinDetailModal";
import AuthModal from "./components/AuthModal";
import BoardView from "./components/BoardView";
import CreatePinView from "./components/CreatePinView";
import CommunityChatroom from "./components/CommunityChatroom";
import AIChatroom from "./components/AIChatroom";
import SettingsPanel from "./components/SettingsPanel";
import ProfileLayout from "./components/ProfileLayout";
import AdminDashboard from "./components/AdminDashboard";

// Icons
import { 
  Search, 
  Compass, 
  FolderHeart, 
  PlusCircle, 
  MessageSquare, 
  Bot, 
  User, 
  LogOut, 
  LogIn, 
  Sparkles,
  RefreshCw,
  Plus,
  Settings,
  Grid,
  FileText,
  Bookmark,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  Check,
  Image as ImageIcon,
  ArrowLeft,
  X,
  Info
} from "lucide-react";

const EXTENDED_CATEGORIES = [
  "All",
  "Architecture",
  "Design & Art",
  "Travel & Nature",
  "Food & Coffee",
  "Style & Outfits",
  "Wallpapers & Art",
  "Nail Art Ideas",
  "Neymar & Sports",
  "Tom's Icon & Anime"
];

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  
  // Tab Navigation state
  const [activeTab, setActiveTab] = useState<Tab>(Tab.EXPLORE);

  // Firestore & local pins state
  const [dbPins, setDbPins] = useState<Pin[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);

  // Live API Search and Feed Engine
  const [apiPins, setApiPins] = useState<Pin[]>([]);
  const [apiLoading, setApiLoading] = useState(false);

  // Search and categories state
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");

  // Subtle toast notification state
  const [toast, setToast] = useState<{ message: string; show: boolean }>({ message: "", show: false });
  const showToast = (message: string) => {
    setToast({ message, show: true });
    setTimeout(() => setToast(prev => ({ ...prev, show: false })), 3000);
  };

  // Detailed Modal pinpoint
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  // Direct Messaging target user state
  const [dmTargetUser, setDmTargetUser] = useState<UserProfile | null>(null);

  // Follow states and tallies
  const [followsCatalog, setFollowsCatalog] = useState<any[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);

  // Profile Edit fields
  const [bioInput, setBioInput] = useState("");
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [updatingProfile, setUpdatingProfile] = useState(false);

  // View OTHER User Profiles
  const [viewingUserProfile, setViewingUserProfile] = useState<UserProfile | null>(null);

  // Dynamic Infinite Scroll engine state
  const [infinityPins, setInfinityPins] = useState<Pin[]>([]);
  const [infinityOffset, setInfinityOffset] = useState(15);
  const [loadingMore, setLoadingMore] = useState(false);

  // Sentinel ref for automated infinite scroll observer
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Bottom drawer "Add a Pin or board" (Screenshot 2)
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);

  // Custom Settings configuration states (Screenshot 5 / 7 details)
  const [currentTheme, setCurrentTheme] = useState<"standard" | "cosmic" | "warm">(() => {
    return (localStorage.getItem("hi_photo_theme") as any) || "standard";
  });
  const [gridDensity, setGridDensity] = useState<"comfort" | "cozy">(() => {
    return (localStorage.getItem("hi_photo_grid_density") as any) || "comfort";
  });

  // Sync auth state & direct user to homepage upon login/signup
  useEffect(() => {
    let initialAuth = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setAuthChecking(true);
      if (fbUser) {
        const userDocRef = doc(db, "users", fbUser.uid);
        try {
          const docSnap = await getDoc(userDocRef);
          let currentUserProfile: UserProfile;
          if (docSnap.exists()) {
            currentUserProfile = docSnap.data() as UserProfile;
          } else {
            currentUserProfile = {
              id: fbUser.uid,
              displayName: fbUser.displayName || "Creations Explorer",
              photoURL: fbUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${fbUser.uid}`,
              bio: "Just exploring beautiful inspirations on hi photo.",
              createdAt: new Date().toISOString()
            };
            await setDoc(userDocRef, currentUserProfile);
          }
          
          // Auto-escalate the platform admin email
          const isAdminEmail = fbUser.email === "akewusholaabdulbakri101@gmail.com";
          if (isAdminEmail && (!currentUserProfile.isAdmin || !currentUserProfile.isVerified)) {
            currentUserProfile = {
              ...currentUserProfile,
              isAdmin: true,
              isVerified: true
            };
            await setDoc(userDocRef, currentUserProfile, { merge: true });
          }
          
          setUser(currentUserProfile);
          setBioInput(currentUserProfile.bio || "");
          setDisplayNameInput(currentUserProfile.displayName || "");
          
          // Redirect user to homepage (Tab.EXPLORE) after login/signup
          setActiveTab(Tab.EXPLORE);
        } catch (err) {
          console.error("Error fetching user profile:", err);
        }
      } else {
        setUser(null);
      }
      setAuthChecking(false);
      initialAuth = false;
    });

    return () => unsubscribe();
  }, []);

  // Sync follows relationships in real-time
  useEffect(() => {
    if (!user) {
      setFollowingIds([]);
      setFollowsCatalog([]);
      return;
    }
    const unsubscribe = onSnapshot(collection(db, "follows"), (snapshot) => {
      const items: any[] = [];
      const myFollowing: string[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        items.push({ id: doc.id, ...data });
        if (data.followerId === user.id && data.followingId) {
          myFollowing.push(data.followingId);
        }
      });
      setFollowsCatalog(items);
      setFollowingIds(myFollowing);
    }, (err) => {
      console.warn("Follows listener offline/blocked:", err);
    });
    return () => unsubscribe();
  }, [user]);

  // Sync image theme & layout persistence
  useEffect(() => {
    localStorage.setItem("hi_photo_theme", currentTheme);
  }, [currentTheme]);

  useEffect(() => {
    localStorage.setItem("hi_photo_grid_density", gridDensity);
  }, [gridDensity]);

  // Sync selectedPinId with URL query parameter for sharing and deep linking
  useEffect(() => {
    const url = new URL(window.location.href);
    const pinParam = url.searchParams.get("pinId");
    if (selectedPinId) {
      if (pinParam !== selectedPinId) {
        url.searchParams.set("pinId", selectedPinId);
        window.history.pushState(null, "", url.toString());
      }
    } else {
      if (pinParam) {
        url.searchParams.delete("pinId");
        window.history.pushState(null, "", url.toString());
      }
    }
  }, [selectedPinId]);

  // Extract from query param on initial mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pinIdParam = params.get("pinId");
    if (pinIdParam) {
      setSelectedPinId(pinIdParam);
    }
    const handlePopState = () => {
      const p = new URLSearchParams(window.location.search);
      setSelectedPinId(p.get("pinId") || null);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Subscribe to public uploaded pins stream
  useEffect(() => {
    const q = query(collection(db, "pins"), orderBy("createdAt", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const pinsList: Pin[] = [];
      snapshot.forEach((doc) => {
        pinsList.push({ id: doc.id, ...doc.data() } as Pin);
      });
      setDbPins(pinsList);
    }, (error) => {
      console.warn("Firestore connection: local profile mode activated for pins feed details.", error);
    });

    return () => unsubscribe();
  }, []);

  // Subscribe to boards
  useEffect(() => {
    if (!user) {
      setBoards([]);
      return;
    }

    const q = query(collection(db, "boards"), where("ownerId", "==", user.id));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const boardsList: Board[] = [];
      snapshot.forEach((doc) => {
        boardsList.push({ id: doc.id, ...doc.data() } as Board);
      });
      setBoards(boardsList);
    }, (error) => {
      console.warn("Firestore connection: offline mode activated for boards list.", error);
    });

    return () => unsubscribe();
  }, [user]);

  // Live Pinterest Search & Feed Fetching Engine
  useEffect(() => {
    let active = true;
    const cleanQuery = searchQuery.trim();

    const fetchLivePinterestData = async () => {
      setApiLoading(true);
      try {
        if (cleanQuery) {
          // Fetch live search results
          const response = await fetch(`/api/pinterest/search?q=${encodeURIComponent(cleanQuery)}`);
          if (!response.ok) throw new Error("Search API responded with an error");
          const data = await response.json();
          if (active && data && Array.isArray(data.pins)) {
            setApiPins(data.pins);
          }
        } else {
          // Fetch dynamic feed based on activeCategory
          const response = await fetch(`/api/pinterest/feed?category=${encodeURIComponent(activeCategory)}`);
          if (!response.ok) throw new Error("Feed API responded with an error");
          const data = await response.json();
          if (active && data && Array.isArray(data.pins)) {
            setApiPins(data.pins);
          }
        }
      } catch (err) {
        console.warn("Express server offline, fallback to client-side filters:", err);
        if (active) {
          if (cleanQuery) {
            // Local client-side search filtering over initial pins catalog
            const filtered = INITIAL_PINS.filter(p => 
              (p.title || "").toLowerCase().includes(cleanQuery.toLowerCase()) ||
              (p.description || "").toLowerCase().includes(cleanQuery.toLowerCase()) ||
              (p.category || "").toLowerCase().includes(cleanQuery.toLowerCase()) ||
              p.tags?.some(t => t.toLowerCase().includes(cleanQuery.toLowerCase()))
            );
            setApiPins(filtered);
          } else {
            // Local client-side category filtering
            if (activeCategory === "All") {
              setApiPins(INITIAL_PINS);
            } else {
              const filtered = INITIAL_PINS.filter(p => 
                (p.category || "").toLowerCase() === activeCategory.toLowerCase()
              );
              setApiPins(filtered);
            }
          }
        }
      } finally {
        if (active) setApiLoading(false);
      }
    };

    // Debounce query inputs or execute instantly if category changes
    const fetchDelay = cleanQuery ? 500 : 0;
    const delayTimer = setTimeout(() => {
      fetchLivePinterestData();
    }, fetchDelay);

    return () => {
      active = false;
      clearTimeout(delayTimer);
    };
  }, [searchQuery, activeCategory]);

  // Trigger base dynamic unending pins load on category/filters change
  useEffect(() => {
    // Force reset infinity buffer
    const list = generateInfinityPins(activeCategory, 15, 0);
    setInfinityPins(list);
    setInfinityOffset(15);
  }, [activeCategory]);

  // Infinite Scroll Trigger
  const handleLoadMoreInfinity = () => {
    if (loadingMore) return;
    setLoadingMore(true);
    setTimeout(() => {
      const extra = generateInfinityPins(activeCategory, 15, infinityOffset);
      setInfinityPins(prev => [...prev, ...extra]);
      setInfinityOffset(prev => prev + 15);
      setLoadingMore(false);
    }, 850);
  };

  // Automated Infinite Scroll intersection observer hook
  useEffect(() => {
    if (activeTab !== Tab.EXPLORE) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingMore) {
          handleLoadMoreInfinity();
        }
      },
      { rootMargin: "300px" }
    );

    const currentSentinel = sentinelRef.current;
    if (currentSentinel) {
      observer.observe(currentSentinel);
    }

    return () => {
      if (currentSentinel) {
        observer.unobserve(currentSentinel);
      }
    };
  }, [activeTab, activeCategory, loadingMore, infinityOffset, sentinelRef]);

  // Combine database-loaded pins with live API Pinterest pins & pre-defined pins
  const dbPinIds = new Set(dbPins.map((p) => p.id));
  const apiPinIds = new Set(apiPins.map((p) => p.id));
  
  const pinsCatalog: Pin[] = [
    ...dbPins,
    ...apiPins.filter((p) => !dbPinIds.has(p.id)),
    ...INITIAL_PINS.filter((p) => !dbPinIds.has(p.id) && !apiPinIds.has(p.id)),
    ...infinityPins.filter((ip) => !dbPinIds.has(ip.id) && !apiPinIds.has(ip.id) && !INITIAL_PINS.some(p => p.id === ip.id))
  ];

  const isUserAdmin = !!(user && (
    user.isAdmin || 
    user.id === "admin" || 
    auth.currentUser?.email === "akewusholaabdulbakri101@gmail.com" || 
    user.displayName?.toLowerCase().includes("akewusholaabdulbakri")
  ));

  // Search & Filtration
  const filteredPins = pinsCatalog.filter((pin) => {
    const cleanQuery = searchQuery.toLowerCase().trim();
    if (!cleanQuery) {
      return activeCategory === "All" || pin.category === activeCategory;
    }

    const matchesTitle = pin.title?.toLowerCase().includes(cleanQuery);
    const matchesDesc = pin.description?.toLowerCase().includes(cleanQuery);
    const matchesCategoryName = pin.category?.toLowerCase().includes(cleanQuery);
    const matchesTags = pin.tags?.some((t) => t.toLowerCase().includes(cleanQuery));

    return matchesTitle || matchesDesc || matchesCategoryName || matchesTags;
  });

  // Action: Toggle likes
  const handleLikeToggle = async (pinId: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    const pin = pinsCatalog.find((p) => p.id === pinId);
    if (!pin) return;

    const docRef = doc(db, "pins", pinId);
    const likes = pin.likedBy || [];
    const isLiked = likes.includes(user.id);
    const updatedLikedBy = isLiked
      ? likes.filter((uid) => uid !== user.id)
      : [...likes, user.id];

    try {
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) {
        await setDoc(docRef, {
          ...pin,
          likedBy: updatedLikedBy,
          likesCount: updatedLikedBy.length,
          createdAt: new Date().toISOString()
        });
      } else {
        await updateDoc(docRef, {
          likedBy: updatedLikedBy,
          likesCount: updatedLikedBy.length
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `pins/${pinId}`);
    }
  };

  // Action: Save Pin inside custom board folder
  const handleSaveToBoard = async (pinId: string, boardId: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    const board = boards.find((b) => b.id === boardId);
    if (!board) return;

    const boardRef = doc(db, "boards", boardId);
    const pinIds = board.pinIds || [];
    const exists = pinIds.includes(pinId);
    const updatedPinIds = exists
      ? pinIds.filter((id) => id !== pinId)
      : [...pinIds, pinId];

    try {
      await updateDoc(boardRef, {
        pinIds: updatedPinIds,
        pinCount: updatedPinIds.length
      });

      // Show dynamic user-curated toast
      if (!exists) {
        showToast(`Successfully saved to board "${board.name}"!`);
      } else {
        showToast(`Removed from board "${board.name}".`);
      }

      // satisfying security rule structure of authorId == user.id
      const pinRef = doc(db, "pins", pinId);
      const pinSnap = await getDoc(pinRef);
      if (!pinSnap.exists()) {
        const pin = pinsCatalog.find((p) => p.id === pinId);
        if (pin) {
          await setDoc(pinRef, {
            ...pin,
            authorId: user.id, 
            createdAt: new Date().toISOString()
          });
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `boards/${boardId}`);
    }
  };

  // Action: Create customized Pin from uploader
  const handleCreatePin = async (
    pinData: Omit<Pin, "id" | "authorId" | "authorName" | "authorAvatar" | "likesCount" | "likedBy" | "createdAt">,
    boardId?: string
  ) => {
    if (!user) return;

    const pinId = "pin_" + Math.random().toString(36).substr(2, 9);
    const newPin: Pin = {
      ...pinData,
      id: pinId,
      authorId: user.id,
      authorName: user.displayName,
      authorAvatar: user.photoURL,
      likesCount: 0,
      likedBy: [],
      createdAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, "pins", pinId), newPin);
      if (boardId) {
        await handleSaveToBoard(pinId, boardId);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `pins/${pinId}`);
    }
  };

  // Action: Create folder board
  const handleCreateBoard = async (name: string, description: string) => {
    if (!user) return;

    const boardId = "brd_" + Math.random().toString(36).substr(2, 9);
    const newBoard: Board = {
      id: boardId,
      name,
      description: description || undefined,
      ownerId: user.id,
      pinCount: 0,
      pinIds: [],
      createdAt: new Date().toISOString()
    };

    try {
      await setDoc(doc(db, "boards", boardId), newBoard);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `boards/${boardId}`);
    }
  };

  // Action: Delete board
  const handleDeleteBoard = async (boardId: string) => {
    try {
      await deleteDoc(doc(db, "boards", boardId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `boards/${boardId}`);
    }
  };

  // Action: Change Avatar profile picture immediately uploader
  const handleProfileImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUpdatingProfile(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64Str = reader.result as string;
      const userDocRef = doc(db, "users", user.id);
      try {
        await updateDoc(userDocRef, { photoURL: base64Str });
        setUser(prev => prev ? { ...prev, photoURL: base64Str } : null);
        alert("Awesome! New profile image saved permanently to database!");
      } catch (err) {
        console.error("Avatar write err", err);
      } finally {
        setUpdatingProfile(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // Action: Toggle follow relationship in Firestore
  const handleFollowToggle = async (targetId: string) => {
    if (!user) {
      alert("Please sign in or create an account to follow creators!");
      return;
    }
    const docId = `follow_${user.id}_${targetId}`;
    const followDocRef = doc(db, "follows", docId);
    const currentlyFollowing = followingIds.includes(targetId);

    try {
      if (currentlyFollowing) {
        await deleteDoc(followDocRef);
      } else {
        await setDoc(followDocRef, {
          id: docId,
          followerId: user.id,
          followingId: targetId,
          createdAt: new Date().toISOString()
        });
      }
    } catch (err) {
      console.error("Error toggling follow:", err);
    }
  };

  // Action: Launch user direct chat messaging
  const handleStartDirectChat = (targetUser: UserProfile) => {
    setDmTargetUser(targetUser);
    setActiveTab(Tab.CHATROOM);
  };

  // Action: Update Bio text
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setUpdatingProfile(true);
    const userDocRef = doc(db, "users", user.id);
    const updatedProfile = {
      ...user,
      displayName: displayNameInput.trim() || user.displayName,
      bio: bioInput.trim()
    };

    try {
      await updateDoc(userDocRef, {
        displayName: updatedProfile.displayName,
        bio: updatedProfile.bio
      });
      setUser(updatedProfile);
      alert("Bio parameters stored successfully!");
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.id}`);
    } finally {
      setUpdatingProfile(false);
    }
  };

  const handleSignOut = async () => {
    if (confirm("Disconnect session?")) {
      await signOut(auth);
      setUser(null);
      setViewingUserProfile(null);
      setActiveTab(Tab.EXPLORE);
    }
  };

  // Access user account lookup handler
  const handleViewUserProfile = async (userId: string, userName: string, userAvatar?: string) => {
    if (user && userId === user.id) {
      setViewingUserProfile(null);
      setActiveTab(Tab.PROFILE);
      return;
    }

    setAuthChecking(true);
    const userRef = doc(db, "users", userId);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        setViewingUserProfile(snap.data() as UserProfile);
      } else {
        // Build simulated temporary view card
        setViewingUserProfile({
          id: userId,
          displayName: userName,
          photoURL: userAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${userId}`,
          bio: "Design aesthetics curator on hi photo. Sharing visual high-definition art concepts.",
          createdAt: new Date().toISOString()
        });
      }
      setActiveTab(Tab.PROFILE);
    } catch {
      // Fallback uploader profile
    } finally {
      setAuthChecking(false);
    }
  };

  const handleClearCachedSettings = () => {
    if (confirm("Flush local search histories and chat threads?")) {
      localStorage.removeItem("pintrest_ai_chat_history");
      localStorage.removeItem("hi_photo_tickets");
      localStorage.removeItem("hi_photo_persona_id");
      alert("App caches cleared successfully!");
      window.location.reload();
    }
  };

  // Theme application class mapping
  const getThemeClass = () => {
    if (currentTheme === "cosmic") return "bg-neutral-900 text-gray-100 theme-dark";
    if (currentTheme === "warm") return "bg-[#faf8f5] text-amber-950 theme-warm";
    return "bg-white text-gray-900";
  };

  const getHeaderClass = () => {
    if (currentTheme === "cosmic") return "bg-neutral-950/95 border-neutral-800 text-white";
    if (currentTheme === "warm") return "bg-[#f4efe8]/95 border-amber-200/50 text-amber-950";
    return "bg-white/95 border-gray-150 text-gray-950";
  };

  return (
    <div 
      id="pinterest-root" 
      className={`min-h-screen flex flex-col font-sans transition-colors duration-300 antialiased ${getThemeClass()}`}
    >
      
      {/* 1. BRAND DYNAMIC HEADER (Screenshot 5 / 7 details) */}
      <header className={`sticky top-0 backdrop-blur-md border-b z-30 px-3 md:px-6 py-3.5 shrink-0 flex items-center justify-between gap-4 transition-colors duration-300 ${getHeaderClass()}`}>
        
        {/* "hi photo" Official Branded Logo and launch home */}
        <div 
          onClick={() => {
            setViewingUserProfile(null);
            setActiveTab(Tab.EXPLORE);
            setActiveCategory("All");
            setSearchQuery("");
          }}
          className="flex items-center gap-2.5 cursor-pointer shrink-0"
        >
          {/* CAMERA LENS ICON FROM GENERATE_IMAGE TOOL */}
          <div className="w-8.5 h-8.5 rounded-full overflow-hidden border border-red-500/10 shadow-xs ring-1 ring-red-500/20 bg-white p-0.5 flex items-center justify-center">
            <img 
              src="/src/assets/images/hi_photo_logo_1779354315335.png" 
              alt="hi photo logo" 
              className="w-full h-full object-cover scale-110" 
              onError={(e) => {
                // Inline SVG fallback on error
                (e.target as any).style.display = 'none';
              }}
            />
          </div>
          <span className="font-display text-base font-extrabold tracking-tight bg-linear-to-r from-red-600 to-orange-500 bg-clip-text text-transparent">
            hi photo
          </span>
        </div>

        {/* Tab Menu Options */}
        <nav className="hidden md:flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            id="tab-explore-btn"
            onClick={() => {
              setViewingUserProfile(null);
              setActiveTab(Tab.EXPLORE);
              setActiveCategory("All");
            }}
            className={`px-3 py-2 text-[11px] font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === Tab.EXPLORE 
                ? "bg-red-600 text-white shadow-xs" 
                : "text-gray-500 hover:text-red-500"
            }`}
          >
            <Compass size={13} />
            <span className="hidden md:inline">Feed</span>
          </button>

          {user && (
            <>
              <button
                id="tab-boards-btn"
                onClick={() => {
                  setViewingUserProfile(null);
                  setActiveTab(Tab.BOARDS);
                }}
                className={`px-3 py-2 text-[11px] font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === Tab.BOARDS 
                    ? "bg-red-600 text-white shadow-xs" 
                    : "text-gray-500 hover:text-red-500"
                }`}
              >
                <FolderHeart size={13} />
                <span className="hidden md:inline">Boards</span>
              </button>
            </>
          )}

          <button
            id="tab-chatroom-btn"
            onClick={() => {
              setViewingUserProfile(null);
              setActiveTab(Tab.CHATROOM);
            }}
            className={`px-3 py-2 text-[11px] font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === Tab.CHATROOM 
                ? "bg-red-600 text-white shadow-xs" 
                : "text-gray-500 hover:text-red-500"
            }`}
          >
            <MessageSquare size={13} />
            <span className="hidden md:inline">Chats</span>
          </button>

          <button
            id="tab-ai-btn"
            onClick={() => {
              setViewingUserProfile(null);
              setActiveTab(Tab.AI_INSPIRE);
            }}
            className={`px-3 py-2 text-[11px] font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === Tab.AI_INSPIRE 
                ? "bg-red-600 text-white shadow-xs" 
                : "text-gray-500 hover:text-red-500"
            }`}
          >
            <Bot size={13} />
            <span className="hidden md:inline">Pina AI</span>
          </button>

          <button
            id="tab-create-photo-btn"
            onClick={() => {
              setViewingUserProfile(null);
              setActiveTab(Tab.CREATE);
            }}
            className={`px-3 py-2 text-[11px] font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === Tab.CREATE 
                ? "bg-red-600 text-white shadow-xs" 
                : "text-gray-500 hover:text-red-500"
            }`}
          >
            <PlusCircle size={13} />
            <span className="hidden md:inline">Create Hi Photo</span>
          </button>

          <button
            id="tab-settings-btn"
            onClick={() => {
              setViewingUserProfile(null);
              setActiveTab(Tab.SETTINGS);
            }}
            className={`px-3 py-2 text-[11px] font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === Tab.SETTINGS 
                ? "bg-red-600 text-white shadow-xs" 
                : "text-gray-500 hover:text-red-500"
            }`}
          >
            <Settings size={13} />
            <span className="hidden md:inline">Settings</span>
          </button>

          <button
            id="tab-about-btn"
            onClick={() => {
              setViewingUserProfile(null);
              setActiveTab(Tab.ABOUT);
            }}
            className={`px-3 py-2 text-[11px] font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === Tab.ABOUT 
                ? "bg-red-600 text-white shadow-xs" 
                : "text-gray-500 hover:text-red-500"
            }`}
          >
            <Info size={13} />
            <span className="hidden md:inline">About</span>
          </button>

          {isUserAdmin && (
            <button
              id="tab-admin-dashboard-btn"
              onClick={() => {
                setViewingUserProfile(null);
                setActiveTab(Tab.ADMIN_DASHBOARD);
              }}
              className={`px-3 py-2 text-[11px] font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer ${
                activeTab === Tab.ADMIN_DASHBOARD 
                  ? "bg-blue-600 text-white shadow-xs animate-pulse" 
                  : "text-blue-500 hover:text-blue-600 hover:bg-blue-50"
              }`}
            >
              <ShieldAlert size={13} />
              <span className="hidden md:inline">Admin Dash</span>
            </button>
          )}
        </nav>

        {/* Global Search Box desktop */}
        <div className="grow max-w-sm relative hidden lg:block">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400 pointer-events-none">
            <Search size={13} />
          </span>
          <input
            id="global-search-input"
            type="text"
            placeholder="Search ultra HD tags..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setActiveTab(Tab.EXPLORE);
            }}
            className={`w-full pl-9 pr-8 py-2 text-xs rounded-full border border-transparent transition-all focus:outline-hidden ${
              currentTheme === "cosmic" 
                ? "bg-neutral-800 text-white focus:bg-neutral-700" 
                : "bg-gray-100 text-gray-900 focus:bg-white focus:border-gray-250"
            }`}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-2 text-gray-400 hover:text-gray-600 text-xs cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* Profile / auth state handler */}
        <div className="flex items-center gap-2 shrink-0">
          {authChecking ? (
            <span className="w-5 h-5 rounded-full border-2 border-gray-150 border-t-red-600 animate-spin shrink-0" />
          ) : user ? (
            <div className="flex items-center gap-1.5">
              <button
                id="navbar-profile-btn"
                onClick={() => {
                  setViewingUserProfile(null);
                  setActiveTab(Tab.PROFILE);
                }}
                className={`w-8.5 h-8.5 rounded-full overflow-hidden border transition-all cursor-pointer shrink-0 ${
                  activeTab === Tab.PROFILE && !viewingUserProfile ? "ring-2 ring-red-500 border-white" : "border-gray-150"
                }`}
                title="Your Profile"
              >
                <img 
                  src={user.photoURL} 
                  alt={user.displayName} 
                  className="w-full h-full object-cover" 
                  referrerPolicy="no-referrer"
                />
              </button>

              <button
                id="signout-launcher"
                onClick={handleSignOut}
                className="p-1.5 text-gray-400 hover:text-red-500 rounded-full hover:bg-gray-150 transition-colors cursor-pointer"
                title="Sign Out"
              >
                <LogOut size={13} />
              </button>
            </div>
          ) : (
            <button
              id="signup-launcher-btn"
              onClick={() => setAuthModalOpen(true)}
              className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-full transition-transform active:scale-95 cursor-pointer shadow-md shadow-red-100"
            >
              Sign In
            </button>
          )}
        </div>

      </header>

      {/* MOBILE ONLY SEARCH BAR */}
      <div className="p-3 border-b border-gray-150 block lg:hidden bg-gray-50/50">
        <div className="relative">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400 pointer-events-none">
            <Search size={13} />
          </span>
          <input
            id="global-search-mobile-input"
            type="text"
            placeholder="Search tags, style, aesthetic, interior..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setActiveTab(Tab.EXPLORE);
            }}
            className="w-full pl-9 pr-8 py-2 bg-white text-xs rounded-xl border border-gray-200 focus:outline-hidden text-gray-900"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3.5 top-2 text-gray-400 text-sm"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* 2. CORE ROUTER CANVAS */}
      <main className="grow flex flex-col pb-20 md:pb-0">
        {activeTab === Tab.EXPLORE && (
          <div className="w-full max-w-7xl mx-auto py-5 px-3 md:px-6 grow animate-fade-in flex flex-col">
            
            {/* Extended dynamic category pills selector list */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-5 scrollbar-none select-none">
              {EXTENDED_CATEGORIES.map((category) => (
                <button
                  id={`ctg-pill-${category.replace(/\s+/g, "-")}`}
                  key={category}
                  onClick={() => {
                    setActiveCategory(category);
                    setSearchQuery("");
                  }}
                  className={`px-4 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    activeCategory === category
                      ? "bg-red-600 text-white shadow-xs"
                      : "bg-gray-100 hover:bg-gray-150 text-gray-600"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            {/* Live Search & Feed Load State */}
            {apiLoading && (
              <div id="live-pinterest-loader" className="w-full flex items-center justify-center gap-2 mb-5 py-2 bg-red-50 text-red-700 text-[10px] font-semibold font-mono rounded-full border border-red-100/40 animate-pulse tracking-wide select-none">
                <RefreshCw size={11} className="animate-spin" />
                <span>RETRIEVING LIVE HI PHOTOS AESTHETICS ENGINE RESOURCE...</span>
              </div>
            )}

            {/* Empty search matches fallback */}
            {filteredPins.length === 0 ? (
              <div className="m-auto text-center py-20 flex flex-col items-center">
                <Search size={38} className="text-gray-300 mb-3" />
                <h3 className="font-semibold text-gray-800 text-xs">No visual matches under category</h3>
                <p className="text-[10px] text-gray-400 mt-1 max-w-xs font-sans">
                  Try other tabs or expand categories to reveal gorgeous dynamic 4K UHD imagery grids.
                </p>
                <button
                  id="reset-search-btn"
                  onClick={() => {
                    setSearchQuery("");
                    setActiveCategory("All");
                  }}
                  className="mt-6 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-xl transition-colors cursor-pointer border border-gray-250"
                >
                  Reset visual parameters
                </button>
              </div>
            ) : (
              /* Hi Photos Responsive Grid system (Custom comfort / cozy setting supporting ultra-wide) */
              <div className="grow">
                <div 
                  className={`gap-4 ${
                    gridDensity === "cozy"
                      ? "columns-3 sm:columns-4 md:columns-5 lg:columns-6 xl:columns-7 2xl:columns-8"
                      : "columns-2 sm:columns-3 md:columns-4 lg:columns-5 xl:columns-6 2xl:columns-7"
                  }`}
                >
                  {filteredPins.map((pin) => (
                    <div 
                      key={pin.id} 
                      className="break-inside-avoid mb-4"
                    >
                      <PinCard
                        pin={pin}
                        onClick={() => setSelectedPinId(pin.id)}
                        boards={boards}
                        onSaveToBoard={handleSaveToBoard}
                        onLikeToggle={handleLikeToggle}
                        onViewUserProfile={handleViewUserProfile}
                      />
                    </div>
                  ))}
                </div>

                {/* --- AUTOMATED UNENDING IMAGES DYNAMIC LOADER (Sentinel Observer) --- */}
                <div className="mt-8 py-6 border-t border-gray-100 flex flex-col items-center justify-center font-sans">
                  <p className="text-[10px] uppercase font-bold text-gray-400 tracking-widest font-mono mb-2">
                    Endless stream activated (auto-loading as you scroll)
                  </p>
                  <div className="flex items-center gap-2 text-xs font-semibold text-red-600">
                    {loadingMore ? (
                      <>
                        <RefreshCw size={14} className="animate-spin text-red-600" />
                        <span>Rendering UHD reference slots...</span>
                      </>
                    ) : (
                      <>
                        <span className="w-1.5 h-1.5 bg-red-600 rounded-full animate-ping" />
                        <span className="text-gray-400 text-[11px] font-sans">Scroll down to discover continuous inspirations</span>
                      </>
                    )}
                  </div>
                  {/* Invisible loader element monitored by intersection observer */}
                  <div ref={sentinelRef} className="h-4 w-full mt-4" />
                </div>

              </div>
            )}
          </div>
        )}

        {/* PROFILE Tab rendering BOTH current user AND click-through creator profiles */}
        {activeTab === Tab.PROFILE && (
          <ProfileLayout
            user={user}
            viewingUserProfile={viewingUserProfile}
            onNavigateBack={() => {
              if (viewingUserProfile) {
                setViewingUserProfile(null);
              } else {
                setActiveTab(Tab.EXPLORE);
              }
            }}
            onEditProfileTrigger={() => setActiveTab(Tab.SETTINGS)}
            boards={boards}
            pinsCatalog={pinsCatalog}
            onSelectPin={(pinId) => setSelectedPinId(pinId)}
            currentTheme={currentTheme}
            handleProfileImageUpload={handleProfileImageUpload}
            updatingProfile={updatingProfile}
            onCreateBoard={handleCreateBoard}
            onDeleteBoard={handleDeleteBoard}
            
            isFollowing={viewingUserProfile ? followingIds.includes(viewingUserProfile.id) : false}
            onFollowToggle={async () => {
              if (viewingUserProfile) {
                await handleFollowToggle(viewingUserProfile.id);
              }
            }}
            onStartDirectChat={handleStartDirectChat}
            followerCount={viewingUserProfile ? followsCatalog.filter(f => f.followingId === viewingUserProfile.id).length : followsCatalog.filter(f => f.followingId === user?.id).length}
            followingCount={viewingUserProfile ? followsCatalog.filter(f => f.followerId === viewingUserProfile.id).length : followsCatalog.filter(f => f.followerId === user?.id).length}
          />
        )}

        {/* Boards directory view */}
        {activeTab === Tab.BOARDS && (
          <div className="w-full">
            <div className="w-full max-w-6xl mx-auto px-4 pt-4 shrink-0 font-sans">
              <button
                id="boards-back-btn"
                onClick={() => setActiveTab(Tab.EXPLORE)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-black text-xs font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer border border-gray-150 hover:scale-[1.02] active:scale-95 duration-200 shadow-3xs"
              >
                <ArrowLeft size={13} strokeWidth={2.5} />
                <span>Back to Feed</span>
              </button>
            </div>
            <BoardView
              boards={boards}
              pinsCatalog={pinsCatalog}
              onCreateBoard={handleCreateBoard}
              onDeleteBoard={handleDeleteBoard}
              onSelectPin={(pinId) => setSelectedPinId(pinId)}
            />
          </div>
        )}

        {/* Pin Creator view */}
        {activeTab === Tab.CREATE && (
          <div className="w-full">
            <div className="w-full max-w-2xl mx-auto px-4 pt-4 shrink-0 font-sans">
              <button
                id="create-back-btn"
                onClick={() => setActiveTab(Tab.EXPLORE)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-black text-xs font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer border border-gray-150 hover:scale-[1.02] active:scale-95 duration-200 shadow-3xs"
              >
                <ArrowLeft size={13} strokeWidth={2.5} />
                <span>Back to Feed</span>
              </button>
            </div>
            <CreatePinView
              boards={boards}
              onCreatePin={handleCreatePin}
              onNavigateToTab={(tab) => {
                setActiveTab(tab);
                setActiveCategory("All");
              }}
            />
          </div>
        )}

        {/* Live Community chatroom lounge */}
        {activeTab === Tab.CHATROOM && (
          <div className="w-full h-full flex flex-col">
            <div className="w-full max-w-6xl mx-auto px-4 pt-4 shrink-0 font-sans">
              <button
                id="chatroom-back-btn"
                onClick={() => setActiveTab(Tab.EXPLORE)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-black text-xs font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer border border-gray-150 hover:scale-[1.02] active:scale-95 duration-200 shadow-3xs hover:border-gray-350"
              >
                <ArrowLeft size={13} strokeWidth={2.5} />
                <span>Back to Feed</span>
              </button>
            </div>
            <CommunityChatroom 
              onNavigateToTab={(tab) => setActiveTab(tab)}
              onViewUserProfile={handleViewUserProfile}
              directMessageTarget={dmTargetUser}
              onResetDirectMessageTarget={() => setDmTargetUser(null)}
            />
          </div>
        )}

        {/* Inspirational AI Assistant "Pina" */}
        {activeTab === Tab.AI_INSPIRE && (
          <div className="w-full h-full flex flex-col">
            <div className="w-full max-w-4xl mx-auto px-4 pt-4 shrink-0 font-sans bg-transparent">
              <button
                id="ai-back-btn"
                onClick={() => setActiveTab(Tab.EXPLORE)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-black text-xs font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer border border-gray-150 hover:scale-[1.02] active:scale-95 duration-200 shadow-3xs"
              >
                <ArrowLeft size={13} strokeWidth={2.5} />
                <span>Back to Feed</span>
              </button>
            </div>
            <AIChatroom />
          </div>
        )}

        {/* 2E. DETAILED SETTINGS TAB PANEL (Screenshot 5 / 7 details) */}
        {activeTab === Tab.SETTINGS && (
          <SettingsPanel
            user={user}
            currentTheme={currentTheme}
            setCurrentTheme={setCurrentTheme}
            gridDensity={gridDensity}
            setGridDensity={setGridDensity}
            displayNameInput={displayNameInput}
            setDisplayNameInput={setDisplayNameInput}
            bioInput={bioInput}
            setBioInput={setBioInput}
            updatingProfile={updatingProfile}
            onUpdateProfile={handleUpdateProfile}
            onSignOut={handleSignOut}
            onClearCachedSettings={handleClearCachedSettings}
            onBackToFeed={() => setActiveTab(Tab.EXPLORE)}
            onProfileImageUpload={handleProfileImageUpload}
          />
        )}

        {/* ABOUT & DEV PORTAL TAB PANEL */}
        {activeTab === Tab.ABOUT && (
          <div className="w-full max-w-6xl mx-auto px-4 py-8 font-sans">
            {/* Action Bar Header */}
            <div className="flex items-center justify-between pb-6 mb-8 border-b border-gray-100">
              <div>
                <h1 className="text-xl font-display font-extrabold tracking-tight text-gray-950">
                  About Hi Photos
                </h1>
                <p className="text-[11px] text-gray-400 mt-1">
                  Exquisite Visual Collections & Developer Connection Portals
                </p>
              </div>

              <button
                id="about-back-btn"
                onClick={() => setActiveTab(Tab.EXPLORE)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-black text-xs font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer border border-gray-150 hover:scale-[1.02] active:scale-95 duration-250 shadow-3xs"
              >
                <ArrowLeft size={13} strokeWidth={2.5} />
                <span>Back to Feed</span>
              </button>
            </div>

            {/* Grid Bento Content */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Platform info (cols-5) */}
              <div className={`lg:col-span-5 p-6 rounded-3xl border shadow-4xs ${
                currentTheme === "cosmic" 
                  ? "bg-neutral-900 border-neutral-800 text-white" 
                  : "bg-white border-gray-100 text-gray-950"
              }`}>
                <div className="flex items-center gap-2.5 mb-5">
                  <div className="w-8 h-8 rounded-full bg-red-650 flex items-center justify-center text-white text-xs font-extrabold shadow-xs">
                    HP
                  </div>
                  <div>
                    <h2 className="text-sm font-display font-black uppercase tracking-wider bg-linear-to-r from-red-600 to-orange-500 bg-clip-text text-transparent">
                      hi photo
                    </h2>
                    <p className="text-[9px] text-gray-400 uppercase font-bold tracking-widest leading-none mt-0.5">
                      Visual Curation Sandbox
                    </p>
                  </div>
                </div>

                <p className="text-xs text-gray-500 leading-relaxed font-sans mb-4">
                  Hi Photos is a high-fidelity visual exploration and sandbox social platform built to discover aesthetic interior items, structural Japandi kitchen layouts, Scandinavian architectural masterpieces, and modern concept interior designs.
                </p>

                <p className="text-xs text-gray-500 leading-relaxed font-sans mb-5">
                  Save visual items directly to personalized board folders, communicate in public lounge chatrooms or private direct channels, and run design iterations using our customized chat assistant <strong>Pina AI</strong>.
                </p>

                <div className="space-y-3 pt-3 border-t border-dashed border-gray-100">
                  <h3 className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">
                    Core Capabilities
                  </h3>
                  
                  <div className="flex gap-2.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5 shrink-0"></div>
                    <div>
                      <span className="text-[11px] font-bold block">UHD Responsive Masonry Columns</span>
                      <span className="text-[10px] text-gray-400">Optimized column alignments fitting from standard mobile widths to ultra-wide desktop displays cleanly.</span>
                    </div>
                  </div>

                  <div className="flex gap-2.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0"></div>
                    <div>
                      <span className="text-[11px] font-bold block">Intuitive Folder Boards</span>
                      <span className="text-[10px] text-gray-400">Quick-save indicators, real-time counters, and customizable directory folders to bookmark inspirations.</span>
                    </div>
                  </div>

                  <div className="flex gap-2.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0"></div>
                    <div>
                      <span className="text-[11px] font-bold block">Interactive Real-time Chats & Pina AI</span>
                      <span className="text-[10px] text-gray-400">Seamless communication rooms paired with server-side smart AI modeling support.</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Meet the Dev Akewushola Abdulbakri Temitope (cols-7) */}
              <div className={`lg:col-span-7 p-6 rounded-3xl border shadow-4xs ${
                currentTheme === "cosmic" 
                  ? "bg-neutral-900 border-neutral-800 text-white" 
                  : "bg-white border-gray-100 text-gray-950"
              }`}>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 mb-5 border-b border-gray-100">
                  <div>
                    <span className="text-[9px] uppercase font-bold px-2 py-0.5 rounded-md bg-red-100 text-red-700 tracking-wide font-mono select-none">
                      Lead Architect
                    </span>
                    <h2 className="text-base font-display font-black text-gray-950 tracking-tight mt-1">
                      Akewushola Abdulbakri Temitope
                    </h2>
                    <p className="text-[11px] text-gray-400 font-mono mt-0.5">
                      Ibadan, Nigeria • akewusholaabdulbakri101@gmail.com
                    </p>
                  </div>

                  <div className="flex items-center gap-1 bg-gray-50 px-2.5 py-1.5 rounded-xl border border-gray-150 font-mono text-[9px] text-gray-500">
                    <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-ping"></div>
                    <span>BUILD.WRITE.SING</span>
                  </div>
                </div>

                <div className="space-y-4 font-sans text-xs text-gray-500">
                  <div>
                    <h3 className="text-[11px] font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5 mb-1">
                      <span>The Dev Profile</span>
                    </h3>
                    <p className="leading-relaxed">
                      Multi-stack Engineer with 3+ years of professional experience architecting distributed networks, computer-based testing (CBT) infrastructures serving thousands of active concurrent sessions, and AI-driven platforms. Creative developer focused on high-scale server performance (Rust, Python) as well as gorgeous product interfaces (React, Next).
                    </p>
                  </div>

                  <div>
                    <h3 className="text-[11px] font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5 mb-1 font-mono text-[10px]">
                      <span>Collective & Creative Identity</span>
                    </h3>
                    <p className="leading-relaxed">
                      Beyond code, I recording rhythmic sonics and release tracks under the <strong>BNLSquad Collective</strong>. My ink work explores abstract human sentiment and philosophy in the digital modern era.
                    </p>
                  </div>
                </div>

                {/* Broadcasting Matrix Portals */}
                <div className="mt-6 pt-5 border-t border-dashed border-gray-100">
                  <h3 className="text-[10px] uppercase font-bold text-gray-400 tracking-wider mb-3">
                    Broadcasting Portals & Connect Matrix
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Spotify/Onerpm */}
                    <a
                      href="https://onerpm.link/843186549150"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-red-50 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide">Sound Catalogue</span>
                        <span className="text-[8px] bg-red-600 text-white rounded-md px-1 ml-1 scale-95 uppercase font-mono group-hover:scale-100 transition-transform">LISTEN</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">onerpm.link/BNLSquad</span>
                      <span className="text-[10px] text-gray-450 mt-1 leading-tight font-sans">BNLSquad rhythmic sound narratives.</span>
                    </a>

                    {/* GitHub */}
                    <a
                      href="https://github.com/Neaterry6"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-neutral-100 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide">Code Sandbox</span>
                        <span className="text-gray-400 text-xs">🐙</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">github.com/Neaterry6</span>
                      <span className="text-[10px] text-gray-455 mt-1 leading-tight font-sans">Explore open source repositories on GitHub.</span>
                    </a>

                    {/* Tech Whatsapp */}
                    <a
                      href="https://whatsapp.com/channel/0029VbBHmTuJ3jv2aotR312I"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-emerald-50 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide">Tech & Vision Updates</span>
                        <span className="text-[8px] bg-emerald-600 text-white rounded-md px-1.5 font-bold scale-95 group-hover:scale-100 transition-transform font-mono">CHANNEL</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">WhatsApp Tech Ecosystem</span>
                      <span className="text-[10px] text-gray-455 mt-1 leading-tight font-sans">Engineering architectures and updates.</span>
                    </a>

                    {/* BNLSquad WhatsApp */}
                    <a
                      href="https://whatsapp.com/channel/0029Vb759ty9MF96IIUKjb1p"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-blue-50 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide font-mono text-[9px]">BNLSquad Music Updates</span>
                        <span className="text-[8px] bg-blue-600 text-white rounded-md px-1.5 font-bold scale-95 group-hover:scale-100 transition-transform font-mono">CHANNEL</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">WhatsApp Music Ecosystem</span>
                      <span className="text-[10px] text-gray-455 mt-1 leading-tight font-sans">Direct portal for news and releases.</span>
                    </a>

                    {/* The Writer's collective channel */}
                    <a
                      href="https://whatsapp.com/channel/0029VbC0RTJ0G0XgfMN6II41"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-orange-50 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide">Writer's Collective</span>
                        <span className="text-[8px] bg-orange-600 text-white rounded-md px-1.5 font-bold font-mono">COLLECTIVE</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">The Ink Space</span>
                      <span className="text-[10px] text-gray-455 mt-1 leading-tight font-sans">Reflections, narrative records and abstract ink.</span>
                    </a>

                    {/* Contact Mail */}
                    <a
                      href="mailto:akewusholaabdulbakri101@gmail.com"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-purple-50 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide">Developer Inbound</span>
                        <span className="text-gray-400 text-[10px]">✉️</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">akewusholaabdulbakri101</span>
                      <span className="text-[10px] text-gray-455 mt-1 leading-tight font-sans">Hire or coordinate new concept integrations.</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ADMIN DASHBOARD TAB PANEL */}
        {activeTab === Tab.ADMIN_DASHBOARD && (
          <AdminDashboard
            currentTheme={currentTheme}
            onBackToFeed={() => setActiveTab(Tab.EXPLORE)}
            pinsCatalog={pinsCatalog}
            boards={boards}
          />
        )}
      </main>

      {/* MOBILE BOTTOM TAB BAR */}
      <nav className="fixed md:hidden bottom-0 left-0 right-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur-md px-2 py-1.5">
        <div className="flex items-center justify-between gap-1 overflow-x-auto scrollbar-none">
          <button
            onClick={() => {
              setViewingUserProfile(null);
              setActiveTab(Tab.EXPLORE);
              setActiveCategory("All");
            }}
            className={`min-w-[58px] px-2 py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center gap-1 ${
              activeTab === Tab.EXPLORE ? "text-red-600 bg-red-50" : "text-gray-500"
            }`}
          >
            <Compass size={14} />
            <span>Feed</span>
          </button>

          {user && (
            <button
              onClick={() => {
                setViewingUserProfile(null);
                setActiveTab(Tab.BOARDS);
              }}
              className={`min-w-[58px] px-2 py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center gap-1 ${
                activeTab === Tab.BOARDS ? "text-red-600 bg-red-50" : "text-gray-500"
              }`}
            >
              <FolderHeart size={14} />
              <span>Boards</span>
            </button>
          )}

          <button onClick={() => setActiveTab(Tab.CHATROOM)} className={`min-w-[58px] px-2 py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center gap-1 ${activeTab === Tab.CHATROOM ? "text-red-600 bg-red-50" : "text-gray-500"}`}>
            <MessageSquare size={14} />
            <span>Chats</span>
          </button>
          <button onClick={() => setActiveTab(Tab.AI_INSPIRE)} className={`min-w-[58px] px-2 py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center gap-1 ${activeTab === Tab.AI_INSPIRE ? "text-red-600 bg-red-50" : "text-gray-500"}`}>
            <Bot size={14} />
            <span>AI</span>
          </button>
          <button onClick={() => setActiveTab(Tab.CREATE)} className={`min-w-[58px] px-2 py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center gap-1 ${activeTab === Tab.CREATE ? "text-red-600 bg-red-50" : "text-gray-500"}`}>
            <PlusCircle size={14} />
            <span>Create</span>
          </button>
          <button onClick={() => setActiveTab(Tab.SETTINGS)} className={`min-w-[58px] px-2 py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center gap-1 ${activeTab === Tab.SETTINGS ? "text-red-600 bg-red-50" : "text-gray-500"}`}>
            <Settings size={14} />
            <span>Settings</span>
          </button>
          <button onClick={() => setActiveTab(Tab.ABOUT)} className={`min-w-[58px] px-2 py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center gap-1 ${activeTab === Tab.ABOUT ? "text-red-600 bg-red-50" : "text-gray-500"}`}>
            <Info size={14} />
            <span>About</span>
          </button>
          {user && (
            <button onClick={() => setActiveTab(Tab.PROFILE)} className={`min-w-[58px] px-2 py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center gap-1 ${activeTab === Tab.PROFILE ? "text-red-600 bg-red-50" : "text-gray-500"}`}>
              <User size={14} />
              <span>Profile</span>
            </button>
          )}
          {isUserAdmin && (
            <button onClick={() => setActiveTab(Tab.ADMIN_DASHBOARD)} className={`min-w-[58px] px-2 py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center gap-1 ${activeTab === Tab.ADMIN_DASHBOARD ? "text-blue-600 bg-blue-50" : "text-blue-500"}`}>
              <ShieldAlert size={14} />
              <span>Admin</span>
            </button>
          )}
        </div>
      </nav>

      {/* --- ADD FLOATING ACTION OVERLAY (Screenshot 2: Add a Pin or board) --- */}
      {user && (
        <div className="fixed bottom-20 md:bottom-6 right-6 z-35 font-sans">
          <button
            id="floating-drawer-toggle-btn"
            onClick={() => setAddDrawerOpen(!addDrawerOpen)}
            className="w-12 h-12 bg-red-600 hover:bg-red-700 text-white rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer hover:rotate-90 duration-300"
            title="Create a gorgeous Pin or board folder"
          >
            <Plus size={22} strokeWidth={2.5} />
          </button>

          {/* Screenshot 2 Modal Sheet Slide-up simulation drawer */}
          {addDrawerOpen && (
            <div className="absolute right-0 bottom-14 w-60 bg-white rounded-2xl p-4 shadow-2xl border border-gray-100 z-40 text-left scale-100 transition-all font-sans animate-fade-in text-gray-900">
              <div className="flex items-center justify-between mb-3.5 pb-2 border-b border-gray-100">
                <span className="text-[10px] uppercase font-extrabold text-gray-400 tracking-wider font-mono">
                  Aesthetic tools
                </span>
                <button onClick={() => setAddDrawerOpen(false)} className="text-gray-400 hover:text-red-500 cursor-pointer">
                  <X size={13} />
                </button>
              </div>

              <div className="space-y-1 text-xs">
                <button
                  id="drawer-create-website-pin"
                  onClick={() => {
                    setAddDrawerOpen(false);
                    setActiveTab(Tab.CREATE);
                  }}
                  className="w-full text-left py-2 px-2.5 hover:bg-red-50 text-gray-800 rounded-lg flex items-center gap-2 font-bold transition-all cursor-pointer"
                >
                  <span className="text-sm">🌐</span>
                  <span>Create Website Pin</span>
                </button>

                <button
                  id="drawer-create-photo-pin"
                  onClick={() => {
                    setAddDrawerOpen(false);
                    setActiveTab(Tab.CREATE);
                  }}
                  className="w-full text-left py-2 px-2.5 hover:bg-red-50 text-gray-800 rounded-lg flex items-center gap-2 font-bold transition-all cursor-pointer"
                >
                  <span className="text-sm">📷</span>
                  <span>Create Photo Pin</span>
                </button>

                <button
                  id="drawer-create-board"
                  onClick={() => {
                    setAddDrawerOpen(false);
                    setActiveTab(Tab.BOARDS);
                    const promptName = prompt("Enter folder Board name:");
                    if (promptName?.trim()) {
                      handleCreateBoard(promptName.trim(), "Custom visual inspiration folder");
                    }
                  }}
                  className="w-full text-left py-2 px-2.5 hover:bg-red-50 text-gray-800 rounded-lg flex items-center gap-2 font-bold transition-all cursor-pointer"
                >
                  <span className="text-sm">📁</span>
                  <span>Create Folder Board</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. MAIN MODAL OVERLAYS */}
      
      {/* Auth Panel modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />

      {/* Pin details inspect modal */}
      {selectedPinId && (
        <PinDetailModal
          pinId={selectedPinId}
          pinsCatalog={pinsCatalog}
          boards={boards}
          onClose={() => setSelectedPinId(null)}
          onSaveToBoard={handleSaveToBoard}
          onLikeToggle={handleLikeToggle}
          onSelectPin={(nextId) => {
            setSelectedPinId(nextId);
          }}
          onSelectTag={(tag) => {
            setSearchQuery(tag);
            setActiveCategory("All");
            setActiveTab(Tab.EXPLORE);
            setSelectedPinId(null);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onViewUserProfile={(authorId, authorName, authorAvatar) => {
            handleViewUserProfile(authorId, authorName, authorAvatar);
            setSelectedPinId(null);
          }}
        />
      )}

      {/* Dynamic Slide-Up Toast Notification for actions */}
      <div 
        id="toast-notification-banner"
        className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-55 transform transition-all duration-300 pointer-events-none flex items-center justify-center ${
          toast.show ? "translate-y-0 opacity-100 scale-100 font-sans" : "translate-y-4 opacity-0 scale-90"
        }`}
      >
        <div className="bg-neutral-900/95 backdrop-blur-md border border-neutral-800 text-white shadow-xl rounded-full px-5 py-2.5 flex items-center gap-2.5 text-xs font-semibold tracking-wide select-none">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"></div>
          <span>{toast.message}</span>
        </div>
      </div>

      {/* Brand footer */}
      <footer className="py-4.5 text-center mt-auto border-t border-gray-150 shrink-0 text-[9px] text-gray-400 font-mono flex items-center justify-center gap-2 select-none">
        <span>hi photo Official Engine</span>
        <span>•</span>
        <span>UHD 4K Explorations</span>
        <span>•</span>
        <span>Powered by Gemini 3.5 Assistant</span>
      </footer>

    </div>
  );
}
