import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
process.env.ADMIN_TOKEN = 'test-admin'; process.env.OTP_PROVIDER = 'console'; process.env.CAPTION_PROVIDER = 'mock';
const { openDb } = await import('../src/db.js');
const { createApp } = await import('../src/app.js');

let server, base;
const j = async (path, { method = 'GET', body, token } = {}) => {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
before(async () => { server = createApp(openDb(':memory:')).listen(0); base = `http://127.0.0.1:${server.address().port}`; });
after(() => server.close());

test('speedtest returns the requested size uncached', async () => {
  const r = await fetch(base + '/speedtest?kb=100');
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal((await r.arrayBuffer()).byteLength, 100 * 1024);
});

test('config lists all 24 languages', async () => {
  const { body } = await j('/config');
  assert.equal(body.languages.length, 24);
});

test('full creator flow: login, profile, captions, post, feed, report, admin', async () => {
  const phone = '+919876543210';
  const otp = await j('/auth/otp/request', { method: 'POST', body: { phone } });
  assert.equal(otp.status, 200);
  const bad = await j('/auth/otp/verify', { method: 'POST', body: { phone, code: '000000' } });
  assert.equal(bad.status, 400);
  const ok = await j('/auth/otp/verify', { method: 'POST', body: { phone, code: otp.body.dev_code } });
  const token = ok.body.token;
  assert.ok(token);
  const young = await j('/me', { method: 'PUT', token, body: { birth_year: new Date().getFullYear() - 10 } });
  assert.equal(young.status, 400);
  const prof = await j('/me', { method: 'PUT', token, body: { handle: 'test.creator', city: 'Pune', lang: 'mr', birth_year: 2000 } });
  assert.equal(prof.body.handle, 'test.creator');

  const fd = new FormData(); fd.append('lang', 'ta');
  const tr = await (await fetch(base + '/captions/transcribe', { method: 'POST', headers: { authorization: 'Bearer ' + token }, body: fd })).json();
  assert.equal(tr.lang, 'ta'); assert.equal(tr.segments.length, 3);

  const tl = await j('/captions/translate', { method: 'POST', token, body: { lines: tr.segments.map((s) => s.text), from: 'ta', targets: ['hi', 'bn'] } });
  assert.equal(tl.body.tracks.hi[0], 'नमस्ते दोस्तों!');
  const tooMany = await j('/captions/translate', { method: 'POST', token, body: { lines: ['x'], from: 'ta', targets: ['hi', 'bn', 'te'] } });
  assert.equal(tooMany.status, 402);

  const post = await j('/reels', { method: 'POST', token, body: { lang: 'ta', scene: 'chai', duration: 15, captions: { ta: ['a'], hi: ['b'] } } });
  assert.equal(post.status, 201);
  const feed = await j('/feed?langs=hi&city=Pune');
  assert.equal(feed.body.items[0].id, post.body.id);
  assert.deepEqual(feed.body.items[0].caption_langs.sort(), ['hi', 'ta']);

  const like = await j(`/reels/${post.body.id}/like`, { method: 'POST', token });
  assert.equal(like.body.liked, true);
  const rep = await j(`/reels/${post.body.id}/report`, { method: 'POST', body: { reason: 'spam' } });
  assert.equal(rep.status, 201);

  assert.equal((await j('/admin/stats')).status, 401);
  const stats = await j('/admin/stats', { token: 'test-admin' });
  assert.equal(stats.body.open_reports, 1);
  const reports = await j('/admin/reports', { token: 'test-admin' });
  await j(`/admin/reports/${reports.body[0].id}`, { method: 'POST', token: 'test-admin', body: { action: 'remove' } });
  assert.equal((await j('/feed')).body.items.length, 0);

  const g = await j('/grievances', { method: 'POST', body: { category: 'impersonation', subject: 'Fake account', email: 'a@b.co' } });
  assert.match(g.body.ticket, /^JH-/);
  const gl = await j('/admin/grievances', { token: 'test-admin' });
  assert.equal(gl.body[0].overdue, false);
  const lang = await j('/admin/languages/sat', { method: 'PUT', token: 'test-admin', body: { enabled: false } });
  assert.equal(lang.status, 200);
  assert.equal((await j('/config')).body.languages.length, 23);
  const set = await j('/admin/settings', { method: 'PUT', token: 'test-admin', body: { price_monthly_inr: 129 } });
  assert.equal(set.body.price_monthly_inr, 129);
  assert.equal((await j('/admin/settings', { method: 'PUT', token: 'test-admin', body: { price_monthly_inr: 'free' } })).status, 400);
  // blocking hides that creator's reels from the blocker's feed
  const phone2 = '+919812345678';
  const o2 = await j('/auth/otp/request', { method: 'POST', body: { phone: phone2 } });
  const t2 = (await j('/auth/otp/verify', { method: 'POST', body: { phone: phone2, code: o2.body.dev_code } })).body.token;
  await j('/me', { method: 'PUT', token: t2, body: { handle: 'other.creator', birth_year: 1995 } });
  const p2 = await j('/reels', { method: 'POST', token: t2, body: { lang: 'hi', duration: 10 } });
  assert.ok((await j('/feed', { token })).body.items.some((r) => r.id === p2.body.id));
  const otherId = (await j('/feed', { token })).body.items.find((r) => r.id === p2.body.id).user_id;
  await j(`/users/${otherId}/block`, { method: 'POST', token });
  assert.ok(!(await j('/feed', { token })).body.items.some((r) => r.id === p2.body.id));
  assert.equal((await j('/me/blocks', { token })).body[0].handle, 'other.creator');
  const rr = await j(`/admin/reels/${p2.body.id}/renditions`, { method: 'PUT', token: 'test-admin', body: { 240: 'r/a-240.mp4', 1080: 'r/a-1080.mp4' } });
  assert.equal(rr.status, 200);
  // creator stories: publish, feed, save, follow, report, moderate
  assert.equal((await j('/stories', { method: 'POST', token, body: { title: 'Hi', topic: 'Travel', theme: 'sunrise', body: 'x'.repeat(50) } })).status, 400);
  const st = await j('/stories', { method: 'POST', token: t2, body: { title: 'A monsoon kitchen', topic: 'Food', theme: 'lagoon', body: 'The rain arrived before lunch and the whole house gathered around the kitchen.' } });
  assert.equal(st.status, 201); assert.equal(st.body.author, 'other.creator');
  await j(`/users/${otherId}/block`, { method: 'DELETE', token });
  assert.equal((await j('/stories', { token })).body.items[0].title, 'A monsoon kitchen');
  await j(`/stories/${st.body.id}/save`, { method: 'POST', token });
  await j(`/users/${st.body.author_id}/follow`, { method: 'POST', token });
  const mine = (await j('/stories?following=1', { token })).body.items[0];
  assert.equal(mine.saved, true); assert.equal(mine.following, true);
  assert.equal((await j('/stories?saved=1', { token })).body.items.length, 1);
  assert.equal((await j(`/stories/${st.body.id}/report`, { method: 'POST', body: { reason: 'spam' } })).status, 201);
  const sstats = await j('/admin/stats', { token: 'test-admin' });
  assert.equal(sstats.body.stories_live, 1); assert.equal(sstats.body.open_story_reports, 1);
  const queue = await j('/admin/stories', { token: 'test-admin' });
  assert.equal(queue.body[0].reasons, 'spam');
  await j(`/admin/stories/${st.body.id}`, { method: 'POST', token: 'test-admin', body: { action: 'remove' } });
  assert.equal((await j('/stories')).body.items.length, 0);
  assert.equal((await j('/admin/stories', { token: 'test-admin' })).body.length, 0);
  const del = await j('/me', { method: 'DELETE', token });
  assert.equal(del.body.deleted, true);
});

test('story likes, comments, premium lock, sponsored posts, boosts and revenue', async () => {
  const login = async (phone, handle) => {
    const o = await j('/auth/otp/request', { method: 'POST', body: { phone } });
    const t = (await j('/auth/otp/verify', { method: 'POST', body: { phone, code: o.body.dev_code } })).body.token;
    await j('/me', { method: 'PUT', token: t, body: { handle, birth_year: 1995 } });
    return t;
  };
  const writer = await login('+919811111111', 'writer.one'), reader = await login('+919822222222', 'reader.one');
  const body = 'Word '.repeat(300).trim();
  const st = (await j('/stories', { method: 'POST', token: writer, body: { title: 'Premium guide', topic: 'How-to', theme: 'night', body, premium: true } })).body;
  assert.equal(st.premium, true); assert.equal(st.locked, false); // the author always sees it all
  const asReader = (await j('/stories', { token: reader })).body.items.find((x) => x.id === st.id);
  assert.equal(asReader.locked, true); assert.ok(asReader.body.length < body.length / 2);
  // likes
  assert.equal((await j(`/stories/${st.id}/like`, { method: 'POST', token: reader })).body.likes, 1);
  assert.equal((await j(`/stories/${st.id}/like`, { method: 'POST', token: reader })).body.likes, 1); // idempotent
  assert.equal((await j('/stories', { token: reader })).body.items.find((x) => x.id === st.id).liked, true);
  assert.equal((await j(`/stories/${st.id}/like`, { method: 'DELETE', token: reader })).body.likes, 0);
  // comments
  assert.equal((await j(`/stories/${st.id}/comments`, { method: 'POST', token: reader, body: { body: '' } })).status, 400);
  const c1 = (await j(`/stories/${st.id}/comments`, { method: 'POST', token: reader, body: { body: 'Very useful, thank you!' } })).body;
  const list = (await j(`/stories/${st.id}/comments`, { token: writer })).body.items;
  assert.equal(list[0].handle, 'reader.one'); assert.equal(list[0].can_delete, true); // the author can remove comments
  assert.equal((await j('/stories', { token: reader })).body.items.find((x) => x.id === st.id).comments, 1);
  await j(`/comments/${c1.id}/report`, { method: 'POST', body: { reason: 'spam' } });
  assert.equal((await j('/admin/comments', { token: 'test-admin' })).body[0].id, c1.id);
  await j(`/admin/comments/${c1.id}`, { method: 'POST', token: 'test-admin', body: { action: 'remove' } });
  assert.equal((await j(`/stories/${st.id}/comments`)).body.items.length, 0);
  // sponsored campaign
  assert.equal((await j('/admin/campaigns', { method: 'POST', token: 'test-admin', body: { brand: 'Chai Co', headline: 'x', url: 'http://bad', cpm_inr: 120, budget_inr: 5000 } })).status, 400);
  const camp = (await j('/admin/campaigns', { method: 'POST', token: 'test-admin', body: { brand: 'Chai Co', headline: 'Monsoon masala chai', url: 'https://chai.example', cpm_inr: 120, budget_inr: 5000, langs: ['hi'], surface: 'both' } })).body;
  assert.equal((await j('/sponsored?surface=reels&lang=ta')).body.item, null); // language targeting
  const sp = (await j('/sponsored?surface=stories&lang=hi')).body.item;
  assert.equal(sp.brand, 'Chai Co');
  for (let i = 0; i < 4; i++) await j(`/sponsored/${sp.id}/event`, { method: 'POST', body: { type: 'impression' } });
  await j(`/sponsored/${sp.id}/event`, { method: 'POST', body: { type: 'click' } });
  const cs = (await j('/admin/campaigns', { token: 'test-admin' })).body[0];
  assert.equal(cs.impressions, 4); assert.equal(cs.clicks, 1); assert.equal(cs.ctr, 25);
  await j(`/admin/campaigns/${camp.id}`, { method: 'PUT', token: 'test-admin', body: { status: 'paused' } });
  assert.equal((await j('/sponsored?surface=stories&lang=hi')).body.item, null);
  // boosts
  assert.equal((await j('/boosts', { method: 'POST', token: reader, body: { target_type: 'story', target_id: st.id, product: 'boost_1d', transaction_id: 'GPA.1' } })).status, 403); // not your post
  assert.equal((await j('/boosts', { method: 'POST', token: writer, body: { target_type: 'story', target_id: st.id, product: 'boost_7d', transaction_id: 'GPA.2' } })).status, 201);
  assert.equal((await j('/boosts', { method: 'POST', token: writer, body: { target_type: 'story', target_id: st.id, product: 'boost_1d', transaction_id: 'GPA.2' } })).status, 400); // reused purchase
  assert.equal((await j('/stories', { token: reader })).body.items[0].promoted, true);
  // ads + revenue
  await j('/ads/event', { method: 'POST', body: { type: 'interstitial' } });
  const rev = (await j('/admin/revenue', { token: 'test-admin' })).body;
  assert.equal(rev.sources.find((x) => x.id === 'boosts').inr, 249);
  assert.ok(rev.total_inr >= 249); assert.equal(rev.daily.length, 14);
  const cfg = (await j('/config')).body.monetization;
  assert.equal(cfg.ad_every_n_reels, 8);
});

test('vlogs, connected stories, saves, attention and brand deals', async () => {
  const login = async (phone, handle) => {
    const o = await j('/auth/otp/request', { method: 'POST', body: { phone } });
    const t = (await j('/auth/otp/verify', { method: 'POST', body: { phone, code: o.body.dev_code } })).body.token;
    await j('/me', { method: 'PUT', token: t, body: { handle, birth_year: 1994, city: 'Puri', lang: 'or' } });
    return t;
  };
  const me = await login('+919844444444', 'puri.traveller'), other = await login('+919855555555', 'someone.else');
  assert.equal((await j('/vlogs', { method: 'POST', token: me, body: { title: 'Puri trip', lang: 'or', duration_s: 20 } })).status, 400); // too short
  const vlog = (await j('/vlogs', { method: 'POST', token: me, body: { title: 'Puri in 2 days: full vlog', lang: 'or', duration_s: 720, chapters: [{ t: 300, title: 'Beach' }, { t: 0, title: 'Arrival' }] } })).body;
  assert.equal(vlog.chapters[0].title, 'Arrival'); // sorted
  const story = (await j('/stories', { method: 'POST', token: me, body: { title: 'Puri itinerary', topic: 'Travel', theme: 'lagoon', body: 'Day one: the temple at dawn, then the beach and chhena poda by the evening.' } })).body;
  const reel = (await j('/reels', { method: 'POST', token: me, body: { lang: 'or', duration: 30 } })).body;
  assert.equal((await j(`/reels/${reel.id}/links`, { method: 'PUT', token: other, body: { vlog_id: vlog.id } })).status, 403);
  const linked = (await j(`/reels/${reel.id}/links`, { method: 'PUT', token: me, body: { vlog_id: vlog.id, story_id: story.id } })).body.links;
  assert.equal(linked.vlog.title, 'Puri in 2 days: full vlog'); assert.equal(linked.story.title, 'Puri itinerary');
  const fr = (await j('/feed?langs=or', { token: other })).body.items.find((r) => r.id === reel.id);
  assert.equal(fr.links.vlog.id, vlog.id); assert.equal(fr.links.story.id, story.id);
  const st = (await j('/stories', { token: other })).body.items.find((x) => x.id === story.id);
  assert.equal(st.links.reel.id, reel.id); assert.equal(st.links.vlog.id, vlog.id);
  assert.equal((await j(`/vlogs/${vlog.id}`)).body.links.story.id, story.id);
  assert.equal((await j(`/stories/${story.id}`)).body.links.reel.id, reel.id);
  // external vlog link (e.g. YouTube) instead of a Jhalak vlog
  assert.equal((await j(`/reels/${reel.id}/links`, { method: 'PUT', token: me, body: { vlog_url: 'http://x' } })).status, 400);
  // attention events + saves
  await j(`/reels/${reel.id}/save`, { method: 'POST', token: other });
  for (const type of ['reel_complete', 'click_reel_vlog', 'click_reel_story', 'vlog_complete']) await j('/engage', { method: 'POST', body: { type, id: type === 'vlog_complete' ? vlog.id : reel.id } });
  assert.equal((await j('/engage', { method: 'POST', body: { type: 'bogus' } })).status, 400);
  // brand deal: create → apply → accept → submit → approve → paid
  const deal = (await j('/admin/deals', { method: 'POST', token: 'test-admin', body: { business: 'Sea View Hotel, Puri', title: 'Weekend stay feature', deliverables: '1 reel + 1 story', fee_inr: 4000, slots: 1, langs: ['or', 'en'], city: 'Puri' } })).body;
  assert.equal((await j('/deals?lang=ta')).body.items.length, 0);
  assert.equal((await j('/deals?lang=or&city=puri', { token: me })).body.items[0].business, 'Sea View Hotel, Puri');
  assert.equal((await j(`/deals/${deal.id}/apply`, { method: 'POST', token: me, body: { pitch: 'short' } })).status, 400);
  assert.equal((await j(`/deals/${deal.id}/apply`, { method: 'POST', token: me, body: { pitch: 'My Puri audience is 80% Odia families planning beach weekends.' } })).status, 201);
  const app0 = (await j(`/admin/deals/${deal.id}/applications`, { token: 'test-admin' })).body[0];
  assert.equal((await j(`/admin/applications/${app0.id}`, { method: 'POST', token: 'test-admin', body: { action: 'approve' } })).status, 400); // wrong order
  await j(`/admin/applications/${app0.id}`, { method: 'POST', token: 'test-admin', body: { action: 'accept', fee_inr: 4500 } });
  assert.equal((await j(`/deals/${deal.id}/apply`, { method: 'POST', token: other, body: { pitch: 'I would love to cover this hotel too.' } })).body.error, 'All slots for this deal are filled');
  assert.equal((await j(`/me/deals/${app0.id}/submit`, { method: 'POST', token: me, body: { content_ref: 'reel:999999' } })).status, 400);
  await j(`/me/deals/${app0.id}/submit`, { method: 'POST', token: me, body: { content_ref: `reel:${reel.id}` } });
  const reviewed = (await j(`/admin/deals/${deal.id}/applications`, { token: 'test-admin' })).body[0];
  assert.equal(reviewed.status, 'submitted'); assert.equal(reviewed.metrics.saves, 1);
  await j(`/admin/applications/${app0.id}`, { method: 'POST', token: 'test-admin', body: { action: 'approve' } });
  let att = (await j('/admin/attention', { token: 'test-admin' })).body;
  assert.equal(att.payouts_due_inr, 4500);
  await j(`/admin/applications/${app0.id}`, { method: 'POST', token: 'test-admin', body: { action: 'paid', payout_ref: 'UPI-REF-123' } });
  const mine = (await j('/me/deals', { token: me })).body.items[0];
  assert.equal(mine.status, 'paid'); assert.equal(mine.fee_inr, 4500); assert.equal(mine.payout_ref, 'UPI-REF-123');
  att = (await j('/admin/attention', { token: 'test-admin' })).body;
  assert.equal(att.completed_views, 2); assert.equal(att.clicks_reel_to_vlog, 1); assert.equal(att.clicks_reel_to_story, 1);
  assert.equal(att.reel_saves, 1); assert.ok(att.saves >= 1); assert.equal(att.payouts_paid_inr, 4500); assert.equal(att.connected_reels, 1); assert.equal(att.daily.length, 14);
  const rev = (await j('/admin/revenue', { token: 'test-admin' })).body;
  assert.equal(rev.sources.find((x) => x.id === 'deals').inr, 450);
});
