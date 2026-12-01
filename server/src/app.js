import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import { config } from './config.js';
import { getSettings, DEFAULT_SETTINGS } from './db.js';
import { signUser, requireUser, optionalUser, requireAdmin, checkWebhook, sendOtp } from './auth.js';
import { providerFor } from './providers/index.js';
import { presignUpload, mediaUrl } from './storage.js';
import { LANGUAGES, byCode } from '../../shared/languages.js';

const now = () => Date.now();
const H = 3600e3, D = 24 * H;
// IT Rules 2021 (as amended): acknowledge in 24 h, resolve in 15 days; removal requests under
// rule 3(1)(b) in 72 h; intimate imagery / impersonation in 24 h. Confirm current rules with counsel.
export const GRIEVANCE_SLA = { ack: 24 * H, default: 15 * D, removal: 72 * H, intimate: 24 * H };
export const STORY_TOPICS = ['Travel', 'Food', 'Culture', 'Farming', 'Technology', 'Personal', 'How-to'];
export const STORY_THEMES = ['sunrise', 'lagoon', 'paper', 'orchid', 'night'];
export const REPORT_REASONS = ['nudity_or_sexual', 'impersonation_or_morphed', 'child_safety', 'hate_or_violence', 'misinformation', 'harassment', 'copyright', 'spam', 'self_harm', 'other'];

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

// Renditions made by the transcoding pipeline, e.g. {"240": key, "720": key, "1080": key}, plus the original upload.
function renditions(r) {
  const out = {};
  for (const [res, key] of Object.entries(JSON.parse(r.media_variants || '{}'))) { const u = mediaUrl(key); if (u) out[res] = u; }
  const orig = mediaUrl(r.media_key); if (orig) out.orig = orig;
  return Object.keys(out).length ? out : null;
}

export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '200kb' }));
  app.use((req, res, next) => {
    const o = req.get('origin');
    if (o && config.corsOrigins.includes(o)) {
      res.set('access-control-allow-origin', o);
      res.set('vary', 'origin');
      res.set('access-control-allow-headers', 'authorization, content-type');
      res.set('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
  const audit = (actor, action, target) => db.prepare('INSERT INTO audit (actor, action, target, at) VALUES (?, ?, ?, ?)').run(actor, action, String(target), now());

  /* ---------- public ---------- */
  app.get('/health', (_req, res) => res.json({ ok: true }));
  // Speed test for network-aware quality: returns N KB of incompressible bytes, never cached.
  const NOISE = crypto.randomBytes(2048 * 1024);
  app.get('/speedtest', (req, res) => {
    const kb = Math.max(1, Math.min(2048, +req.query.kb || 256));
    res.set({ 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }).send(NOISE.subarray(0, kb * 1024));
  });
  app.get('/config', (_req, res) => {
    const s = getSettings(db);
    const off = new Set(db.prepare('SELECT code FROM lang_settings WHERE enabled = 0').all().map((r) => r.code));
    res.json({
      prices: { monthly_inr: s.price_monthly_inr, yearly_inr: s.price_yearly_inr, trial_days: s.trial_days },
      limits: { max_reel_seconds: s.max_reel_seconds, free_extra_caption_tracks: s.free_extra_caption_tracks },
      flags: { tips_enabled: s.tips_enabled, data_saver_default: s.data_saver_default },
      languages: LANGUAGES.filter((l) => !off.has(l.code)).map((l) => pick(l, ['code', 'name', 'native', 'script', 'rtl'])),
      report_reasons: REPORT_REASONS,
    });
  });

  /* ---------- auth: phone OTP ---------- */
  app.post('/auth/otp/request', wrap(async (req, res) => {
    const phone = String(req.body.phone || '').replace(/\s/g, '');
    if (!/^\+91[6-9]\d{9}$/.test(phone)) throw bad('Enter a 10-digit Indian mobile number');
    const prev = db.prepare('SELECT expires_at FROM otps WHERE phone = ?').get(phone);
    if (prev && prev.expires_at - 4 * 60e3 > now()) throw bad('Please wait a minute before asking for another code', 429);
    const code = String(crypto.randomInt(100000, 1000000));
    db.prepare('INSERT OR REPLACE INTO otps (phone, code, expires_at, tries) VALUES (?, ?, ?, 0)').run(phone, code, now() + 5 * 60e3);
    await sendOtp(phone, code);
    res.json({ sent: true, ...(config.otpProvider === 'console' && !config.production ? { dev_code: code } : {}) });
  }));
  app.post('/auth/otp/verify', wrap(async (req, res) => {
    const phone = String(req.body.phone || '').replace(/\s/g, ''), code = String(req.body.code || '');
    const row = db.prepare('SELECT * FROM otps WHERE phone = ?').get(phone);
    if (!row || row.expires_at < now()) throw bad('Code expired. Ask for a new one.');
    if (row.tries >= 5) throw bad('Too many attempts. Ask for a new code.', 429);
    if (row.code !== code) { db.prepare('UPDATE otps SET tries = tries + 1 WHERE phone = ?').run(phone); throw bad('Wrong code'); }
    db.prepare('DELETE FROM otps WHERE phone = ?').run(phone);
    let u = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
    if (!u) {
      const id = db.prepare('INSERT INTO users (phone, created_at) VALUES (?, ?)').run(phone, now()).lastInsertRowid;
      u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    }
    if (u.status === 'banned') throw bad('This account is suspended. Contact the grievance officer.', 403);
    res.json({ token: signUser(u), user: publicMe(u), new_user: !u.handle });
  }));

  const publicMe = (u) => ({ ...pick(u, ['id', 'handle', 'name', 'city', 'lang', 'verified', 'status']), pro: u.pro_until > now(), needs_profile: !u.handle || !u.birth_year });
  app.get('/me', requireUser, (req, res) => res.json(publicMe(db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId))));
  app.put('/me', requireUser, wrap(async (req, res) => {
    const b = req.body, s = getSettings(db);
    if (b.handle !== undefined && !/^[a-z0-9._]{3,24}$/.test(b.handle)) throw bad('Handle: 3–24 letters, numbers, dots or underscores');
    if (b.lang !== undefined && !byCode(b.lang)) throw bad('Unknown language');
    if (b.birth_year !== undefined) {
      const age = new Date().getFullYear() - +b.birth_year;
      if (!(age >= s.min_age && age < 120)) throw bad(`You must be at least ${s.min_age} to use Jhalak`);
    }
    try {
      for (const k of ['handle', 'name', 'city', 'lang', 'birth_year']) if (b[k] !== undefined) db.prepare(`UPDATE users SET ${k} = ? WHERE id = ?`).run(b[k], req.userId);
    } catch (e) { if (String(e.message).includes('UNIQUE')) throw bad('That handle is taken'); throw e; }
    res.json(publicMe(db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId)));
  }));
  // DPDP Act: users can delete their account and data.
  app.delete('/me', requireUser, (req, res) => {
    const id = req.userId;
    db.prepare("UPDATE reels SET status = 'deleted' WHERE user_id = ?").run(id);
    db.prepare("UPDATE stories SET status = 'deleted' WHERE user_id = ?").run(id);
    db.prepare("UPDATE users SET status = 'deleted', phone = ?, handle = NULL, name = NULL, city = NULL WHERE id = ?").run('deleted:' + id, id);
    audit('user:' + id, 'account_deleted', id);
    res.json({ deleted: true });
  });

  /* ---------- feed: language-aware and local-first ---------- */
  app.get('/feed', optionalUser, (req, res) => {
    const langs = String(req.query.langs || req.query.lang || '').split(',').filter((c) => byCode(c));
    const city = String(req.query.city || '');
    const limit = Math.min(30, +req.query.limit || 10), offset = Math.max(0, +req.query.offset || 0);
    const rows = db.prepare(`SELECT r.*, u.handle, u.verified FROM reels r JOIN users u ON u.id = r.user_id
      WHERE r.status = 'live' AND u.status = 'active' AND r.user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ?)
      ORDER BY r.created_at DESC LIMIT 500`).all(req.userId || 0);
    const s = getSettings(db), t = now();
    const scored = rows.map((r) => {
      const caps = JSON.parse(r.captions || '{}');
      const ageH = (t - r.created_at) / H;
      const engagement = (r.likes + 5) / (r.views + 50); // prior gives new reels a fair first chance
      const speaks = !langs.length || langs.includes(r.lang) ? 1 : langs.some((l) => caps[l]) ? 0.8 : 0.25; // translated captions keep a reel watchable
      const local = city && r.city === city ? 1 + s.feed_mix_local_pct / 100 : 1;
      return { r, caps, score: engagement * speaks * local / Math.pow(ageH + 2, 1.2) };
    }).sort((a, b) => b.score - a.score).slice(offset, offset + limit);
    res.json({
      items: scored.map(({ r, caps }) => ({
        id: r.id, user_id: r.user_id, handle: r.handle, verified: !!r.verified, lang: r.lang, city: r.city, scene: r.scene,
        description: r.description, audio: r.audio, likes: r.likes, video_url: mediaUrl(r.media_key), videos: renditions(r),
        captions: caps, caption_langs: Object.keys(caps), duration: r.duration,
        liked: req.userId ? !!db.prepare('SELECT 1 FROM likes WHERE user_id = ? AND reel_id = ?').get(req.userId, r.id) : false,
      })),
      next_offset: offset + scored.length,
    });
  });

  /* ---------- creating reels ---------- */
  app.post('/uploads/presign', requireUser, wrap(async (req, res) => res.json(await presignUpload(req.userId, String(req.body.content_type || '')))));
  app.post('/reels', requireUser, wrap(async (req, res) => {
    const b = req.body, s = getSettings(db);
    if (!byCode(b.lang)) throw bad('Unknown language');
    if (+b.duration > s.max_reel_seconds) throw bad(`Reels can be up to ${s.max_reel_seconds} seconds`);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
    if (!u.handle) throw bad('Pick a handle before posting');
    const caps = b.captions && typeof b.captions === 'object' ? b.captions : {};
    const extra = Object.keys(caps).filter((c) => c !== b.lang).length;
    if (u.pro_until <= now() && extra > s.free_extra_caption_tracks) throw bad(`Free plan includes ${s.free_extra_caption_tracks} extra caption languages. Upgrade to Pro for all.`, 402);
    const id = db.prepare(`INSERT INTO reels (user_id, media_key, scene, lang, description, audio, city, captions, duration, ai_dubbed, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(req.userId, b.media_key || null, b.scene || null, b.lang, String(b.description || '').slice(0, 300),
      String(b.audio || '').slice(0, 100), u.city || '', JSON.stringify(caps), +b.duration || 0, b.ai_dubbed ? 1 : 0, now()).lastInsertRowid;
    res.status(201).json({ id });
  }));
  app.post('/reels/:id/like', requireUser, (req, res) => {
    const r = db.prepare('INSERT OR IGNORE INTO likes (user_id, reel_id) VALUES (?, ?)').run(req.userId, +req.params.id);
    if (r.changes) db.prepare('UPDATE reels SET likes = likes + 1 WHERE id = ?').run(+req.params.id);
    res.json({ liked: true });
  });
  app.delete('/reels/:id/like', requireUser, (req, res) => {
    const r = db.prepare('DELETE FROM likes WHERE user_id = ? AND reel_id = ?').run(req.userId, +req.params.id);
    if (r.changes) db.prepare('UPDATE reels SET likes = MAX(0, likes - 1) WHERE id = ?').run(+req.params.id);
    res.json({ liked: false });
  });
  // Blocking (required by app store policy for user-generated content).
  /* ---------- creator stories (long-form) ---------- */
  const storyOut = (r, uid) => ({
    id: r.id, title: r.title, topic: r.topic, theme: r.theme, body: r.body, likes: r.likes, created_at: r.created_at,
    read: Math.max(1, Math.ceil(r.body.trim().split(/\s+/).length / 190)), author: r.handle, author_id: r.user_id, city: r.city || '', verified: !!r.verified,
    saved: uid ? !!db.prepare('SELECT 1 FROM story_saves WHERE user_id = ? AND story_id = ?').get(uid, r.id) : false,
    following: uid ? !!db.prepare('SELECT 1 FROM follows WHERE user_id = ? AND writer_id = ?').get(uid, r.user_id) : false,
  });
  app.get('/stories', optionalUser, (req, res) => {
    const limit = Math.min(30, +req.query.limit || 20), offset = Math.max(0, +req.query.offset || 0), uid = req.userId || 0;
    const where = ["s.status = 'live'", "u.status = 'active'", 's.user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ?)'], args = [uid];
    if (req.query.author) { where.push('u.handle = ?'); args.push(String(req.query.author)); }
    if (req.query.following === '1' && uid) { where.push('s.user_id IN (SELECT writer_id FROM follows WHERE user_id = ?)'); args.push(uid); }
    if (req.query.saved === '1' && uid) { where.push('s.id IN (SELECT story_id FROM story_saves WHERE user_id = ?)'); args.push(uid); }
    const rows = db.prepare(`SELECT s.*, u.handle, u.city, u.verified FROM stories s JOIN users u ON u.id = s.user_id WHERE ${where.join(' AND ')}
      ORDER BY s.created_at DESC LIMIT ? OFFSET ?`).all(...args, limit, offset);
    res.json({ items: rows.map((r) => storyOut(r, uid)), next_offset: offset + rows.length });
  });
  app.post('/stories', requireUser, (req, res) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
    if (!u.handle) throw bad('Pick a handle before publishing');
    const title = String(req.body.title || '').trim(), body = String(req.body.body || '').trim();
    if (title.length < 4 || title.length > 90) throw bad('Title: 4–90 characters');
    if (body.length < 40 || body.length > 12000) throw bad('Story: 40–12,000 characters');
    if (!STORY_TOPICS.includes(req.body.topic)) throw bad('Pick a topic');
    if (!STORY_THEMES.includes(req.body.theme)) throw bad('Pick a cover');
    const id = db.prepare('INSERT INTO stories (user_id, title, topic, theme, body, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(req.userId, title, req.body.topic, req.body.theme, body, now()).lastInsertRowid;
    res.status(201).json(storyOut(db.prepare('SELECT s.*, u.handle, u.city, u.verified FROM stories s JOIN users u ON u.id = s.user_id WHERE s.id = ?').get(id), req.userId));
  });
  app.delete('/stories/:id', requireUser, (req, res) => {
    const r = db.prepare("UPDATE stories SET status = 'deleted' WHERE id = ? AND user_id = ?").run(+req.params.id, req.userId);
    if (!r.changes) throw bad('Not your story', 404);
    res.json({ deleted: true });
  });
  app.post('/stories/:id/save', requireUser, (req, res) => { db.prepare('INSERT OR IGNORE INTO story_saves (user_id, story_id, created_at) VALUES (?, ?, ?)').run(req.userId, +req.params.id, now()); res.json({ saved: true }); });
  app.delete('/stories/:id/save', requireUser, (req, res) => { db.prepare('DELETE FROM story_saves WHERE user_id = ? AND story_id = ?').run(req.userId, +req.params.id); res.json({ saved: false }); });
  app.post('/users/:id/follow', requireUser, (req, res) => {
    if (+req.params.id === req.userId) throw bad('You cannot follow yourself');
    if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(+req.params.id)) throw bad('Writer not found', 404);
    db.prepare('INSERT OR IGNORE INTO follows (user_id, writer_id, created_at) VALUES (?, ?, ?)').run(req.userId, +req.params.id, now());
    res.json({ following: true });
  });
  app.delete('/users/:id/follow', requireUser, (req, res) => { db.prepare('DELETE FROM follows WHERE user_id = ? AND writer_id = ?').run(req.userId, +req.params.id); res.json({ following: false }); });
  app.post('/stories/:id/report', optionalUser, (req, res) => {
    const reason = String(req.body.reason || '');
    if (!REPORT_REASONS.includes(reason)) throw bad('Pick a reason');
    if (!db.prepare('SELECT 1 FROM stories WHERE id = ?').get(+req.params.id)) throw bad('Story not found', 404);
    const id = db.prepare('INSERT INTO story_reports (story_id, reporter_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(+req.params.id, req.userId || null, reason, String(req.body.details || '').slice(0, 1000), now()).lastInsertRowid;
    if (reason === 'child_safety') db.prepare("UPDATE stories SET status = 'held' WHERE id = ?").run(+req.params.id);
    res.status(201).json({ id });
  });

  app.post('/users/:id/block', requireUser, (req, res) => {
    if (+req.params.id === req.userId) throw bad('You cannot block yourself');
    db.prepare('INSERT OR IGNORE INTO blocks (user_id, blocked_id, created_at) VALUES (?, ?, ?)').run(req.userId, +req.params.id, now());
    res.json({ blocked: true });
  });
  app.delete('/users/:id/block', requireUser, (req, res) => { db.prepare('DELETE FROM blocks WHERE user_id = ? AND blocked_id = ?').run(req.userId, +req.params.id); res.json({ blocked: false }); });
  app.get('/me/blocks', requireUser, (req, res) => res.json(db.prepare('SELECT u.id, u.handle FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.user_id = ?').all(req.userId)));
  app.post('/reels/:id/view', (req, res) => { db.prepare('UPDATE reels SET views = views + 1 WHERE id = ?').run(+req.params.id); res.json({ ok: true }); });
  app.post('/reels/:id/report', optionalUser, (req, res) => {
    const reason = String(req.body.reason || '');
    if (!REPORT_REASONS.includes(reason)) throw bad('Pick a reason');
    if (!db.prepare('SELECT 1 FROM reels WHERE id = ?').get(+req.params.id)) throw bad('Reel not found', 404);
    const id = db.prepare('INSERT INTO reports (reel_id, reporter_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(+req.params.id, req.userId || null, reason, String(req.body.details || '').slice(0, 1000), now()).lastInsertRowid;
    // Child-safety reports hide the reel at once, pending review.
    if (reason === 'child_safety') db.prepare("UPDATE reels SET status = 'held' WHERE id = ?").run(+req.params.id);
    res.status(201).json({ id });
  });

  /* ---------- captions ---------- */
  app.post('/captions/transcribe', requireUser, upload.single('audio'), wrap(async (req, res) => {
    const lang = req.body.lang && byCode(req.body.lang) ? req.body.lang : null;
    const p = providerFor(db, lang);
    const out = await p.transcribe({ file: req.file?.buffer, filename: req.file?.originalname, mime: req.file?.mimetype, lang });
    res.json(out);
  }));
  app.post('/captions/translate', requireUser, wrap(async (req, res) => {
    const { lines, from, targets } = req.body;
    if (!Array.isArray(lines) || !lines.length || lines.length > 60) throw bad('Send 1–60 caption lines');
    if (!Array.isArray(targets) || !targets.every((t) => byCode(t))) throw bad('Unknown target language');
    const u = db.prepare('SELECT pro_until FROM users WHERE id = ?').get(req.userId);
    const s = getSettings(db);
    if (u.pro_until <= now() && targets.length > s.free_extra_caption_tracks) throw bad(`Free plan: up to ${s.free_extra_caption_tracks} languages at once`, 402);
    const out = {};
    for (const to of targets) out[to] = await providerFor(db, to).translate({ lines: lines.map(String), from, to });
    res.json({ tracks: out });
  }));

  /* ---------- grievances (public form, IT Rules) ---------- */
  app.post('/grievances', optionalUser, (req, res) => {
    const b = req.body;
    const cats = ['content_removal', 'intimate_imagery', 'impersonation', 'account', 'privacy_data', 'other'];
    if (!cats.includes(b.category)) throw bad('Pick a category');
    if (!b.subject || String(b.subject).length < 4) throw bad('Add a short subject');
    if (!req.userId && !/^\S+@\S+\.\S+$/.test(String(b.email || ''))) throw bad('Add an email so we can reply');
    const ticket = 'JH-' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    db.prepare('INSERT INTO grievances (ticket, user_id, email, category, subject, body, reel_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(ticket, req.userId || null, b.email || null, b.category, String(b.subject).slice(0, 200), String(b.body || '').slice(0, 5000), b.reel_id || null, now());
    res.status(201).json({ ticket, acknowledge_within_hours: 24 });
  });

  /* ---------- tips (UPI) ---------- */
  app.post('/tips', requireUser, (req, res) => {
    const s = getSettings(db);
    if (!s.tips_enabled) throw bad('Tips are off', 403);
    const amt = Math.round(+req.body.amount_inr);
    if (!(amt >= 10 && amt <= 5000)) throw bad('Tip between ₹10 and ₹5,000');
    // In production: create a payment with your UPI gateway (Razorpay/Cashfree/PhonePe PG) and record it on its webhook.
    const id = db.prepare('INSERT INTO tips (from_user, to_user, amount_inr, upi_ref, created_at) VALUES (?, ?, ?, ?, ?)').run(req.userId, +req.body.to_user, amt, 'pending', now()).lastInsertRowid;
    res.status(201).json({ id, status: 'pending', creator_share: s.creator_tip_share });
  });

  /* ---------- RevenueCat webhook ---------- */
  app.post('/webhooks/revenuecat', (req, res) => {
    if (!checkWebhook(req)) return res.status(401).end();
    const e = req.body?.event || {};
    const userId = /^\d+$/.test(String(e.app_user_id)) ? +e.app_user_id : null;
    db.prepare('INSERT INTO subscriptions (user_id, rc_app_user_id, product, event, price_inr, store, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(userId, String(e.app_user_id || ''), e.product_id || '', e.type || '', e.currency === 'INR' ? +e.price_in_purchased_currency || 0 : 0, e.store || '', +e.expiration_at_ms || 0, now());
    if (userId && e.expiration_at_ms) db.prepare('UPDATE users SET pro_until = ? WHERE id = ?').run(+e.expiration_at_ms, userId);
    res.json({ ok: true });
  });

  /* ---------- owner console ---------- */
  const admin = express.Router();
  admin.use(requireAdmin);
  admin.get('/stats', (_req, res) => {
    const t = now(), day = t - D;
    const c = (sql, ...a) => db.prepare(sql).get(...a).n;
    const byLang = db.prepare("SELECT lang, COUNT(*) n FROM reels WHERE status = 'live' GROUP BY lang ORDER BY n DESC").all();
    const daily = db.prepare(`SELECT strftime('%Y-%m-%d', created_at / 1000, 'unixepoch') d, COUNT(*) n FROM reels WHERE created_at > ? GROUP BY d ORDER BY d`).all(t - 14 * D);
    res.json({
      users: c('SELECT COUNT(*) n FROM users WHERE status != ?', 'deleted'), new_users_24h: c('SELECT COUNT(*) n FROM users WHERE created_at > ?', day),
      reels_live: c("SELECT COUNT(*) n FROM reels WHERE status = 'live'"), reels_24h: c('SELECT COUNT(*) n FROM reels WHERE created_at > ?', day),
      pro_active: c('SELECT COUNT(*) n FROM users WHERE pro_until > ?', t),
      open_reports: c("SELECT COUNT(*) n FROM reports WHERE status = 'open'"),
      stories_live: c("SELECT COUNT(*) n FROM stories WHERE status = 'live'"), stories_24h: c('SELECT COUNT(*) n FROM stories WHERE created_at > ?', day),
      open_story_reports: c("SELECT COUNT(DISTINCT story_id) n FROM story_reports WHERE status = 'open'"),
      open_grievances: c("SELECT COUNT(*) n FROM grievances WHERE status NOT IN ('resolved','rejected')"),
      overdue_grievances: overdue().length,
      revenue_30d_inr: db.prepare("SELECT COALESCE(SUM(price_inr),0) n FROM subscriptions WHERE created_at > ? AND event IN ('INITIAL_PURCHASE','RENEWAL')").get(t - 30 * D).n,
      tips_30d_inr: db.prepare('SELECT COALESCE(SUM(amount_inr),0) n FROM tips WHERE created_at > ?').get(t - 30 * D).n,
      reels_by_lang: byLang, reels_daily: daily,
    });
  });
  const overdue = () => {
    const t = now();
    return db.prepare("SELECT * FROM grievances WHERE status NOT IN ('resolved','rejected')").all().filter((g) => slaDue(g) < t);
  };
  const slaDue = (g) => !g.acked_at ? g.created_at + GRIEVANCE_SLA.ack
    : g.created_at + (['intimate_imagery', 'impersonation'].includes(g.category) ? GRIEVANCE_SLA.intimate : g.category === 'content_removal' ? GRIEVANCE_SLA.removal : GRIEVANCE_SLA.default);

  admin.get('/stories', (req, res) => {
    const reported = req.query.filter !== 'all';
    const rows = db.prepare(`SELECT s.id, s.title, s.topic, s.body, s.status, s.created_at, s.user_id, u.handle, u.status user_status,
      (SELECT COUNT(*) FROM story_reports r WHERE r.story_id = s.id AND r.status = 'open') open_reports,
      (SELECT GROUP_CONCAT(DISTINCT r.reason) FROM story_reports r WHERE r.story_id = s.id AND r.status = 'open') reasons
      FROM stories s JOIN users u ON u.id = s.user_id WHERE s.status != 'deleted' ${reported ? "AND s.id IN (SELECT story_id FROM story_reports WHERE status = 'open')" : ''}
      ORDER BY ${reported ? "CASE WHEN reasons LIKE '%child_safety%' THEN 0 ELSE 1 END, open_reports DESC," : ''} s.created_at DESC LIMIT 200`).all();
    res.json(rows.map((r) => ({ ...r, excerpt: r.body.slice(0, 280), body: undefined })));
  });
  admin.post('/stories/:id', (req, res) => {
    const action = req.body.action;
    if (!['keep', 'remove', 'remove_and_ban'].includes(action)) throw bad('action: keep | remove | remove_and_ban');
    const st = db.prepare('SELECT * FROM stories WHERE id = ?').get(+req.params.id);
    if (!st) throw bad('Not found', 404);
    db.prepare("UPDATE story_reports SET status = 'closed', action = ?, handled_at = ? WHERE story_id = ? AND status = 'open'").run(action, now(), st.id);
    db.prepare('UPDATE stories SET status = ? WHERE id = ?').run(action === 'keep' ? 'live' : 'removed', st.id);
    if (action === 'remove_and_ban') db.prepare("UPDATE users SET status = 'banned' WHERE id = ?").run(st.user_id);
    audit(req.admin, 'story_' + action, st.id);
    res.json({ ok: true });
  });
  admin.get('/reports', (req, res) => {
    const status = req.query.status || 'open';
    res.json(db.prepare(`SELECT p.*, r.lang, r.description, r.scene, r.status reel_status, u.handle FROM reports p
      LEFT JOIN reels r ON r.id = p.reel_id LEFT JOIN users u ON u.id = r.user_id WHERE p.status = ? ORDER BY
      CASE p.reason WHEN 'child_safety' THEN 0 WHEN 'nudity_or_sexual' THEN 1 WHEN 'impersonation_or_morphed' THEN 2 ELSE 3 END, p.created_at LIMIT 200`).all(status));
  });
  admin.post('/reports/:id', (req, res) => {
    const action = req.body.action;
    if (!['keep', 'remove', 'remove_and_ban'].includes(action)) throw bad('action: keep | remove | remove_and_ban');
    const p = db.prepare('SELECT * FROM reports WHERE id = ?').get(+req.params.id);
    if (!p) throw bad('Not found', 404);
    db.prepare("UPDATE reports SET status = 'closed', action = ?, handled_by = ?, handled_at = ? WHERE reel_id = ? AND status = 'open'").run(action, req.admin, now(), p.reel_id);
    db.prepare('UPDATE reels SET status = ? WHERE id = ?').run(action === 'keep' ? 'live' : 'removed', p.reel_id);
    if (action === 'remove_and_ban') db.prepare("UPDATE users SET status = 'banned' WHERE id = (SELECT user_id FROM reels WHERE id = ?)").run(p.reel_id);
    audit(req.admin, 'report_' + action, p.reel_id);
    res.json({ ok: true });
  });
  admin.get('/grievances', (_req, res) => {
    const t = now();
    res.json(db.prepare('SELECT * FROM grievances ORDER BY created_at DESC LIMIT 300').all().map((g) => ({ ...g, due_at: slaDue(g), overdue: !['resolved', 'rejected'].includes(g.status) && slaDue(g) < t })));
  });
  admin.post('/grievances/:id', (req, res) => {
    const { status, resolution } = req.body;
    if (!['acknowledged', 'resolved', 'rejected'].includes(status)) throw bad('status: acknowledged | resolved | rejected');
    if (status !== 'acknowledged' && !resolution) throw bad('Write the resolution sent to the user');
    const g = db.prepare('SELECT * FROM grievances WHERE id = ?').get(+req.params.id);
    if (!g) throw bad('Not found', 404);
    db.prepare('UPDATE grievances SET status = ?, resolution = COALESCE(?, resolution), acked_at = COALESCE(acked_at, ?), resolved_at = ? WHERE id = ?')
      .run(status, resolution || null, now(), status === 'acknowledged' ? null : now(), g.id);
    audit(req.admin, 'grievance_' + status, g.ticket);
    res.json({ ok: true });
  });
  admin.get('/creators', (req, res) => {
    const q = '%' + String(req.query.q || '') + '%';
    res.json(db.prepare(`SELECT u.id, u.handle, u.name, u.city, u.lang, u.verified, u.status, u.pro_until > ? pro, u.created_at,
      (SELECT COUNT(*) FROM reels r WHERE r.user_id = u.id AND r.status = 'live') reels,
      (SELECT COALESCE(SUM(likes),0) FROM reels r WHERE r.user_id = u.id) likes
      FROM users u WHERE u.status != 'deleted' AND (u.handle LIKE ? OR u.city LIKE ?) ORDER BY likes DESC LIMIT 200`).all(now(), q, q));
  });
  admin.post('/creators/:id', (req, res) => {
    const a = req.body.action;
    const sql = { verify: 'UPDATE users SET verified = 1 WHERE id = ?', unverify: 'UPDATE users SET verified = 0 WHERE id = ?',
      ban: "UPDATE users SET status = 'banned' WHERE id = ?", unban: "UPDATE users SET status = 'active' WHERE id = ?" }[a];
    if (!sql) throw bad('action: verify | unverify | ban | unban');
    db.prepare(sql).run(+req.params.id);
    audit(req.admin, 'creator_' + a, req.params.id);
    res.json({ ok: true });
  });
  admin.get('/languages', (_req, res) => {
    const rows = Object.fromEntries(db.prepare('SELECT * FROM lang_settings').all().map((r) => [r.code, r]));
    const counts = Object.fromEntries(db.prepare('SELECT lang, COUNT(*) n FROM reels GROUP BY lang').all().map((r) => [r.lang, r.n]));
    res.json(LANGUAGES.map((l) => ({ ...pick(l, ['code', 'name', 'native', 'script', 'rtl']), sample_needs_review: !!l.review,
      enabled: rows[l.code] ? !!rows[l.code].enabled : true, provider: rows[l.code]?.provider || 'auto', reviewed: !!rows[l.code]?.reviewed, reels: counts[l.code] || 0 })));
  });
  admin.put('/languages/:code', (req, res) => {
    if (!byCode(req.params.code)) throw bad('Unknown language', 404);
    const { enabled = true, provider = 'auto', reviewed = false } = req.body;
    if (!['auto', 'sarvam', 'mock'].includes(provider)) throw bad('provider: auto | sarvam | mock');
    db.prepare('INSERT OR REPLACE INTO lang_settings (code, enabled, provider, reviewed) VALUES (?, ?, ?, ?)').run(req.params.code, enabled ? 1 : 0, provider, reviewed ? 1 : 0);
    audit(req.admin, 'language_update', req.params.code);
    res.json({ ok: true });
  });
  admin.get('/settings', (_req, res) => res.json(getSettings(db)));
  admin.put('/settings', (req, res) => {
    for (const [k, v] of Object.entries(req.body || {})) {
      if (!(k in DEFAULT_SETTINGS)) throw bad('Unknown setting ' + k);
      if (typeof v !== typeof DEFAULT_SETTINGS[k]) throw bad(`${k} must be a ${typeof DEFAULT_SETTINGS[k]}`);
      db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(k, JSON.stringify(v));
    }
    audit(req.admin, 'settings_update', Object.keys(req.body || {}).join(','));
    res.json(getSettings(db));
  });
  // Called by your transcoding job when 240p/480p/720p/1080p versions of a reel are ready.
  admin.put('/reels/:id/renditions', (req, res) => {
    const v = req.body || {};
    if (!Object.keys(v).every((k) => ['240', '360', '480', '720', '1080', '1440', '2160'].includes(k))) throw bad('Keys must be heights like 240, 720, 1080');
    db.prepare('UPDATE reels SET media_variants = ? WHERE id = ?').run(JSON.stringify(v), +req.params.id);
    res.json({ ok: true });
  });
  admin.get('/audit', (_req, res) => res.json(db.prepare('SELECT * FROM audit ORDER BY at DESC LIMIT 200').all()));
  app.use('/admin', admin);

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, _req, res, _next) => {
    if (!err.status) console.error(err);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong' });
  });
  return app;
}
