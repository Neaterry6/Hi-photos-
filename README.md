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

## Env Variables

GEMINI_API_KEY, EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, VITE_IMGBB_API_KEY, VITE_PUBLIC_APP_URL
