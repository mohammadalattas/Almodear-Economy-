# Almodear — Network Economy

A peer-to-peer mutual service, supply/demand, logistics, associations, exchange, and time-accountability platform powered by React, TypeScript, Vite, Express, Firebase (Auth + Firestore), and Google Maps.

## Prerequisites

- Node.js 20+ and npm
- A Firebase project with **Authentication (Google sign-in)** and **Cloud Firestore** enabled
- A Google Maps Platform JavaScript API key

## Local Setup & Environment Variables

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a local `.env` file from `.env.example`:

   ```bash
   cp .env.example .env
   ```

3. Fill in your own credentials in `.env` (never commit `.env` or `firebase-applet-config.json`):

   - `GEMINI_API_KEY`: Server-side Gemini API key (if using AI endpoints)
   - `APP_URL`: Application base URL (e.g. `http://localhost:3000`)
   - `SESSION_SECRET`: Random secret string (32+ chars) for signing backend API session tokens
   - `VITE_GOOGLE_MAPS_API_KEY`: Google Maps JavaScript API key
   - `VITE_FIREBASE_API_KEY`: Firebase Web API key
   - `VITE_FIREBASE_AUTH_DOMAIN`: Firebase Auth domain
   - `VITE_FIREBASE_PROJECT_ID`: Firebase project ID
   - `VITE_FIREBASE_APP_ID`: Firebase Web App ID
   - `VITE_FIREBASE_DATABASE_ID`: Firestore database ID (default: `(default)`)
   - `VITE_PRIMARY_ADMIN_EMAIL`: Primary admin email address

4. Deploy Firestore security rules from `firestore.rules` to your Firebase project:

   ```bash
   firebase deploy --only firestore:rules
   ```

5. Start the development server on port `3000`:

   ```bash
   npm run dev
   ```

6. Build for production:

   ```bash
   npm run build
   ```

## Scripts

- `npm run dev` — Starts the Express + Vite development server on port 3000
- `npm run build` — Builds the production client bundle into `dist/`
- `npm run lint` — Runs TypeScript type checking (`tsc --noEmit`)
- `npx eslint firestore.rules` — Validates Firestore security rules

## Publishing Safely to Public GitHub

- `.gitignore` excludes `.env`, `.env.*` (except `.env.example`), `firebase-applet-config.json`, `.gmp_cache/`, `.firebase/`, `node_modules/`, and `dist/`.
- Before pushing to a public repository, verify `git status` does not list any `.env` or `firebase-applet-config.json` files:

  ```bash
  git status --short
  ```
