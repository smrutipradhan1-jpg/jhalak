import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, phone TEXT UNIQUE NOT NULL, handle TEXT UNIQUE, name TEXT, city TEXT,
    lang TEXT DEFAULT 'hi', birth_year INTEGER, verified INTEGER DEFAULT 0,
    status TEXT DEFAULT 'active', pro_until INTEGER DEFAULT 0, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS otps (phone TEXT PRIMARY KEY, code TEXT NOT NULL, expires_at INTEGER NOT NULL, tries INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS reels (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), media_key TEXT, scene TEXT,
    lang TEXT NOT NULL, description TEXT DEFAULT '', audio TEXT DEFAULT '', city TEXT DEFAULT '',
    captions TEXT DEFAULT '{}', duration REAL DEFAULT 0, ai_dubbed INTEGER DEFAULT 0, status TEXT DEFAULT 'live',
    likes INTEGER DEFAULT 0, views INTEGER DEFAULT 0, created_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS reels_feed ON reels(status, lang, created_at);
  CREATE TABLE IF NOT EXISTS stories (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, topic TEXT NOT NULL,
    theme TEXT NOT NULL, body TEXT NOT NULL, status TEXT DEFAULT 'live', likes INTEGER DEFAULT 0, created_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS stories_feed ON stories(status, created_at);
  CREATE TABLE IF NOT EXISTS story_saves (user_id INTEGER, story_id INTEGER, created_at INTEGER, PRIMARY KEY(user_id, story_id));
  CREATE TABLE IF NOT EXISTS follows (user_id INTEGER, writer_id INTEGER, created_at INTEGER, PRIMARY KEY(user_id, writer_id));
  CREATE TABLE IF NOT EXISTS story_reports (
    id INTEGER PRIMARY KEY, story_id INTEGER REFERENCES stories(id), reporter_id INTEGER, reason TEXT NOT NULL, details TEXT DEFAULT '',
    status TEXT DEFAULT 'open', action TEXT, created_at INTEGER NOT NULL, handled_at INTEGER);
  CREATE TABLE IF NOT EXISTS story_likes (user_id INTEGER, story_id INTEGER, created_at INTEGER, PRIMARY KEY(user_id, story_id));
  CREATE TABLE IF NOT EXISTS story_comments (id INTEGER PRIMARY KEY, story_id INTEGER NOT NULL, user_id INTEGER NOT NULL, body TEXT NOT NULL, status TEXT DEFAULT 'live', created_at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS story_comments_story ON story_comments(story_id, status, created_at);
  CREATE TABLE IF NOT EXISTS comment_reports (id INTEGER PRIMARY KEY, comment_id INTEGER NOT NULL, reporter_id INTEGER, reason TEXT NOT NULL, status TEXT DEFAULT 'open', created_at INTEGER NOT NULL, handled_at INTEGER);
  CREATE TABLE IF NOT EXISTS campaigns (id INTEGER PRIMARY KEY, brand TEXT NOT NULL, headline TEXT NOT NULL, body TEXT DEFAULT '', cta TEXT DEFAULT 'Learn more', url TEXT NOT NULL,
    surface TEXT DEFAULT 'both', langs TEXT DEFAULT '[]', cities TEXT DEFAULT '[]', cpm_inr REAL NOT NULL, budget_inr REAL NOT NULL, status TEXT DEFAULT 'active',
    starts_at INTEGER, ends_at INTEGER, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS campaign_stats (campaign_id INTEGER, day TEXT, impressions INTEGER DEFAULT 0, clicks INTEGER DEFAULT 0, PRIMARY KEY(campaign_id, day));
  CREATE TABLE IF NOT EXISTS boosts (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, target_type TEXT NOT NULL, target_id INTEGER NOT NULL, product TEXT NOT NULL, price_inr REAL NOT NULL,
    transaction_id TEXT UNIQUE, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS ad_stats (day TEXT, type TEXT, n INTEGER DEFAULT 0, PRIMARY KEY(day, type));
  CREATE TABLE IF NOT EXISTS vlogs (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, title TEXT NOT NULL, description TEXT DEFAULT '', lang TEXT NOT NULL,
    media_key TEXT, scene TEXT, duration_s INTEGER NOT NULL, chapters TEXT DEFAULT '[]', status TEXT DEFAULT 'live', views INTEGER DEFAULT 0, completes INTEGER DEFAULT 0,
    story_id INTEGER, reel_id INTEGER, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS reel_saves (user_id INTEGER, reel_id INTEGER, created_at INTEGER, PRIMARY KEY(user_id, reel_id));
  CREATE TABLE IF NOT EXISTS engagement (day TEXT, type TEXT, n INTEGER DEFAULT 0, PRIMARY KEY(day, type));
  CREATE TABLE IF NOT EXISTS deals (id INTEGER PRIMARY KEY, business TEXT NOT NULL, title TEXT NOT NULL, brief TEXT DEFAULT '', deliverables TEXT NOT NULL,
    fee_inr REAL NOT NULL, slots INTEGER DEFAULT 1, langs TEXT DEFAULT '[]', city TEXT DEFAULT '', deadline INTEGER, status TEXT DEFAULT 'open', created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS deal_applications (id INTEGER PRIMARY KEY, deal_id INTEGER NOT NULL, user_id INTEGER NOT NULL, pitch TEXT DEFAULT '', status TEXT DEFAULT 'applied',
    fee_inr REAL, content_ref TEXT, payout_ref TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE(deal_id, user_id));
  CREATE TABLE IF NOT EXISTS blocks (user_id INTEGER, blocked_id INTEGER, created_at INTEGER, PRIMARY KEY(user_id, blocked_id));
  CREATE TABLE IF NOT EXISTS likes (user_id INTEGER, reel_id INTEGER, PRIMARY KEY(user_id, reel_id));
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY, reel_id INTEGER REFERENCES reels(id), reporter_id INTEGER, reason TEXT NOT NULL,
    details TEXT DEFAULT '', status TEXT DEFAULT 'open', action TEXT, handled_by TEXT,
    created_at INTEGER NOT NULL, handled_at INTEGER);
  CREATE TABLE IF NOT EXISTS grievances (
    id INTEGER PRIMARY KEY, ticket TEXT UNIQUE, user_id INTEGER, email TEXT, category TEXT NOT NULL,
    subject TEXT NOT NULL, body TEXT DEFAULT '', reel_id INTEGER, status TEXT DEFAULT 'received',
    resolution TEXT, created_at INTEGER NOT NULL, acked_at INTEGER, resolved_at INTEGER);
  CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY, user_id INTEGER, rc_app_user_id TEXT, product TEXT, event TEXT,
    price_inr REAL DEFAULT 0, store TEXT, expires_at INTEGER, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS tips (id INTEGER PRIMARY KEY, from_user INTEGER, to_user INTEGER, amount_inr INTEGER, upi_ref TEXT, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS lang_settings (code TEXT PRIMARY KEY, enabled INTEGER DEFAULT 1, provider TEXT DEFAULT 'auto', reviewed INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, actor TEXT, action TEXT, target TEXT, at INTEGER NOT NULL);
  `);
  // Migrations for databases created by earlier versions.
  for (const sql of ["ALTER TABLE reels ADD COLUMN media_variants TEXT DEFAULT '{}'", 'ALTER TABLE stories ADD COLUMN premium INTEGER DEFAULT 0',
    'ALTER TABLE stories ADD COLUMN comments INTEGER DEFAULT 0', 'ALTER TABLE reels ADD COLUMN vlog_id INTEGER', 'ALTER TABLE reels ADD COLUMN story_id INTEGER', 'ALTER TABLE reels ADD COLUMN vlog_url TEXT',
    'ALTER TABLE stories ADD COLUMN reel_id INTEGER', 'ALTER TABLE stories ADD COLUMN vlog_id INTEGER', 'ALTER TABLE reels ADD COLUMN completes INTEGER DEFAULT 0', "ALTER TABLE tips ADD COLUMN target TEXT DEFAULT ''"]) { try { db.exec(sql); } catch {} }
  return db;
}

export const DEFAULT_SETTINGS = {
  price_monthly_inr: 99,
  price_yearly_inr: 699,
  trial_days: 7,
  free_extra_caption_tracks: 2,
  max_reel_seconds: 90,
  data_saver_default: true,
  tips_enabled: true,
  creator_tip_share: 0.9,
  min_age: 13,
  feed_mix_local_pct: 60,
  // Monetisation
  ads_enabled: true,            // AdMob ads for free users
  ad_every_n_reels: 8,          // full-screen ad after every N reels watched
  rewarded_export: true,        // free users can watch an ad for one watermark-free export
  admob_ecpm_inr: 40,           // only used to estimate ad revenue in the console
  sponsored_every_n: 6,         // a direct-sold Sponsored card after every N feed items
  boost_1d_inr: 49,             // shown in the app; the real price is the store product price
  boost_7d_inr: 249,
  premium_preview_pct: 30,      // how much of a Pro-only story free readers can see
  deal_commission_pct: 10,      // Jhalak's commission on brand-deal fees paid by businesses
  max_vlog_minutes: 60,
};

export function getSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const out = { ...DEFAULT_SETTINGS };
  for (const r of rows) out[r.key] = JSON.parse(r.value);
  return out;
}
