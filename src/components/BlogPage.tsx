import React, { useState, useEffect } from "react";
import { Newspaper, TrendingUp, ExternalLink, RefreshCw, Search, Wifi, Shield, MessageSquare, Globe } from "lucide-react";

interface BlogPost {
  id: string;
  title: string;
  summary: string;
  category: string;
  date: string;
  readTime: string;
  icon: any;
  color: string;
  tags: string[];
  source?: string;
}

const CATEGORY_ICONS: Record<string, any> = {
  "Feature Updates": TrendingUp,
  "Security": Shield,
  "Tips & Tricks": MessageSquare,
  "Industry": Globe,
  "Updates": Wifi,
};

const BLOG_POSTS: BlogPost[] = [
  {
    id: "1",
    title: "WhatsApp Communities Get Major Upgrade",
    summary: "New admin controls, announcement groups, and sub-group management roll out globally. Communities now support up to 100 groups with enhanced moderation tools.",
    category: "Feature Updates",
    date: "Aug 6, 2026",
    readTime: "3 min",
    icon: TrendingUp,
    color: "bg-green-500",
    tags: ["communities", "admin", "groups"],
  },
  {
    id: "2",
    title: "End-to-End Encrypted Backups Now Free for All",
    summary: "WhatsApp rolls out free end-to-end encrypted cloud backups to all users worldwide, previously a paid feature for iOS users only.",
    category: "Security",
    date: "Aug 5, 2026",
    readTime: "4 min",
    icon: Shield,
    color: "bg-blue-500",
    tags: ["encryption", "backup", "privacy"],
  },
  {
    id: "3",
    title: "WhatsApp Channels Cross 500 Million Subscribers",
    summary: "The broadcast-style Channels feature hits a massive milestone as creators flock to the platform for one-way content distribution.",
    category: "Industry",
    date: "Aug 4, 2026",
    readTime: "2 min",
    icon: Globe,
    color: "bg-purple-500",
    tags: ["channels", "creators", "milestone"],
  },
  {
    id: "4",
    title: "New Poll Features: Quiz Mode & Ranked Voting",
    summary: "WhatsApp introduces quiz-style polls with correct answers and ranked choice voting for group chats. Perfect for events and decision-making.",
    category: "Feature Updates",
    date: "Aug 3, 2026",
    readTime: "3 min",
    icon: TrendingUp,
    color: "bg-yellow-500",
    tags: ["polls", "groups", "features"],
  },
  {
    id: "5",
    title: "How to Use WhatsApp's New Screen Sharing in Video Calls",
    summary: "Step-by-step guide to sharing your screen during WhatsApp video calls, now with annotation tools and presenter mode.",
    category: "Tips & Tricks",
    date: "Aug 2, 2026",
    readTime: "5 min",
    icon: MessageSquare,
    color: "bg-orange-500",
    tags: ["video", "calls", "tips"],
  },
  {
    id: "6",
    title: "WhatsApp Business Gets AI-Powered Auto Replies",
    summary: "Small businesses can now use AI-generated smart replies that understand context and tone. The feature works in 15 languages.",
    category: "Feature Updates",
    date: "Aug 1, 2026",
    readTime: "4 min",
    icon: TrendingUp,
    color: "bg-teal-500",
    tags: ["business", "AI", "automation"],
  },
  {
    id: "7",
    title: "WhatsApp Launches Multi-Device Support for Tablets",
    summary: "Official tablet app finally arrives for iPad and Android tablets, supporting full feature parity with phone companion mode.",
    category: "Updates",
    date: "Jul 30, 2026",
    readTime: "3 min",
    icon: Wifi,
    color: "bg-indigo-500",
    tags: ["tablet", "multi-device", "update"],
  },
  {
    id: "8",
    title: "Privacy Checkup: Review Your WhatsApp Settings",
    summary: "A guide to WhatsApp's new Privacy Checkup feature that walks you through who can see your info, groups, and status updates.",
    category: "Security",
    date: "Jul 28, 2026",
    readTime: "6 min",
    icon: Shield,
    color: "bg-red-500",
    tags: ["privacy", "settings", "security"],
  },
];

export default function BlogPage() {
  const [posts, setPosts] = useState<BlogPost[]>(BLOG_POSTS);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);

  const categories = ["All", ...Array.from(new Set(BLOG_POSTS.map((p) => p.category)))];

  const filteredPosts = posts.filter((post) => {
    const matchesCategory = selectedCategory === "All" || post.category === selectedCategory;
    const matchesSearch = !searchQuery || 
      post.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      post.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const handleRefresh = () => {
    setLoading(true);
    setTimeout(() => {
      setPosts([...BLOG_POSTS]);
      setLoading(false);
    }, 800);
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 md:p-6 animate-fade-in">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-2xl bg-green-500 flex items-center justify-center">
            <Newspaper size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-lg font-black text-gray-900 dark:text-white">WhatsApp Pulse</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">Daily news, trends & updates</p>
          </div>
          <button 
            onClick={handleRefresh}
            className="ml-auto p-2 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw size={16} className={`text-gray-500 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          placeholder="Search articles..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500/30"
        />
      </div>

      {/* Categories */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              selectedCategory === cat
                ? "bg-green-500 text-white shadow-sm"
                : "bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-slate-700"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Posts Grid */}
      <div className="space-y-4">
        {filteredPosts.length === 0 ? (
          <div className="text-center py-12 text-gray-400 dark:text-gray-500">
            <Newspaper size={32} className="mx-auto mb-3 opacity-50" />
            <p className="text-sm font-semibold">No articles found</p>
          </div>
        ) : (
          filteredPosts.map((post, idx) => {
            const PostIcon = post.icon || CATEGORY_ICONS[post.category] || Newspaper;
            return (
              <div
                key={post.id}
                className="rounded-2xl border border-gray-150 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:shadow-lg transition-all cursor-pointer group"
                style={{ animationDelay: `${idx * 60}ms` }}
              >
                <div className="flex items-start gap-4">
                  <div className={`w-10 h-10 rounded-xl ${post.color} flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform`}>
                    <PostIcon size={18} className="text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{post.category}</span>
                      <span className="text-[10px] text-gray-300">•</span>
                      <span className="text-[10px] text-gray-400">{post.date}</span>
                    </div>
                    <h3 className="text-sm font-black text-gray-900 dark:text-white mb-1.5 leading-tight group-hover:text-green-600 dark:group-hover:text-green-400 transition-colors">
                      {post.title}
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed line-clamp-2">
                      {post.summary}
                    </p>
                    <div className="flex items-center gap-3 mt-3">
                      <span className="text-[10px] text-gray-400">{post.readTime} read</span>
                      <div className="flex gap-1.5">
                        {post.tags.slice(0, 3).map((tag) => (
                          <span key={tag} className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-slate-800 text-[9px] font-semibold text-gray-500 dark:text-gray-400">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <ExternalLink size={14} className="text-gray-300 dark:text-gray-600 shrink-0 mt-1 group-hover:text-green-500 transition-colors" />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Trending Topics */}
      <div className="mt-8 p-5 rounded-2xl border border-gray-150 dark:border-slate-800 bg-white dark:bg-slate-900">
        <h3 className="text-xs font-black text-gray-900 dark:text-white mb-3 flex items-center gap-2">
          <TrendingUp size={14} className="text-green-500" />
          Trending Topics
        </h3>
        <div className="flex flex-wrap gap-2">
          {["#WhatsAppUpdate", "#EndToEndEncryption", "#Communities", "#BusinessAPI", "#MultiDevice", "#StatusPrivacy", "#GroupAdmin", "#ChatLock"].map((tag) => (
            <button
              key={tag}
              onClick={() => setSearchQuery(tag.replace("#", ""))}
              className="px-3 py-1.5 rounded-full bg-green-50 dark:bg-green-500/10 text-xs font-semibold text-green-700 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-500/20 transition-colors cursor-pointer"
            >
              {tag}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
