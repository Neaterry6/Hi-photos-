# Hi Photos

A visual discovery platform for finding inspiration, sharing photos, and connecting with creators.

## Features

- Infinite scroll feed with Pinterest + Unsplash content
- Real-time direct messaging via WebSocket
- AI assistant for signups, searches, and navigation
- Create and share photos, videos, audio, and text posts
- Boards to organize pins
- Supabase auth with email/password (localStorage fallback)
- Admin panel with user management, stats, invite system
- Security headers, rate limiting, server-side API keys
- Community lounge chat + support ticket system

## Tech Stack

React 19, TypeScript, Vite, Tailwind CSS v4, Express.js, Supabase, WebSocket (ws), Google Gemini API

## Quick Start

npm install
npm run build
NODE_ENV=production node dist/server.cjs

`npm run build` invokes Vite and esbuild through their package entrypoints rather
than `node_modules/.bin`, so builds also work in deploy environments that disable
npm binary symlinks.

## Env Variables

GEMINI_API_KEY, EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, VITE_IMGBB_API_KEY, VITE_PUBLIC_APP_URL

## Public Search API

The backend exposes a unified JSON search endpoint for web apps or APKs to consume.

### `GET /api/search`

Searches Pinterest (primary) and the Supabase `posts` table (if configured), merges
and dedupes results, and falls back to high-quality Unsplash images when nothing else
returns. Returns a flat JSON list of pins.

**Query params**
| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `q` | string | — | **Required.** Search term (e.g. `cat`, `bedroom`, `anime`) |
| `limit` | int | `16` | Max results (1–50) |
| `key` | string | — | Optional. API key if `API_ACCESS_KEY` is set |

**Example**
```bash
curl "https://hi-photos-production.up.railway.app/api/search?q=cat&limit=16"
```

**Response**
```json
{
  "query": "cat",
  "count": 16,
  "sources": ["pinterest"],
  "tookMs": 120,
  "results": [
    {
      "id": "pinterest_...",
      "title": "Cat Inspo #1",
      "description": "...",
      "imageUrl": "https://...",
      "category": "All",
      "tags": ["cat"],
      "authorName": "Luna Thorne",
      "authorAvatar": "https://api.dicebear.com/...",
      "likesCount": 120,
      "createdAt": "2026-08-07T..."
    }
  ]
}
```

### `GET /api/health`
Health check for uptime/monitoring.
```json
{ "ok": true, "service": "hi-photos", "ts": 1754600000000 }
```

### Restricting the search endpoint (optional)
Set `API_ACCESS_KEY` in your environment to require a key. Callers then send either:
- Header: `x-api-key: <your-key>`
- Query param: `?key=<your-key>`

To include your own Supabase content in search results, set `SUPABASE_TABLE` to your
posts table name (e.g. `posts`). The endpoint reads `imageUrl`, `title`, `description`,
`category`, `tags`, `authorName`, `authorAvatar`, `likesCount`, and `createdAt` columns.
