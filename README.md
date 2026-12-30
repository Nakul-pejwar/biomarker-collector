# Collecto

A two-device **Android biomarker data collection** application built with **Expo (React Native)**, **VisionCamera**, on-device **MediaPipe** landmarker validation, **expo-audio**, and **Supabase**.

Designed for high-throughput field collection: one handheld **Operator** phone registers participants and controls the queue, while a fixed **Kiosk Stand** phone runs a completely hands-free, guided 4-step capture pipeline.

---

## Architecture

```text
┌───────────────────────────┐          Supabase Realtime          ┌───────────────────────────┐
│   Phone 1: Operator       │ ──────────────────────────────────► │   Phone 2: Kiosk Stand    │
│   • Operator ID + 6-PIN   │                                     │   • Mounted / Hands-free  │
│   • Register participant  │                                     │   • Auto-starts on signal │
│   • Tap [Start]           │ ◄────────────────────────────────── │   • 4-Step Guided Capture │
└───────────────────────────┘     Status, Metrics & Media Sync    └───────────────────────────┘
```

### 4-Step Hands-Free Capture Flow
1. **Step 1 — 8 Fingers:** On-device MediaPipe Hand Landmarker verifies both hands (8 non-thumb fingertips visible, thumbs tucked) + brightness/sharpness/glare → auto-captures `eight_fingers.jpg`.
2. **Step 2 — Both Thumbs:** Verifies both thumbs side-by-side → auto-captures `both_thumbs.jpg`.
3. **Step 3 — Tongue:** On-device MediaPipe Face Landmarker verifies open mouth / extended tongue + quality gates → auto-captures `tongue.jpg`.
   - *Continuous Video:* Steps 1–3 are also recorded as one continuous 720p video (`capture_video.mp4`).
4. **Step 4 — Guided Voice Phonation:** Checks ambient room noise (`< -28 dBFS`) and clipping (`< -0.5 dBFS`), then guides the participant through `हा, स, ई, ऊ, अं` → records `voice.wav`.

---

## Storage & Offline-First Sync

Collecto always saves captured media locally **before** attempting cloud upload:

- **SD Card First:** If an SD card folder is selected via the Kiosk Storage pill (Android Storage Access Framework), files are written to:
  ```text
  Collecto/sessions/<sessionId>/
    ├── eight_fingers.jpg
    ├── both_thumbs.jpg
    ├── tongue.jpg
    ├── capture_video.mp4
    └── voice.wav
  ```
- **Internal Storage Fallback:** If no SD card is configured (or if removed/unmounted), Collecto automatically falls back to private internal app storage under `Collecto/sessions/<sessionId>/`.
- **Deferred Cloud Sync:** If Wi-Fi/internet is unavailable after capture, the session is queued locally in `Collecto/offline_queue/<sessionId>.json` as `pending_sync` and uploads automatically when connectivity returns (or via **Sync Pending**).

---

## Tech Stack

- **Framework:** Expo (`~58.1.5`), React Native (`0.88.2`), TypeScript
- **Camera & Video:** `react-native-vision-camera` (`^4.7.3`) + `react-native-worklets-core`
- **On-Device CV:** Custom Expo native module [`modules/biomarker-mediapipe`](modules/biomarker-mediapipe) (MediaPipe Hand & Face Landmarkers)
- **Audio:** `expo-audio` (`~58.0.12`)
- **Storage & Wake Lock:** `expo-file-system` (`~58.0.18` + SAF), `expo-keep-awake`
- **Backend:** `@supabase/supabase-js` (`^2.120.0`) — Postgres + Realtime + Storage

---

## Project Structure

```text
├── App.tsx                                 # Navigation & session provider
├── app.json / eas.json                     # Expo & EAS build configuration
├── assets/                                 # App icons, chimes, pose illustrations
├── modules/biomarker-mediapipe/            # Local Android MediaPipe native module
├── src/
│   ├── components/                         # Walkthrough overlays & pose badges
│   ├── hooks/                              # Voice validator hook (useVoiceValidator)
│   ├── screens/                            # Auth, RoleSelect, OperatorDashboard, KioskQueue, KioskCapture
│   ├── services/                           # Supabase, queue, storage target, offline sync, chimes
│   └── types/                              # Session & queue TypeScript definitions
└── supabase/schema.sql                     # Postgres tables, RLS policies & Realtime setup
```

---

## Getting Started

### 1. Configure Supabase
1. Create a Supabase project and a Storage bucket named **`biomarker-captures`**.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the **Supabase SQL Editor** to create `public.collection_sessions`, `public.operators`, Realtime publication, and RLS policies.
3. Create a `.env` file in the project root (ignored by Git):
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   EXPO_PUBLIC_SUPABASE_KEY=your-publishable-or-anon-key
   ```

### 2. Install Dependencies
```bash
npm install
```

### 3. Build & Run (Android)
Because Collecto uses custom native modules (`VisionCamera` and `biomarker-mediapipe`), use a custom dev build or standalone APK (not Expo Go):

- **Build & install dev client over USB (ADB):**
  ```bash
  npx expo run:android
  ```
- **Start Metro dev server:**
  ```bash
  npx expo start --dev-client --tunnel --clear
  ```
- **Build standalone APK via EAS:**
  ```bash
  eas build --profile preview --platform android
  ```

---

## Security Notes
- `.env` and `OPERATOR_CREDENTIALS.md` are excluded in `.gitignore` so API keys and operator PINs are never committed to version control.
