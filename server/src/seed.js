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
console.log('Seeded sample data:', db.prepare('SELECT COUNT(*) n FROM reels').get().n, 'reels');
