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

export const ENGAGE_TYPES = ['reel_complete', 'vlog_complete', 'click_reel_vlog', 'click_reel_story', 'click_story_vlog', 'click_story_reel', 'click_vlog_story', 'click_external_vlog'];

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
  const vlogBrief = (id) => (id ? db.prepare("SELECT id, title, duration_s FROM vlogs WHERE id = ? AND status = 'live'").get(id) || null : null);
  const storyBrief = (id) => (id ? db.prepare("SELECT id, title, topic, CAST((LENGTH(body) - LENGTH(REPLACE(body, ' ', '')) + 1) / 190 + 1 AS INTEGER) read FROM stories WHERE id = ? AND status = 'live'").get(id) || null : null);
  const reelBrief = (id) => (id ? db.prepare("SELECT id, description, lang FROM reels WHERE id = ? AND status = 'live'").get(id) || null : null);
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
      monetization: { ads_enabled: s.ads_enabled, ad_every_n_reels: s.ad_every_n_reels, rewarded_export: s.rewarded_export, sponsored_every_n: s.sponsored_every_n,
        boost_1d_inr: s.boost_1d_inr, boost_7d_inr: s.boost_7d_inr, premium_preview_pct: s.premium_preview_pct },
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
    res.json({ sent: true, ...(config.otpProvider === 'console' && (!config.production || config.otpShowCode) ? { dev_code: code } : {}) });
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
      const boost = activeBoost('reel', r.id) ? 3 : 1;
      return { r, caps, score: engagement * speaks * local * boost / Math.pow(ageH + 2, 1.2) };
    }).sort((a, b) => b.score - a.score).slice(offset, offset + limit);
    res.json({
      items: scored.map(({ r, caps }) => ({
        id: r.id, user_id: r.user_id, handle: r.handle, verified: !!r.verified, lang: r.lang, city: r.city, scene: r.scene,
        description: r.description, audio: r.audio, likes: r.likes, promoted: activeBoost('reel', r.id),
        links: { vlog: vlogBrief(r.vlog_id), story: storyBrief(r.story_id), vlog_url: r.vlog_url || null },
        saved: req.userId ? !!db.prepare('SELECT 1 FROM reel_saves WHERE user_id = ? AND reel_id = ?').get(req.userId, r.id) : false, video_url: mediaUrl(r.media_key), videos: renditions(r),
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
  const isPro = (uid) => !!uid && (db.prepare('SELECT pro_until FROM users WHERE id = ?').get(uid)?.pro_until || 0) > now();
  const activeBoost = (type, id) => !!db.prepare('SELECT 1 FROM boosts WHERE target_type = ? AND target_id = ? AND starts_at <= ? AND ends_at > ?').get(type, id, now(), now());
  // Pro-only stories: free readers get the first part only. Enforced here, not in the app.
  const lockBody = (body) => { const pct = getSettings(db).premium_preview_pct / 100, cut = body.slice(0, Math.max(120, Math.floor(body.length * pct))); return cut.slice(0, cut.lastIndexOf(' ') > 80 ? cut.lastIndexOf(' ') : cut.length) + '…'; };
  const storyOut = (r, uid) => ({
    ...(() => { const locked = !!r.premium && uid !== r.user_id && !isPro(uid); return { premium: !!r.premium, locked, body: locked ? lockBody(r.body) : r.body }; })(),
    id: r.id, title: r.title, topic: r.topic, theme: r.theme, likes: r.likes, comments: r.comments || 0, created_at: r.created_at, promoted: activeBoost('story', r.id),
    links: { reel: reelBrief(r.reel_id), vlog: vlogBrief(r.vlog_id) },
    liked: uid ? !!db.prepare('SELECT 1 FROM story_likes WHERE user_id = ? AND story_id = ?').get(uid, r.id) : false,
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
      ORDER BY EXISTS(SELECT 1 FROM boosts b WHERE b.target_type = 'story' AND b.target_id = s.id AND b.starts_at <= ? AND b.ends_at > ?) DESC, s.created_at DESC LIMIT ? OFFSET ?`).all(...args, now(), now(), limit, offset);
    res.json({ items: rows.map((r) => storyOut(r, uid)), next_offset: offset + rows.length });
  });
  app.get('/stories/:id', optionalUser, (req, res) => {
    const r = db.prepare("SELECT s.*, u.handle, u.city, u.verified FROM stories s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.status = 'live' AND u.status = 'active'").get(+req.params.id);
    if (!r) throw bad('Story not found', 404);
    res.json(storyOut(r, req.userId || 0));
  });
  app.post('/stories', requireUser, (req, res) => {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
    if (!u.handle) throw bad('Pick a handle before publishing');
    const title = String(req.body.title || '').trim(), body = String(req.body.body || '').trim();
    if (title.length < 4 || title.length > 90) throw bad('Title: 4–90 characters');
    if (body.length < 40 || body.length > 12000) throw bad('Story: 40–12,000 characters');
    if (!STORY_TOPICS.includes(req.body.topic)) throw bad('Pick a topic');
    if (!STORY_THEMES.includes(req.body.theme)) throw bad('Pick a cover');
    const id = db.prepare('INSERT INTO stories (user_id, title, topic, theme, body, premium, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(req.userId, title, req.body.topic, req.body.theme, body, req.body.premium ? 1 : 0, now()).lastInsertRowid;
    res.status(201).json(storyOut(db.prepare('SELECT s.*, u.handle, u.city, u.verified FROM stories s JOIN users u ON u.id = s.user_id WHERE s.id = ?').get(id), req.userId));
  });
  app.delete('/stories/:id', requireUser, (req, res) => {
    const r = db.prepare("UPDATE stories SET status = 'deleted' WHERE id = ? AND user_id = ?").run(+req.params.id, req.userId);
    if (!r.changes) throw bad('Not your story', 404);
    res.json({ deleted: true });
  });
  /* ---------- vlogs: long-form video with chapters ---------- */
  const vlogOut = (v) => ({ id: v.id, title: v.title, description: v.description, lang: v.lang, scene: v.scene, duration_s: v.duration_s, chapters: JSON.parse(v.chapters || '[]'),
    video_url: mediaUrl(v.media_key), views: v.views, author: v.handle, author_id: v.user_id, city: v.city || '', created_at: v.created_at, links: { story: storyBrief(v.story_id), reel: reelBrief(v.reel_id) } });
  app.get('/vlogs', optionalUser, (req, res) => {
    const where = ["v.status = 'live'", "u.status = 'active'", 'v.user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ?)'], args = [req.userId || 0];
    if (req.query.author) { where.push('u.handle = ?'); args.push(String(req.query.author)); }
    if (req.query.mine === '1' && req.userId) { where.push('v.user_id = ?'); args.push(req.userId); }
    res.json({ items: db.prepare(`SELECT v.*, u.handle, u.city FROM vlogs v JOIN users u ON u.id = v.user_id WHERE ${where.join(' AND ')} ORDER BY v.created_at DESC LIMIT 50`).all(...args).map(vlogOut) });
  });
  app.get('/vlogs/:id', (req, res) => {
    const v = db.prepare("SELECT v.*, u.handle, u.city FROM vlogs v JOIN users u ON u.id = v.user_id WHERE v.id = ? AND v.status = 'live'").get(+req.params.id);
    if (!v) throw bad('Vlog not found', 404);
    res.json(vlogOut(v));
  });
  app.post('/vlogs', requireUser, (req, res) => {
    const u = db.prepare('SELECT handle FROM users WHERE id = ?').get(req.userId), b = req.body, set = getSettings(db);
    if (!u.handle) throw bad('Pick a handle before posting');
    const title = String(b.title || '').trim();
    if (title.length < 4 || title.length > 100) throw bad('Title: 4–100 characters');
    if (!byCode(b.lang)) throw bad('Unknown language');
    const dur = Math.round(+b.duration_s);
    if (!(dur >= 60 && dur <= set.max_vlog_minutes * 60)) throw bad(`Vlogs are 1–${set.max_vlog_minutes} minutes`);
    const ch = Array.isArray(b.chapters) ? b.chapters.slice(0, 30).map((c) => ({ t: Math.max(0, Math.min(dur, Math.round(+c.t || 0))), title: String(c.title || '').trim().slice(0, 60) })).filter((c) => c.title).sort((x, y) => x.t - y.t) : [];
    const id = db.prepare('INSERT INTO vlogs (user_id, title, description, lang, media_key, scene, duration_s, chapters, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(req.userId, title, String(b.description || '').slice(0, 2000), b.lang, b.media_key || null, b.scene || null, dur, JSON.stringify(ch), now()).lastInsertRowid;
    res.status(201).json(vlogOut(db.prepare('SELECT v.*, u.handle, u.city FROM vlogs v JOIN users u ON u.id = v.user_id WHERE v.id = ?').get(id)));
  });
  app.post('/vlogs/:id/view', (req, res) => { db.prepare('UPDATE vlogs SET views = views + 1 WHERE id = ?').run(+req.params.id); res.json({ ok: true }); });

  /* ---------- connected stories: link a reel, a full vlog and a written guide ---------- */
  const ownsLive = (table, id, uid) => !id || !!db.prepare(`SELECT 1 FROM ${table} WHERE id = ? AND user_id = ? AND status = 'live'`).get(+id, uid);
  app.put('/reels/:id/links', requireUser, (req, res) => {
    const { vlog_id = null, story_id = null } = req.body, vlog_url = req.body.vlog_url ? String(req.body.vlog_url) : null;
    if (!ownsLive('reels', req.params.id, req.userId)) throw bad('Not your reel', 403);
    if (!ownsLive('vlogs', vlog_id, req.userId) || !ownsLive('stories', story_id, req.userId)) throw bad('You can link only your own vlogs and stories', 403);
    if (vlog_url && !/^https:\/\/[^\s]{4,300}$/.test(vlog_url)) throw bad('Vlog link must start with https://');
    db.prepare('UPDATE reels SET vlog_id = ?, story_id = ?, vlog_url = ? WHERE id = ?').run(vlog_id ? +vlog_id : null, story_id ? +story_id : null, vlog_id ? null : vlog_url, +req.params.id);
    if (story_id) db.prepare('UPDATE stories SET reel_id = ?, vlog_id = COALESCE(?, vlog_id) WHERE id = ?').run(+req.params.id, vlog_id ? +vlog_id : null, +story_id);
    if (vlog_id) db.prepare('UPDATE vlogs SET reel_id = ?, story_id = COALESCE(?, story_id) WHERE id = ?').run(+req.params.id, story_id ? +story_id : null, +vlog_id);
    res.json({ links: { vlog: vlogBrief(vlog_id), story: storyBrief(story_id), vlog_url: vlog_id ? null : vlog_url } });
  });
  app.put('/stories/:id/links', requireUser, (req, res) => {
    const { reel_id = null, vlog_id = null } = req.body;
    if (!ownsLive('stories', req.params.id, req.userId)) throw bad('Not your story', 403);
    if (!ownsLive('reels', reel_id, req.userId) || !ownsLive('vlogs', vlog_id, req.userId)) throw bad('You can link only your own reels and vlogs', 403);
    db.prepare('UPDATE stories SET reel_id = ?, vlog_id = ? WHERE id = ?').run(reel_id ? +reel_id : null, vlog_id ? +vlog_id : null, +req.params.id);
    if (vlog_id) db.prepare('UPDATE vlogs SET story_id = ? WHERE id = ?').run(+req.params.id, +vlog_id);
    if (reel_id) db.prepare('UPDATE reels SET story_id = ? WHERE id = ?').run(+req.params.id, +reel_id);
    res.json({ links: { reel: reelBrief(reel_id), vlog: vlogBrief(vlog_id) } });
  });
  app.get('/me/content', requireUser, (req, res) => res.json({
    reels: db.prepare("SELECT id, description, lang, created_at FROM reels WHERE user_id = ? AND status = 'live' ORDER BY created_at DESC LIMIT 50").all(req.userId),
    vlogs: db.prepare("SELECT id, title, duration_s, created_at FROM vlogs WHERE user_id = ? AND status = 'live' ORDER BY created_at DESC LIMIT 50").all(req.userId),
    stories: db.prepare("SELECT id, title, created_at FROM stories WHERE user_id = ? AND status = 'live' ORDER BY created_at DESC LIMIT 50").all(req.userId),
  }));

  /* ---------- attention signals ---------- */
  const bump = (type) => db.prepare('INSERT INTO engagement (day, type, n) VALUES (?, ?, 1) ON CONFLICT(day, type) DO UPDATE SET n = n + 1').run(new Date().toISOString().slice(0, 10), type);
  app.post('/engage', (req, res) => {
    const { type, id } = req.body;
    if (!ENGAGE_TYPES.includes(type)) throw bad('Unknown event');
    bump(type);
    if (type === 'reel_complete' && id) db.prepare('UPDATE reels SET completes = completes + 1 WHERE id = ?').run(+id);
    if (type === 'vlog_complete' && id) db.prepare('UPDATE vlogs SET completes = completes + 1 WHERE id = ?').run(+id);
    res.json({ ok: true });
  });
  app.post('/reels/:id/save', requireUser, (req, res) => { db.prepare('INSERT OR IGNORE INTO reel_saves (user_id, reel_id, created_at) VALUES (?, ?, ?)').run(req.userId, +req.params.id, now()); res.json({ saved: true }); });
  app.delete('/reels/:id/save', requireUser, (req, res) => { db.prepare('DELETE FROM reel_saves WHERE user_id = ? AND reel_id = ?').run(req.userId, +req.params.id); res.json({ saved: false }); });

  /* ---------- local brand deals: businesses hire creators ---------- */
  const dealOut = (d, uid) => {
    const taken = db.prepare("SELECT COUNT(*) n FROM deal_applications WHERE deal_id = ? AND status IN ('accepted','submitted','approved','paid')").get(d.id).n;
    const mine = uid ? db.prepare('SELECT id, status, fee_inr, content_ref FROM deal_applications WHERE deal_id = ? AND user_id = ?').get(d.id, uid) : null;
    return { id: d.id, business: d.business, title: d.title, brief: d.brief, deliverables: d.deliverables, fee_inr: d.fee_inr, slots: d.slots, slots_left: Math.max(0, d.slots - taken),
      langs: JSON.parse(d.langs), city: d.city, deadline: d.deadline, status: d.status, mine: mine || null };
  };
  app.get('/deals', optionalUser, (req, res) => {
    const lang = String(req.query.lang || ''), city = String(req.query.city || '').toLowerCase();
    const rows = db.prepare("SELECT * FROM deals WHERE status = 'open' AND (deadline IS NULL OR deadline > ?) ORDER BY created_at DESC").all(now())
      .filter((d) => { const L = JSON.parse(d.langs); return (!lang || !L.length || L.includes(lang)) && (!city || !d.city || d.city.toLowerCase() === city); });
    res.json({ items: rows.map((d) => dealOut(d, req.userId)) });
  });
  app.post('/deals/:id/apply', requireUser, (req, res) => {
    const u = db.prepare('SELECT handle, status FROM users WHERE id = ?').get(req.userId);
    if (!u.handle) throw bad('Pick a handle before applying');
    const d = db.prepare("SELECT * FROM deals WHERE id = ? AND status = 'open'").get(+req.params.id);
    if (!d) throw bad('This deal is closed', 404);
    if (dealOut(d).slots_left <= 0) throw bad('All slots for this deal are filled');
    const pitch = String(req.body.pitch || '').trim();
    if (pitch.length < 10 || pitch.length > 600) throw bad('Pitch: 10–600 characters. Say why your audience fits.');
    try { db.prepare('INSERT INTO deal_applications (deal_id, user_id, pitch, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(d.id, req.userId, pitch, now(), now()); }
    catch (e) { if (String(e.message).includes('UNIQUE')) throw bad('You already applied'); throw e; }
    res.status(201).json(dealOut(d, req.userId));
  });
  app.get('/me/deals', requireUser, (req, res) => {
    res.json({ items: db.prepare(`SELECT a.id, a.status, a.fee_inr, a.content_ref, a.payout_ref, a.updated_at, d.business, d.title, d.deliverables, d.fee_inr offered_fee, d.deadline
      FROM deal_applications a JOIN deals d ON d.id = a.deal_id WHERE a.user_id = ? ORDER BY a.updated_at DESC`).all(req.userId) });
  });
  app.post('/me/deals/:appId/submit', requireUser, (req, res) => {
    const a = db.prepare('SELECT * FROM deal_applications WHERE id = ? AND user_id = ?').get(+req.params.appId, req.userId);
    if (!a) throw bad('Not found', 404);
    if (!['accepted', 'submitted'].includes(a.status)) throw bad('You can submit once the business accepts you');
    const ref = String(req.body.content_ref || '');
    const m = ref.match(/^(reel|story|vlog):(\d+)$/);
    if (!m || !ownsLive(m[1] === 'reel' ? 'reels' : m[1] === 'story' ? 'stories' : 'vlogs', m[2], req.userId)) throw bad('Pick one of your own reels, stories or vlogs');
    db.prepare("UPDATE deal_applications SET status = 'submitted', content_ref = ?, updated_at = ? WHERE id = ?").run(ref, now(), a.id);
    res.json({ ok: true });
  });

  app.post('/stories/:id/like', requireUser, (req, res) => {
    const r = db.prepare('INSERT OR IGNORE INTO story_likes (user_id, story_id, created_at) VALUES (?, ?, ?)').run(req.userId, +req.params.id, now());
    if (r.changes) db.prepare('UPDATE stories SET likes = likes + 1 WHERE id = ?').run(+req.params.id);
    res.json({ liked: true, likes: db.prepare('SELECT likes FROM stories WHERE id = ?').get(+req.params.id)?.likes ?? 0 });
  });
  app.delete('/stories/:id/like', requireUser, (req, res) => {
    const r = db.prepare('DELETE FROM story_likes WHERE user_id = ? AND story_id = ?').run(req.userId, +req.params.id);
    if (r.changes) db.prepare('UPDATE stories SET likes = MAX(0, likes - 1) WHERE id = ?').run(+req.params.id);
    res.json({ liked: false, likes: db.prepare('SELECT likes FROM stories WHERE id = ?').get(+req.params.id)?.likes ?? 0 });
  });
  app.get('/stories/:id/comments', optionalUser, (req, res) => {
    const uid = req.userId || 0, story = db.prepare('SELECT user_id FROM stories WHERE id = ?').get(+req.params.id);
    if (!story) throw bad('Story not found', 404);
    const rows = db.prepare(`SELECT c.id, c.body, c.created_at, c.user_id, u.handle FROM story_comments c JOIN users u ON u.id = c.user_id
      WHERE c.story_id = ? AND c.status = 'live' AND u.status = 'active' AND c.user_id NOT IN (SELECT blocked_id FROM blocks WHERE user_id = ?) ORDER BY c.created_at LIMIT 200`).all(+req.params.id, uid);
    res.json({ items: rows.map((c) => ({ ...c, can_delete: uid === c.user_id || uid === story.user_id })) });
  });
  app.post('/stories/:id/comments', requireUser, (req, res) => {
    const u = db.prepare('SELECT handle FROM users WHERE id = ?').get(req.userId);
    if (!u.handle) throw bad('Pick a handle before commenting');
    const body = String(req.body.body || '').trim();
    if (body.length < 1 || body.length > 500) throw bad('Comment: 1–500 characters');
    const st = db.prepare("SELECT 1 FROM stories WHERE id = ? AND status = 'live'").get(+req.params.id);
    if (!st) throw bad('Story not found', 404);
    const recent = db.prepare('SELECT COUNT(*) n FROM story_comments WHERE user_id = ? AND created_at > ?').get(req.userId, now() - 60e3).n;
    if (recent >= 5) throw bad('You are commenting too fast. Try again in a minute.', 429);
    const id = db.prepare('INSERT INTO story_comments (story_id, user_id, body, created_at) VALUES (?, ?, ?, ?)').run(+req.params.id, req.userId, body, now()).lastInsertRowid;
    db.prepare('UPDATE stories SET comments = comments + 1 WHERE id = ?').run(+req.params.id);
    res.status(201).json({ id, body, handle: u.handle, created_at: now(), user_id: req.userId, can_delete: true });
  });
  app.delete('/comments/:id', requireUser, (req, res) => {
    const c = db.prepare('SELECT c.*, s.user_id author FROM story_comments c JOIN stories s ON s.id = c.story_id WHERE c.id = ?').get(+req.params.id);
    if (!c || (c.user_id !== req.userId && c.author !== req.userId)) throw bad('Not allowed', 403);
    if (c.status === 'live') db.prepare('UPDATE stories SET comments = MAX(0, comments - 1) WHERE id = ?').run(c.story_id);
    db.prepare("UPDATE story_comments SET status = 'deleted' WHERE id = ?").run(c.id);
    res.json({ deleted: true });
  });
  app.post('/comments/:id/report', optionalUser, (req, res) => {
    const reason = String(req.body.reason || '');
    if (!REPORT_REASONS.includes(reason)) throw bad('Pick a reason');
    if (!db.prepare('SELECT 1 FROM story_comments WHERE id = ?').get(+req.params.id)) throw bad('Comment not found', 404);
    db.prepare('INSERT INTO comment_reports (comment_id, reporter_id, reason, created_at) VALUES (?, ?, ?, ?)').run(+req.params.id, req.userId || null, reason, now());
    res.status(201).json({ ok: true });
  });

  /* ---------- monetisation: sponsored posts, boosts, ad stats ---------- */
  const day = () => new Date().toISOString().slice(0, 10);
  const spend = (id) => { const c = db.prepare('SELECT cpm_inr FROM campaigns WHERE id = ?').get(id); const n = db.prepare('SELECT COALESCE(SUM(impressions),0) n FROM campaign_stats WHERE campaign_id = ?').get(id).n; return (n / 1000) * (c?.cpm_inr || 0); };
  app.get('/sponsored', (req, res) => {
    const surface = req.query.surface === 'stories' ? 'stories' : 'reels', lang = String(req.query.lang || ''), city = String(req.query.city || '').toLowerCase(), t = now();
    const list = db.prepare("SELECT * FROM campaigns WHERE status = 'active' AND (surface = 'both' OR surface = ?) AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?)").all(surface, t, t)
      .filter((c) => { const L = JSON.parse(c.langs), C = JSON.parse(c.cities).map((x) => x.toLowerCase()); return (!L.length || L.includes(lang)) && (!C.length || C.includes(city)) && spend(c.id) < c.budget_inr; });
    if (!list.length) return res.json({ item: null });
    const c = list[Math.floor(Math.random() * list.length)];
    res.json({ item: pick(c, ['id', 'brand', 'headline', 'body', 'cta', 'url']) });
  });
  app.post('/sponsored/:id/event', (req, res) => {
    const col = req.body.type === 'click' ? 'clicks' : 'impressions';
    if (!db.prepare('SELECT 1 FROM campaigns WHERE id = ?').get(+req.params.id)) throw bad('Not found', 404);
    db.prepare(`INSERT INTO campaign_stats (campaign_id, day, ${col}) VALUES (?, ?, 1) ON CONFLICT(campaign_id, day) DO UPDATE SET ${col} = ${col} + 1`).run(+req.params.id, day());
    res.json({ ok: true });
  });
  const BOOSTS = { boost_1d: { days: 1, key: 'boost_1d_inr' }, boost_7d: { days: 7, key: 'boost_7d_inr' } };
  // Called by the app after a successful store purchase of jhalak_boost_1d / jhalak_boost_7d.
  app.post('/boosts', requireUser, (req, res) => {
    const { target_type, target_id, product, transaction_id } = req.body, b = BOOSTS[product];
    if (!b) throw bad('Unknown boost');
    if (!['reel', 'story'].includes(target_type)) throw bad('Boost a reel or a story');
    const owner = db.prepare(`SELECT user_id FROM ${target_type === 'reel' ? 'reels' : 'stories'} WHERE id = ? AND status = 'live'`).get(+target_id);
    if (!owner || owner.user_id !== req.userId) throw bad('You can only boost your own posts', 403);
    if (!transaction_id || String(transaction_id).length > 200) throw bad('Missing store transaction');
    const t = now(), price = getSettings(db)[b.key];
    try { db.prepare('INSERT INTO boosts (user_id, target_type, target_id, product, price_inr, transaction_id, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(req.userId, target_type, +target_id, product, price, String(transaction_id), t, t + b.days * 864e5); }
    catch (e) { if (String(e.message).includes('UNIQUE')) throw bad('This purchase was already used'); throw e; }
    res.status(201).json({ ends_at: t + b.days * 864e5 });
  });
  app.post('/ads/event', (req, res) => {
    const type = ['interstitial', 'rewarded'].includes(req.body.type) ? req.body.type : null;
    if (!type) throw bad('type: interstitial | rewarded');
    db.prepare('INSERT INTO ad_stats (day, type, n) VALUES (?, ?, 1) ON CONFLICT(day, type) DO UPDATE SET n = n + 1').run(day(), type);
    res.json({ ok: true });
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
    const target = /^(reel|story):\d+$/.test(String(req.body.target || '')) ? req.body.target : '';
    const id = db.prepare('INSERT INTO tips (from_user, to_user, amount_inr, upi_ref, target, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(req.userId, +req.body.to_user, amt, String(req.body.transaction_id || 'pending').slice(0, 200), target, now()).lastInsertRowid;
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
      open_comment_reports: c("SELECT COUNT(DISTINCT comment_id) n FROM comment_reports WHERE status = 'open'"),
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
  /* brand deals: the owner posts deals for businesses, picks creators, approves work, records payouts */
  const dealInput = (b, partial) => {
    const out = {};
    const str = (k, max, required) => { if (b[k] === undefined) { if (required && !partial) throw bad(`${k} is required`); return; } const v = String(b[k]).trim(); if ((required && !v) || v.length > max) throw bad(`${k}: up to ${max} characters`); out[k] = v; };
    str('business', 80, true); str('title', 100, true); str('brief', 1500); str('deliverables', 200, true); str('city', 60);
    if (b.fee_inr !== undefined || !partial) { if (!(+b.fee_inr >= 100)) throw bad('fee_inr must be at least ₹100'); out.fee_inr = +b.fee_inr; }
    if (b.slots !== undefined) { if (!(Number.isInteger(+b.slots) && +b.slots >= 1 && +b.slots <= 100)) throw bad('slots: 1–100'); out.slots = +b.slots; }
    if (b.langs !== undefined) { if (!Array.isArray(b.langs) || !b.langs.every((l) => byCode(l))) throw bad('langs: language codes'); out.langs = JSON.stringify(b.langs); }
    if (b.deadline !== undefined) out.deadline = b.deadline ? +b.deadline : null;
    if (b.status !== undefined) { if (!['open', 'closed'].includes(b.status)) throw bad('status: open | closed'); out.status = b.status; }
    return out;
  };
  const contentStats = (ref) => {
    const m = String(ref || '').match(/^(reel|story|vlog):(\d+)$/); if (!m) return null;
    if (m[1] === 'reel') { const r = db.prepare('SELECT views, likes, completes FROM reels WHERE id = ?').get(+m[2]); return r && { ...r, saves: db.prepare('SELECT COUNT(*) n FROM reel_saves WHERE reel_id = ?').get(+m[2]).n }; }
    if (m[1] === 'story') { const r = db.prepare('SELECT likes, comments FROM stories WHERE id = ?').get(+m[2]); return r && { ...r, saves: db.prepare('SELECT COUNT(*) n FROM story_saves WHERE story_id = ?').get(+m[2]).n }; }
    return db.prepare('SELECT views, completes FROM vlogs WHERE id = ?').get(+m[2]) || null;
  };
  admin.get('/deals', (_req, res) => res.json(db.prepare('SELECT * FROM deals ORDER BY created_at DESC').all().map((d) => ({ ...dealOut(d),
    applicants: db.prepare('SELECT COUNT(*) n FROM deal_applications WHERE deal_id = ?').get(d.id).n,
    to_review: db.prepare("SELECT COUNT(*) n FROM deal_applications WHERE deal_id = ? AND status IN ('applied','submitted')").get(d.id).n }))));
  admin.post('/deals', (req, res) => {
    const v = dealInput(req.body || {}, false), cols = Object.keys(v);
    const id = db.prepare(`INSERT INTO deals (${cols.join(', ')}, created_at) VALUES (${cols.map(() => '?').join(', ')}, ?)`).run(...cols.map((k) => v[k]), now()).lastInsertRowid;
    audit(req.admin, 'deal_create', id);
    res.status(201).json(dealOut(db.prepare('SELECT * FROM deals WHERE id = ?').get(id)));
  });
  admin.put('/deals/:id', (req, res) => {
    if (!db.prepare('SELECT 1 FROM deals WHERE id = ?').get(+req.params.id)) throw bad('Not found', 404);
    for (const [k, v] of Object.entries(dealInput(req.body || {}, true))) db.prepare(`UPDATE deals SET ${k} = ? WHERE id = ?`).run(v, +req.params.id);
    audit(req.admin, 'deal_update', req.params.id);
    res.json(dealOut(db.prepare('SELECT * FROM deals WHERE id = ?').get(+req.params.id)));
  });
  admin.get('/deals/:id/applications', (req, res) => {
    res.json(db.prepare(`SELECT a.*, u.handle, u.city, u.lang, u.verified,
      (SELECT COUNT(*) FROM reels r WHERE r.user_id = u.id AND r.status = 'live') reels, (SELECT COALESCE(SUM(likes),0) FROM reels r WHERE r.user_id = u.id) likes,
      (SELECT COUNT(*) FROM follows f WHERE f.writer_id = u.id) followers
      FROM deal_applications a JOIN users u ON u.id = a.user_id WHERE a.deal_id = ? ORDER BY a.created_at`).all(+req.params.id).map((a) => ({ ...a, metrics: contentStats(a.content_ref) })));
  });
  admin.post('/applications/:id', (req, res) => {
    const a = db.prepare('SELECT a.*, d.fee_inr offered FROM deal_applications a JOIN deals d ON d.id = a.deal_id WHERE a.id = ?').get(+req.params.id);
    if (!a) throw bad('Not found', 404);
    const { action } = req.body, flow = { accept: ['applied'], reject: ['applied', 'submitted'], approve: ['submitted'], paid: ['approved'] };
    if (!flow[action]) throw bad('action: accept | reject | approve | paid');
    if (!flow[action].includes(a.status)) throw bad(`Can't ${action} an application that is ${a.status}`);
    if (action === 'accept') {
      const d = db.prepare('SELECT slots FROM deals WHERE id = ?').get(a.deal_id), taken = db.prepare("SELECT COUNT(*) n FROM deal_applications WHERE deal_id = ? AND status IN ('accepted','submitted','approved','paid')").get(a.deal_id).n;
      if (taken >= d.slots) throw bad('All slots for this deal are filled. Add a slot first.');
    }
    if (action === 'accept') { const fee = +(req.body.fee_inr ?? a.offered); if (!(fee >= 100)) throw bad('Agreed fee must be at least ₹100'); db.prepare("UPDATE deal_applications SET status = 'accepted', fee_inr = ?, updated_at = ? WHERE id = ?").run(fee, now(), a.id); }
    if (action === 'reject') db.prepare("UPDATE deal_applications SET status = 'rejected', updated_at = ? WHERE id = ?").run(now(), a.id);
    if (action === 'approve') db.prepare("UPDATE deal_applications SET status = 'approved', updated_at = ? WHERE id = ?").run(now(), a.id);
    if (action === 'paid') { const ref = String(req.body.payout_ref || '').trim(); if (ref.length < 3) throw bad('Enter the bank or UPI payout reference'); db.prepare("UPDATE deal_applications SET status = 'paid', payout_ref = ?, updated_at = ? WHERE id = ?").run(ref.slice(0, 80), now(), a.id); }
    audit(req.admin, 'application_' + action, a.id);
    res.json({ ok: true });
  });
  // Attention: is Jhalak holding people and turning that into creator income?
  admin.get('/attention', (_req, res) => {
    const t = now(), from30 = new Date(t - 30 * D).toISOString().slice(0, 10), sum = (type, from = from30) => db.prepare('SELECT COALESCE(SUM(n),0) n FROM engagement WHERE type = ? AND day >= ?').get(type, from).n;
    const views30 = db.prepare('SELECT COALESCE(SUM(views),0) n FROM reels').get().n;
    const reelSaves = db.prepare('SELECT COUNT(*) n FROM reel_saves WHERE created_at > ?').get(t - 30 * D).n, storySaves = db.prepare('SELECT COUNT(*) n FROM story_saves WHERE created_at > ?').get(t - 30 * D).n;
    const toVlog = sum('click_reel_vlog') + sum('click_external_vlog'), toStory = sum('click_reel_story');
    const pay = (st) => db.prepare(`SELECT COALESCE(SUM(fee_inr),0) n FROM deal_applications WHERE status IN (${st.map(() => '?').join(',')})`).get(...st).n;
    const daily = [];
    for (let i = 13; i >= 0; i--) {
      const d0 = new Date(t - i * D).toISOString().slice(0, 10), g = (type) => db.prepare('SELECT COALESCE(SUM(n),0) n FROM engagement WHERE type = ? AND day = ?').get(type, d0)?.n || 0;
      daily.push({ d: d0, completes: g('reel_complete') + g('vlog_complete'), clicks: g('click_reel_vlog') + g('click_reel_story') + g('click_external_vlog') + g('click_story_vlog') + g('click_vlog_story') + g('click_story_reel') });
    }
    res.json({
      completed_views: sum('reel_complete') + sum('vlog_complete'), reel_completes: sum('reel_complete'), vlog_completes: sum('vlog_complete'),
      saves: reelSaves + storySaves, reel_saves: reelSaves, story_saves: storySaves,
      clicks_reel_to_vlog: toVlog, clicks_reel_to_story: toStory, total_reel_views: views30,
      reel_to_vlog_pct: views30 ? +(toVlog / views30 * 100).toFixed(2) : 0, reel_to_story_pct: views30 ? +(toStory / views30 * 100).toFixed(2) : 0,
      connected_reels: db.prepare("SELECT COUNT(*) n FROM reels WHERE status = 'live' AND (vlog_id IS NOT NULL OR story_id IS NOT NULL OR vlog_url IS NOT NULL)").get().n,
      vlogs_live: db.prepare("SELECT COUNT(*) n FROM vlogs WHERE status = 'live'").get().n,
      payouts_paid_inr: pay(['paid']), payouts_due_inr: pay(['approved']), deals_in_progress_inr: pay(['accepted', 'submitted']),
      creators_paid: db.prepare("SELECT COUNT(DISTINCT user_id) n FROM deal_applications WHERE status = 'paid'").get().n,
      daily,
    });
  });
  admin.get('/comments', (_req, res) => {
    res.json(db.prepare(`SELECT c.id, c.body, c.status, c.created_at, c.user_id, u.handle, s.title story_title,
      COUNT(r.id) open_reports, GROUP_CONCAT(DISTINCT r.reason) reasons
      FROM comment_reports r JOIN story_comments c ON c.id = r.comment_id JOIN users u ON u.id = c.user_id JOIN stories s ON s.id = c.story_id
      WHERE r.status = 'open' GROUP BY c.id ORDER BY open_reports DESC, c.created_at DESC LIMIT 200`).all());
  });
  admin.post('/comments/:id', (req, res) => {
    const action = req.body.action;
    if (!['keep', 'remove', 'remove_and_ban'].includes(action)) throw bad('action: keep | remove | remove_and_ban');
    const c = db.prepare('SELECT * FROM story_comments WHERE id = ?').get(+req.params.id);
    if (!c) throw bad('Not found', 404);
    db.prepare("UPDATE comment_reports SET status = 'closed', handled_at = ? WHERE comment_id = ? AND status = 'open'").run(now(), c.id);
    if (action !== 'keep' && c.status === 'live') { db.prepare("UPDATE story_comments SET status = 'removed' WHERE id = ?").run(c.id); db.prepare('UPDATE stories SET comments = MAX(0, comments - 1) WHERE id = ?').run(c.story_id); }
    if (action === 'remove_and_ban') db.prepare("UPDATE users SET status = 'banned' WHERE id = ?").run(c.user_id);
    audit(req.admin, 'comment_' + action, c.id);
    res.json({ ok: true });
  });

  // Sponsored posts sold directly to brands (you invoice them; this tracks delivery).
  const campaignOut = (c) => {
    const st = db.prepare('SELECT COALESCE(SUM(impressions),0) imp, COALESCE(SUM(clicks),0) clk FROM campaign_stats WHERE campaign_id = ?').get(c.id);
    return { ...c, langs: JSON.parse(c.langs), cities: JSON.parse(c.cities), impressions: st.imp, clicks: st.clk, ctr: st.imp ? +(st.clk / st.imp * 100).toFixed(2) : 0, spent_inr: Math.round(st.imp / 1000 * c.cpm_inr) };
  };
  const campaignInput = (b, partial) => {
    const out = {};
    const str = (k, max, req) => { if (b[k] === undefined) { if (req && !partial) throw bad(`${k} is required`); return; } const v = String(b[k]).trim(); if ((req && !v) || v.length > max) throw bad(`${k}: 1–${max} characters`); out[k] = v; };
    str('brand', 60, true); str('headline', 90, true); str('body', 200); str('cta', 24);
    if (b.url !== undefined || !partial) { if (!/^https:\/\/[^\s]{4,300}$/.test(String(b.url || ''))) throw bad('url must start with https://'); out.url = b.url; }
    if (b.surface !== undefined) { if (!['reels', 'stories', 'both'].includes(b.surface)) throw bad('surface: reels | stories | both'); out.surface = b.surface; }
    for (const k of ['langs', 'cities']) if (b[k] !== undefined) { if (!Array.isArray(b[k]) || b[k].length > 40) throw bad(`${k} must be a list`); out[k] = JSON.stringify(b[k].map((x) => String(x).slice(0, 40))); }
    if (k_num(b.cpm_inr, partial)) { if (!(+b.cpm_inr > 0 && +b.cpm_inr < 10000)) throw bad('cpm_inr must be ₹1–9,999'); out.cpm_inr = +b.cpm_inr; }
    if (k_num(b.budget_inr, partial)) { if (!(+b.budget_inr > 0)) throw bad('budget_inr must be more than 0'); out.budget_inr = +b.budget_inr; }
    if (b.status !== undefined) { if (!['active', 'paused', 'ended'].includes(b.status)) throw bad('status: active | paused | ended'); out.status = b.status; }
    for (const k of ['starts_at', 'ends_at']) if (b[k] !== undefined) out[k] = b[k] === null ? null : +b[k];
    return out;
  };
  const k_num = (v, partial) => v !== undefined || !partial;
  admin.get('/campaigns', (_req, res) => res.json(db.prepare('SELECT * FROM campaigns ORDER BY created_at DESC').all().map(campaignOut)));
  admin.post('/campaigns', (req, res) => {
    const v = campaignInput(req.body || {}, false);
    const cols = Object.keys(v);
    const id = db.prepare(`INSERT INTO campaigns (${cols.join(', ')}, created_at) VALUES (${cols.map(() => '?').join(', ')}, ?)`).run(...cols.map((k) => v[k]), now()).lastInsertRowid;
    audit(req.admin, 'campaign_create', id);
    res.status(201).json(campaignOut(db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id)));
  });
  admin.put('/campaigns/:id', (req, res) => {
    if (!db.prepare('SELECT 1 FROM campaigns WHERE id = ?').get(+req.params.id)) throw bad('Not found', 404);
    const v = campaignInput(req.body || {}, true);
    for (const [k, val] of Object.entries(v)) db.prepare(`UPDATE campaigns SET ${k} = ? WHERE id = ?`).run(val, +req.params.id);
    audit(req.admin, 'campaign_update', req.params.id);
    res.json(campaignOut(db.prepare('SELECT * FROM campaigns WHERE id = ?').get(+req.params.id)));
  });

  // Every income source in one place. Subscriptions/boosts/tips are what customers paid (before store fees);
  // sponsored = delivered value at the campaign CPM; ads = estimate from AdMob eCPM.
  admin.get('/revenue', (_req, res) => {
    const t = now(), from = t - 30 * D, s = getSettings(db), q = (sql, ...a) => db.prepare(sql).get(...a).n;
    const subs = q("SELECT COALESCE(SUM(price_inr),0) n FROM subscriptions WHERE created_at > ? AND event IN ('INITIAL_PURCHASE','RENEWAL')", from);
    const boosts = q('SELECT COALESCE(SUM(price_inr),0) n FROM boosts WHERE starts_at > ?', from);
    const sponsored = db.prepare('SELECT COALESCE(SUM(st.impressions * c.cpm_inr / 1000.0),0) n FROM campaign_stats st JOIN campaigns c ON c.id = st.campaign_id WHERE st.day >= ?').get(new Date(from).toISOString().slice(0, 10)).n;
    const tipsGross = q('SELECT COALESCE(SUM(amount_inr),0) n FROM tips WHERE created_at > ?', from);
    const adsShown = q('SELECT COALESCE(SUM(n),0) n FROM ad_stats WHERE day >= ?', new Date(from).toISOString().slice(0, 10));
    const ads = adsShown / 1000 * s.admob_ecpm_inr;
    const sources = [
      { id: 'subscriptions', label: 'Jhalak Pro subscriptions', inr: Math.round(subs), note: 'Paid to you by Google Play / Apple monthly, after their 15% fee' },
      { id: 'ads', label: 'AdMob ads (estimate)', inr: Math.round(ads), note: `${adsShown.toLocaleString('en-IN')} ads shown at ₹${s.admob_ecpm_inr} eCPM. AdMob pays monthly.` },
      { id: 'sponsored', label: 'Sponsored posts (direct brands)', inr: Math.round(sponsored), note: 'Delivered value at each campaign CPM. You invoice the brands.' },
      { id: 'boosts', label: 'Creator boosts', inr: Math.round(boosts), note: 'In-app purchases via the stores' },
      { id: 'deals', label: 'Brand deals: your commission', inr: Math.round(db.prepare("SELECT COALESCE(SUM(fee_inr),0) n FROM deal_applications WHERE status IN ('approved','paid') AND updated_at > ?").get(from).n * s.deal_commission_pct / 100), note: `${s.deal_commission_pct}% on top of creator fees you bill the businesses` },
      { id: 'tips', label: 'Tips: your share', inr: Math.round(tipsGross * (1 - s.creator_tip_share)), note: `₹${Math.round(tipsGross).toLocaleString('en-IN')} tipped; creators get ${Math.round(s.creator_tip_share * 100)}%` },
    ];
    const daily = [];
    for (let i = 13; i >= 0; i--) {
      const d0 = new Date(t - i * D).toISOString().slice(0, 10), a = Date.parse(d0), b = a + D;
      const v = q("SELECT COALESCE(SUM(price_inr),0) n FROM subscriptions WHERE created_at >= ? AND created_at < ? AND event IN ('INITIAL_PURCHASE','RENEWAL')", a, b)
        + q('SELECT COALESCE(SUM(price_inr),0) n FROM boosts WHERE starts_at >= ? AND starts_at < ?', a, b)
        + db.prepare('SELECT COALESCE(SUM(st.impressions * c.cpm_inr / 1000.0),0) n FROM campaign_stats st JOIN campaigns c ON c.id = st.campaign_id WHERE st.day = ?').get(d0).n
        + q('SELECT COALESCE(SUM(n),0) n FROM ad_stats WHERE day = ?', d0) / 1000 * s.admob_ecpm_inr
        + q('SELECT COALESCE(SUM(amount_inr),0) n FROM tips WHERE created_at >= ? AND created_at < ?', a, b) * (1 - s.creator_tip_share);
      daily.push({ d: d0, n: Math.round(v) });
    }
    res.json({ total_inr: sources.reduce((x, y) => x + y.inr, 0), sources, daily });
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
