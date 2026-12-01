import './styles.css';
import { SCENES } from './scenes.js';
import { api, demo, apiBase } from './api.js';
import { billing } from './billing.js';
import { ads } from './ads.js';
import { canExport, renderReel, saveAndShare, captionAt } from './exporter.js';
import { LANGUAGES, byCode, fontFor } from '../../shared/languages.js';
import { initNetwork, onNetworkChange, resolveTier, pickVideo, networkState, TIERS } from './network.js';
import { sampleTranscript, smartCuts, cutLength, toSource, hookCheck, PEAK_HOURS } from '../../shared/smart.js';

if (import.meta.env.MODE !== 'artifact') import('./fonts.js');

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const fmt = (n) => (n >= 1e5 ? (n / 1e5).toFixed(1).replace('.0', '') + 'L' : n >= 1e3 ? (n / 1e3).toFixed(1).replace('.0', '') + 'K' : String(n));
const LINKS = { terms: import.meta.env.VITE_TERMS_URL || 'https://example.com/terms', privacy: import.meta.env.VITE_PRIVACY_URL || 'https://example.com/privacy' };
document.querySelectorAll('.lnk').forEach((a) => (a.href = LINKS[a.dataset.href]));

/* ---------------- state ---------------- */
const S = { lang: 'hi', also: ['en'], city: 'Pune', quality: 'auto', bridge: true, filter: 'mine', tab: 'foryou', user: null, prices: { m: 99, y: 699, trial: 7 }, freeExtra: 2 };
try { Object.assign(S, JSON.parse(localStorage.getItem('jhalak-prefs')) || {}); } catch {}
const savePrefs = () => { try { localStorage.setItem('jhalak-prefs', JSON.stringify({ lang: S.lang, also: S.also, city: S.city, quality: S.quality, bridge: S.bridge })); } catch {} };
const mine = () => [S.lang, ...S.also];
const isPro = () => billing.isPro();
const native = (code) => byCode(code)?.native || code;

function toast(msg) { const el = $('toast'); el.textContent = msg; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2600); }
function open(id) { $(id).hidden = false; }
function close(id) { $(id).hidden = true; }
document.querySelectorAll('.sheet').forEach((s) => s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-close]')) s.hidden = true; }));
const showErr = (id, e) => { const el = $(id); el.textContent = e ? e.message || String(e) : ''; el.hidden = !e; };

/* ---------------- demo content ---------------- */
const DEMO = [
  ['rangoli', 'meera.draws', 'Pune', 'mr', 'Naya ghar, pehli rangoli. Colours took 3 hours.', 'Dhol tasha loop', 48200],
  ['cricket', 'gully.legends', 'Chennai', 'ta', 'Last ball, 6 needed. Building wall is the boundary.', 'Commentary remix', 126000],
  ['chai', 'baarish.wali.chai', 'Kolkata', 'bn', 'Monsoon evenings on the balcony.', 'Rain lo-fi', 22900],
  ['shaadi', 'shaadi.diaries.hyd', 'Hyderabad', 'te', 'Akka ki haldi. Marigold everywhere.', 'Nadaswaram wedding cut', 87400],
  ['chai', 'dilli.ki.didi', 'Delhi', 'hi', 'Office se ghar, seedha chai.', 'Chai pe charcha beat', 61300],
  ['rangoli', 'amdavadi.colours', 'Ahmedabad', 'gu', 'Navratri rangoli, 2 hours flat.', 'Garba dhol', 33100],
  ['chai', 'kochi.kitchen', 'Kochi', 'ml', 'Sulaimani for the rainy evening.', 'Chenda melam', 41800],
  ['shaadi', 'lucknow.adab', 'Lucknow', 'ur', 'Nikah ki raat, qawwali ke saath.', 'Qawwali cut', 57200],
  ['cricket', 'amritsar.vibes', 'Amritsar', 'pa', 'Pind da match, final over.', 'Dhol bhangra', 74600],
  ['chai', 'guwahati.tea', 'Guwahati', 'as', 'Straight from the garden.', 'Bihu beat', 19800],
  ['cricket', 'bengaluru.box', 'Bengaluru', 'kn', 'Box cricket after office.', 'Commentary remix', 28700],
  ['rangoli', 'puri.patta', 'Bhubaneswar', 'or', 'Jhoti chita before the puja.', 'Odissi mardala', 15400],
].map(([scene, handle, city, lang, description, audio, likes], i) => ({ id: 'd' + i, scene, handle, city, lang, description, audio, likes, liked: false, captions: { [lang]: byCode(lang).sample } }));

/* Long-form reading complements the short-video feed. Stories created in this
   prototype stay on this device so they remain available in demo/testing mode. */
const SEED_STORIES = [
  { id: 's1', title: 'The quiet road to the first light', topic: 'Travel', author: 'meera.ontheroad', city: 'Pune', theme: 'sunrise', read: 4, likes: 1280, body: 'We left before the city woke.\n\nThe road climbed through cool fields and sleepy villages. Tea stalls opened one by one, and the sky slowly changed from indigo to peach.\n\nAt the top, there was no grand viewpoint—just a low stone wall, a few birds, and enough silence to hear the day begin.\n\nSometimes the best itinerary is simply to leave room for a small surprise.' },
  { id: 's2', title: 'A monsoon kitchen, three generations', topic: 'Food', author: 'baarish.wali.chai', city: 'Kolkata', theme: 'lagoon', read: 5, likes: 964, body: 'The rain arrived before lunch. Ma washed the rice while Dida toasted spices in the old iron pan. I was given the important job: keep the window open just enough for the smell to escape.\n\nBy the time khichuri was ready, the whole house had gathered around the kitchen. Nobody measured anything. Nobody needed to.\n\nI wrote down what I could, but the real recipe was the afternoon itself.' },
  { id: 's3', title: 'What my first crop taught me about patience', topic: 'Farming', author: 'soil.and.sun', city: 'Dhenkanal', theme: 'paper', read: 6, likes: 2130, body: 'I thought a good plan would make the field predictable. The first season taught me otherwise.\n\nRain came late, one bed needed replanting, and the seedlings grew at their own pace. We started keeping simple notes: what we sowed, what the sky did, and what changed after each small decision.\n\nThe notes did not make the work effortless. They helped us make the next choice with more care.' },
  { id: 's4', title: 'Three crops on one acre: my full season plan', topic: 'Farming', author: 'soil.and.sun', city: 'Dhenkanal', theme: 'night', read: 9, likes: 3420, premium: true, body: 'Last year our one-acre plot fed the family and paid for the next season. This is the exact plan, month by month, with what worked and what did not.\n\nJune: we prepared raised beds and planted short-duration paddy on the low side where water collects. On the higher side went okra and cowpea, which tolerate drier soil.\n\nAugust: the cowpea fixed nitrogen while we harvested okra every three days. We kept a simple notebook of every rupee spent and every kilo sold at the weekly haat.\n\nOctober: after the paddy harvest we sowed mustard without tilling, using the leftover moisture. It saved two irrigation cycles.\n\nThe full costs, seed varieties, the market calendar and the three mistakes I will never repeat are below.' },
];
const DEMO_ADS = [
  { id: 'demo-ad-1', brand: 'Chai Point Co.', headline: 'Monsoon masala chai, delivered in 20 minutes', body: 'Fresh ginger, real spices. First order ₹49.', cta: 'Order now', url: 'https://example.com/chai' },
  { id: 'demo-ad-2', brand: 'Kisan Seeds', headline: 'Short-duration paddy for the coming season', body: 'Certified seed, delivered to your village.', cta: 'See varieties', url: 'https://example.com/seeds' },
];
const MON = { ads_enabled: true, ad_every_n_reels: 8, rewarded_export: true, sponsored_every_n: 6, boost_1d_inr: 49, boost_7d_inr: 249, premium_preview_pct: 30 };
let likedStories = new Set();
try { likedStories = new Set(JSON.parse(localStorage.getItem('jhalak-liked-stories') || '[]')); } catch {}
let demoComments = {};
try { demoComments = JSON.parse(localStorage.getItem('jhalak-story-comments') || 'null') || { s1: [{ id: 'c1', handle: 'ghumakkad.ravi', body: 'Which road was this? I want to try it next month.', created_at: Date.now() - 5 * 3600e3 }], s2: [{ id: 'c2', handle: 'didi.cooks', body: 'Khichuri on a rainy day is the best memory.', created_at: Date.now() - 26 * 3600e3 }] }; } catch {}
const saveDemoComments = () => { try { localStorage.setItem('jhalak-story-comments', JSON.stringify(demoComments)); localStorage.setItem('jhalak-liked-stories', JSON.stringify([...likedStories])); } catch {} };
// What a reader can see: Pro-only stories show a preview to free readers (the server enforces this in live mode).
function storyView(s) {
  if (!demo) return { locked: !!s.locked, body: s.body };
  const locked = !!s.premium && !isPro() && !isMine(s);
  if (!locked) return { locked, body: s.body };
  const cut = s.body.slice(0, Math.max(120, Math.floor(s.body.length * MON.premium_preview_pct / 100)));
  return { locked, body: cut.slice(0, cut.lastIndexOf(' ') > 80 ? cut.lastIndexOf(' ') : cut.length) + '…' };
}
const storyLiked = (s) => (demo ? likedStories.has(s.id) : !!s.liked);
const storyLikes = (s) => (s.likes || 0) + (demo && likedStories.has(s.id) ? 1 : 0);
const storyComments = (s) => (demo ? (demoComments[s.id] || []).length : s.comments || 0);
async function nextSponsored(surface) {
  if (demo) return DEMO_ADS[Math.floor(Math.random() * DEMO_ADS.length)];
  return api.sponsored({ surface, lang: S.lang, city: S.city });
}
let userStories = [];
let savedStories = new Set();
try { userStories = JSON.parse(localStorage.getItem('jhalak-stories') || '[]'); } catch {}
try { savedStories = new Set(JSON.parse(localStorage.getItem('jhalak-saved-stories') || '[]')); } catch {}
let serverStories = [];
let followedWriters = new Set();
try { followedWriters = new Set(JSON.parse(localStorage.getItem('jhalak-follows') || '[]')); } catch {}
const persistStoryState = () => { try { localStorage.setItem('jhalak-saved-stories', JSON.stringify([...savedStories])); localStorage.setItem('jhalak-follows', JSON.stringify([...followedWriters])); } catch {} };
const stories = () => (demo ? [...userStories, ...SEED_STORIES] : serverStories).filter((s) => !blocked.has(s.author));
async function loadStories() {
  if (demo) return;
  try {
    serverStories = (await api.stories({ limit: 30 })).items;
    for (const s of serverStories) { if (s.saved) savedStories.add(s.id); if (s.following) followedWriters.add(s.author); }
  } catch (e) { toast('Could not load stories: ' + e.message); }
}
const isMine = (s) => String(s.id).startsWith('local-') || (!!S.user?.handle && s.author === S.user.handle);
function toggleSave(s) {
  const on = !savedStories.has(s.id);
  on ? savedStories.add(s.id) : savedStories.delete(s.id); persistStoryState();
  if (!demo) { if (!api.signedIn()) { open('loginSheet'); return on; } api.saveStory(s.id, on).catch((e) => toast(e.message)); }
  return on;
}
function toggleFollow(handle) {
  const on = !followedWriters.has(handle);
  if (!demo && !api.signedIn()) { open('loginSheet'); return !on; }
  on ? followedWriters.add(handle) : followedWriters.delete(handle); persistStoryState();
  const s = stories().find((x) => x.author === handle);
  if (!demo && s?.author_id) api.follow(s.author_id, on).catch((e) => toast(e.message));
  toast(`${on ? 'Following' : 'Unfollowed'} @${handle}`);
  return on;
}
const storyMins = (text) => Math.max(1, Math.ceil(String(text || '').trim().split(/\s+/).filter(Boolean).length / 190));
const storyText = (text) => esc(text).replace(/\n/g, '<br>');
const storyGradients = { sunrise: 'theme-sunrise', lagoon: 'theme-lagoon', paper: 'theme-paper', orchid: 'theme-orchid', night: 'theme-night' };

/* ---------------- feed ---------------- */
let reels = [], cards = [];
const AV = ['#ff9f1c', '#e5197a', '#ffd23f', '#7ad6c0', '#ff7a59'];
function renderLangChips() {
  const opts = [{ id: 'mine', l: 'My languages' }, { id: 'all', l: 'All' }, ...LANGUAGES.filter((l) => l.code !== 'hinglish').map((l) => ({ id: l.code, l: l.native }))];
  $('langs').innerHTML = opts.map((o) => `<button class="chip${o.id === S.filter ? ' on' : ''}" data-l="${o.id}">${esc(o.l)}</button>`).join('');
}
$('langs').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; S.filter = b.dataset.l; renderLangChips(); loadFeed(); };
$('feedTabs').onclick = (e) => { const t = e.target.closest('[data-t]'); if (!t) return; S.tab = t.dataset.t; paintFeedTabs(); loadFeed(); };
function paintFeedTabs() {
  $('feedTabs').innerHTML = [['foryou', 'For you'], ['blogs', 'Stories'], ['nearby', 'Nearby']].map(([id, label]) => `<${S.tab === id ? 'b' : 'span'} data-t="${id}">${label}</${S.tab === id ? 'b' : 'span'}>`).join('');
  $('langs').hidden = S.tab === 'blogs';
  $('saverBtn').hidden = S.tab === 'blogs';
}
/* network-aware quality (5G / 4G / data saver) */
const tier = () => resolveTier(S.quality).tier;
$('saverBtn').onclick = () => openNet();
function paintSaver() {
  const { tier: t, why } = resolveTier(S.quality);
  $('saverBtn').textContent = t.badge; $('saverBtn').title = `${t.name} quality · ${why}`;
  $('saverBtn').classList.toggle('on', t.id === 'high');
  if (!$('netSheet').hidden) renderNet();
}
function renderNet() {
  const auto = resolveTier('auto'), n = networkState();
  $('netNow').textContent = `Auto would pick ${auto.tier.name} (${auto.tier.badge}): ${auto.why}.` + (n.type !== 'unknown' ? ` Connection: ${n.type}.` : '');
  $('netOpts').innerHTML = [['auto', 'Auto (recommended)', 'Measures your speed and switches between 5G, 4G and data saver'], ...Object.values(TIERS).reverse().map((t) => [t.id, `${t.name} · ${t.badge}`, t.note])]
    .map(([id, l, d]) => `<button class="opt${S.quality === id ? ' on' : ''}" data-q="${id}"><span>${esc(l)}<small>${esc(d)}</small></span></button>`).join('');
}
function openNet() { renderNet(); open('netSheet'); }
$('netOpts').onclick = (e) => { const b = e.target.closest('[data-q]'); if (!b) return; S.quality = b.dataset.q; savePrefs(); paintSaver(); renderNet(); renderFeed(); if (!$('vMe').hidden) renderMe(); toast(`Video quality: ${tier().name}`); };
$('netTest').onclick = async () => { $('netTest').disabled = true; $('netTest').textContent = 'Testing…'; const { measure } = await import('./network.js'); const m = await measure(apiBase); $('netTest').disabled = false; $('netTest').textContent = 'Test my speed'; toast(m == null ? (demo ? 'Speed test needs the server (demo mode)' : 'Speed test failed') : `${m} Mbps`); paintSaver(); };
onNetworkChange(() => { const before = $('saverBtn').textContent; paintSaver(); if ($('saverBtn').textContent !== before) loadAhead(); });

async function loadFeed() {
  if (S.tab === 'blogs') {
    cards = []; await loadStories();
    renderBlogs.ad = isPro() ? null : await nextSponsored('stories');
    if (renderBlogs.ad) api.sponsoredEvent(renderBlogs.ad.id, 'impression');
    renderBlogs(); return;
  }
  const langs = S.filter === 'mine' ? mine() : S.filter === 'all' ? [] : [S.filter];
  if (demo) {
    const speaks = (r) => (!langs.length || langs.includes(r.lang) ? 1 : 0.3);
    reels = DEMO.filter((r) => S.filter === 'mine' || S.filter === 'all' || r.lang === S.filter)
      .map((r) => ({ r, s: speaks(r) * (S.tab === 'nearby' && r.city === S.city ? 3 : 1) * Math.log(r.likes) }))
      .sort((a, b) => b.s - a.s).map((x) => x.r);
  } else {
    try { reels = (await api.feed({ langs: langs.join(','), city: S.tab === 'nearby' ? S.city : '', limit: 20 })).items; }
    catch (e) { reels = []; toast('Could not load the feed: ' + e.message); }
  }
  reels = reels.filter((r) => !blocked.has(r.handle));
  if (!isPro() && MON.sponsored_every_n > 0 && reels.length > MON.sponsored_every_n) {
    const ad = await nextSponsored('reels');
    if (ad) reels.splice(MON.sponsored_every_n, 0, { id: 'sp-' + ad.id, sponsored: ad, handle: ad.brand });
  }
  renderFeed();
}

function displayLang(r) {
  if (!S.bridge || r.showOrig) return r.lang;
  if (mine().includes(r.lang)) return r.lang;
  return r.captions?.[S.lang] || demo ? S.lang : r.lang;
}
function feedLines(r) {
  const l = displayLang(r);
  if (demo) { const s = byCode(l).sample; return [s[0], s[2]]; }
  return r.captions?.[l] || r.captions?.[r.lang] || [];
}

function renderFeed() {
  if (S.tab === 'blogs') return renderBlogs();
  if (!reels.length) { $('feed').innerHTML = `<section class="reel" style="display:grid;place-items:center;text-align:center;padding:24px"><div><p style="font-size:20px;font-weight:700">No reels here yet</p><p class="note">Try All languages, or be the first to post in this one.</p></div></section>`; cards = []; return; }
  $('feed').innerHTML = reels.map((r, i) => r.sponsored ? `<section class="reel spon" data-i="${i}"><div class="spon-in"><span class="promo-label">SPONSORED</span><span class="brand">${esc(r.sponsored.brand)}</span><h2>${esc(r.sponsored.headline)}</h2><p>${esc(r.sponsored.body || '')}</p><a class="spon-cta" data-spon="${esc(r.sponsored.id)}" href="${esc(r.sponsored.url)}" target="_blank" rel="noopener sponsored">${esc(r.sponsored.cta || 'Learn more')}</a><p class="note">Ads keep Jhalak free. Jhalak Pro removes them.</p></div></section>` : `<section class="reel" data-i="${i}">
    ${r.promoted ? '<div class="promoted">PROMOTED</div>' : ''}
    ${r.video_url || r.videos ? `<video playsinline muted loop preload="none"></video>` : '<canvas></canvas>'}
    <button class="tr" hidden></button>
    ${r.ai_dubbed ? '<div class="ai">AI-dubbed</div>' : ''}
    <div class="cap pop"></div>
    <div class="meta"><div class="u">@${esc(r.handle)}${r.verified ? ' ✓' : ''} <span>${esc(r.city)}</span></div><p>${esc(r.description)}</p><div class="au">♪ ${esc(r.audio)}</div></div>
    <div class="side">
      <div class="ava" style="background:${AV[i % AV.length]}">${esc((r.handle || '?')[0].toUpperCase())}</div>
      <button class="lk${r.liked ? ' liked' : ''}" aria-label="Like">${ICON.heart}<span>${fmt(r.likes)}</span></button>
      <button class="tip" aria-label="Tip">${ICON.tip}<span>Tip</span></button>
      <button class="sh" aria-label="Share">${ICON.share}<span>Share</span></button>
      <button class="more" aria-label="Report">${ICON.flag}<span>Report</span></button>
      <button class="remix">${ICON.remix}<span>Remix</span></button>
    </div></section>`).join('');
  $('feed').scrollTop = 0;
  cards = [...$('feed').querySelectorAll('.reel')].map((el) => ({ el, r: reels[+el.dataset.i], cv: el.querySelector('canvas'), vid: el.querySelector('video'), cap: el.querySelector('.cap'), tr: el.querySelector('.tr'), vis: false, seen: false }));
  cards.forEach((o) => { io.observe(o.el); if (!o.r.sponsored) paintTr(o); });
}
function renderBlogs() {
  cards = [];
  const list = stories();
  const spon = isPro() ? null : renderBlogs.ad, every = Math.min(Math.max(2, MON.sponsored_every_n - 2), list.length);
  const sponCard = (a) => `<article class="story-card sponsored"><div class="spon-body"><span class="promo-label">SPONSORED · ${esc(a.brand)}</span><strong>${esc(a.headline)}</strong><p>${esc(a.body || '')}</p><a class="spon-cta" data-spon="${esc(a.id)}" href="${esc(a.url)}" target="_blank" rel="noopener sponsored">${esc(a.cta || 'Learn more')}</a></div></article>`;
  $('feed').innerHTML = `<div class="stories-view">
    <div class="stories-intro"><div class="eyebrow">THE JHALAK JOURNAL</div><h1>Stories with a little more room.</h1><p>Travel notes, local food, ideas and everyday discoveries from creators across India.</p>
      <button class="write-story-button" id="feedWriteStory"><span>✎</span> Write your story <b>＋</b></button>
    </div>
    <div class="story-section-head"><span>Today’s reads</span><small>${list.length} stories · made for slow scrolling</small></div>
    <div class="story-grid">${list.map((s, i) => `${spon && i === every ? sponCard(spon) : ''}<article class="story-card" data-story="${esc(s.id)}">
      <button class="story-cover ${storyGradients[s.theme] || storyGradients.sunrise}" data-open-story="${esc(s.id)}">${s.premium ? '<span class="pro-badge">PRO</span>' : ''}${s.promoted ? '<span class="promo-label">PROMOTED</span>' : ''}<span class="cover-kicker">${esc(s.topic).toUpperCase()} · ${s.read || storyMins(s.body)} MIN READ</span><strong>${esc(s.title)}</strong><i>JHALAK JOURNAL</i></button>
      <div class="story-card-copy"><div class="story-byline"><span class="story-avatar">${esc((s.author || 'J')[0].toUpperCase())}</span><span><b>@${esc(s.author || 'creator')}</b><small>${esc(s.city || 'India')}</small></span>${isMine(s) ? '<span class="follow-pill following">You</span>' : `<button class="follow-pill${followedWriters.has(s.author) ? ' following' : ''}" data-follow="${esc(s.author || '')}">${followedWriters.has(s.author) ? 'Following' : 'Follow'}</button>`}</div>
        <p>${esc(storyView(s).body.slice(0, 128))}${s.body.length > 128 ? '…' : ''}</p><div class="story-card-actions"><button class="${storyLiked(s) ? 'liked' : ''}" data-like-story="${esc(s.id)}" aria-label="Like">${storyLiked(s) ? '♥' : '♡'} ${fmt(storyLikes(s))}</button><button data-open-story="${esc(s.id)}" aria-label="Comments">💬 ${fmt(storyComments(s))}</button><button data-save-story="${esc(s.id)}">${savedStories.has(s.id) ? '★ Saved' : '☆ Save'}</button><button data-open-story="${esc(s.id)}">Read story <b>↗</b></button></div></div>
    </article>`).join('')}${spon && every === list.length ? sponCard(spon) : ''}</div>
    <div class="journal-footer"><span>Made for all the things a 30-second reel can’t hold.</span><span>✦</span></div>
  </div>`;
  $('feed').scrollTop = 0;
}
function paintTr(o) {
  const dl = displayLang(o.r);
  o.tr.hidden = dl === o.r.lang && !o.r.showOrig;
  o.tr.textContent = o.r.showOrig ? `Show in ${native(S.lang)}` : `Translated from ${native(o.r.lang)} · see original`;
  const l = byCode(dl);
  o.cap.style.fontFamily = fontFor(dl); o.cap.dir = l?.rtl ? 'rtl' : 'ltr';
}
const io = new IntersectionObserver((es) => es.forEach((e) => {
  const o = cards.find((x) => x.el === e.target); if (!o) return;
  o.vis = e.isIntersecting;
  if (o.vis) { current_i = cards.indexOf(o); loadAhead(); }
  if (o.vid) o.vis ? o.vid.play().catch(() => {}) : o.vid.pause();
  if (o.vis && !o.seen) { o.seen = true; if (o.r.sponsored) api.sponsoredEvent(o.r.sponsored.id, 'impression'); else { api.view(o.r.id); ads.reelSeen(isPro(), (t) => api.adEvent(t)); } }
}), { root: $('feed'), threshold: 0.6 });

let current_i = 0;
// Attach video sources for the visible reel plus the tier's preload depth (0 / 1 / 3 ahead).
function loadAhead() {
  const t = tier();
  cards.forEach((o, i) => {
    if (!o.vid) return;
    const want = i >= current_i && i <= current_i + t.preload;
    const src = pickVideo(o.r.videos || { orig: o.r.video_url }, t.res);
    if (want && src && o.vid.dataset.src !== src) { o.vid.dataset.src = src; o.vid.src = src; o.vid.preload = i === current_i ? 'auto' : 'metadata'; }
  });
}
const ICON = {
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M12 21s-8-5.3-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 10c0 5.7-8 11-8 11z"/></svg>',
  tip: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M6 4h12M6 9h12M14 4c3 0 3 10-4 10l7 7"/><path d="M6 14h4"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M4 12l16-8-6 16-3-6z"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  remix: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 7h11l-3-3M20 17H9l3 3"/></svg>',
};
async function like(o, burst, x, y) {
  const on = burst ? true : !o.r.liked;
  if (on !== o.r.liked) {
    if (!demo && !api.signedIn()) { open('loginSheet'); return; }
    o.r.liked = on; o.r.likes += on ? 1 : -1;
    if (!demo) api.like(o.r.id, on).catch(() => {});
  }
  const b = o.el.querySelector('.lk'); b.classList.toggle('liked', o.r.liked); b.querySelector('span').textContent = fmt(o.r.likes);
  if (burst) {
    const h = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); h.setAttribute('viewBox', '0 0 24 24'); h.classList.add('heart');
    h.innerHTML = '<path d="M12 21s-8-5.3-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 10c0 5.7-8 11-8 11z"/>';
    h.style.left = x - 48 + 'px'; h.style.top = y - 48 + 'px'; o.el.appendChild(h); setTimeout(() => h.remove(), 800);
  }
}
let current = null;
$('feed').addEventListener('click', (e) => {
  if (e.target.closest('#feedWriteStory')) { openBlogEditor(); return; }
  const openStoryBtn = e.target.closest('[data-open-story]');
  if (openStoryBtn) { const s = stories().find((x) => String(x.id) === openStoryBtn.dataset.openStory); if (s) showStory(s); return; }
  const sp = e.target.closest('[data-spon]');
  if (sp) { api.sponsoredEvent(isNaN(+sp.dataset.spon) ? sp.dataset.spon : +sp.dataset.spon, 'click'); return; }
  const likeBtn = e.target.closest('[data-like-story]');
  if (likeBtn) { const s = stories().find((x) => String(x.id) === likeBtn.dataset.likeStory); if (s) toggleStoryLike(s).then(() => renderBlogs()); return; }
  const saveStoryBtn = e.target.closest('[data-save-story]');
  if (saveStoryBtn) { const s = stories().find((x) => String(x.id) === saveStoryBtn.dataset.saveStory); if (s) { toggleSave(s); renderBlogs(); } return; }
  const followBtn = e.target.closest('[data-follow]');
  if (followBtn) { toggleFollow(followBtn.dataset.follow); renderBlogs(); return; }
  const sec = e.target.closest('.reel'); if (!sec) return; const o = cards.find((x) => x.el === sec); if (!o) return;
  if (e.target.closest('.lk')) return like(o, false);
  if (e.target.closest('.tr')) { o.r.showOrig = !o.r.showOrig; paintTr(o); return; }
  if (e.target.closest('.remix')) { E.scene = o.r.scene || 'rangoli'; clearVideo(); go('edit'); toast(`Remixing @${o.r.handle}'s scene`); return; }
  if (e.target.closest('.sh')) return share(o.r);
  if (e.target.closest('.more')) { current = o.r; openReport(); return; }
  if (e.target.closest('.tip')) { current = o.r; $('tipWho').textContent = '@' + o.r.handle; open('tipSheet'); return; }
});
$('blogReadSave').onclick = () => {
  if (!readingStory) return;
  const on = toggleSave(readingStory);
  $('blogReadSave').textContent = on ? '★ Saved story' : '☆ Save story';
  if (S.tab === 'blogs') renderBlogs();
};
$('blogReadReport').onclick = () => {
  if (!readingStory) return;
  current = { id: readingStory.id, user_id: readingStory.author_id, handle: readingStory.author, kind: 'story' };
  close('blogReadSheet'); openReport();
};
let readingStory = null;
function showStory(s) {
  readingStory = s;
  const cover = $('blogReadCover');
  cover.className = `blog-read-cover ${storyGradients[s.theme] || storyGradients.sunrise}`;
  cover.innerHTML = `<span>${esc(s.topic).toUpperCase()} · ${s.read || storyMins(s.body)} MIN READ</span><strong>${esc(s.title)}</strong>`;
  $('blogReadMeta').textContent = `By @${s.author || 'creator'} · ${s.city || 'India'}`;
  $('blogReadTitle').textContent = s.title;
  const view = storyView(s);
  $('blogReadBody').innerHTML = storyText(view.body);
  $('blogLock').hidden = !view.locked;
  paintReaderLike(s);
  $('blogReadTip').hidden = isMine(s); $('blogReadBoost').hidden = !isMine(s);
  loadComments(s);
  $('blogReadSave').textContent = savedStories.has(s.id) ? '★ Saved story' : '☆ Save story';
  $('blogReadFollow').hidden = isMine(s); $('blogReadReport').hidden = isMine(s);
  const following = followedWriters.has(s.author);
  $('blogReadFollow').textContent = following ? 'Following' : 'Follow writer';
  $('blogReadFollow').classList.toggle('following', following);
  open('blogReadSheet');
}
async function toggleStoryLike(s) {
  if (!demo && !api.signedIn()) { open('loginSheet'); return; }
  if (demo) { likedStories.has(s.id) ? likedStories.delete(s.id) : likedStories.add(s.id); saveDemoComments(); return; }
  try { const r = await api.likeStory(s.id, !s.liked); if (r) { s.liked = r.liked; s.likes = r.likes; } } catch (e) { toast(e.message); }
}
function paintReaderLike(s) { const on = storyLiked(s); $('blogReadLike').textContent = `${on ? '♥' : '♡'} ${fmt(storyLikes(s))}`; $('blogReadLike').classList.toggle('following', on); }
$('blogReadLike').onclick = async () => { if (!readingStory) return; await toggleStoryLike(readingStory); paintReaderLike(readingStory); if (S.tab === 'blogs') renderBlogs(); };
$('blogUnlock').onclick = () => { close('blogReadSheet'); paintPrices(); open('proSheet'); };
$('blogReadTip').onclick = () => { if (!readingStory) return; current = { id: readingStory.id, user_id: readingStory.author_id, handle: readingStory.author, kind: 'story' }; $('tipWho').textContent = '@' + readingStory.author; close('blogReadSheet'); open('tipSheet'); };
$('blogReadBoost').onclick = () => { if (!readingStory) return; openBoost('story', readingStory.id, 'your story'); };
/* comments */
let commentsFor = null;
async function loadComments(s) {
  commentsFor = s;
  let items = [];
  if (demo) items = (demoComments[s.id] || []).map((c) => ({ ...c, can_delete: c.mine }));
  else { try { items = (await api.comments(s.id))?.items || []; } catch (e) { toast(e.message); } }
  if (commentsFor !== s) return;
  $('cmtHead').textContent = items.length ? `Comments (${items.length})` : 'Comments';
  $('cmtList').innerHTML = items.length ? items.map((c) => `<div class="cmt"><span class="story-avatar">${esc((c.handle || '?')[0].toUpperCase())}</span><div><b>@${esc(c.handle)}</b><small>${esc(ago(c.created_at))}</small><p>${esc(c.body)}</p></div>${c.can_delete ? `<button class="cmt-act" data-del-cmt="${esc(c.id)}">Delete</button>` : `<button class="cmt-act" data-rep-cmt="${esc(c.id)}">Report</button>`}</div>`).join('') : '<p class="note">No comments yet. Be the first.</p>';
}
function ago(t) { const m = (Date.now() - t) / 60e3; return m < 1 ? 'now' : m < 60 ? `${Math.round(m)}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; }
$('cmtForm').onsubmit = async (e) => {
  e.preventDefault();
  const s = commentsFor, body = $('cmtInput').value.trim(); if (!s || !body) return;
  if (!demo && !api.signedIn()) { close('blogReadSheet'); open('loginSheet'); return; }
  $('cmtPost').disabled = true;
  try {
    if (demo) { (demoComments[s.id] ||= []).push({ id: 'c' + Date.now(), handle: S.user?.handle || 'you', body, created_at: Date.now(), mine: true }); saveDemoComments(); }
    else { await api.addComment(s.id, body); s.comments = (s.comments || 0) + 1; }
    $('cmtInput').value = ''; await loadComments(s); if (S.tab === 'blogs') renderBlogs();
  } catch (err) { toast(err.message); } finally { $('cmtPost').disabled = false; }
};
$('cmtList').onclick = async (e) => {
  const s = commentsFor; if (!s) return;
  const del = e.target.closest('[data-del-cmt]'), rep = e.target.closest('[data-rep-cmt]');
  try {
    if (del) {
      if (demo) { demoComments[s.id] = (demoComments[s.id] || []).filter((c) => c.id !== del.dataset.delCmt); saveDemoComments(); }
      else { await api.deleteComment(+del.dataset.delCmt); s.comments = Math.max(0, (s.comments || 1) - 1); }
      await loadComments(s); toast('Comment deleted');
    }
    if (rep) { await api.reportComment(isNaN(+rep.dataset.repCmt) ? rep.dataset.repCmt : +rep.dataset.repCmt, 'harassment'); rep.textContent = 'Reported'; rep.disabled = true; toast('Comment reported. Thank you.'); }
  } catch (err) { toast(err.message); }
};
/* boosts (paid promotion) */
let boostTarget = null, boostProduct = 'boost_1d';
function openBoost(type, id, label) {
  if (!demo && !api.signedIn()) { open('loginSheet'); return; }
  boostTarget = { type, id }; $('boostWhat').textContent = label;
  $('boostP1').textContent = `₹${MON.boost_1d_inr}`; $('boostP7').textContent = `₹${MON.boost_7d_inr} · best value`; $('boostDemo').hidden = !billing.demo;
  close('blogReadSheet'); close('expSheet'); open('boostSheet');
}
$('boostSheet').addEventListener('click', (e) => { const b = e.target.closest('[data-boost]'); if (!b) return; boostProduct = b.dataset.boost; $('boostSheet').querySelectorAll('[data-boost]').forEach((x) => x.classList.toggle('on', x === b)); });
$('boostBuy').onclick = async () => {
  if (!boostTarget) return;
  $('boostBuy').disabled = true;
  try {
    const tx = await billing.buyConsumable('jhalak_' + boostProduct);
    if (!tx) return; // cancelled
    const r = await api.boost({ target_type: boostTarget.type, target_id: boostTarget.id, product: boostProduct, transaction_id: tx });
    close('boostSheet'); toast(`Promoted until ${new Date(r.ends_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}${demo ? ' (demo)' : ''}`);
  } catch (err) { toast(err.message); } finally { $('boostBuy').disabled = false; }
};
$('blogReadFollow').onclick = () => {
  if (!readingStory) return;
  const on = toggleFollow(readingStory.author);
  $('blogReadFollow').textContent = on ? 'Following' : 'Follow writer';
  $('blogReadFollow').classList.toggle('following', on);
  if (S.tab === 'blogs') renderBlogs();
};
$('feed').addEventListener('dblclick', (e) => { const sec = e.target.closest('.reel'); if (!sec || e.target.closest('.side')) return; const r = sec.getBoundingClientRect(); like(cards.find((x) => x.el === sec), true, e.clientX - r.left, e.clientY - r.top); });
async function share(r) {
  const url = `https://jhalak.example/r/${encodeURIComponent(r.id)}`;
  try { if (navigator.share) { await navigator.share({ title: 'Jhalak', text: r.description, url }); return; } } catch {}
  try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast('Share link: ' + url); }
}

/* report / tip / grievance */
const REASONS = { nudity_or_sexual: 'Nudity or sexual content', child_safety: 'Child safety', impersonation_or_morphed: 'Impersonation or morphed images', hate_or_violence: 'Hate or violence', harassment: 'Bullying or harassment', misinformation: 'False information', self_harm: 'Self-harm', copyright: 'Copyright', spam: 'Spam', other: 'Something else' };
let reason = null;
function openReport() {
  reason = null; $('repSend').disabled = true; $('repDetails').value = '';
  $('reasons').innerHTML = Object.entries(REASONS).map(([k, v]) => `<button class="opt" data-r="${k}">${esc(v)}</button>`).join('');
  open('repSheet');
}
$('reasons').onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; reason = b.dataset.r; $('reasons').querySelectorAll('.opt').forEach((x) => x.classList.toggle('on', x === b)); $('repSend').disabled = false; };
$('repSend').onclick = async () => { try { await (current.kind === 'story' ? api.reportStory : api.report)(current.id, reason, $('repDetails').value); close('repSheet'); toast('Report sent. Thank you.'); } catch (e) { toast(e.message); } };
const blocked = new Set((() => { try { return JSON.parse(localStorage.getItem('jhalak-blocked')) || []; } catch { return []; } })());
$('blockBtn').onclick = async () => {
  if (!demo && !api.signedIn()) { close('repSheet'); open('loginSheet'); return; }
  try {
    await api.block(current.user_id); blocked.add(current.handle);
    try { localStorage.setItem('jhalak-blocked', JSON.stringify([...blocked])); } catch {}
    close('repSheet'); toast(`Blocked @${current.handle}. You won't see their reels or stories.`); reels = reels.filter((r) => !blocked.has(r.handle)); renderFeed();
  } catch (e) { toast(e.message); }
};
$('toGrievance').onclick = () => { close('repSheet'); open('grvSheet'); };
let tipAmt = 51;
$('amts').innerHTML = [21, 51, 101, 251].map((a) => `<button class="opt${a === tipAmt ? ' on' : ''}" data-a="${a}" style="justify-content:center;font-weight:800">₹${a}</button>`).join('');
$('amts').onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b) return; tipAmt = +b.dataset.a; $('amts').querySelectorAll('.opt').forEach((x) => x.classList.toggle('on', x === b)); };
$('tipDemo').hidden = !demo;
// Tips are digital purchases, so on phones they go through Google Play / App Store billing (store rules).
$('tipSend').onclick = async () => {
  if (!demo && !api.signedIn()) { close('tipSheet'); open('loginSheet'); return; }
  try {
    const tx = await billing.buyConsumable('jhalak_tip_' + tipAmt);
    if (!tx) return;
    await api.tip(current.user_id, tipAmt, { transaction_id: tx, target: current.kind === 'story' ? 'story:' + current.id : 'reel:' + current.id });
    close('tipSheet'); toast(demo ? `Demo: ₹${tipAmt} tip to @${current.handle}` : `Thank you! ₹${tipAmt} sent to @${current.handle}`);
  } catch (e) { toast(e.message); }
};
$('grvSend').onclick = async () => {
  try {
    const r = await api.grievance({ category: $('grvCat').value, subject: $('grvSub').value, email: $('grvEmail').value, body: $('grvBody').value, reel_id: typeof current?.id === 'number' ? current.id : undefined });
    close('grvSheet'); showErr('grvErr'); toast(`Ticket ${r.ticket}. We'll reply within 24 hours.`);
  } catch (e) { showErr('grvErr', e); }
};

/* ---------------- editor ---------------- */
const E = { scene: 'rangoli', video: null, lang: 'hinglish', detected: false, style: 'pop', tr: sampleTranscript('hinglish'), cuts: [], applied: false, tracks: {}, bridge: [], preview: null, dub: null, audio: 0, t: 0, playing: true, blob: null };
S.composer = 'reel';
let blogTheme = 'sunrise';
function openBlogEditor() {
  S.composer = 'blog';
  let d = {};
  try { d = JSON.parse(localStorage.getItem('jhalak-blog-draft') || '{}'); } catch {}
  $('blogTitle').value = d.title || '';
  $('blogTopic').value = d.topic || 'Travel';
  $('blogBody').value = d.body || '';
  $('blogPremium').checked = !!d.premium;
  blogTheme = d.theme || 'sunrise';
  if (d.title || d.body) toast('Draft restored');
  document.querySelectorAll('.theme-dot').forEach((b) => b.classList.toggle('active', b.dataset.theme === blogTheme));
  updateBlogPreview();
  close('createSheet');
  go('edit');
}
function updateBlogPreview() {
  const title = $('blogTitle').value.trim();
  $('blogPreviewTitle').textContent = title || 'Your story cover';
  $('blogPreviewTopic').textContent = `${$('blogTopic').value.toUpperCase()} · ${storyMins($('blogBody').value)} MIN READ`;
  $('blogPreview').className = `blog-cover-preview ${storyGradients[blogTheme] || storyGradients.sunrise}`;
  $('blogCount').textContent = `${$('blogBody').value.length.toLocaleString()} / 12,000`;
  try { localStorage.setItem('jhalak-blog-draft', JSON.stringify({ title, topic: $('blogTopic').value, body: $('blogBody').value, theme: blogTheme })); } catch {}
}
$('blogTitle').addEventListener('input', updateBlogPreview);
$('blogTopic').addEventListener('change', updateBlogPreview);
$('blogBody').addEventListener('input', updateBlogPreview);
$('blogThemes').onclick = (e) => {
  const b = e.target.closest('[data-theme]'); if (!b) return;
  blogTheme = b.dataset.theme;
  document.querySelectorAll('.theme-dot').forEach((x) => x.classList.toggle('active', x === b));
  updateBlogPreview();
};
$('blogBack').onclick = () => { S.composer = 'reel'; go('feed'); };
$('blogPublish').onclick = () => {
  const title = $('blogTitle').value.trim(), body = $('blogBody').value.trim();
  if (title.length < 4) { toast('Add a story title first'); $('blogTitle').focus(); return; }
  if (body.length < 40) { toast('Add a little more to your story'); $('blogBody').focus(); return; }
  if (!demo) {
    if (!api.signedIn()) { open('loginSheet'); return; }
    $('blogPublish').disabled = true;
    api.publishStory({ title, topic: $('blogTopic').value, theme: blogTheme, body, premium: $('blogPremium').checked })
      .then((s) => { serverStories.unshift(s); try { localStorage.removeItem('jhalak-blog-draft'); } catch {} S.composer = 'reel'; S.tab = 'blogs'; paintFeedTabs(); go('feed'); renderBlogs(); toast('Your story is live'); })
      .catch((e) => toast(e.message)).finally(() => ($('blogPublish').disabled = false));
    return;
  }
  const s = { id: `local-${Date.now()}`, title, topic: $('blogTopic').value, author: S.user?.handle || 'you', city: S.city || 'India', theme: blogTheme, read: storyMins(body), likes: 0, body, premium: $('blogPremium').checked, createdAt: new Date().toISOString() };
  userStories.unshift(s);
  try { localStorage.setItem('jhalak-stories', JSON.stringify(userStories)); localStorage.removeItem('jhalak-blog-draft'); } catch {}
  S.composer = 'reel'; S.tab = 'blogs'; paintFeedTabs(); go('feed'); renderBlogs(); toast('Your story is live on this device (demo)');
};
$('chooseReel').onclick = () => { close('createSheet'); S.composer = 'reel'; go('edit'); };
$('chooseBlog').onclick = openBlogEditor;
const STYLES = [['pop', 'Pop'], ['box', 'Box'], ['stk', 'Sticker']];
const TPLS = [['rangoli', 'Diwali', false], ['chai', 'Baarish', false], ['shaadi', 'Shaadi', true], ['cricket', 'Gully cricket', true]];
const AUDIOS = [['Dhol tasha loop', 'Pune · 212K reels'], ['Nadaswaram wedding cut', 'Hyderabad · 98K reels'], ['Rain lo-fi', 'Kolkata · 64K reels'], ['Commentary remix', 'Chennai · 151K reels'], ['Bihu beat', 'Guwahati · 37K reels'], ['Original audio only', 'Your voice']];
const vid = $('vid');
const srcDuration = () => (E.video && isFinite(vid.duration) && vid.duration ? vid.duration : E.tr.duration);
const applied = () => (E.applied ? E.cuts : []);
const editedLen = () => Math.max(0.5, srcDuration() - cutLength(applied()));
function fromSource(s) { let e = s; for (const c of applied()) { if (s >= c.end) e -= c.end - c.start; else if (s > c.start) e -= s - c.start; } return Math.max(0, e); }

function previewSegments() {
  const code = E.preview;
  if (!code || code === E.lang || !E.tracks[code]) return E.tr.segments;
  return E.tr.segments.map((s, i) => {
    const text = E.tracks[code][i] ?? s.text, ws = text.split(' '), span = (s.end - s.start) / ws.length;
    return { ...s, text, words: ws.map((w, k) => ({ w, start: s.start + k * span, end: s.start + (k + 1) * span - 0.05 })) };
  });
}
const previewLang = () => (E.preview && E.tracks[E.preview] ? E.preview : E.lang);

function renderEditor() {
  const pro = isPro();
  $('capLangs').innerHTML = LANGUAGES.map((l) => `<button class="chip${l.code === E.lang ? ' on' : ''}" data-id="${l.code}">${esc(l.native)}</button>`).join('');
  $('detected').textContent = E.detected ? '(auto-detected)' : '';
  $('capStyles').innerHTML = STYLES.map(([id, l]) => `<button class="chip${id === E.style ? ' on' : ''}" data-id="${id}">${l}</button>`).join('');
  $('lines').innerHTML = E.tr.segments.map((s, i) => `<label><small>${s.start.toFixed(1)}s</small><input id="line${i}" value="${esc(s.text)}" dir="${byCode(E.lang)?.rtl ? 'rtl' : 'ltr'}" style="font-family:${fontFor(E.lang)}" aria-label="Caption ${i + 1}"></label>`).join('');
  $('bridge').innerHTML = LANGUAGES.filter((l) => l.code !== E.lang).map((l) => `<button class="chip${E.bridge.includes(l.code) ? ' sel' : ''}" data-id="${l.code}">${esc(l.native)}</button>`).join('');
  $('bridgeNote').textContent = pro ? `${E.bridge.length} extra languages. Pro: unlimited.` : `${E.bridge.length} of ${S.freeExtra} free extra languages. Pro unlocks all ${LANGUAGES.length - 1}.`;
  $('previewLang').innerHTML = [E.lang, ...E.bridge].map((c, i) => `<button class="chip${c === previewLang() ? ' on' : ''}" data-id="${c}">${i ? esc(native(c)) : 'Original'}</button>`).join('');
  $('tpls').innerHTML = TPLS.map(([id, l, p]) => `<button class="tpl${id === E.scene && !E.video ? ' on' : ''}" data-id="${id}"><canvas width="90" height="140"></canvas><span>${l}</span>${p && !pro ? '<em>PRO</em>' : ''}</button>`).join('');
  $('tpls').querySelectorAll('canvas').forEach((cv, i) => SCENES[TPLS[i][0]](cv.getContext('2d'), 90, 140, 1.2));
  $('audios').innerHTML = AUDIOS.map((a, i) => `<button class="${i === E.audio ? 'on' : ''}" data-i="${i}"><span>♪ ${esc(a[0])}</span><small>${esc(a[1])}</small></button>`).join('');
  $('dubLangs').innerHTML = LANGUAGES.filter((l) => l.code !== E.lang && l.code !== 'hinglish').map((l) => `<button class="chip${E.dub === l.code ? ' on' : ''}" data-id="${l.code}">${esc(l.native)}</button>`).join('');
  $('edCap').className = 'cap ' + E.style; $('wm').hidden = pro; $('dubTag').hidden = !E.dub;
  const pl = previewLang(); $('edCap').style.fontFamily = fontFor(pl); $('edCap').dir = byCode(pl)?.rtl ? 'rtl' : 'ltr';
  renderSmart(); renderTrack();
}
function renderSmart() {
  E.cuts = smartCuts(E.tr);
  const h = hookCheck({ segments: E.tr.segments, cuts: applied(), duration: srcDuration(), extraLangs: E.bridge.length });
  $('hookScore').innerHTML = `${h.score}<small>/100</small>`;
  $('hookChecks').innerHTML = h.checks.map((c) => `<li class="${c.ok ? 'ok' : 'no'}"><b>${c.ok ? '✓' : '!'}</b><span>${esc(c.label)}${c.ok ? '' : `<small>${esc(c.tip)}</small>`}</span></li>`).join('');
  const sil = E.cuts.filter((c) => c.kind === 'silence'), fil = E.cuts.filter((c) => c.kind === 'filler');
  const before = srcDuration(), after = before - cutLength(E.cuts);
  $('cutNote').textContent = E.cuts.length ? `${sil.length} long pauses and ${fil.length} filler word${fil.length === 1 ? '' : 's'}: ${before.toFixed(1)}s → ${after.toFixed(1)}s.${E.applied ? ' Removed.' : ''}` : 'No pauses or filler words found.';
  $('cutList').innerHTML = E.cuts.map((c) => `<span>${c.kind === 'filler' ? `“${esc(c.word)}”` : 'pause'} ${(c.end - c.start).toFixed(1)}s</span>`).join('');
  $('cutBtn').textContent = E.applied ? 'Undo' : 'Remove'; $('cutBtn').disabled = !E.cuts.length;
  const pk = PEAK_HOURS[E.lang] || PEAK_HOURS.default;
  $('peakNote').textContent = `${native(E.lang)} viewers are most active at these times. Sample data until your reels have 7 days of views.`;
  $('peaks').innerHTML = pk.map((p) => `<span>${esc(p)}</span>`).join('');
}
function renderTrack() {
  const D = srcDuration(), segs = E.tr.segments;
  $('track').innerHTML = segs.map((s, i) => `<div class="seg" data-i="${i}" style="left:${(s.start / D) * 100}%;width:${Math.max(4, ((s.end - s.start) / D) * 100)}%">${esc(s.text)}</div>`).join('')
    + (E.applied ? E.cuts : []).map((c) => `<span class="cut" style="left:${(c.start / D) * 100}%;width:${((c.end - c.start) / D) * 100}%"></span>`).join('')
    + '<span class="head" id="head"></span>';
}

async function autoCaption(lang, blob) {
  $('listen').hidden = false; $('listenTxt').textContent = lang ? `Writing captions in ${native(lang)}…` : 'Listening and detecting language…';
  try {
    const tr = await api.transcribe(blob, lang);
    E.tr = tr; E.lang = tr.lang; E.detected = !lang; E.applied = false; E.tracks = {}; E.preview = null; E.dub = null; E.t = 0;
    const keep = E.bridge.filter((c) => c !== E.lang); E.bridge = [];
    for (const c of keep) await addBridge(c, true);
  } catch (e) { toast('Captions failed: ' + e.message); }
  $('listen').hidden = true; renderEditor();
}
async function addBridge(code, silent) {
  if (!isPro() && E.bridge.length >= S.freeExtra) { open('proSheet'); return; }
  try {
    const r = await api.translate(E.tr.segments.map((s) => s.text), E.lang, [code]);
    E.tracks[code] = r.tracks[code]; E.bridge.push(code);
    if (!silent) { E.preview = code; toast(`Captions added in ${native(code)}`); }
  } catch (e) { if (e.status === 402) open('proSheet'); else toast(e.message); }
}
$('capLangs').onclick = (e) => { const b = e.target.closest('.chip'); if (b) autoCaption(b.dataset.id); };
$('capStyles').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; E.style = b.dataset.id; renderEditor(); };
$('lines').oninput = (e) => {
  const m = e.target.id.match(/line(\d+)/); if (!m) return;
  const s = E.tr.segments[+m[1]], ws = e.target.value.split(' ').filter(Boolean), span = (s.end - s.start) / Math.max(1, ws.length);
  s.text = e.target.value; s.words = ws.map((w, k) => ({ w, start: s.start + k * span, end: s.start + (k + 1) * span - 0.05 }));
  delete E.tracks[E.preview]; renderTrack();
};
$('lines').onchange = async () => { const keep = [...E.bridge]; E.bridge = []; E.tracks = {}; for (const c of keep) await addBridge(c, true); renderEditor(); };
$('bridge').onclick = async (e) => {
  const b = e.target.closest('.chip'); if (!b) return; const c = b.dataset.id;
  if (E.bridge.includes(c)) { E.bridge = E.bridge.filter((x) => x !== c); delete E.tracks[c]; if (E.preview === c) E.preview = null; if (E.dub === c) E.dub = null; }
  else await addBridge(c);
  renderEditor();
};
$('previewLang').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; E.preview = b.dataset.id === E.lang ? null : b.dataset.id; renderEditor(); };
$('cutBtn').onclick = () => { E.applied = !E.applied; E.t = 0; renderEditor(); toast(E.applied ? `Trimmed to ${editedLen().toFixed(1)}s` : 'Cuts restored'); };
$('dubLangs').onclick = async (e) => {
  const b = e.target.closest('.chip'); if (!b) return;
  if (!isPro()) { open('proSheet'); return; }
  const c = b.dataset.id;
  if (E.dub === c) { E.dub = null; renderEditor(); return; }
  if (!E.tracks[c]) { E.bridge = E.bridge.filter((x) => x !== c); await addBridge(c, true); }
  E.dub = c; E.preview = c; renderEditor(); toast(`Dub set to ${native(c)}. The voice is generated on the server when you post.`);
};
$('tpls').onclick = (e) => { const b = e.target.closest('.tpl'); if (!b) return; const t = TPLS.find((x) => x[0] === b.dataset.id); if (t[2] && !isPro()) { open('proSheet'); return; } clearVideo(); E.scene = t[0]; renderEditor(); };
$('audios').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; E.audio = +b.dataset.i; renderEditor(); };
$('tools').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $('tools').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); ['pCap', 'pSmart', 'pTpl', 'pAud', 'pUp'].forEach((id) => ($(id).hidden = id !== b.dataset.p)); };
$('file').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  clearVideo(); E.video = URL.createObjectURL(f); vid.src = E.video; vid.hidden = false; $('clearVid').hidden = false;
  await new Promise((r) => { vid.onloadedmetadata = r; vid.onerror = r; });
  vid.play().catch(() => {});
  let wav = null; try { wav = await audioToWav(f, 30); } catch (err) { console.warn('audio extract', err); }
  await autoCaption(null, wav);
};
function clearVideo() { if (E.video) URL.revokeObjectURL(E.video); E.video = null; vid.pause(); vid.removeAttribute('src'); vid.load(); vid.hidden = true; $('clearVid').hidden = true; }
$('clearVid').onclick = () => { clearVideo(); E.tr = sampleTranscript(E.lang); renderEditor(); };
const PLAY = '<path d="M7 4l13 8-13 8z"/>', PAUSE = '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>';
$('playIco').innerHTML = PAUSE;
$('playBtn').onclick = () => { E.playing = !E.playing; $('playIco').innerHTML = E.playing ? PAUSE : PLAY; if (E.video) E.playing ? vid.play().catch(() => {}) : vid.pause(); };
function scrub(e) { const r = $('track').getBoundingClientRect(); E.t = fromSource(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * srcDuration()); }
$('track').addEventListener('pointerdown', (e) => { scrub(e); $('track').setPointerCapture(e.pointerId); });
$('track').addEventListener('pointermove', (e) => { if (e.buttons) scrub(e); });
$('edBack').onclick = () => go('feed');

// First 30 s of the clip's audio as 16 kHz mono WAV, the format speech APIs accept.
async function audioToWav(file, maxSec) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const buf = await ctx.decodeAudioData(await file.arrayBuffer()); ctx.close();
  const rate = 16000, len = Math.min(buf.duration, maxSec) * rate;
  const off = new OfflineAudioContext(1, Math.ceil(len), rate), src = off.createBufferSource();
  src.buffer = buf; src.connect(off.destination); src.start();
  const out = (await off.startRendering()).getChannelData(0);
  const dv = new DataView(new ArrayBuffer(44 + out.length * 2));
  const w = (o, s) => [...s].forEach((ch, i) => dv.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); dv.setUint32(4, 36 + out.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, out.length * 2, true);
  out.forEach((v, i) => dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  return new Blob([dv], { type: 'audio/wav' });
}

/* ---------------- export + post ---------------- */
let quality = 720, fps = 30;
$('exportBtn').onclick = () => {
  $('expChoose').hidden = false; $('expWork').hidden = true; $('expDone').hidden = true; $('postBtn').hidden = false; showErr('expErr');
  $('opt60').hidden = tier().id !== 'high';
  E.rewardUnlocked = false; $('rewardBtn').hidden = isPro() || !ads.rewardedAvailable(); $('rewardBtn').textContent = 'Watch a short ad: export without watermark';
  $('promoteReel').hidden = true;
  $('expSummary').textContent = `${editedLen().toFixed(1)}s · captions in ${[E.lang, ...E.bridge].map(native).join(', ')}${E.dub ? ' · AI-dubbed' : ''}`;
  open('expSheet');
};
$('expSheet').addEventListener('click', (e) => {
  const b = e.target.closest('.opt'); if (!b) return;
  if (b.dataset.q === '1080' && !isPro()) { close('expSheet'); open('proSheet'); return; }
  if ((b.dataset.q === '1080' || b.dataset.q === '1080-60') && !isPro()) { close('expSheet'); open('proSheet'); return; }
  quality = parseInt(b.dataset.q, 10); fps = b.dataset.q.endsWith('-60') ? 60 : 30; $('expSheet').querySelectorAll('.opt').forEach((x) => x.classList.toggle('on', x === b));
});
$('rewardBtn').onclick = async () => {
  $('rewardBtn').disabled = true;
  const ok = await ads.rewarded((t) => api.adEvent(t));
  $('rewardBtn').disabled = false;
  if (ok) { E.rewardUnlocked = true; $('rewardBtn').textContent = 'Unlocked: this export has no watermark'; $('rewardBtn').disabled = true; } else toast('No ad available right now. Try again later.');
};
$('doExport').onclick = async () => {
  if (!canExport()) { showErr('expErr', new Error('This device cannot record video. Update Android System WebView or iOS.')); return; }
  $('expChoose').hidden = true; $('expWork').hidden = false; E.playing = false;
  try {
    E.blob = await renderReel({ video: E.video ? vid : null, scene: E.scene, duration: srcDuration(), cuts: applied(), segments: previewSegments(), style: E.style, lang: previewLang(), watermark: E.rewardUnlocked ? false : (!isPro() || quality === 720), quality, fps, onProgress: (p) => ($('expBar').style.width = (p * 100).toFixed(0) + '%') });
    $('expVideo').src = URL.createObjectURL(E.blob); $('expWork').hidden = true; $('expDone').hidden = false;
  } catch (err) { $('expWork').hidden = true; $('expChoose').hidden = false; showErr('expErr', err); }
  E.playing = true;
};
$('postBtn').onclick = async () => {
  if (!demo && !api.signedIn()) { close('expSheet'); open('loginSheet'); return; }
  try {
    const captions = { [E.lang]: E.tr.segments.map((s) => s.text), ...Object.fromEntries(E.bridge.map((c) => [c, E.tracks[c]])) };
    const posted = await api.publish(E.blob, { lang: E.lang, scene: E.video ? null : E.scene, duration: editedLen(), captions, audio: AUDIOS[E.audio][0], ai_dubbed: !!E.dub });
    E.rewardUnlocked = false; E.postedId = posted?.id;
    if (E.postedId) { $('promoteReel').hidden = false; $('postBtn').hidden = true; toast(demo ? 'Demo: posted. Promote it to reach more people.' : 'Posted! Promote it to reach more people.'); return; }
    close('expSheet'); toast(demo ? 'Demo: your reel would now be live in ' + [E.lang, ...E.bridge].length + ' languages' : 'Posted! Live in ' + Object.keys(captions).length + ' languages.');
  } catch (e) { showErr('expErr', e); }
};
$('promoteReel').onclick = () => openBoost('reel', E.postedId, 'your reel');
$('shareBtn').onclick = async () => { try { const r = await saveAndShare(E.blob); if (!r.native) toast('Preview is above. In the app this saves to your gallery and opens the share sheet.'); } catch (e) { showErr('expErr', e); } };

/* ---------------- pro ---------------- */
let plan = 'y';
const paintPrices = () => { $('priceY').textContent = billing.price('y', `₹${S.prices.y}`) + '/yr'; $('priceM').textContent = billing.price('m', `₹${S.prices.m}`) + '/mo'; $('buy').textContent = isPro() ? 'Pro is active' : `Try free for ${S.prices.trial} days`; $('proDemo').hidden = !billing.demo; };
document.querySelector('.plans').onclick = (e) => { const b = e.target.closest('.plan'); if (!b) return; plan = b.dataset.plan; document.querySelectorAll('.plan').forEach((x) => x.classList.toggle('on', x === b)); };
$('buy').onclick = async () => { if (isPro()) { close('proSheet'); return; } try { if (await billing.buy(plan)) { close('proSheet'); toast('Pro is on. Enjoy!'); } } catch (e) { showErr('proErr', e); } };
$('restore').onclick = async () => { try { toast((await billing.restore()) ? 'Pro restored' : 'No active Pro found for this account'); } catch (e) { showErr('proErr', e); } };
billing.onChange(() => { paintPrices(); renderEditor(); if (!$('vMe').hidden) renderMe(); if (S.tab === 'blogs') loadFeed(); else if (isPro()) { reels = reels.filter((r) => !r.sponsored); renderFeed(); } });

/* ---------------- me / settings / login ---------------- */
let langMode = 'main', confirmDelete = false;
function renderMe() {
  const signed = !demo && api.signedIn(), u = S.user;
  $('me').innerHTML = `
    <h1>${u?.handle ? '@' + esc(u.handle) : demo ? 'Demo creator' : signed ? 'Finish your profile' : 'Welcome to Jhalak'}</h1>
    ${!demo && !signed ? '<button class="cta big" id="meLogin">Sign in with mobile number</button>' : ''}
    ${signed && u?.needs_profile ? `<div class="card"><div class="field"><label for="hdl">Handle</label><input id="hdl" placeholder="your.name"></div><div class="field"><label for="by">Year of birth</label><input id="by" inputmode="numeric" maxlength="4"></div><button class="mini" id="saveProf">Save</button></div>` : ''}
    <button class="rowbtn" id="mePro"><span>Jhalak Pro<small>${isPro() ? 'Active' : 'No watermark, all Bhasha Bridge languages, AI dub'}</small></span><span class="val">${isPro() ? 'Manage' : 'Try free'}</span></button>
    <button class="rowbtn" id="meLang"><span>My language<small>Feed and captions use this</small></span><span class="val">${esc(native(S.lang))}</span></button>
    <button class="rowbtn" id="meAlso"><span>I also understand<small>No translation needed for these</small></span><span class="val">${esc(S.also.map(native).join(', ') || 'None')}</span></button>
    <div class="field"><label for="meCity">My city, for the Nearby feed</label><input id="meCity" value="${esc(S.city)}"></div>
    <button class="rowbtn${S.bridge ? ' on' : ''}" id="meBridge"><span>Bhasha Bridge<small>Show reels from other states with captions in my language</small></span><span class="switch"></span></button>
    <button class="rowbtn" id="meQuality"><span>Video quality<small>${esc(resolveTier(S.quality).why)}</small></span><span class="val">${S.quality === 'auto' ? 'Auto · ' : ''}${tier().name} ${tier().badge}</span></button>
    <button class="rowbtn" id="meGrv"><span>Grievance Officer<small>Complaints about content or your account. Reply within 24 hours.</small></span><span class="val">Open</span></button>
    <a class="rowbtn" href="${LINKS.terms}"><span>Terms of use</span><span class="val">›</span></a>
    <a class="rowbtn" href="${LINKS.privacy}"><span>Privacy policy</span><span class="val">›</span></a>
    ${signed ? `<button class="rowbtn" id="meOut"><span>Sign out</span></button><button class="rowbtn" id="meDel"><span style="color:#ff7aa8">${confirmDelete ? 'Tap again to delete your account and reels' : 'Delete account'}</span></button>` : ''}
    <p class="note">Jhalak 1.2 · stories, likes and comments${demo ? ' · demo mode with sample data' : ''}</p>`;
}
$('me').addEventListener('click', async (e) => {
  const id = e.target.closest('[id]')?.id;
  if (id === 'meLogin') open('loginSheet');
  if (id === 'mePro') { paintPrices(); open('proSheet'); }
  if (id === 'meLang' || id === 'meAlso') { langMode = id === 'meLang' ? 'main' : 'also'; renderLangGrid(); open('langSheet'); }
  if (id === 'meBridge') { S.bridge = !S.bridge; savePrefs(); renderMe(); renderFeed(); }
  if (id === 'meQuality') openNet();
  if (id === 'meGrv') open('grvSheet');
  if (id === 'meOut') { api.signOut(); S.user = null; renderMe(); }
  if (id === 'meDel') { if (!confirmDelete) { confirmDelete = true; renderMe(); return; } try { await api.deleteMe(); S.user = null; confirmDelete = false; toast('Account deleted'); renderMe(); } catch (err) { toast(err.message); } }
  if (id === 'saveProf') { try { S.user = await api.updateMe({ handle: $('hdl').value.trim().toLowerCase(), birth_year: +$('by').value, lang: S.lang, city: S.city }); toast('Profile saved'); renderMe(); } catch (err) { toast(err.message); } }
});
$('me').addEventListener('change', (e) => { if (e.target.id === 'meCity') { S.city = e.target.value.trim(); savePrefs(); if (!demo && api.signedIn()) api.updateMe({ city: S.city }).catch(() => {}); } });
function renderLangGrid() {
  $('langTitle').textContent = langMode === 'main' ? 'Your language' : 'I also understand';
  $('langHelp').textContent = langMode === 'main' ? 'Feed and captions follow this. Change any time.' : 'Pick any. Reels in these languages are shown without translation.';
  $('langGrid').innerHTML = LANGUAGES.map((l) => {
    const on = langMode === 'main' ? l.code === S.lang : S.also.includes(l.code);
    return `<button class="${on ? 'on' : ''}" data-id="${l.code}" style="font-family:${fontFor(l.code)}">${esc(l.native)}<small>${esc(l.name)}</small></button>`;
  }).join('');
}
$('langGrid').onclick = (e) => {
  const b = e.target.closest('[data-id]'); if (!b) return; const c = b.dataset.id;
  if (langMode === 'main') { S.lang = c; S.also = S.also.filter((x) => x !== c); if (!demo && api.signedIn()) api.updateMe({ lang: c }).catch(() => {}); }
  else if (c !== S.lang) S.also = S.also.includes(c) ? S.also.filter((x) => x !== c) : [...S.also, c];
  savePrefs(); renderLangGrid(); renderMe(); loadFeed();
};
let otpPhone = null;
$('loginBtn').onclick = async () => {
  showErr('loginErr');
  try {
    if (!otpPhone) {
      const digits = $('phone').value.replace(/\D/g, '').slice(-10);
      const r = await api.requestOtp('+91' + digits); otpPhone = '+91' + digits;
      $('otpField').hidden = false; $('loginBtn').textContent = 'Verify'; if (r.dev_code) toast('Dev code: ' + r.dev_code);
    } else {
      const r = await api.verifyOtp(otpPhone, $('otp').value.trim());
      S.user = r.user; otpPhone = null; $('otpField').hidden = true; $('loginBtn').textContent = 'Send code'; close('loginSheet');
      billing.init(r.user.id).catch(console.warn); go('me');
    }
  } catch (e) { showErr('loginErr', e); }
};

/* ---------------- nav + loop ---------------- */
function go(v) {
  $('vFeed').hidden = v !== 'feed'; $('vEdit').hidden = v !== 'edit'; $('vMe').hidden = v !== 'me';
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'edit') { $('blogEditor').hidden = S.composer !== 'blog'; $('reelEditor').hidden = S.composer === 'blog'; if (S.composer !== 'blog') renderEditor(); }
  if (v === 'me') renderMe();
  if (v !== 'feed') cards.forEach((o) => o.vid?.pause());
}
document.querySelector('nav').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('plus')) { open('createSheet'); return; } if (b.dataset.v) { S.composer = 'reel'; go(b.dataset.v); } };

function fit(cv) { const r = cv.getBoundingClientRect(), d = Math.min(tier().dpr, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; } return d; }
function capSpans(text, hl) { return text.split(' ').map((w, i) => `<span class="${i === hl ? 'hl' : ''}">${esc(w)}</span>`).join(' '); }
let last = performance.now(), T = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
  if (!document.hidden) {
    if (!$('vFeed').hidden) for (const o of cards) {
      if (!o.vis || o.r.sponsored) continue;
      if (o.cv) { const d = fit(o.cv), c = o.cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); SCENES[o.r.scene || 'chai'](c, o.cv.width / d, o.cv.height / d, T); }
      const lines = feedLines(o.r); if (!lines.length) continue;
      const li = Math.floor(T / 2.6) % lines.length, words = lines[li].split(' ');
      o.cap.innerHTML = capSpans(lines[li], Math.min(words.length - 1, Math.floor(((T % 2.6) / 2.2) * words.length)));
    }
    if (!$('vEdit').hidden && $('expWork').hidden) {
      const len = editedLen();
      if (E.playing) E.t = (E.t + dt) % len;
      const st = toSource(E.t, applied());
      if (E.video) { if (Math.abs(vid.currentTime - st) > 0.3) vid.currentTime = st; }
      else { const cv = $('stageCv'), d = fit(cv), c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); SCENES[E.scene](c, cv.width / d, cv.height / d, st); }
      const cap = captionAt(previewSegments(), st);
      $('edCap').innerHTML = capSpans(cap.text, cap.hl);
      const head = $('head'); if (head) head.style.left = `calc(${(st / srcDuration()) * 100}% - 1px)`;
      $('tc').textContent = `${E.t.toFixed(1)} / ${len.toFixed(1)}s`;
      $('track').querySelectorAll('.seg').forEach((el, i) => el.classList.toggle('on', st >= E.tr.segments[i].start && st <= E.tr.segments[i].end));
    }
  }
  requestAnimationFrame(frame);
}

/* ---------------- boot ---------------- */
(async () => {
  paintSaver(); renderLangChips(); paintFeedTabs();
  try {
    const cfg = await api.config();
    if (cfg) { S.prices = { m: cfg.prices.monthly_inr, y: cfg.prices.yearly_inr, trial: cfg.prices.trial_days }; S.freeExtra = cfg.limits.free_extra_caption_tracks; if (cfg.monetization) Object.assign(MON, cfg.monetization); }
    ads.configure(MON); ads.init().catch(console.warn);
    if (!demo && api.signedIn()) { S.user = await api.me(); billing.init(S.user.id).catch(console.warn); }
  } catch (e) { console.warn(e); }
  initNetwork(apiBase).catch(console.warn);
  paintPrices(); renderEditor(); await loadFeed();
  requestAnimationFrame(frame);
})();
