# English Verbs

A cross-platform **React Native + Expo (TypeScript)** app for practicing 30 English irregular verbs (`infinitive`, `pastSimple`, `pastParticiple`, and Spanish translation). It targets **Android** (native APK), **Web** (GitHub Pages), and **iOS** from a single codebase.

- **Web App:** https://jbelborja.github.io/english-verbs-app
- **Latest Android APK:** https://github.com/jbelborja/english-verbs-app/releases/tag/latest-build

## Features

- **Three quiz modes:**
  - **Elige la respuesta (`choice`)** — multiple-choice practice
  - **Escribe la respuesta (`typed`)** — type the missing verb forms
  - **Ordena las palabras (`drag`)** — assemble each verb by placing words in order
- **Authentication (Firebase Auth):** Email/password, password reset, anonymous guest mode, and Google sign-in (`signInWithPopup` on web, `expo-auth-session` with PKCE on mobile).
- **Progress History (Firebase Realtime Database):** Quiz results are stored per user at `users/{userId}/results/{resultId}` and displayed in the profile screen. (Uses the Firebase Spark free tier — **no billing activated**, so Cloud Firestore and Cloud Storage must not be used.)
- **Android Self-Update:** Checks `latest-build/version.json` on GitHub Releases, compares `versionCode` (with semver fallback), downloads the APK to cache via `expo-file-system`, and opens the Android package installer via `expo-intent-launcher` (with a browser fallback).

## Tech Stack

- **Framework:** Expo SDK 54, React Native 0.81, React 19, TypeScript
- **Navigation:** `@react-navigation/native` (Native Stack for auth/quiz/summary + Drawer for Home/Profile)
- **Backend:** Firebase JS SDK (`firebase/auth`, `firebase/database`) on the Spark (free) plan — no billing required
- **Shared Expo Config:** [`@jbelborja/expo-kit`](https://github.com/jbelborja/expo-kit) (`plugin` and `firebase` helpers)
- **Styling:** `twrnc` (Tailwind utility classes for React Native)
- **CI/CD:** Reusable workflows from [`jbelborja/shared-workflows`](https://github.com/jbelborja/shared-workflows)

## Project Structure

```text
.
├── app.config.ts                 # Dynamic Expo config (schemes, baseUrl, Android permissions, expo-kit plugin)
├── firebase.json                 # Firebase CLI config pointing to database.rules.json
├── database.rules.json           # Per-user Realtime Database security rules for quiz results
├── .env.example                  # Required EXPO_PUBLIC_FIREBASE_* environment variables
├── .github/workflows/
│   ├── build-mobile.yml          # Version bump + shared mobile build + version.json release upload
│   └── deploy-pages.yml          # Shared Expo web deploy to GitHub Pages
└── src/
    ├── App.tsx                   # Providers, root navigator, and AndroidUpdateModal
    ├── config/
    │   └── firebase.ts           # Single cross-platform Firebase setup via initExpoFirebase({ config })
    ├── context/
    │   ├── AuthContext.tsx       # Auth state & sign-in/out actions
    │   └── SessionContext.tsx    # Quiz history state & Realtime Database sync
    ├── navigation/
    │   └── types.ts              # RootStackParamList
    ├── services/
    │   ├── userService.ts        # Realtime Database read/write helpers
    │   └── appUpdate.ts          # GitHub Releases update check & APK downloader
    ├── screens/                  # Login, Register, ForgotPassword, Home, Quiz, Summary, Profile
    ├── components/
    │   └── AndroidUpdateModal.tsx
    ├── data/
    │   └── verbs.ts              # 30 irregular verbs dataset
    ├── utils/
    │   ├── QuizEngine.ts
    │   └── stringUtils.ts
    └── types/
        └── firebase-auth.d.ts    # Type declaration for getReactNativePersistence
```

## Getting Started

### 1. Install dependencies

```bash
npm install
```

*(CI uses `npm ci --legacy-peer-deps`.)*

### 2. Configure environment variables

Copy `.env.example` to `.env` and fill in your Firebase web app config:

```bash
cp .env.example .env
```

```env
EXPO_PUBLIC_FIREBASE_API_KEY=...
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=...
EXPO_PUBLIC_FIREBASE_PROJECT_ID=...
EXPO_PUBLIC_FIREBASE_DATABASE_URL=... # optional for default US RTDB; required for regional RTDB URLs
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=...
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
EXPO_PUBLIC_FIREBASE_APP_ID=...
```

> **Important:** Always keep `process.env.EXPO_PUBLIC_FIREBASE_*` reads using static dot-access inside `src/config/firebase.ts` and pass `{ config }` explicitly to `initExpoFirebase(...)`. In production bundles, `babel-preset-expo` does **not** inline `process.env.EXPO_PUBLIC_*` inside `node_modules/`.

Keep `.env`, `google-services.json`, and release keystores untracked (already listed in `.gitignore`).

### 3. Run the app

```bash
npm start                # Start Expo dev server (press w for web, a for Android, i for iOS)
npm run android          # Run native Android build
npm run android:emulator # Run on an x86_64 Android emulator
npm run ios              # Run native iOS build
```

## Scripts

| Script | Command |
| :--- | :--- |
| `npm start` | `expo start` |
| `npm run android` | `expo run:android` |
| `npm run android:emulator` | `ORG_GRADLE_PROJECT_reactNativeArchitectures=x86_64 expo run:android --device` |
| `npm run ios` | `expo run:ios` |
| `npm run prebuild` | `expo prebuild --platform all` |
| `npm run build:android` | `expo prebuild --platform android && cd android && ./gradlew assembleRelease` |
| `npm run build:ios` | `expo prebuild --platform ios && xcodebuild -workspace ios/EnglishVerbs.xcworkspace -scheme EnglishVerbs -sdk iphonesimulator -configuration Debug -derivedDataPath ios/build CODE_SIGNING_ALLOWED=NO build` |

## Firebase Setup

- Enable **Email/Password**, **Anonymous**, and **Google** sign-in providers in Firebase Authentication.
- Deploy Firestore rules from the repo root:

```bash
firebase deploy --only firestore:rules
```

The rules in `firestore.rules` restrict reads and creates on `users/{userId}/results/{resultId}` to the authenticated owner, validate the `{ score, total, mode, date }` schema, and disallow updates and deletes.

## CI/CD & Releases

- **Web deploy (`.github/workflows/deploy-pages.yml`):** Runs on push to `main` (and manual dispatch) via `jbelborja/shared-workflows/.github/workflows/deploy-expo-pages.yml@main`, publishing the Metro web export under `/english-verbs-app`.
- **Mobile build (`.github/workflows/build-mobile.yml`):** Triggered manually (`workflow_dispatch`) with `platform` (`all` | `android` | `ios`) and `bump` (`patch` | `minor` | `major` | `none`):
  1. `bump-version` updates `package.json` and `app.config.ts` (`version` + `versionCode`) and commits with `[skip ci]`.
  2. `build` invokes `jbelborja/shared-workflows/.github/workflows/build-mobile.yml@main` and publishes artifacts to the `latest-build` GitHub Release.
  3. `publish-version-manifest` uploads `version.json` (`{ version, versionCode, apkUrl }`) to `latest-build` so installed Android apps detect the new release.

### Required GitHub Secrets

- `EXPO_PUBLIC_FIREBASE_API_KEY` (fallback: `VITE_FIREBASE_API_KEY`)
- `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` (fallback: `VITE_FIREBASE_AUTH_DOMAIN`)
- `EXPO_PUBLIC_FIREBASE_PROJECT_ID` (fallback: `VITE_FIREBASE_PROJECT_ID`)
- `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` (fallback: `VITE_FIREBASE_STORAGE_BUCKET`)
- `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` (fallback: `VITE_FIREBASE_MESSAGING_SENDER_ID`)
- `EXPO_PUBLIC_FIREBASE_APP_ID` (fallback: `VITE_FIREBASE_APP_ID`)
- Optional: `EXPO_PUBLIC_FIREBASE_HOSTING_URL`, `DOTENV_CONTENT`, `GOOGLE_SERVICES_JSON`, `GOOGLE_SERVICE_INFO_PLIST`

> The Android APK produced by the current workflow is debug-signed, and the iOS IPA is unsigned.

## Troubleshooting

- **`auth/api-key-not-valid` on production Android/Web builds:** Ensure `.env` uses `EXPO_PUBLIC_FIREBASE_*` (not `VITE_FIREBASE_*`) and that `src/config/firebase.ts` passes explicit `config` to `initExpoFirebase({ config })`. You can verify Babel inlining without a full native build:

  ```bash
  EXPO_PUBLIC_FIREBASE_API_KEY=TEST_KEY_12345 node --input-type=commonjs -e '
  const babel = require("@babel/core");
  const preset = require("babel-preset-expo");
  const fs = require("fs");
  const file = "src/config/firebase.ts";
  const out = babel.transformSync(fs.readFileSync(file, "utf8"), {
    filename: file,
    presets: [[preset, { reanimated: false }]],
    caller: { name: "metro", bundler: "metro", platform: "android", isProd: true, isDev: false, isServer: false, isNodeModule: false },
  }).code;
  console.log("inlined:", out.includes("TEST_KEY_12345"), "raw env left:", out.includes("process.env.EXPO_PUBLIC_FIREBASE_API_KEY"));
  '
  ```
