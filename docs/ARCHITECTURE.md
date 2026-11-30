# Architecture

```
 Phone app (Capacitor)                     Owner console (web)
  ├ feed, editor, export (on-device MP4)     └ /admin/* with ADMIN_TOKEN
  ├ RevenueCat (Pro)  ──────────────┐
  └ REST + JWT ──────────┐          │ webhook
                         ▼          ▼
                 Jhalak API (Node 22 + Express + SQLite)
                  ├ auth (phone OTP → SMS provider)
                  ├ feed ranking (language, translation, city, engagement, recency)
                  ├ captions → provider per language (Sarvam / mock)
                  ├ uploads → presigned PUT to S3/R2 → CDN
                  ├ reports, grievances (IT Rules deadlines), audit log
                  └ settings and language switches (from the console)
```

## Data flow when posting a reel
1. The app extracts the first 30 s of audio as 16 kHz WAV and sends it to `/captions/transcribe`, which returns segments with word timings.
2. Smart Cut and Hook Check run on the phone (`shared/smart.js`).
3. Bhasha Bridge calls `/captions/translate` for each extra language.
4. The export renders on the phone (canvas + MediaRecorder) into MP4 or WebM.
5. `/uploads/presign` returns an upload URL, the phone uploads straight to storage, then `/reels` saves the metadata and caption tracks.

## Upgrade path as you grow
| When | Change |
|---|---|
| About 50k daily users | Move SQLite to Postgres. Run 2+ API instances behind a load balancer. Use Redis for OTP and rate limits. |
| Clips over 30 s | Use Sarvam's Batch API through a job queue (BullMQ or a cloud queue) |
| 5G / 4G / data-saver playback (app already picks a rendition from `videos` in `/feed`) | Transcode each upload to 240p/480p/720p/1080p (or HLS) and call `PUT /admin/reels/:id/renditions` with the keys. A media pipeline does this, e.g. AWS MediaConvert, Mux or Cloudflare Stream. |
| Feed quality | Log watch time per reel and train a ranking model. The current scoring in `/feed` is the baseline. |
| Safety at scale | Scan every upload for nudity, violence and CSAM hashes before it goes live, and set up a human review queue for edge cases |
