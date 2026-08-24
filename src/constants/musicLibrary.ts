/** Curated free/demo tracks users can attach to image or video posts (Facebook/WhatsApp style). */
export type MusicTrack = {
  id: string;
  title: string;
  artist: string;
  /** Public audio URL (royalty-free / demo). Users can also upload their own. */
  url: string;
  mood: string;
  source?: string;
  videoId?: string;
  needsExtract?: boolean;
  cover?: string;
  duration?: number;
  download_url?: string | null;
};

export const MUSIC_LIBRARY: MusicTrack[] = [
  {
    id: "chill-lofi",
    title: "Soft Focus",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    mood: "Chill",
  },
  {
    id: "upbeat-drive",
    title: "City Drive",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
    mood: "Upbeat",
  },
  {
    id: "dreamy",
    title: "Golden Hour",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
    mood: "Dreamy",
  },
  {
    id: "cinematic",
    title: "Wide Open",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3",
    mood: "Cinematic",
  },
  {
    id: "happy",
    title: "Sunny Side",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-9.mp3",
    mood: "Happy",
  },
  {
    id: "night",
    title: "After Dark",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-14.mp3",
    mood: "Night",
  },
  {
    id: "pulse",
    title: "Neon Pulse",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-10.mp3",
    mood: "Energy",
  },
  {
    id: "calm-sea",
    title: "Calm Sea",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-13.mp3",
    mood: "Calm",
  },
  {
    id: "loft",
    title: "Loft Morning",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-16.mp3",
    mood: "Lo-fi",
  },
  {
    id: "sh-4",
    title: "Open Road",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3",
    mood: "Drive",
  },
  {
    id: "sh-5",
    title: "Skyline",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3",
    mood: "Urban",
  },
  {
    id: "sh-6",
    title: "Quiet Room",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3",
    mood: "Soft",
  },
  {
    id: "sh-7",
    title: "Spark",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3",
    mood: "Bright",
  },
  {
    id: "sh-11",
    title: "Midnight Walk",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-11.mp3",
    mood: "Moody",
  },
  {
    id: "sh-12",
    title: "Coastline",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-12.mp3",
    mood: "Fresh",
  },
  {
    id: "sh-15",
    title: "Festival",
    artist: "Hi Photos Sounds",
    url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-15.mp3",
    mood: "Party",
  },
];

/** How music is fetched for posts:
 * 1. Search this built-in library by title / artist / mood
 * 2. Upload your own audio file (stored in browser media DB / object URL)
 * 3. Paste any public mp3/m4a URL
 * 4. Optional future: Jamendo / freemusicarchive with API keys
 */
export function searchMusicLibrary(query: string): MusicTrack[] {
  const q = query.trim().toLowerCase();
  if (!q) return MUSIC_LIBRARY;
  return MUSIC_LIBRARY.filter((t) =>
    [t.title, t.artist, t.mood, t.id].join(" ").toLowerCase().includes(q)
  );
}
