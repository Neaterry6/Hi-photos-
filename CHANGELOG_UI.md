# Hi Photos – UI & Feature Update (Aug 2026)

## Changes in this build

### Auth
- Signup no longer requires Date of Birth, Gender, and Location (optional).
- Username can auto-derive from email prefix.
- Minimum password length validation (6+).
- Clearer error messages.

### Games Lobby (iMessage-style)
- Completely redesigned lobby with modern card grid.
- Solo games: Fruit Slash, Arrow Shoot, Memory Match, Whack-a-Mole, Simon Says, Word Scramble, **Rock Paper Scissors** (new).
- Multiplayer: Tic Tac Toe challenge friends from DMs.
- Real-time invites via WebSocket.
- Better visual hierarchy, gradients, and hover states.

### Search
- Server production-asset detection fixed (Vite works correctly in dev).
- `/api/search` continues to use Pinterest + Supabase + high-quality Unsplash fallbacks.
- More resilient when Pinterest scrape fails.

### General
- App name remains **Hi Photos**.
- Feed, Chat, Reels, Boards, AI assistant, and Admin remain intact.
- Dark / Light theme support preserved.

## How to run
```bash
npm install
npx vite --host 0.0.0.0 --port 5173   # frontend only
# or
npx tsx server.ts                     # full stack (API + WS + search)
```

## Recommended next steps
- Add API keys for production Pinterest / Unsplash Source if available.
- Connect real Supabase project for persistent users & pins.

## Reverse Image Search Engine (latest)

- Full `/api/reverse-image-search` rewrite:
  - Accepts uploaded image (base64)
  - Saves to `/uploads` (optional ImgBB public URL)
  - AI vision analysis (Gemini preferred, Agnes fallback): description, keywords, objects, style, OCR text, origin guess
  - Related images from Pinterest + Unsplash-quality fallbacks
  - Source engines: Google Lens, Bing Visual Search, Yandex Images, TinEye (open in new tab with the hosted image URL)
- Visual Search tab UI shows AI analysis chips + source cards + related pin grid
- Requires full stack server: `npx tsx server.ts` (Vite alone has no API)
- Optional: set `GEMINI_API_KEY`, `VITE_IMGBB_API_KEY`, `APP_URL` for best results

## FFmpeg video trim + more (latest)

- `POST /api/video/trim` — real cut with FFmpeg (libx264 + aac)
- Create flow: Edit/trim video → upload → server re-encode → replaces video URL
- Music search hits `/api/music-search` (local library + optional Jamendo)
- Save / Load draft on Create
- Stories: quick music chips from library
- Pin music badge: Play + Use (copy track meta)
