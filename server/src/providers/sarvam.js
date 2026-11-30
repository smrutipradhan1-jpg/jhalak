import { config } from '../config.js';
import { byCode } from '../../../shared/languages.js';
// Sarvam AI: one provider covering the 22 scheduled languages + Indian English.
// Endpoint/fields from Sarvam docs (speech-to-text: multipart POST with model + language_code;
// language_code "unknown" auto-detects). Real-time STT accepts audio up to 30 s; longer clips must
// use Sarvam's Batch API. Verify model names on docs.sarvam.ai before launch; they are env settings.
const BASE = 'https://api.sarvam.ai';

async function call(path, init) {
  const r = await fetch(BASE + path, { ...init, headers: { 'api-subscription-key': config.sarvam.key, ...(init.headers || {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Sarvam ${path} ${r.status}: ${body?.error?.message || JSON.stringify(body).slice(0, 200)}`);
  return body;
}

export const sarvam = {
  name: 'sarvam',
  supports: () => !!config.sarvam.key,
  async transcribe({ file, filename = 'clip.webm', mime = 'audio/webm', lang }) {
    const fd = new FormData();
    fd.append('file', new Blob([file], { type: mime }), filename);
    fd.append('model', config.sarvam.sttModel);
    fd.append('language_code', lang ? byCode(lang)?.bcp47 || 'unknown' : 'unknown');
    fd.append('with_timestamps', 'true');
    const b = await call('/speech-to-text', { method: 'POST', body: fd });
    const detected = b.language_code || null;
    const code = detected ? (byCodeFromBcp(detected) || lang || 'hi') : lang || 'hi';
    return { lang: code, detected: !lang, segments: toSegments(b), provider: 'sarvam' };
  },
  async translate({ lines, from, to }) {
    const out = [];
    for (const input of lines) {
      const b = await call('/translate', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ input, source_language_code: byCode(from)?.bcp47 || 'auto', target_language_code: byCode(to).bcp47, model: config.sarvam.translateModel }),
      });
      out.push(b.translated_text ?? input);
    }
    return out;
  },
};

import { LANGUAGES } from '../../../shared/languages.js';
function byCodeFromBcp(bcp) { return LANGUAGES.find((l) => l.bcp47 === bcp && l.code !== 'hinglish')?.code; }

// Turn Sarvam's transcript + timestamps into caption segments of up to ~6 words.
function toSegments(b) {
  const ts = b.timestamps;
  const words = ts?.words?.map((w, i) => ({ w, start: ts.start_time_seconds?.[i] ?? 0, end: ts.end_time_seconds?.[i] ?? 0 }));
  if (!words?.length) return [{ text: b.transcript || '', start: 0, end: 0, words: [] }];
  const segs = [];
  for (let i = 0; i < words.length; i += 6) {
    const chunk = words.slice(i, i + 6);
    segs.push({ text: chunk.map((x) => x.w).join(' '), start: chunk[0].start, end: chunk.at(-1).end, words: chunk });
  }
  return segs;
}
