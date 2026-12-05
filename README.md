# Hi Photos

Hi Photos is a visual discovery and creator platform for discovering inspiration, publishing media, organizing boards, messaging creators, and managing the platform.

## Core stack

- React 19 + TypeScript
- Vite + Tailwind CSS v4
- Express.js for the small set of public/server utilities
- Firebase Authentication
- Cloud Firestore
- Firebase Storage
- WebSocket (ws) for realtime UI features
- Google Gemini API where configured
- Pinterest/Unsplash-style external discovery sources

## Firebase architecture

Firebase is the application's source of truth for authentication and user/content data.

### Authentication

- Google sign-in through Firebase Authentication
- Email/password sign-up and sign-in through Firebase Authentication
- Firebase's persisted browser auth session
- Password reset emails through Firebase
- Email verification through Firebase
- Admin status is determined from the Firebase user email and the user's Firestore document
- Platform owner/admin: akewusholaabdulbakri101@gmail.com

The client listens directly to Firebase's onAuthStateChanged observer. There is no Supabase auth compatibility layer or local-password fallback.

### Firestore

The app stores platform data in Cloud Firestore collections, including:

- users
- pins
- boards
- notifications
- pins/{pinId}/comments
- Community/direct-message collections used by the UI

User profiles are keyed by the Firebase Authentication UID.

### Firebase Storage

Authenticated uploads are stored under:

users/{firebaseUid}/uploads/{timestamp-random}.{extension}

The client receives a Firebase Storage download URL and stores that URL in the corresponding Firestore document.

## Environment variables

Set these in local .env and in Railway Variables:

    VITE_FIREBASE_API_KEY=...
    VITE_FIREBASE_AUTH_DOMAIN=...
    VITE_FIREBASE_PROJECT_ID=...
    VITE_FIREBASE_STORAGE_BUCKET=...
    VITE_FIREBASE_MESSAGING_SENDER_ID=...
    VITE_FIREBASE_APP_ID=...
    VITE_FIREBASE_MEASUREMENT_ID=...

    GEMINI_API_KEY=...
    VITE_PUBLIC_APP_URL=...
    VITE_IMGBB_API_KEY=...
    API_ACCESS_KEY=...
    ADMIN_API_KEY=...

`ADMIN_API_KEY` is a long random string. The admin console endpoints
(`/api/admin/users`, `/api/admin/users/:id/toggle-admin`,
`/api/admin/users/:id/ban`) require it in an `x-admin-key` header or as a bearer
token, and refuse every request when it is unset. Generate one with
`openssl rand -hex 32`.

The Firebase web configuration is intentionally exposed to the browser through VITE_* variables. Firebase Security Rules are what protect Firestore and Storage data; do not place service-account private keys in Vite variables.

## Firebase Console setup

1. Enable Google and Email/Password under Firebase Authentication sign-in methods.
2. Create/enable Cloud Firestore.
3. Create/enable Firebase Storage.
4. Add the Railway production domain to Firebase Authentication authorized domains.
5. Add localhost for local development if needed.
6. Configure Firestore and Storage Security Rules so users can only modify data they are allowed to modify.
7. Add the seven VITE_FIREBASE_* values to Railway.

## Local development

    npm install
    npm start

`npm start` runs `tsx server.ts`, which boots the full-stack server (Express, API endpoints, WebSockets, and Vite middleware) directly without requiring a pre-existing `dist/` build.

Production build:

    npm run build
    NODE_ENV=production node dist/server.cjs

npm run build invokes Vite and esbuild through their package entrypoints, which also works in deployment environments where npm binary symlinks are unavailable.

## Deployment

The current production deployment is Railway. The Express server listens on the platform-provided PORT and serves the Vite production build.

Firebase remains the backend for authentication, Firestore data, and Storage uploads; Railway is only the web/server runtime.

## Public search API

The backend exposes a public JSON search endpoint for web apps or APK clients.

### GET /api/search

Searches external discovery sources and returns a flat JSON list of pins.

Query parameters:

| Parameter | Type | Default | Description |
|---|---|---:|---|
| q | string | — | Required search term, e.g. cat, bedroom, anime |
| limit | int | 16 | Maximum results, from 1 to 50 |
| key | string | — | Optional API key when API_ACCESS_KEY is configured |

Example:

    curl "https://hi-photos-production.up.railway.app/api/search?q=cat&limit=16"

### GET /api/health

Returns a simple deployment health response:

    { "ok": true, "service": "hi-photos", "ts": 1754600000000 }

## Important security notes

- Never commit Firebase service-account private keys.
- Firebase client configuration is not a service-account secret.
- Enforce authorization with Firestore and Storage Security Rules, not only React UI checks.
- Admin UI checks are convenience controls; Firebase rules must enforce privileged writes.
- Keep API keys for server-side external services in Railway environment variables.

## Removed legacy backend

The old Supabase dependency, Supabase auth facade, local password fallback, and Supabase search integration have been removed. Firebase Authentication + Cloud Firestore + Firebase Storage are now the application's backend foundation.