import { config } from './config.js';
import { openDb } from './db.js';
import { createApp } from './app.js';

const db = openDb(config.dbPath);
// First start of a test server: fill it with the same sample content as the demo app.
if (config.seedSampleData && db.prepare('SELECT COUNT(*) n FROM users').get().n === 0) {
  await import('./seed.js');
  console.log('Loaded sample data (SEED_SAMPLE_DATA=true)');
}
if (config.otpShowCode) console.warn('WARNING: OTP_SHOW_CODE=true. Login codes are shown in the app. Testing only.');
createApp(db).listen(config.port, () => console.log(`Jhalak API on :${config.port} (captions: ${config.captionProvider})`));
