# Jhalak

An India-first short-video app. Creators caption, edit and post reels in all **22 scheduled Indian languages plus English and Hinglish**, and viewers watch any reel with captions in their own language.

## What's in this repository

| Folder | What it is | Status |
|---|---|---|
| `app/` | The phone app for Android and iOS (Capacitor + plain JS), which also runs as a web preview | Working. Demo mode until you connect the server. Includes long-form creator Stories. |
| `server/` | The backend API (Node 22, SQLite): login, feed, posting, captions, reports, grievances, subscriptions, owner endpoints | Working, with tests |
| `console/` | The owner console (web): overview, moderation of reels and stories, grievances with legal deadlines, creators, languages, pricing, audit log | Working, on sample or live data |
| `shared/` | Language list and the editing intelligence (Smart Cut, Hook Check) used by the app and the server | Working |
| `.github/workflows/` | Cloud builds that produce the **Android APK/AAB** and **iOS IPA**, plus CI | Ready. Runs once you push to GitHub. |
| `docs/` | Launch checklist, Indian compliance guide, build guide, and draft legal pages | Drafts for your lawyer to review |

## What makes it different from other reels apps

- **Creator Stories (1.1):** a long-form writing feed with topic labels, reading time, five cover themes, a reading view, saving, following and reporting. Stories are stored on the server and moderated in the owner console's **Stories** page; in demo mode they stay on the phone. See [docs/CREATOR_STORIES.md](docs/CREATOR_STORIES.md).

- **Connected stories and brand deals (1.3):** link a reel to a full **vlog** (new long-form format with chapters) and a written **guide**; local businesses hire creators through **Brand deals** with agreed fees and payout tracking; the console's **Attention** page tracks completed views, saves, reel-to-vlog and reel-to-guide clicks, and creator payouts. See [docs/CONNECTED_STORIES_AND_DEALS.md](docs/CONNECTED_STORIES_AND_DEALS.md).
- **Monetisation (1.2):** Pro subscription with Pro-only stories, AdMob ads (full-screen and rewarded), direct-sold Sponsored posts, paid Boosts and creator tips, all managed from the console's **Revenue** and **Sponsored** pages. See [docs/MONETIZATION.md](docs/MONETIZATION.md).

1. **All 22 scheduled languages + English + Hinglish**: captions, interface choice and feed filters. Urdu, Kashmiri and Sindhi are right-to-left, and Ol Chiki (Santali) and Meetei Mayek (Manipuri) are supported.
2. **Bhasha Bridge**: one tap adds caption tracks in other languages. Viewers automatically see a reel from another state with captions in their language, and can tap to see the original. The feed ranks translated reels instead of hiding them.
3. **Smart Cut**: finds long pauses and filler words ("umm", "matlab", "basically"…) from the transcript and removes them in one tap.
4. **Hook Check**: scores the first seconds (speech starts fast, caption on screen, short opening line, length, reach) and says exactly what to fix.
5. **AI dub (Pro)**: re-voices a reel in another language, always labelled "AI-dubbed" for viewers.
6. **5G-ready, network-aware quality:** the app measures real speed and switches between **High · 5G** (1080p, preloads 3 reels, 1080p 60 fps export), **Standard · 4G** (720p, preloads 1) and **Data saver · 2G** (240p, no preloading). It switches automatically when the connection changes, and users can pick a level themselves. Phones don't reliably tell apps they're on 5G (Android needs phone permission, iOS never says), so the app measures speed instead.
7. **UPI tips**, with 90% going to the creator.
8. **Nearby feed** ranked by your city.
9. **Built-in safety and Indian compliance**: report reasons that match the IT Rules, child-safety auto-hide, a grievance form with legal deadlines tracked in the console, account deletion (DPDP Act), and an audit log.
10. **On-device export**: renders an MP4 with burned-in captions and Smart Cut applied, then shares straight to WhatsApp, Instagram or YouTube.

## Quick start (your computer)

Needs Node 22.13 or newer.

### 1. Server

```bash
cd server && npm install && cp .env.example .env
```

```bash
npm run seed
```

```bash
npm start
```

It runs on http://localhost:8080. `npm test` runs the API tests.

### 2. App

```bash
cd app && npm install && cp .env.example .env
```

```bash
npm run dev
```

If `VITE_API_URL` in `.env` is empty, the app runs in demo mode. Set it to `http://localhost:8080` to use your server. In development, the login code appears on screen.

### 3. Owner console

```bash
cd console && npm install && npm run dev
```

Open http://localhost:5174, click **Connect server**, and enter the API address plus `ADMIN_TOKEN` from `server/.env`. Add `http://localhost:5174` to `CORS_ORIGINS`.

## Getting the Android APK and the iPhone app

See **[docs/BUILD_APPS.md](docs/BUILD_APPS.md)**. In short:

- Push this repo to GitHub, then open **Actions → Android build → Run workflow**. Download `jhalak-debug-apk` and install it on any Android phone. Add the signing secrets to get the Play Store `.aab`.
- **Actions → iOS build** runs on GitHub's Mac machines. With your Apple signing secrets it produces the `.ipa` for TestFlight and the App Store.

## What you must plug in before launch

| Need | Where | Why |
|---|---|---|
| Sarvam AI API key (or another speech provider) | `server/.env` → `SARVAM_API_KEY`, `CAPTION_PROVIDER=sarvam` | Real auto captions and translation. Until then the server uses sample captions. |
| SMS OTP provider (MSG91 or similar, DLT-registered template) | `server/.env` → `OTP_PROVIDER=msg91` | Real phone login |
| S3-compatible storage + CDN (AWS S3, Cloudflare R2…) | `server/.env` → `S3_*`, `MEDIA_PUBLIC_BASE` | Storing and streaming videos |
| RevenueCat + store subscriptions `jhalak_pro_monthly` / `jhalak_pro_yearly`, entitlement `pro` | `app/.env`, RevenueCat webhook → `/webhooks/revenuecat` | Pro payments |
| UPI payment gateway (Razorpay, Cashfree, PhonePe PG) | `server/src/app.js` `/tips` | Real tips |
| Text-to-speech provider for AI dub | new provider in `server/src/providers/` | AI dub voice. The app currently sets the label and captions only. |
| Content moderation scanning (nudity/violence/CSAM hash matching) | upload pipeline | Required for safety at scale |
| Native speaker review of sample text for 9 languages | Console → Languages | The drafts for Maithili, Santali, Kashmiri, Sindhi, Konkani, Dogri, Manipuri, Bodo and Sanskrit need checking |

## Scale notes

SQLite and one server are fine for launch and the first tens of thousands of users. Before heavy growth, move to Postgres, a job queue for captions and dubbing, a CDN with HLS adaptive streaming (which data saver needs), and a ranking service. `docs/ARCHITECTURE.md` lists the upgrade path.
