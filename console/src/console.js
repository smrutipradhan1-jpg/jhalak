import './console.css';
import { LANGUAGES, byCode } from '../../shared/languages.js';

if (import.meta.env.MODE === 'artifact' || !document.fonts.check("16px 'Baloo 2'")) {
  const l = document.createElement('link'); l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Baloo+2:wght@700;800&display=swap'; document.head.appendChild(l);
}

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const H = 3600e3, D = 24 * H;
const ago = (t) => { const m = (Date.now() - t) / 60e3; return m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const until = (t) => { const h = (t - Date.now()) / H; return h < 0 ? `${Math.round(-h)} h overdue` : h < 48 ? `due in ${Math.round(h)} h` : `due in ${Math.round(h / 24)} days`; };
function toast(m) { const el = $('toast'); el.textContent = m; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2400); }
const REASON = { nudity_or_sexual: 'Nudity or sexual', child_safety: 'Child safety', impersonation_or_morphed: 'Impersonation / morphed', hate_or_violence: 'Hate or violence', harassment: 'Harassment', misinformation: 'Misinformation', self_harm: 'Self-harm', copyright: 'Copyright', spam: 'Spam', other: 'Other' };
const GCAT = { content_removal: 'Content removal', intimate_imagery: 'Intimate imagery', impersonation: 'Impersonation', account: 'Account', privacy_data: 'Privacy and data', other: 'Other' };

/* ---------- data sources: live server or sample ---------- */
let conn = null;
try { conn = JSON.parse(sessionStorage.getItem('jhalak-console')); } catch {}

function sampleStore() {
  const t = Date.now();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cities = { mr: 'Pune', ta: 'Chennai', bn: 'Kolkata', te: 'Hyderabad', hi: 'Delhi', gu: 'Ahmedabad', ml: 'Kochi', kn: 'Bengaluru', pa: 'Amritsar', or: 'Bhubaneswar', ur: 'Lucknow', as: 'Guwahati' };
  const creators = Object.entries(cities).map(([lang, city], i) => ({ id: i + 1, handle: ['meera.draws', 'gully.legends', 'baarish.wali.chai', 'shaadi.diaries.hyd', 'dilli.ki.didi', 'amdavadi.colours', 'kochi.kitchen', 'bengaluru.box', 'amritsar.vibes', 'puri.patta', 'lucknow.adab', 'guwahati.tea'][i], name: '', city, lang, verified: i < 4 ? 1 : 0, status: 'active', pro: i % 3 === 0 ? 1 : 0, created_at: t - (60 - i) * D, reels: 6 + Math.round(rnd() * 40), likes: Math.round(rnd() * 400000) }));
  const weights = { hi: 30, ta: 14, te: 12, bn: 10, mr: 9, kn: 6, ml: 6, gu: 5, pa: 4, ur: 3, or: 2, as: 2, hinglish: 8, en: 4 };
  const S = {
    reports: [
      ['child_safety', 'Minor shown in unsafe stunt', 'gully.legends', 'ta'], ['impersonation_or_morphed', 'Pretending to be a cricketer', 'amritsar.vibes', 'pa'],
      ['misinformation', 'Claims tea cures fever', 'baarish.wali.chai', 'bn'], ['copyright', 'Uses my song without credit', 'bengaluru.box', 'kn'],
      ['spam', 'Same video posted 5 times', 'dilli.ki.didi', 'hi'], ['harassment', 'Mocking a classmate', 'kochi.kitchen', 'ml'],
    ].map(([reason, details, handle, lang], i) => ({ id: i + 1, reel_id: 100 + i, reason, details, handle, lang, description: 'Sample reel', status: 'open', created_at: t - (i + 1) * 2.3 * H })),
    grievances: [
      ['content_removal', 'My photo used without consent', 30, 20], ['account', 'Locked out after changing SIM', 5, null], ['impersonation', 'Fake account using my name', 26, null],
      ['privacy_data', 'Please delete all my data', 70, 60], ['other', 'Wrong age shown on profile', 400, 390],
    ].map(([category, subject, hAgo, ackAgo], i) => ({ id: i + 1, ticket: `JH-SAMPLE-00${i + 1}`, email: `user${i + 1}@example.com`, category, subject, body: '', status: ackAgo ? 'acknowledged' : 'received', created_at: t - hAgo * H, acked_at: ackAgo ? t - ackAgo * H : null })),
    creators,
    stories: [
      ['The quiet road to the first light', 'Travel', 'meera.draws', 0, ''], ['A monsoon kitchen, three generations', 'Food', 'baarish.wali.chai', 0, ''],
      ['Why this one stock will triple by Diwali', 'Technology', 'quick.money.tips', 3, 'misinformation,spam'], ['Painting the jhoti before dawn', 'Culture', 'puri.patta', 0, ''],
      ['Photos from my classmate’s party', 'Personal', 'anon.user77', 1, 'harassment'],
    ].map(([title, topic, handle, n, reasons], i) => ({ id: 200 + i, title, topic, handle, user_id: 50 + i, status: 'live', user_status: 'active', open_reports: n, reasons, created_at: t - (i + 1) * 5 * H, excerpt: 'Sample story excerpt shown to the moderator so they can judge the text without opening the app…' })),
    langs: LANGUAGES.map((l) => ({ code: l.code, name: l.name, native: l.native, script: l.script, rtl: !!l.rtl, sample_needs_review: !!l.review, enabled: true, provider: 'auto', reviewed: !l.review, reels: Math.round((weights[l.code] || 0.6) * 41) })),
    settings: { price_monthly_inr: 99, price_yearly_inr: 699, trial_days: 7, free_extra_caption_tracks: 2, max_reel_seconds: 90, data_saver_default: true, tips_enabled: true, creator_tip_share: 0.9, min_age: 13, feed_mix_local_pct: 60,
      ads_enabled: true, ad_every_n_reels: 8, rewarded_export: true, admob_ecpm_inr: 40, sponsored_every_n: 6, boost_1d_inr: 49, boost_7d_inr: 249, premium_preview_pct: 30 },
    campaigns: [
      { id: 1, brand: 'Chai Point Co.', headline: 'Monsoon masala chai, delivered in 20 minutes', body: 'First order ₹49.', cta: 'Order now', url: 'https://example.com/chai', surface: 'both', langs: ['hi', 'mr'], cities: ['Pune', 'Mumbai'], cpm_inr: 120, budget_inr: 60000, status: 'active', impressions: 312400, clicks: 4210 },
      { id: 2, brand: 'Kisan Seeds', headline: 'Short-duration paddy for the coming season', body: 'Certified seed, delivered to your village.', cta: 'See varieties', url: 'https://example.com/seeds', surface: 'stories', langs: ['or', 'bn', 'as'], cities: [], cpm_inr: 90, budget_inr: 25000, status: 'active', impressions: 118300, clicks: 2905 },
      { id: 3, brand: 'Shaadi Studio', headline: 'Wedding films from ₹29,999', body: '', cta: 'Get a quote', url: 'https://example.com/shaadi', surface: 'reels', langs: ['te', 'ta'], cities: ['Hyderabad', 'Chennai'], cpm_inr: 150, budget_inr: 40000, status: 'paused', impressions: 95000, clicks: 1102 },
    ],
    deals: [
      { id: 1, business: 'Sea View Hotel, Puri', title: 'Weekend stay feature', brief: 'Show our sea-facing rooms and breakfast. A 2-night stay is included.', deliverables: '1 reel + 1 story', fee_inr: 4000, slots: 2, langs: ['or', 'en', 'hi'], city: 'Puri', deadline: t + 14 * D, status: 'open' },
      { id: 2, business: 'Amma Mess, Chennai', title: 'Try our new Sunday thali', brief: 'An honest review of our Sunday thali.', deliverables: '1 reel', fee_inr: 1500, slots: 3, langs: ['ta'], city: 'Chennai', deadline: t + 10 * D, status: 'open' },
      { id: 3, business: 'Green Acre Farms', title: 'Farm-to-home vegetables', brief: 'Visit the farm, show the harvest and delivery.', deliverables: '1 vlog + 1 story', fee_inr: 9000, slots: 1, langs: ['or', 'bn', 'hi'], city: '', deadline: t + 20 * D, status: 'open' },
    ],
    apps: [
      { id: 11, deal_id: 1, handle: 'puri.patta', city: 'Bhubaneswar', lang: 'or', verified: 1, reels: 42, likes: 182000, followers: 3100, pitch: 'My Odia travel audience plans weekend trips to Puri.', status: 'submitted', fee_inr: 4000, content_ref: 'reel:88', metrics: { views: 48200, likes: 3900, completes: 21100, saves: 1240 } },
      { id: 12, deal_id: 1, handle: 'guwahati.tea', city: 'Guwahati', lang: 'as', verified: 0, reels: 18, likes: 41000, followers: 640, pitch: 'I can bring an Assamese family audience.', status: 'applied', fee_inr: null, content_ref: null, metrics: null },
      { id: 13, deal_id: 2, handle: 'gully.legends', city: 'Chennai', lang: 'ta', verified: 1, reels: 77, likes: 512000, followers: 9800, pitch: 'Chennai food lovers follow my reels.', status: 'approved', fee_inr: 1500, content_ref: 'reel:41', metrics: { views: 91000, likes: 8800, completes: 40100, saves: 2600 } },
    ],
    comments: [
      { id: 501, body: 'Fake! Nobody believe this guy, he is a fraud', handle: 'angry.uncle', story_title: 'Why I left my desk job for music', open_reports: 2, reasons: 'harassment', status: 'live', created_at: t - 4 * H },
      { id: 502, body: 'Earn ₹50,000 a day from home, DM me now!!!', handle: 'easy.money.99', story_title: 'A monsoon kitchen, three generations', open_reports: 5, reasons: 'spam', status: 'live', created_at: t - 9 * H },
    ],
    audit: [{ id: 1, actor: 'owner', action: 'settings_update', target: 'price_monthly_inr', at: t - 50 * H }],
  };
  const due = (g) => !g.acked_at ? g.created_at + 24 * H : g.created_at + (['intimate_imagery', 'impersonation'].includes(g.category) ? 24 * H : g.category === 'content_removal' ? 72 * H : 15 * D);
  const log = (action, target) => S.audit.unshift({ id: S.audit.length + 1, actor: 'owner', action, target: String(target), at: Date.now() });
  const daily = Array.from({ length: 14 }, (_, i) => ({ d: new Date(t - (13 - i) * D).toISOString().slice(0, 10), n: Math.round(180 + i * 22 + rnd() * 90) }));
  return {
    async stats() {
      return { users: 18420, new_users_24h: 612, reels_live: daily.reduce((a, x) => a + x.n, 0) + 6100, reels_24h: daily.at(-1).n, pro_active: 742,
        open_reports: S.reports.filter((r) => r.status === 'open').length,
        stories_live: 1840 + S.stories.filter((x) => x.status === 'live').length, stories_24h: 64, open_story_reports: S.stories.filter((x) => x.open_reports).length, open_comment_reports: S.comments.filter((c) => c.open_reports).length, open_grievances: S.grievances.filter((g) => !['resolved', 'rejected'].includes(g.status)).length,
        overdue_grievances: S.grievances.filter((g) => !['resolved', 'rejected'].includes(g.status) && due(g) < Date.now()).length,
        revenue_30d_inr: 742 * 0.62 * 99 + 742 * 0.38 * 699 / 12, tips_30d_inr: 48210,
        reels_by_lang: S.langs.filter((l) => l.reels).map((l) => ({ lang: l.code, n: l.reels })).sort((a, b) => b.n - a.n), reels_daily: daily };
    },
    async stories(all) { return S.stories.filter((x) => x.status !== 'deleted' && (all || x.open_reports)).sort((a, b) => (b.reasons.includes('child_safety') - a.reasons.includes('child_safety')) || b.open_reports - a.open_reports); },
    async storyAction(id, a) { const x = S.stories.find((y) => y.id === id); x.open_reports = 0; x.reasons = ''; x.status = a === 'keep' ? 'live' : 'removed'; if (a === 'remove_and_ban') x.user_status = 'banned'; log('story_' + a, id); },
    async reports() { return S.reports.filter((r) => r.status === 'open').sort((a, b) => (a.reason === 'child_safety' ? -1 : b.reason === 'child_safety' ? 1 : a.created_at - b.created_at)); },
    async reportAction(id, action) { const r = S.reports.find((x) => x.id === id); r.status = 'closed'; r.action = action; log('report_' + action, r.reel_id); },
    async grievances() { return S.grievances.map((g) => ({ ...g, due_at: due(g), overdue: !['resolved', 'rejected'].includes(g.status) && due(g) < Date.now() })); },
    async grievanceAction(id, status, resolution) { const g = S.grievances.find((x) => x.id === id); g.status = status; g.resolution = resolution; g.acked_at ||= Date.now(); log('grievance_' + status, g.ticket); },
    async creators(q) { return S.creators.filter((c) => !q || c.handle.includes(q) || c.city.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.likes - a.likes); },
    async creatorAction(id, a) { const c = S.creators.find((x) => x.id === id); if (a === 'verify') c.verified = 1; if (a === 'unverify') c.verified = 0; if (a === 'ban') c.status = 'banned'; if (a === 'unban') c.status = 'active'; log('creator_' + a, id); },
    async languages() { return S.langs; },
    async setLanguage(code, v) { Object.assign(S.langs.find((l) => l.code === code), v); log('language_update', code); },
    async revenue() {
      const ads = 412000 / 1000 * S.settings.admob_ecpm_inr, sponsored = S.campaigns.reduce((a, c) => a + c.impressions / 1000 * c.cpm_inr, 0);
      const sources = [
        { id: 'subscriptions', label: 'Jhalak Pro subscriptions', inr: 742 * 0.62 * 99 + 742 * 0.38 * 699 / 12, note: 'Paid to you by Google Play / Apple monthly, after their 15% fee' },
        { id: 'ads', label: 'AdMob ads (estimate)', inr: ads, note: `412,000 ads shown at ₹${S.settings.admob_ecpm_inr} eCPM. AdMob pays monthly.` },
        { id: 'sponsored', label: 'Sponsored posts (direct brands)', inr: sponsored, note: 'Delivered value at each campaign CPM. You invoice the brands.' },
        { id: 'boosts', label: 'Creator boosts', inr: 612 * 49 + 141 * 249, note: 'In-app purchases via the stores' },
        { id: 'deals', label: 'Brand deals: your commission', inr: 71500 * 0.1, note: '10% on top of creator fees you bill the businesses' },
        { id: 'tips', label: 'Tips: your share', inr: 48210 * (1 - S.settings.creator_tip_share), note: `₹48,210 tipped; creators get ${Math.round(S.settings.creator_tip_share * 100)}%` },
      ].map((x) => ({ ...x, inr: Math.round(x.inr) }));
      let seed = 5; const rr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const total = sources.reduce((a, b) => a + b.inr, 0);
      return { total_inr: total, sources, daily: Array.from({ length: 14 }, (_, i) => ({ d: new Date(t - (13 - i) * D).toISOString().slice(0, 10), n: Math.round(total / 30 * (0.7 + i * 0.03 + rr() * 0.25)) })) };
    },
    async campaigns() { return S.campaigns.map((c) => ({ ...c, ctr: c.impressions ? +(c.clicks / c.impressions * 100).toFixed(2) : 0, spent_inr: Math.round(c.impressions / 1000 * c.cpm_inr) })); },
    async saveCampaign(id, v) { if (id) Object.assign(S.campaigns.find((c) => c.id === id), v); else S.campaigns.unshift({ id: Date.now(), impressions: 0, clicks: 0, status: 'active', surface: 'both', langs: [], cities: [], cta: 'Learn more', body: '', ...v }); log(id ? 'campaign_update' : 'campaign_create', id || 'new'); },
    async comments() { return S.comments.filter((c) => c.open_reports); },
    async attention() {
      let sd = 9; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const daily = Array.from({ length: 14 }, (_, i) => ({ d: new Date(t - (13 - i) * D).toISOString().slice(0, 10), completes: Math.round(4200 + i * 140 + rr() * 500), clicks: Math.round(700 + i * 38 + rr() * 120) }));
      const paid = S.apps.filter((a) => a.status === 'paid').reduce((x, a) => x + a.fee_inr, 0), due = S.apps.filter((a) => a.status === 'approved').reduce((x, a) => x + a.fee_inr, 0);
      return { completed_views: 151200, reel_completes: 141900, vlog_completes: 9300, saves: 18640, reel_saves: 12410, story_saves: 6230, clicks_reel_to_vlog: 17950, clicks_reel_to_story: 9870, total_reel_views: 612000,
        reel_to_vlog_pct: 2.93, reel_to_story_pct: 1.61, connected_reels: 214, vlogs_live: 96, payouts_paid_inr: 48500 + paid, payouts_due_inr: due, deals_in_progress_inr: 23000, creators_paid: 19, daily };
    },
    async deals() { return S.deals.map((d) => ({ ...d, applicants: S.apps.filter((a) => a.deal_id === d.id).length, to_review: S.apps.filter((a) => a.deal_id === d.id && ['applied', 'submitted'].includes(a.status)).length, slots_left: d.slots - S.apps.filter((a) => a.deal_id === d.id && ['accepted', 'submitted', 'approved', 'paid'].includes(a.status)).length })); },
    async saveDeal(id, v) { if (id) Object.assign(S.deals.find((d) => d.id === id), v); else S.deals.unshift({ id: Date.now(), status: 'open', slots: 1, langs: [], city: '', brief: '', ...v }); log(id ? 'deal_update' : 'deal_create', id || 'new'); },
    async applications(dealId) { return S.apps.filter((a) => a.deal_id === dealId); },
    async applicationAction(id, action, extra = {}) {
      const a = S.apps.find((x) => x.id === id), flow = { accept: ['applied'], reject: ['applied', 'submitted'], approve: ['submitted'], paid: ['approved'] };
      if (!flow[action].includes(a.status)) throw new Error(`Can't ${action} an application that is ${a.status}`);
      if (action === 'paid' && !(extra.payout_ref || '').trim()) throw new Error('Enter the bank or UPI payout reference');
      Object.assign(a, { status: { accept: 'accepted', reject: 'rejected', approve: 'approved', paid: 'paid' }[action] }, action === 'accept' ? { fee_inr: +extra.fee_inr || a.fee_inr } : {}, action === 'paid' ? { payout_ref: extra.payout_ref } : {});
      log('application_' + action, id);
    },
    async commentAction(id, a) { const c = S.comments.find((x) => x.id === id); c.open_reports = 0; if (a !== 'keep') c.status = 'removed'; log('comment_' + a, id); },
    async settings() { return { ...S.settings }; },
    async saveSettings(v) { Object.assign(S.settings, v); log('settings_update', Object.keys(v).join(',')); return { ...S.settings }; },
    async audit() { return S.audit; },
  };
}

function liveStore(url, token) {
  const req = async (path, opt = {}) => {
    const r = await fetch(url.replace(/\/$/, '') + '/admin' + path, { ...opt, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' } });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(b.error || 'Request failed (' + r.status + ')');
    return b;
  };
  const post = (p, body, method = 'POST') => req(p, { method, body: JSON.stringify(body) });
  return {
    attention: () => req('/attention'), deals: () => req('/deals'), saveDeal: (id, v) => (id ? post(`/deals/${id}`, v, 'PUT') : post('/deals', v)),
    applications: (id) => req(`/deals/${id}/applications`), applicationAction: (id, action, extra = {}) => post(`/applications/${id}`, { action, ...extra }),
    revenue: () => req('/revenue'), campaigns: () => req('/campaigns'), saveCampaign: (id, v) => (id ? post(`/campaigns/${id}`, v, 'PUT') : post('/campaigns', v)),
    comments: () => req('/comments'), commentAction: (id, action) => post(`/comments/${id}`, { action }),
    stats: () => req('/stats'), reports: () => req('/reports'), stories: (all) => req('/stories' + (all ? '?filter=all' : '')), storyAction: (id, action) => post(`/stories/${id}`, { action }), reportAction: (id, action) => post(`/reports/${id}`, { action }),
    grievances: () => req('/grievances'), grievanceAction: (id, status, resolution) => post(`/grievances/${id}`, { status, resolution }),
    creators: (q) => req('/creators?q=' + encodeURIComponent(q || '')), creatorAction: (id, action) => post(`/creators/${id}`, { action }),
    languages: () => req('/languages'), setLanguage: (code, v) => post(`/languages/${code}`, v, 'PUT'),
    settings: () => req('/settings'), saveSettings: (v) => post('/settings', v, 'PUT'), audit: () => req('/audit'),
  };
}
let store = conn ? liveStore(conn.url, conn.token) : sampleStore();
const paintConn = () => { const el = $('connLabel'); el.textContent = conn ? 'Live: ' + new URL(conn.url).host : 'Sample data'; el.classList.toggle('live', !!conn); $('connBtn').textContent = conn ? 'Disconnect' : 'Connect server'; };

$('connBtn').onclick = () => {
  if (conn) { conn = null; try { sessionStorage.removeItem('jhalak-console'); } catch {} store = sampleStore(); paintConn(); show(page); return; }
  $('cErr').hidden = true; $('connDlg').showModal();
};
$('connForm').addEventListener('submit', async (e) => {
  const v = e.submitter?.value;
  if (v === 'cancel') return;
  if (v === 'sample') { conn = null; store = sampleStore(); paintConn(); show(page); return; }
  e.preventDefault();
  const url = $('cUrl').value.trim(), token = $('cTok').value;
  try {
    const s = liveStore(url, token); await s.stats();
    conn = { url, token }; store = s; try { sessionStorage.setItem('jhalak-console', JSON.stringify(conn)); } catch {}
    $('connDlg').close(); paintConn(); show(page); toast('Connected');
  } catch (err) { $('cErr').textContent = 'Could not connect: ' + err.message + '. Check the address, the token, and CORS_ORIGINS on the server.'; $('cErr').hidden = false; }
});

/* ---------- pages ---------- */
let page = 'overview';
$('nav').onclick = (e) => { const b = e.target.closest('button'); if (b) show(b.dataset.p); };
async function show(p) {
  page = p; document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.p === p));
  try { await PAGES[p](); } catch (err) { $('main').innerHTML = `<div class="empty">Could not load: ${esc(err.message)}</div>`; }
  refreshCounts();
}
async function refreshCounts() {
  try { const s = await store.stats(); $('cntRep').textContent = s.open_reports || ''; try { const dl = await store.deals(); $('cntDeal').textContent = dl.reduce((x, d) => x + d.to_review, 0) || ''; } catch {} $('cntStory').textContent = (s.open_story_reports || 0) + (s.open_comment_reports || 0) || ''; $('cntGrv').textContent = s.overdue_grievances ? s.overdue_grievances + ' late' : s.open_grievances || ''; } catch {}
}
const ro = new ResizeObserver(() => drawDaily()); let dailyData = [];

function drawDaily() {
  const fig = $('daily'); if (!fig) return;
  const W = fig.clientWidth, Hh = fig.clientHeight, m = { l: 36, r: 8, t: 16, b: 24 }, max = Math.max(...dailyData.map((d) => d.n), 1);
  const mag = 10 ** Math.floor(Math.log10(max)), top = Math.max(4, Math.ceil(max / mag) * mag), bw = (W - m.l - m.r) / dailyData.length;
  const y = (v) => m.t + (Hh - m.t - m.b) * (1 - v / top);
  let s = '';
  for (let v = 0; v <= top; v += top / 4) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--edge)"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(1)}</text>`;
  dailyData.forEach((d, i) => {
    const x = m.l + i * bw, last = i === dailyData.length - 1;
    s += `<rect x="${x + bw * 0.15}" y="${y(d.n)}" width="${bw * 0.7}" height="${y(0) - y(d.n)}" rx="3" fill="${last ? 'var(--rani)' : 'var(--mari)'}"/>`;
    if (i % (W < 520 ? 3 : 2) === 0 || last) s += `<text x="${x + bw / 2}" y="${Hh - 6}" text-anchor="middle">${d.d.slice(5)}</text>`;
  });
  const l = dailyData.at(-1); if (l) s += `<text x="${m.l + (dailyData.length - 0.5) * bw}" y="${y(l.n) - 6}" text-anchor="end" style="fill:var(--ink);font-weight:700">${l.n} today</text>`;
  fig.querySelector('svg').innerHTML = s;
}

const PAGES = {
  async overview() {
    const s = await store.stats(); dailyData = s.reels_daily || [];
    const max = Math.max(...s.reels_by_lang.map((x) => x.n), 1), langCount = s.reels_by_lang.length;
    const need = s.open_reports + (s.open_story_reports || 0) + s.overdue_grievances;
    $('main').innerHTML = `
      <div><h1>${need ? `${s.open_reports + (s.open_story_reports || 0)} report${s.open_reports + (s.open_story_reports || 0) === 1 ? '' : 's'} and ${s.overdue_grievances} late grievance${s.overdue_grievances === 1 ? '' : 's'} need you` : 'Nothing waiting on you'}</h1>
      <p class="muted">${conn ? 'Live data.' : 'Sample data. Connect your server to see real numbers.'} Reels are being posted in ${langCount} languages.</p></div>
      <div class="kpis">
        <div class="kpi"><small>Users</small><strong>${s.users.toLocaleString('en-IN')}</strong><small>+${s.new_users_24h.toLocaleString('en-IN')} today</small></div>
        <div class="kpi"><small>Reels live</small><strong>${s.reels_live.toLocaleString('en-IN')}</strong><small>+${s.reels_24h} today</small></div>
        <div class="kpi"><small>Stories live</small><strong>${(s.stories_live || 0).toLocaleString('en-IN')}</strong><small>+${s.stories_24h || 0} today</small></div>
        <div class="kpi"><small>Pro subscribers</small><strong>${s.pro_active.toLocaleString('en-IN')}</strong></div>
        <div class="kpi"><small>Subscription revenue, 30 days</small><strong>${inr(s.revenue_30d_inr)}</strong><small>before store fees</small></div>
        <div class="kpi"><small>Tips, 30 days</small><strong>${inr(s.tips_30d_inr)}</strong></div>
        <div class="kpi ${s.overdue_grievances ? 'warn' : ''}"><small>Grievances open</small><strong>${s.open_grievances}</strong><small>${s.overdue_grievances} past legal deadline</small></div>
      </div>
      <div class="grid2">
        <div class="panel"><h3>Reels posted per day, last 14 days</h3><div class="fig" id="daily"><svg></svg></div></div>
        <div class="panel"><h3>Live reels by language</h3><div class="hbars">${s.reels_by_lang.slice(0, 12).map((x) => `<div class="hbar"><span>${esc(byCode(x.lang)?.name || x.lang)}</span><div class="track"><div style="width:${(x.n / max) * 100}%"></div></div><b>${x.n.toLocaleString('en-IN')}</b></div>`).join('')}</div></div>
      </div>`;
    ro.disconnect(); ro.observe($('daily')); drawDaily();
  },
  async attention() {
    const a = await store.attention();
    $('main').innerHTML = `<div><h1>${a.completed_views.toLocaleString('en-IN')} completed views and ${inr(a.payouts_paid_inr)} paid to creators</h1>
      <p class="muted">${conn ? 'Live, last 30 days.' : 'Sample data.'} Is Jhalak holding attention, moving people from a reel to the full vlog or guide, and turning that into creator income?</p></div>
      <div class="kpis">
        <div class="kpi"><small>Completed views</small><strong>${a.completed_views.toLocaleString('en-IN')}</strong><small>${a.reel_completes.toLocaleString('en-IN')} reels · ${a.vlog_completes.toLocaleString('en-IN')} vlogs</small></div>
        <div class="kpi"><small>Saves</small><strong>${a.saves.toLocaleString('en-IN')}</strong><small>${a.reel_saves.toLocaleString('en-IN')} reels · ${a.story_saves.toLocaleString('en-IN')} guides</small></div>
        <div class="kpi"><small>Reel → full vlog</small><strong>${a.reel_to_vlog_pct}%</strong><small>${a.clicks_reel_to_vlog.toLocaleString('en-IN')} clicks</small></div>
        <div class="kpi"><small>Reel → guide</small><strong>${a.reel_to_story_pct}%</strong><small>${a.clicks_reel_to_story.toLocaleString('en-IN')} clicks</small></div>
        <div class="kpi"><small>Creator payouts</small><strong>${inr(a.payouts_paid_inr)}</strong><small>${a.creators_paid} creators paid · ${inr(a.payouts_due_inr)} due</small></div>
        <div class="kpi"><small>Connected stories</small><strong>${a.connected_reels}</strong><small>reels linked to a vlog or guide · ${a.vlogs_live} vlogs</small></div>
      </div>
      <div class="grid2">
        <div class="panel"><h3>Completed views per day</h3><div class="fig" id="daily"><svg></svg></div></div>
        <div class="panel"><h3>What these numbers mean</h3><ul class="note" style="padding-left:18px;margin:0;display:grid;gap:8px;font-size:14px">
          <li><b>Completed view:</b> a reel watched to 90%, or about 12 seconds for drawn scenes, or a vlog watched to 90%.</li>
          <li><b>Reel → vlog / guide:</b> taps on "Watch the full vlog" and "Read the guide" as a share of reel views. Above 2% means the connected-story format is working.</li>
          <li><b>Payouts:</b> brand-deal fees marked paid in <b>Brand deals</b>. "Due" is approved work not yet paid. Pay within 7 days.</li>
          <li>Money in progress (accepted or submitted deals): <b>${inr(a.deals_in_progress_inr)}</b>.</li></ul></div>
      </div>`;
    dailyData = a.daily.map((x) => ({ d: x.d, n: x.completes }));
    ro.disconnect(); ro.observe($('daily')); drawDaily();
  },
  async deals(openId = null, editId = null) {
    const list = await store.deals(), ed = list.find((d) => d.id === editId) || null, sel = list.find((d) => d.id === openId) || null;
    const apps = sel ? await store.applications(sel.id) : [];
    const review = list.reduce((x, d) => x + d.to_review, 0);
    $('main').innerHTML = `<div><h1>${review ? `${review} creator${review === 1 ? '' : 's'} waiting for a decision` : 'Brand deals'}</h1><p class="muted">Local businesses pay creators for reels, guides and vlogs. You collect the fee plus your ${'commission'} from the business, then pay the creator once the business approves the post.</p></div>
      <div class="scroll"><table class="stack"><thead><tr><th>Business</th><th>Deliverables</th><th class="num">Fee</th><th>Who</th><th class="num">Slots left</th><th class="num">Applicants</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map((d) => `<tr${sel?.id === d.id ? ' style="background:var(--soft)"' : ''}><td data-l="Business"><b>${esc(d.business)}</b><br><span class="muted">${esc(d.title)}</span></td><td data-l="Deliverables">${esc(d.deliverables)}</td><td data-l="Fee" class="num">${inr(d.fee_inr)}</td>
        <td data-l="Who">${esc((d.langs || []).map((l) => byCode(l)?.name || l).join(', ') || 'Any language')}${d.city ? ' · ' + esc(d.city) : ''}</td><td data-l="Slots left" class="num">${d.slots_left} / ${d.slots}</td><td data-l="Applicants" class="num">${d.applicants}${d.to_review ? ` <span class="count">${d.to_review}</span>` : ''}</td>
        <td data-l="Status"><span class="tag ${d.status === 'open' ? 'green' : ''}">${esc(d.status)}</span></td>
        <td><div class="actions"><button class="btn" data-open="${d.id}">Applicants</button><button class="btn ghost" data-edit="${d.id}">Edit</button><button class="btn ghost" data-dst="${d.status === 'open' ? 'closed' : 'open'}" data-id="${d.id}">${d.status === 'open' ? 'Close' : 'Reopen'}</button></div></td></tr>`).join('')}
      </tbody></table></div>
      ${sel ? `<div><h2>Applicants for ${esc(sel.business)}</h2></div>${apps.length ? `<div class="items">${apps.map((a) => `<div class="item"><div><span class="tag ${a.status === 'paid' ? 'green' : a.status === 'rejected' ? 'red' : ''}">${esc(a.status)}</span> <b>@${esc(a.handle)}</b>${a.verified ? ' ✓' : ''} <span class="muted">· ${esc(a.city || '')} · ${esc(byCode(a.lang)?.name || a.lang || '')} · ${a.reels} reels · ${(+a.likes).toLocaleString('en-IN')} likes · ${(+a.followers || 0).toLocaleString('en-IN')} followers</span>
          <p>${esc(a.pitch)}</p>${a.fee_inr ? `<p class="muted">Agreed fee: <b>${inr(a.fee_inr)}</b>${a.payout_ref ? ' · paid, ref ' + esc(a.payout_ref) : ''}</p>` : ''}
          ${a.content_ref ? `<p class="muted">Submitted: ${esc(a.content_ref)}${a.metrics ? ' · ' + Object.entries(a.metrics).map(([k, v]) => `${(+v).toLocaleString('en-IN')} ${k}`).join(' · ') : ''}</p>` : ''}</div>
          <div class="actions">${a.status === 'applied' ? `<input type="number" min="100" value="${esc(sel.fee_inr)}" data-fee="${a.id}" style="width:7em" aria-label="Agreed fee"><button class="btn ok" data-aa="accept" data-id="${a.id}">Accept</button><button class="btn ghost" data-aa="reject" data-id="${a.id}">Reject</button>` : ''}
          ${a.status === 'submitted' ? `<button class="btn ok" data-aa="approve" data-id="${a.id}">Approve post</button><button class="btn ghost" data-aa="reject" data-id="${a.id}">Reject</button>` : ''}
          ${a.status === 'approved' ? `<input data-ref="${a.id}" placeholder="UPI / bank ref" style="width:10em" aria-label="Payout reference"><button class="btn" data-aa="paid" data-id="${a.id}">Mark paid</button>` : ''}</div></div>`).join('')}</div>` : '<div class="empty">No applicants yet.</div>'}` : ''}
      <form class="panel form" id="dealForm"><h3 style="grid-column:1/-1">${ed ? 'Edit ' + esc(ed.business) : 'Post a new deal for a business'}</h3>
        <label><span>Business</span><input name="business" maxlength="80" required value="${esc(ed?.business || '')}" placeholder="Sea View Hotel, Puri"></label>
        <label><span>Title</span><input name="title" maxlength="100" required value="${esc(ed?.title || '')}" placeholder="Weekend stay feature"></label>
        <label><span>Deliverables</span><input name="deliverables" maxlength="200" required value="${esc(ed?.deliverables || '')}" placeholder="1 reel + 1 story"></label>
        <label><span>Fee per creator (₹)</span><input name="fee_inr" type="number" min="100" required value="${esc(ed?.fee_inr ?? 3000)}"></label>
        <label><span>Creator slots</span><input name="slots" type="number" min="1" max="100" value="${esc(ed?.slots ?? 1)}"></label>
        <label><span>Languages (codes, comma separated; empty = any)</span><input name="langs" value="${esc((ed?.langs || []).join(', '))}" placeholder="or, en"></label>
        <label><span>City (empty = anywhere)</span><input name="city" maxlength="60" value="${esc(ed?.city || '')}"></label>
        <label><span>Deadline</span><input name="deadline" type="date" value="${ed?.deadline ? new Date(ed.deadline).toISOString().slice(0, 10) : ''}"></label>
        <label style="grid-column:1/-1"><span>Brief for creators</span><input name="brief" maxlength="1500" value="${esc(ed?.brief || '')}"></label>
        <div style="grid-column:1/-1" class="actions"><button class="btn">${ed ? 'Save changes' : 'Post deal'}</button>${ed ? '<button class="btn ghost" type="button" id="dealCancel">Cancel</button>' : ''}</div></form>`;
    $('dealForm').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target.elements;
      const v = { business: f.business.value.trim(), title: f.title.value.trim(), deliverables: f.deliverables.value.trim(), fee_inr: +f.fee_inr.value, slots: +f.slots.value || 1,
        langs: f.langs.value.split(',').map((x) => x.trim()).filter(Boolean), city: f.city.value.trim(), brief: f.brief.value.trim(), deadline: f.deadline.value ? Date.parse(f.deadline.value + 'T23:59:00') : null };
      try { await store.saveDeal(ed?.id, v); toast(ed ? 'Saved' : 'Deal posted. Creators see it in the app now.'); PAGES.deals(sel?.id); } catch (err) { toast(err.message); }
    };
    if ($('dealCancel')) $('dealCancel').onclick = () => PAGES.deals(sel?.id);
    $('main').onclick = async (e) => {
      const o = e.target.closest('[data-open]'), ebtn = e.target.closest('[data-edit]'), st = e.target.closest('[data-dst]'), aa = e.target.closest('[data-aa]');
      try {
        if (o) return PAGES.deals(+o.dataset.open);
        if (ebtn) return PAGES.deals(sel?.id, +ebtn.dataset.edit);
        if (st) { await store.saveDeal(+st.dataset.id, { status: st.dataset.dst }); toast('Deal ' + st.dataset.dst); return PAGES.deals(sel?.id); }
        if (aa) {
          const id = +aa.dataset.id, extra = {};
          if (aa.dataset.aa === 'accept') extra.fee_inr = +($(`main`).querySelector(`[data-fee="${id}"]`)?.value || 0);
          if (aa.dataset.aa === 'paid') extra.payout_ref = $('main').querySelector(`[data-ref="${id}"]`)?.value || '';
          await store.applicationAction(id, aa.dataset.aa, extra); toast('Done: ' + aa.dataset.aa); PAGES.deals(sel?.id); refreshCounts();
        }
      } catch (err) { toast(err.message); }
    };
  },
  async revenue() {
    const r = await store.revenue(); dailyData = r.daily || [];
    const max = Math.max(...r.sources.map((x) => x.inr), 1);
    $('main').innerHTML = `<div><h1>${inr(r.total_inr)} earned in the last 30 days</h1><p class="muted">${conn ? 'Live data.' : 'Sample data.'} Subscriptions, boosts and tips are what customers paid, before store fees. Ads are an estimate; AdMob has the exact figure.</p></div>
      <div class="grid2">
        <div class="panel"><h3>Revenue per day, last 14 days (₹)</h3><div class="fig" id="daily"><svg></svg></div></div>
        <div class="panel"><h3>Where the money comes from</h3><div class="hbars">${r.sources.map((x) => `<div class="hbar"><span>${esc(x.label.replace(/ \(.*\)/, ''))}</span><div class="track"><div style="width:${(x.inr / max) * 100}%"></div></div><b>${inr(x.inr)}</b></div>`).join('')}</div></div>
      </div>
      <div class="scroll"><table class="stack"><thead><tr><th>Source</th><th class="num">30 days</th><th>How you get paid</th></tr></thead><tbody>
        ${r.sources.map((x) => `<tr><td data-l="Source"><b>${esc(x.label)}</b></td><td data-l="30 days" class="num">${inr(x.inr)}</td><td data-l="Paid">${esc(x.note)}</td></tr>`).join('')}
      </tbody></table></div>`;
    ro.disconnect(); ro.observe($('daily')); drawDaily();
  },
  async campaigns(editId = null) {
    const list = await store.campaigns(), ed = list.find((c) => c.id === editId) || null;
    const active = list.filter((c) => c.status === 'active');
    $('main').innerHTML = `<div><h1>${active.length} sponsored campaign${active.length === 1 ? '' : 's'} running</h1><p class="muted">Sell sponsored cards directly to brands. They appear in the reels and Stories feeds for free users, labelled "Sponsored". You invoice the brand for impressions × CPM; a campaign stops by itself when its budget is spent.</p></div>
      <div class="scroll"><table class="stack"><thead><tr><th>Brand</th><th>Where</th><th class="num">Impressions</th><th class="num">CTR</th><th class="num">Spent / budget</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map((c) => `<tr><td data-l="Brand"><b>${esc(c.brand)}</b><br><span class="muted">${esc(c.headline)}</span></td><td data-l="Where">${esc(c.surface)}${c.langs.length ? ' · ' + esc(c.langs.join(', ')) : ''}${c.cities.length ? ' · ' + esc(c.cities.join(', ')) : ''}</td>
        <td data-l="Impressions" class="num">${(+c.impressions).toLocaleString('en-IN')}</td><td data-l="CTR" class="num">${c.ctr}%</td><td data-l="Spent" class="num">${inr(c.spent_inr)} / ${inr(c.budget_inr)}</td>
        <td data-l="Status"><span class="tag ${c.status === 'active' ? 'green' : ''}">${esc(c.status)}</span></td>
        <td><div class="actions"><button class="btn ghost" data-edit="${c.id}">Edit</button><button class="btn ghost" data-st="${c.status === 'active' ? 'paused' : 'active'}" data-id="${c.id}">${c.status === 'active' ? 'Pause' : 'Resume'}</button></div></td></tr>`).join('')}
      </tbody></table></div>
      <form class="panel form" id="campForm"><h3 style="grid-column:1/-1">${ed ? 'Edit ' + esc(ed.brand) : 'New campaign'}</h3>
        <label><span>Brand</span><input name="brand" maxlength="60" required value="${esc(ed?.brand || '')}"></label>
        <label><span>Headline</span><input name="headline" maxlength="90" required value="${esc(ed?.headline || '')}"></label>
        <label><span>Short text</span><input name="body" maxlength="200" value="${esc(ed?.body || '')}"></label>
        <label><span>Button text</span><input name="cta" maxlength="24" value="${esc(ed?.cta || 'Learn more')}"></label>
        <label><span>Link (https://)</span><input name="url" type="url" required value="${esc(ed?.url || '')}"></label>
        <label><span>Show in</span><select name="surface">${['both', 'reels', 'stories'].map((x) => `<option ${ed?.surface === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label><span>Languages (codes, comma separated; empty = all)</span><input name="langs" value="${esc((ed?.langs || []).join(', '))}" placeholder="hi, mr, ta"></label>
        <label><span>Cities (comma separated; empty = all)</span><input name="cities" value="${esc((ed?.cities || []).join(', '))}" placeholder="Pune, Mumbai"></label>
        <label><span>CPM: ₹ per 1,000 views</span><input name="cpm_inr" type="number" min="1" step="any" required value="${esc(ed?.cpm_inr ?? 120)}"></label>
        <label><span>Budget (₹)</span><input name="budget_inr" type="number" min="1" step="any" required value="${esc(ed?.budget_inr ?? 25000)}"></label>
        <div style="grid-column:1/-1" class="actions"><button class="btn">${ed ? 'Save changes' : 'Create campaign'}</button>${ed ? '<button class="btn ghost" type="button" id="campCancel">Cancel</button>' : ''}</div></form>`;
    const split = (v) => v.split(',').map((x) => x.trim()).filter(Boolean);
    $('campForm').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target.elements;
      const v = { brand: f.brand.value.trim(), headline: f.headline.value.trim(), body: f.body.value.trim(), cta: f.cta.value.trim() || 'Learn more', url: f.url.value.trim(), surface: f.surface.value, langs: split(f.langs.value), cities: split(f.cities.value), cpm_inr: +f.cpm_inr.value, budget_inr: +f.budget_inr.value };
      try { await store.saveCampaign(ed?.id, v); toast(ed ? 'Saved' : 'Campaign created'); PAGES.campaigns(); } catch (err) { toast(err.message); }
    };
    if ($('campCancel')) $('campCancel').onclick = () => PAGES.campaigns();
    $('main').onclick = async (e) => {
      const ebtn = e.target.closest('[data-edit]'); if (ebtn) { PAGES.campaigns(+ebtn.dataset.edit); return; }
      const b = e.target.closest('[data-st]'); if (!b) return;
      try { await store.saveCampaign(+b.dataset.id, { status: b.dataset.st }); toast(b.dataset.st === 'active' ? 'Resumed' : 'Paused'); PAGES.campaigns(); } catch (err) { toast(err.message); }
    };
  },
  async moderation() {
    const list = await store.reports();
    $('main').innerHTML = `<div><h1>${list.length ? `${list.length} reports to review` : 'Moderation queue is clear'}</h1><p class="muted">Child safety first, then intimate imagery and impersonation (24-hour removal rule). Every action is logged.</p></div>
      ${list.length ? `<div class="items">${list.map((r) => `<div class="item"><div><span class="tag ${['child_safety', 'nudity_or_sexual', 'impersonation_or_morphed'].includes(r.reason) ? 'red' : ''}">${esc(REASON[r.reason] || r.reason)}</span> <b>Reel #${esc(r.reel_id)}</b> by @${esc(r.handle)} <span class="muted">· ${esc(byCode(r.lang)?.name || r.lang)} · ${ago(r.created_at)}</span><p>${esc(r.details || 'No details given')}</p></div>
        <div class="actions"><button class="btn ghost" data-a="keep" data-id="${r.id}">Keep</button><button class="btn" data-a="remove" data-id="${r.id}">Remove</button><button class="btn danger" data-a="remove_and_ban" data-id="${r.id}">Remove and ban</button></div></div>`).join('')}</div>` : '<div class="empty">No open reports.</div>'}`;
    $('main').onclick = async (e) => { const b = e.target.closest('[data-a]'); if (!b) return; await store.reportAction(+b.dataset.id, b.dataset.a); toast('Done: ' + b.dataset.a.replace(/_/g, ' ')); show('moderation'); };
  },
  async stories(all = false) {
    const list = await store.stories(all);
    $('main').innerHTML = `<div><h1>${all ? 'All recent stories' : list.length ? `${list.length} reported stor${list.length === 1 ? 'y' : 'ies'} to review` : 'No reported stories'}</h1>
      <p class="muted">Long-form Creator Stories. Same rules as reels: child safety first, and removal requests within the IT Rules deadlines. Removed stories are kept for 180 days for records.</p></div>
      <div class="toolbar"><button class="btn ghost" id="stToggle">${all ? 'Show reported only' : 'Show all recent stories'}</button></div>
      ${list.length ? `<div class="items">${list.map((x) => `<div class="item"><div>${x.open_reports ? `<span class="tag ${/child_safety|nudity|impersonation/.test(x.reasons) ? 'red' : ''}">${esc(String(x.reasons).split(',').map((r) => REASON[r] || r).join(', '))} · ${x.open_reports} report${x.open_reports === 1 ? '' : 's'}</span> ` : ''}${x.status !== 'live' ? `<span class="tag red">${esc(x.status)}</span> ` : ''}<b>${esc(x.title)}</b>
        <p class="muted">@${esc(x.handle)}${x.user_status === 'banned' ? ' (banned)' : ''} · ${esc(x.topic)} · ${ago(x.created_at)}</p><p>${esc(x.excerpt)}</p></div>
        <div class="actions">${x.status === 'live' && !x.open_reports ? `<button class="btn" data-sa="remove" data-id="${x.id}">Remove</button>` : `<button class="btn ghost" data-sa="keep" data-id="${x.id}">${x.status === 'live' ? 'Keep' : 'Restore'}</button><button class="btn" data-sa="remove" data-id="${x.id}">Remove</button><button class="btn danger" data-sa="remove_and_ban" data-id="${x.id}">Remove and ban</button>`}</div></div>`).join('')}</div>` : '<div class="empty">Nothing waiting. Reported stories appear here.</div>'}`;
    const cm = await store.comments();
    $('main').insertAdjacentHTML('beforeend', `<div style="margin-top:8px"><h2>${cm.length ? `${cm.length} reported comment${cm.length === 1 ? '' : 's'}` : 'No reported comments'}</h2></div>
      ${cm.length ? `<div class="items">${cm.map((c) => `<div class="item"><div><span class="tag">${esc(String(c.reasons).split(',').map((r) => REASON[r] || r).join(', '))} · ${c.open_reports} report${c.open_reports === 1 ? '' : 's'}</span> <b>@${esc(c.handle)}</b> <span class="muted">on “${esc(c.story_title)}” · ${ago(c.created_at)}</span><p>${esc(c.body)}</p></div>
        <div class="actions"><button class="btn ghost" data-ca="keep" data-id="${c.id}">Keep</button><button class="btn" data-ca="remove" data-id="${c.id}">Remove</button><button class="btn danger" data-ca="remove_and_ban" data-id="${c.id}">Remove and ban</button></div></div>`).join('')}</div>` : ''}`);
    $('stToggle').onclick = () => PAGES.stories(!all);
    $('main').onclick = async (e) => { const c = e.target.closest('[data-ca]'); if (c) { try { await store.commentAction(+c.dataset.id, c.dataset.ca); toast('Done'); PAGES.stories(all); refreshCounts(); } catch (err) { toast(err.message); } return; } const b = e.target.closest('[data-sa]'); if (!b) return; try { await store.storyAction(+b.dataset.id, b.dataset.sa); toast('Done: ' + b.dataset.sa.replace(/_/g, ' ')); PAGES.stories(all); refreshCounts(); } catch (err) { toast(err.message); } };
  },
  async grievances() {
    const list = await store.grievances(), open = list.filter((g) => !['resolved', 'rejected'].includes(g.status));
    $('main').innerHTML = `<div><h1>${open.length} open grievances${open.some((g) => g.overdue) ? `, ${open.filter((g) => g.overdue).length} past deadline` : ''}</h1><p class="muted">IT Rules: acknowledge within 24 hours, resolve within 15 days; removal requests 72 hours; intimate imagery and impersonation 24 hours.</p></div>
      ${list.length ? `<div class="items">${list.sort((a, b) => (b.overdue - a.overdue) || a.due_at - b.due_at).map((g) => `<div class="item"><div><span class="tag ${g.overdue ? 'red' : g.status === 'resolved' ? 'green' : ''}">${esc(g.status)}</span> <b>${esc(g.subject)}</b><p class="muted">${esc(g.ticket)} · ${esc(GCAT[g.category] || g.category)} · ${esc(g.email || 'signed-in user')} · received ${ago(g.created_at)}${['resolved', 'rejected'].includes(g.status) ? '' : ` · <b style="color:${g.overdue ? 'var(--rani)' : 'inherit'}">${until(g.due_at)}</b>`}</p>${g.body ? `<p>${esc(g.body)}</p>` : ''}${g.resolution ? `<p><b>Reply sent:</b> ${esc(g.resolution)}</p>` : ''}
        ${['resolved', 'rejected'].includes(g.status) ? '' : `<textarea rows="2" id="res${g.id}" placeholder="Resolution sent to the user"></textarea>`}</div>
        <div class="actions">${['resolved', 'rejected'].includes(g.status) ? '' : `${g.status === 'received' ? `<button class="btn ghost" data-s="acknowledged" data-id="${g.id}">Acknowledge</button>` : ''}<button class="btn ok" data-s="resolved" data-id="${g.id}">Resolve</button><button class="btn ghost" data-s="rejected" data-id="${g.id}">Reject</button>`}</div></div>`).join('')}</div>` : '<div class="empty">No grievances.</div>'}`;
    $('main').onclick = async (e) => {
      const b = e.target.closest('[data-s]'); if (!b) return; const res = $('res' + b.dataset.id)?.value.trim();
      if (b.dataset.s !== 'acknowledged' && !res) { toast('Write the resolution first'); $('res' + b.dataset.id).focus(); return; }
      try { await store.grievanceAction(+b.dataset.id, b.dataset.s, res); toast('Ticket ' + b.dataset.s); show('grievances'); } catch (err) { toast(err.message); }
    };
  },
  async creators(q = '') {
    const list = await store.creators(q);
    $('main').innerHTML = `<div><h1>Creators</h1><p class="muted">Top creators by likes. Verify real creators; banning hides all their reels.</p></div>
      <div class="toolbar"><input id="q" placeholder="Search handle or city" value="${esc(q)}" aria-label="Search creators"></div>
      <div class="scroll"><table class="stack"><thead><tr><th>Handle</th><th>City</th><th>Language</th><th class="num">Reels</th><th class="num">Likes</th><th>Plan</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map((c) => `<tr><td data-l="Handle">@${esc(c.handle || '(no handle)')} ${c.verified ? '<span class="tag green">verified</span>' : ''}</td><td data-l="City">${esc(c.city)}</td><td data-l="Language">${esc(byCode(c.lang)?.name || c.lang)}</td><td data-l="Reels" class="num">${c.reels}</td><td data-l="Likes" class="num">${(+c.likes).toLocaleString('en-IN')}</td><td data-l="Plan">${c.pro ? 'Pro' : 'Free'}</td><td data-l="Status">${c.status === 'banned' ? '<span class="tag red">banned</span>' : 'active'}</td>
      <td><div class="actions"><button class="btn ghost" data-a="${c.verified ? 'unverify' : 'verify'}" data-id="${c.id}">${c.verified ? 'Unverify' : 'Verify'}</button><button class="btn ${c.status === 'banned' ? 'ghost' : 'danger'}" data-a="${c.status === 'banned' ? 'unban' : 'ban'}" data-id="${c.id}">${c.status === 'banned' ? 'Unban' : 'Ban'}</button></div></td></tr>`).join('')}
      </tbody></table></div>`;
    $('q').oninput = (e) => { clearTimeout(PAGES.qt); PAGES.qt = setTimeout(() => PAGES.creators(e.target.value).then(() => { $('q').focus(); $('q').setSelectionRange(99, 99); }), 250); };
    $('main').onclick = async (e) => { const b = e.target.closest('[data-a]'); if (!b) return; await store.creatorAction(+b.dataset.id, b.dataset.a); toast('Done'); PAGES.creators($('q').value); };
  },
  async languages() {
    const list = await store.languages(), needReview = list.filter((l) => l.sample_needs_review && !l.reviewed).length;
    $('main').innerHTML = `<div><h1>${list.filter((l) => l.enabled).length} of ${list.length} languages live</h1><p class="muted">${needReview} languages still need a native speaker to check their sample captions. Switching a language off hides it in the app and stops caption jobs for it.</p></div>
      <div class="scroll"><table class="stack"><thead><tr><th>Language</th><th>Script</th><th class="num">Reels</th><th>Caption provider</th><th>Sample text</th><th>Live</th></tr></thead><tbody>
      ${list.map((l) => `<tr><td data-l="Language"><b>${esc(l.name)}</b> <span class="muted">${esc(l.native)}</span></td><td data-l="Script">${esc(l.script)}${l.rtl ? ' (RTL)' : ''}</td><td data-l="Reels" class="num">${l.reels}</td>
      <td data-l="Provider"><select data-code="${l.code}" data-f="provider" aria-label="Provider for ${esc(l.name)}">${['auto', 'sarvam', 'mock'].map((p) => `<option ${p === l.provider ? 'selected' : ''}>${p}</option>`).join('')}</select></td>
      <td data-l="Sample text">${l.sample_needs_review ? `<label><input type="checkbox" data-code="${l.code}" data-f="reviewed" ${l.reviewed ? 'checked' : ''}> ${l.reviewed ? 'Checked' : '<span class="tag red">needs check</span>'}</label>` : '<span class="tag green">ok</span>'}</td>
      <td data-l="Live"><label><input type="checkbox" data-code="${l.code}" data-f="enabled" ${l.enabled ? 'checked' : ''}> ${l.enabled ? 'On' : 'Off'}</label></td></tr>`).join('')}
      </tbody></table></div>`;
    $('main').onchange = async (e) => {
      const el = e.target; if (!el.dataset.code) return;
      const cur = list.find((l) => l.code === el.dataset.code), v = { enabled: cur.enabled, provider: cur.provider, reviewed: cur.reviewed };
      v[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
      try { await store.setLanguage(el.dataset.code, v); toast('Saved'); PAGES.languages(); } catch (err) { toast(err.message); }
    };
  },
  async settings() {
    const s = await store.settings();
    const F = [['price_monthly_inr', 'Pro monthly price (₹)', 'number'], ['price_yearly_inr', 'Pro yearly price (₹)', 'number'], ['trial_days', 'Free trial (days)', 'number'], ['free_extra_caption_tracks', 'Free extra caption languages', 'number'],
      ['max_reel_seconds', 'Maximum reel length (s)', 'number'], ['min_age', 'Minimum age', 'number'], ['feed_mix_local_pct', 'Nearby boost in feed (%)', 'number'], ['creator_tip_share', 'Creator share of tips (0–1)', 'number'],
      ['tips_enabled', 'Tips switched on', 'checkbox'], ['data_saver_default', 'Data saver on by default', 'checkbox'],
      ['ads_enabled', 'AdMob ads for free users', 'checkbox'], ['ad_every_n_reels', 'Full-screen ad after every N reels', 'number'], ['rewarded_export', 'Offer "watch an ad" for a watermark-free export', 'checkbox'],
      ['admob_ecpm_inr', 'AdMob eCPM for estimates (₹)', 'number'], ['sponsored_every_n', 'Sponsored card after every N posts (0 = off)', 'number'],
      ['boost_1d_inr', '1-day boost price shown (₹)', 'number'], ['boost_7d_inr', '7-day boost price shown (₹)', 'number'], ['premium_preview_pct', 'Pro-only stories: free preview (%)', 'number']];
    $('main').innerHTML = `<div><h1>Pricing, ads and rules</h1><p class="muted">Changes apply in the app on next launch. Store prices (Pro, boosts, tips) must also be set in Google Play Console and App Store Connect; the boost prices here are what the app displays.</p></div>
      <form class="panel form" id="setForm">${F.map(([k, l, t]) => `<label><span>${l}</span>${t === 'checkbox' ? `<input type="checkbox" name="${k}" ${s[k] ? 'checked' : ''}>` : `<input name="${k}" type="number" step="any" value="${esc(s[k])}">`}</label>`).join('')}
      <div style="grid-column:1/-1"><button class="btn">Save changes</button></div></form>`;
    $('setForm').onsubmit = async (e) => {
      e.preventDefault(); const v = {};
      for (const [k, , t] of F) { const el = e.target.elements[k]; v[k] = t === 'checkbox' ? el.checked : +el.value; }
      try { await store.saveSettings(v); toast('Saved'); } catch (err) { toast(err.message); }
    };
  },
  async audit() {
    const list = await store.audit();
    $('main').innerHTML = `<div><h1>Audit log</h1><p class="muted">Every owner action, newest first. Keep for at least 180 days (IT Rules record-keeping).</p></div>
      ${list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th></tr></thead><tbody>${list.map((a) => `<tr><td data-l="When">${new Date(a.at).toLocaleString('en-IN')}</td><td data-l="Who">${esc(a.actor)}</td><td data-l="Action">${esc(a.action.replace(/_/g, ' '))}</td><td data-l="Target">${esc(a.target)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No actions yet.</div>'}`;
  },
};
paintConn(); show('overview');
