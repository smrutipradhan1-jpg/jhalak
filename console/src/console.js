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
    settings: { price_monthly_inr: 99, price_yearly_inr: 699, trial_days: 7, free_extra_caption_tracks: 2, max_reel_seconds: 90, data_saver_default: true, tips_enabled: true, creator_tip_share: 0.9, min_age: 13, feed_mix_local_pct: 60 },
    audit: [{ id: 1, actor: 'owner', action: 'settings_update', target: 'price_monthly_inr', at: t - 50 * H }],
  };
  const due = (g) => !g.acked_at ? g.created_at + 24 * H : g.created_at + (['intimate_imagery', 'impersonation'].includes(g.category) ? 24 * H : g.category === 'content_removal' ? 72 * H : 15 * D);
  const log = (action, target) => S.audit.unshift({ id: S.audit.length + 1, actor: 'owner', action, target: String(target), at: Date.now() });
  const daily = Array.from({ length: 14 }, (_, i) => ({ d: new Date(t - (13 - i) * D).toISOString().slice(0, 10), n: Math.round(180 + i * 22 + rnd() * 90) }));
  return {
    async stats() {
      return { users: 18420, new_users_24h: 612, reels_live: daily.reduce((a, x) => a + x.n, 0) + 6100, reels_24h: daily.at(-1).n, pro_active: 742,
        open_reports: S.reports.filter((r) => r.status === 'open').length,
        stories_live: 1840 + S.stories.filter((x) => x.status === 'live').length, stories_24h: 64, open_story_reports: S.stories.filter((x) => x.open_reports).length, open_grievances: S.grievances.filter((g) => !['resolved', 'rejected'].includes(g.status)).length,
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
  try { const s = await store.stats(); $('cntRep').textContent = s.open_reports || ''; $('cntStory').textContent = s.open_story_reports || ''; $('cntGrv').textContent = s.overdue_grievances ? s.overdue_grievances + ' late' : s.open_grievances || ''; } catch {}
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
    $('stToggle').onclick = () => PAGES.stories(!all);
    $('main').onclick = async (e) => { const b = e.target.closest('[data-sa]'); if (!b) return; try { await store.storyAction(+b.dataset.id, b.dataset.sa); toast('Done: ' + b.dataset.sa.replace(/_/g, ' ')); PAGES.stories(all); refreshCounts(); } catch (err) { toast(err.message); } };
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
      ['tips_enabled', 'Tips switched on', 'checkbox'], ['data_saver_default', 'Data saver on by default', 'checkbox']];
    $('main').innerHTML = `<div><h1>Pricing and rules</h1><p class="muted">Changes apply in the app on next launch. Store prices must also be changed in Google Play Console and App Store Connect.</p></div>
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
