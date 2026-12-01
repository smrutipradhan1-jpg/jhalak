// Talks to the Jhalak server. With no VITE_API_URL the app runs in demo mode on sample data.
import { sampleTranscript } from '../../shared/smart.js';
import { byCode, LANGUAGES } from '../../shared/languages.js';

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const demo = !BASE;
export const apiBase = BASE;
let token = null;
try { token = localStorage.getItem('jhalak-token'); } catch {}

async function req(path, { method = 'GET', body, form } = {}) {
  const headers = token ? { authorization: 'Bearer ' + token } : {};
  if (body) headers['content-type'] = 'application/json';
  const r = await fetch(BASE + path, { method, headers, body: form || (body && JSON.stringify(body)) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'Network error'), { status: r.status });
  return data;
}
const setToken = (t) => { token = t; try { t ? localStorage.setItem('jhalak-token', t) : localStorage.removeItem('jhalak-token'); } catch {} };

export const api = {
  signedIn: () => demo || !!token,
  config: () => (demo ? Promise.resolve(null) : req('/config')),
  requestOtp: (phone) => req('/auth/otp/request', { method: 'POST', body: { phone } }),
  async verifyOtp(phone, code) { const r = await req('/auth/otp/verify', { method: 'POST', body: { phone, code } }); setToken(r.token); return r; },
  signOut: () => setToken(null),
  me: () => req('/me'),
  updateMe: (b) => req('/me', { method: 'PUT', body: b }),
  deleteMe: async () => { const r = await req('/me', { method: 'DELETE' }); setToken(null); return r; },
  feed: (q) => req('/feed?' + new URLSearchParams(q)),
  like: (id, on) => req(`/reels/${id}/like`, { method: on ? 'POST' : 'DELETE' }),
  view: (id) => (demo ? null : req(`/reels/${id}/view`, { method: 'POST' }).catch(() => {})),
  async report(id, reason, details) {
    if (demo || typeof id !== 'number') return { id: 'demo-' + Date.now().toString(36) };
    return req(`/reels/${id}/report`, { method: 'POST', body: { reason, details } });
  },
  async transcribe(audioBlob, lang) {
    if (demo || !audioBlob) { await new Promise((r) => setTimeout(r, 900)); return sampleTranscript(lang || 'hinglish'); }
    const fd = new FormData();
    fd.append('audio', audioBlob, 'clip.webm');
    if (lang) fd.append('lang', lang);
    return req('/captions/transcribe', { method: 'POST', form: fd });
  },
  async translate(lines, from, targets) {
    if (demo) {
      await new Promise((r) => setTimeout(r, 500));
      const src = byCode(from);
      return { tracks: Object.fromEntries(targets.map((t) => [t, lines.map((l) => { const i = src?.sample.indexOf(l) ?? -1; return i >= 0 ? byCode(t).sample[i] : l; })])) };
    }
    return req('/captions/translate', { method: 'POST', body: { lines, from, targets } });
  },
  // Uploads a video straight to storage with a short-lived URL from the server; returns the storage key.
  async upload(blob) {
    const type = (blob.type || 'video/mp4').split(';')[0];
    const p = await req('/uploads/presign', { method: 'POST', body: { content_type: type } });
    if (p.uploadUrl) { const r = await fetch(p.uploadUrl, { method: 'PUT', headers: { 'content-type': type }, body: blob }); if (!r.ok) throw new Error('Upload failed'); }
    return p.key;
  },
  async publish(blob, meta) {
    if (demo) { await new Promise((r) => setTimeout(r, 700)); return { id: 'demo-reel-' + Date.now() }; }
    return req('/reels', { method: 'POST', body: { ...meta, media_key: await this.upload(blob) } });
  },
  story: (id) => req(`/stories/${id}`),
  vlogs: (q = {}) => req('/vlogs?' + new URLSearchParams(q)),
  vlog: (id) => req(`/vlogs/${id}`),
  vlogView: (id) => { if (!demo && typeof id === 'number') req(`/vlogs/${id}/view`, { method: 'POST' }).catch(() => {}); },
  async publishVlog(file, meta) { return req('/vlogs', { method: 'POST', body: { ...meta, media_key: file ? await this.upload(file) : null } }); },
  linkReel: (id, b) => req(`/reels/${id}/links`, { method: 'PUT', body: b }),
  linkStory: (id, b) => req(`/stories/${id}/links`, { method: 'PUT', body: b }),
  myContent: () => req('/me/content'),
  engage: (type, id) => { if (!demo) req('/engage', { method: 'POST', body: { type, id: typeof id === 'number' ? id : undefined } }).catch(() => {}); },
  saveReel: (id, on) => (demo || typeof id !== 'number' ? Promise.resolve({}) : req(`/reels/${id}/save`, { method: on ? 'POST' : 'DELETE' })),
  deals: (q) => req('/deals?' + new URLSearchParams(q)),
  applyDeal: (id, pitch) => req(`/deals/${id}/apply`, { method: 'POST', body: { pitch } }),
  myDeals: () => req('/me/deals'),
  submitDeal: (appId, content_ref) => req(`/me/deals/${appId}/submit`, { method: 'POST', body: { content_ref } }),
  stories: (q = {}) => (demo ? Promise.resolve(null) : req('/stories?' + new URLSearchParams(q))),
  publishStory: (b) => req('/stories', { method: 'POST', body: b }),
  saveStory: (id, on) => (demo ? Promise.resolve({}) : req(`/stories/${id}/save`, { method: on ? 'POST' : 'DELETE' })),
  follow: (userId, on) => (demo || !userId ? Promise.resolve({}) : req(`/users/${userId}/follow`, { method: on ? 'POST' : 'DELETE' })),
  reportStory: (id, reason, details) => (demo || typeof id !== 'number' ? Promise.resolve({ id: 'demo' }) : req(`/stories/${id}/report`, { method: 'POST', body: { reason, details } })),
  likeStory: (id, on) => (demo || typeof id !== 'number' ? Promise.resolve(null) : req(`/stories/${id}/like`, { method: on ? 'POST' : 'DELETE' })),
  comments: (id) => (demo || typeof id !== 'number' ? Promise.resolve(null) : req(`/stories/${id}/comments`)),
  addComment: (id, body) => req(`/stories/${id}/comments`, { method: 'POST', body: { body } }),
  deleteComment: (id) => req(`/comments/${id}`, { method: 'DELETE' }),
  reportComment: (id, reason) => (demo || typeof id !== 'number' ? Promise.resolve({}) : req(`/comments/${id}/report`, { method: 'POST', body: { reason } })),
  sponsored: (q) => (demo ? Promise.resolve(null) : req('/sponsored?' + new URLSearchParams(q)).then((r) => r.item).catch(() => null)),
  sponsoredEvent: (id, type) => { if (!demo && typeof id === 'number') req(`/sponsored/${id}/event`, { method: 'POST', body: { type } }).catch(() => {}); },
  boost: (b) => (demo ? Promise.resolve({ ends_at: Date.now() + (b.product === 'boost_7d' ? 7 : 1) * 864e5 }) : req('/boosts', { method: 'POST', body: b })),
  adEvent: (type) => { if (!demo) req('/ads/event', { method: 'POST', body: { type } }).catch(() => {}); },
  block: (userId) => (demo ? Promise.resolve({ blocked: true }) : req(`/users/${userId}/block`, { method: 'POST' })),
  grievance: (b) => (demo ? Promise.resolve({ ticket: 'JH-DEMO-' + Date.now().toString(36).toUpperCase() }) : req('/grievances', { method: 'POST', body: b })),
  tip: (to_user, amount_inr, extra = {}) => (demo ? Promise.resolve({ status: 'demo' }) : req('/tips', { method: 'POST', body: { to_user, amount_inr, ...extra } })),
};
export { LANGUAGES };
