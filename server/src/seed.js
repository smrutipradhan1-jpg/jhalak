// Fills the database with clearly fake sample data so the owner console has something to show.
import { config } from './config.js';
import { openDb } from './db.js';

const db = openDb(config.dbPath);
const t = Date.now(), H = 3600e3;
const creators = [
  ['meera.draws', 'Pune', 'mr', 'rangoli'], ['gully.legends', 'Chennai', 'ta', 'cricket'], ['baarish.wali.chai', 'Kolkata', 'bn', 'chai'],
  ['shaadi.diaries.hyd', 'Hyderabad', 'te', 'shaadi'], ['dilli.ki.didi', 'Delhi', 'hi', 'chai'], ['amdavadi.bites', 'Ahmedabad', 'gu', 'chai'],
  ['kochi.kitchen', 'Kochi', 'ml', 'chai'], ['bengaluru.beats', 'Bengaluru', 'kn', 'shaadi'], ['amritsar.vibes', 'Amritsar', 'pa', 'cricket'],
  ['bhubaneswar.art', 'Bhubaneswar', 'or', 'rangoli'], ['lucknow.adab', 'Lucknow', 'ur', 'chai'], ['guwahati.tea', 'Guwahati', 'as', 'chai'],
];
const ins = db.prepare('INSERT OR IGNORE INTO users (phone, handle, name, city, lang, birth_year, verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
creators.forEach(([h, c, l], i) => ins.run('+9190000000' + String(i).padStart(2, '0'), h, h, c, l, 1998, i < 4 ? 1 : 0, t - (40 - i) * 24 * H));
const uid = (h) => db.prepare('SELECT id FROM users WHERE handle = ?').get(h).id;
const reel = db.prepare('INSERT INTO reels (user_id, scene, lang, description, audio, city, captions, duration, likes, views, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
let n = 0;
for (let d = 0; d < 14; d++) for (const [h, c, l, s] of creators) {
  if ((d + h.length) % 3) continue;
  reel.run(uid(h), s, l, 'Sample reel ' + ++n, 'Original audio', c, JSON.stringify({ [l]: ['…'] }), 15, Math.floor(Math.random() * 5000), 20000, t - d * 24 * H - n * 60e3);
}
const reels = db.prepare('SELECT id FROM reels').all().map((r) => r.id);
const rep = db.prepare('INSERT INTO reports (reel_id, reason, details, created_at) VALUES (?, ?, ?, ?)');
[['spam', 'Same video posted 5 times'], ['misinformation', 'Claims tea cures fever'], ['copyright', 'Uses my song without credit'], ['harassment', 'Mocking a classmate'], ['impersonation_or_morphed', 'Pretending to be a cricketer']]
  .forEach(([r, dd], i) => rep.run(reels[i * 3], r, dd, t - (i + 1) * 2 * H));
const g = db.prepare('INSERT INTO grievances (ticket, email, category, subject, body, created_at, acked_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
g.run('JH-SAMPLE-001', 'user1@example.com', 'content_removal', 'My photo used without consent', 'Please remove reel #12', t - 30 * H, t - 20 * H, 'acknowledged');
g.run('JH-SAMPLE-002', 'user2@example.com', 'account', 'Locked out after changing SIM', '', t - 5 * H, null, 'received');
g.run('JH-SAMPLE-003', 'user3@example.com', 'impersonation', 'Fake account using my name', '', t - 26 * H, null, 'received');
const sub = db.prepare('INSERT INTO subscriptions (user_id, product, event, price_inr, store, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
for (let i = 0; i < 40; i++) sub.run(null, i % 3 ? 'jhalak_pro_monthly' : 'jhalak_pro_yearly', 'INITIAL_PURCHASE', i % 3 ? 99 : 699, i % 4 ? 'PLAY_STORE' : 'APP_STORE', t + 30 * 24 * H, t - i * 15 * H);
db.prepare('UPDATE users SET pro_until = ? WHERE id IN (SELECT id FROM users LIMIT 3)').run(t + 20 * 24 * H);
const story = db.prepare('INSERT INTO stories (user_id, title, topic, theme, body, likes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
[['meera.draws', 'The quiet road to the first light', 'Travel', 'sunrise'], ['baarish.wali.chai', 'A monsoon kitchen, three generations', 'Food', 'lagoon'],
 ['kochi.kitchen', 'Sulaimani and the art of waiting', 'Food', 'orchid'], ['bhubaneswar.art', 'Painting the jhoti before dawn', 'Culture', 'paper'],
 ['bengaluru.beats', 'Why I left my desk job for music', 'Personal', 'night']].forEach(([h, title, topic, theme], i) =>
  story.run(uid(h), title, topic, theme, 'Sample story text for the owner console. '.repeat(12), 200 + i * 150, t - i * 9 * H));
const sid = db.prepare('SELECT id FROM stories ORDER BY id LIMIT 1 OFFSET 4').get().id;
db.prepare('INSERT INTO story_reports (story_id, reason, details, created_at) VALUES (?, ?, ?, ?)').run(sid, 'misinformation', 'Claims about a company that are not true', t - 3 * H);
const camp = db.prepare('INSERT INTO campaigns (brand, headline, body, cta, url, surface, langs, cities, cpm_inr, budget_inr, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
camp.run('Chai Point Co.', 'Monsoon masala chai, delivered in 20 minutes', 'First order ₹49.', 'Order now', 'https://example.com/chai', 'both', '[]', '[]', 120, 60000, 'active', t - 10 * 24 * H);
camp.run('Kisan Seeds', 'Short-duration paddy for the coming season', 'Certified seed, delivered to your village.', 'See varieties', 'https://example.com/seeds', 'stories', '["or","bn","as"]', '[]', 90, 25000, 'active', t - 6 * 24 * H);
const cst = db.prepare('INSERT OR REPLACE INTO campaign_stats (campaign_id, day, impressions, clicks) VALUES (?, ?, ?, ?)');
for (let d = 0; d < 10; d++) { const day = new Date(t - d * 24 * H).toISOString().slice(0, 10); cst.run(1, day, 9000 + d * 400, 120 + d * 3); if (d < 6) cst.run(2, day, 5200 + d * 300, 110 + d * 4); }
const ads = db.prepare('INSERT OR REPLACE INTO ad_stats (day, type, n) VALUES (?, ?, ?)');
for (let d = 0; d < 14; d++) { const day = new Date(t - d * 24 * H).toISOString().slice(0, 10); ads.run(day, 'interstitial', 11000 + d * 250); ads.run(day, 'rewarded', 1400 + d * 40); }
const boost = db.prepare('INSERT INTO boosts (user_id, target_type, target_id, product, price_inr, transaction_id, starts_at, ends_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
for (let i = 0; i < 30; i++) boost.run(uid(creators[i % creators.length][0]), 'story', 1 + (i % 5), i % 4 ? 'boost_1d' : 'boost_7d', i % 4 ? 49 : 249, 'sample-tx-' + i, t - i * 20 * H, t - i * 20 * H + (i % 4 ? 1 : 7) * 24 * H);
const tip = db.prepare('INSERT INTO tips (from_user, to_user, amount_inr, upi_ref, created_at) VALUES (?, ?, ?, ?, ?)');
for (let i = 0; i < 60; i++) tip.run(uid(creators[(i + 1) % creators.length][0]), uid(creators[i % creators.length][0]), [21, 51, 101, 251][i % 4], 'sample', t - i * 9 * H);
const cm = db.prepare('INSERT INTO story_comments (story_id, user_id, body, created_at) VALUES (?, ?, ?, ?)');
const c1 = cm.run(1, uid('gully.legends'), 'Which road was this? I want to try it next month.', t - 5 * H).lastInsertRowid;
const c2 = cm.run(2, uid('amritsar.vibes'), 'Earn ₹50,000 a day from home, DM me now!!!', t - 9 * H).lastInsertRowid;
db.prepare('UPDATE stories SET comments = 1 WHERE id IN (1, 2)').run();
db.prepare('INSERT INTO comment_reports (comment_id, reason, created_at) VALUES (?, ?, ?)').run(c2, 'spam', t - 8 * H);
const vl = db.prepare('INSERT INTO vlogs (user_id, title, description, lang, scene, duration_s, chapters, views, completes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
const v1 = vl.run(uid('bhubaneswar.art'), 'Puri in 2 days: full travel vlog', 'Temple, beach, food and where to stay.', 'or', 'rangoli', 1140, JSON.stringify([{ t: 0, title: 'Arriving in Puri' }, { t: 240, title: 'Jagannath temple at dawn' }, { t: 610, title: 'Golden beach' }, { t: 905, title: 'Chhena poda and dinner' }]), 4200, 1630, t - 3 * 24 * H).lastInsertRowid;
vl.run(uid('kochi.kitchen'), 'A day in a Kochi kitchen', 'Breakfast to sulaimani.', 'ml', 'chai', 960, JSON.stringify([{ t: 0, title: 'Appam at 6 am' }, { t: 480, title: 'Fish curry' }]), 2100, 880, t - 5 * 24 * H);
const pr = db.prepare("SELECT id FROM reels WHERE user_id = ? ORDER BY id LIMIT 1").get(uid('bhubaneswar.art'));
const ps = db.prepare("INSERT INTO stories (user_id, title, topic, theme, body, created_at) VALUES (?, 'Puri in 48 hours: the complete itinerary', 'Travel', 'lagoon', ?, ?)").run(uid('bhubaneswar.art'), 'Day one starts at the temple before sunrise. '.repeat(20), t - 3 * 24 * H).lastInsertRowid;
if (pr) { db.prepare('UPDATE reels SET vlog_id = ?, story_id = ? WHERE id = ?').run(v1, ps, pr.id); db.prepare('UPDATE stories SET reel_id = ?, vlog_id = ? WHERE id = ?').run(pr.id, v1, ps); db.prepare('UPDATE vlogs SET reel_id = ?, story_id = ? WHERE id = ?').run(pr.id, ps, v1); }
const eg = db.prepare('INSERT OR REPLACE INTO engagement (day, type, n) VALUES (?, ?, ?)');
for (let d = 0; d < 14; d++) { const day = new Date(t - d * 24 * H).toISOString().slice(0, 10); eg.run(day, 'reel_complete', 5200 - d * 120); eg.run(day, 'vlog_complete', 380 - d * 9); eg.run(day, 'click_reel_vlog', 610 - d * 15); eg.run(day, 'click_reel_story', 340 - d * 8); }
const rs = db.prepare('INSERT OR IGNORE INTO reel_saves (user_id, reel_id, created_at) VALUES (?, ?, ?)');
for (let i = 0; i < 40; i++) rs.run(1 + (i % 12), 1 + (i % 20), t - i * 5 * H);
const dl = db.prepare('INSERT INTO deals (business, title, brief, deliverables, fee_inr, slots, langs, city, deadline, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
const d1 = dl.run('Sea View Hotel, Puri', 'Weekend stay feature', 'Show our sea-facing rooms and breakfast. Stay for 2 nights is included.', '1 reel + 1 story', 4000, 2, '["or","en","hi"]', 'Puri', t + 14 * 24 * H, t - 2 * 24 * H).lastInsertRowid;
dl.run('Amma Mess, Chennai', 'Try our new thali', 'Honest review of our Sunday thali.', '1 reel', 1500, 3, '["ta"]', 'Chennai', t + 10 * 24 * H, t - 24 * H);
dl.run('Green Acre Farms', 'Farm-to-home vegetables', 'Visit the farm, show the harvest and delivery.', '1 vlog + 1 story', 9000, 1, '["or","bn","hi"]', '', t + 20 * 24 * H, t - 4 * 24 * H);
const da = db.prepare('INSERT INTO deal_applications (deal_id, user_id, pitch, status, fee_inr, content_ref, payout_ref, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
da.run(d1, uid('bhubaneswar.art'), 'My Odia travel audience plans weekend trips to Puri.', 'submitted', 4000, pr ? 'reel:' + pr.id : null, null, t - 40 * H, t - 3 * H);
da.run(d1, uid('guwahati.tea'), 'I can bring an Assamese family audience.', 'applied', null, null, null, t - 20 * H, t - 20 * H);
da.run(d1 + 1, uid('gully.legends'), 'Chennai food lovers follow my reels.', 'paid', 1500, null, 'UPI-SAMPLE-881', t - 9 * 24 * H, t - 2 * 24 * H);
console.log('Seeded sample data:', db.prepare('SELECT COUNT(*) n FROM reels').get().n, 'reels');
