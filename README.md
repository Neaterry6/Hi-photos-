# Hi Photos (Android)

Native **Kotlin + Jetpack Compose** rewrite of the Hi Photos visual discovery, moodboard, community lounge, and AI creative studio app.

## Features
- **Explore Feed**: Adaptive staggered masonry grid with category chips, keyword search, query shuffle, and infinite curated pin pagination.
- **Visual Search**: Zero-permission Android Photo Picker with Gemini multimodal aesthetic analysis (`gemini-4-hydrogen` with `gemini-3.5-flash-lite` failover) plus trending search tags.
- **Boards & Saved Library**: Create and delete moodboards, quick-save pins, and sync everything per user in Cloud Firestore.
- **Pin Detail**: Full photo view, extracted color palette swatches, tags, similar pins, share sheet, and live Firestore comments.
- **Publish Pin**: Share community pins using hosted HTTPS image URLs or curated presets, with validation enforced in both client and Firestore rules.
- **Reels**: Full-screen vertical pager visual feed with likes, bookmarking to library, and share actions.
- **Community Lounge & Mini-Games**: Real-time Firestore chat rooms (`Design Lounge`, `Photography`, `Travel Notes`, `Style Lab`) with replies and message deletion, plus solo mini-games (Memory Match, Rock Paper Scissors, Word Scramble).
- **AI Creative Studio**: Streaming Gemini companion chat (Pina, Agent Noir, Custom Agent) with photo attachments and Firestore history, plus Gemini image generation and editing (`gemini-nano-banana-2.1`).
- **Story Library**: 4 multi-chapter illustrated stories with clean reading mode and DataStore bookmarking.
- **Profile & Settings**: Editable creator profile, activity counts, Saved/Boards/Created tabs, 9 studio theme palettes, grid density toggle, and notifications preference.

## Architecture & Tech Stack
- **UI**: Jetpack Compose, Material 3, Navigation Compose (`@Serializable` type-safe routes), adaptive `NavigationBar` / `NavigationRail`, Coil 3, bundled Google Fonts (`Caveat`, `Fredoka`, `Nunito`, `Space Grotesk`).
- **Auth & Data**: Firebase Auth via Jetpack Credential Manager (Google Sign-In exclusively), Cloud Firestore (Enterprise named database with verified security rules), DataStore Preferences.
- **AI & Security**: Firebase AI Logic (`Firebase.ai`) secured with Firebase App Check (debug token in debug builds, reCAPTCHA in release builds).

## Notes & Limitations
- Community pin uploads use hosted HTTPS image URLs or curated presets because Firebase Storage is not provisioned on this backend.
- Live external Pinterest/TikTok scraping and WebSocket multiplayer rooms from the original web backend are not included; Reels uses the curated visual catalog and mini-games run solo on-device.
- Image generation and editing (`gemini-nano-banana-2.1`) require Firebase Blaze billing on the connected project.