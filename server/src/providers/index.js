import { config } from '../config.js';
import { mock } from './mock.js';
import { sarvam } from './sarvam.js';

const providers = { mock, sarvam };

// Picks the provider for a language: per-language override from the owner console, else the default.
export function providerFor(db, lang) {
  const row = lang ? db.prepare('SELECT provider, enabled FROM lang_settings WHERE code = ?').get(lang) : null;
  if (row && !row.enabled) { const e = new Error('This language is switched off in the owner console'); e.status = 403; throw e; }
  const name = row && row.provider !== 'auto' ? row.provider : config.captionProvider;
  const p = providers[name];
  if (!p || !p.supports(lang)) return mock;
  return p;
}
