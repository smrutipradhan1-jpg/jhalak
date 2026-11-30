import { config } from './config.js';
import { openDb } from './db.js';
import { createApp } from './app.js';

const db = openDb(config.dbPath);
createApp(db).listen(config.port, () => console.log(`Jhalak API on :${config.port} (captions: ${config.captionProvider})`));
