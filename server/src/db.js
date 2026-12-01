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
  for (const sql of ["ALTER TABLE reels ADD COLUMN media_variants TEXT DEFAULT '{}'"]) { try { db.exec(sql); } catch {} }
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
};

export function getSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const out = { ...DEFAULT_SETTINGS };
  for (const r of rows) out[r.key] = JSON.parse(r.value);
  return out;
}
