// Editing intelligence shared by the app and the server: transcripts, Smart Cut and Hook Check.
import { byCode, FILLERS } from './languages.js';

// A realistic demo transcript: a slow start, a filler word and a long pause, with word timings.
export function sampleTranscript(code) {
  const l = byCode(code) || byCode('hinglish');
  const W = 0.62;
  let t = 0.9; // creator takes a moment before speaking
  const segments = l.sample.map((text, i) => {
    const words = [];
    if (i === 1) { words.push({ w: 'umm', start: +t.toFixed(2), end: +(t + 0.5).toFixed(2), filler: true }); t += 0.6; }
    for (const w of text.split(' ')) { words.push({ w, start: +t.toFixed(2), end: +(t + W - 0.05).toFixed(2) }); t += W; }
    t += i === 0 ? 1.6 : 0.45; // long pause after the greeting
    const spoken = words.filter((x) => !x.filler);
    return { text, start: spoken[0].start, end: spoken.at(-1).end, words };
  });
  return { lang: l.code, segments, duration: +(t + 1.1).toFixed(2), provider: 'sample' };
}

export const isFiller = (w) => FILLERS.includes(String(w).toLowerCase().replace(/[^\p{L}]/gu, ''));

// Ranges to remove: silences longer than 0.6 s (keeping 0.15 s of breath) and filler words.
export function smartCuts(tr) {
  const cuts = [];
  const words = tr.segments.flatMap((s) => s.words || []);
  let prev = 0;
  for (const w of words) {
    if (w.start - prev > 0.6) cuts.push({ start: +(prev + 0.15).toFixed(2), end: +(w.start - 0.15).toFixed(2), kind: 'silence' });
    if (w.filler || isFiller(w.w)) cuts.push({ start: w.start, end: w.end, kind: 'filler', word: w.w });
    prev = Math.max(prev, w.end);
  }
  if (tr.duration - prev > 0.6) cuts.push({ start: +(prev + 0.3).toFixed(2), end: tr.duration, kind: 'silence' });
  return cuts.filter((c) => c.end - c.start > 0.05);
}

export const cutLength = (cuts) => cuts.reduce((a, c) => a + (c.end - c.start), 0);

// Edited time -> source time, skipping removed ranges.
export function toSource(t, cuts) {
  let s = t;
  for (const c of [...cuts].sort((a, b) => a.start - b.start)) { if (s >= c.start) s += c.end - c.start; else break; }
  return s;
}

// Scores the first seconds of a reel, the part that decides whether viewers keep watching.
export function hookCheck({ segments, cuts = [], duration, extraLangs = 0 }) {
  const firstWord = segments.flatMap((s) => s.words || []).find((w) => !w.filler && !cuts.some((c) => w.start >= c.start && w.end <= c.end));
  const removedBefore = firstWord ? cuts.filter((c) => c.end <= firstWord.start).reduce((a, c) => a + c.end - c.start, 0) : 0;
  const speechAt = firstWord ? firstWord.start - removedBefore : 99;
  const len = duration - cutLength(cuts);
  const firstLineWords = segments[0]?.text.split(' ').length || 0;
  const checks = [
    { id: 'fast', label: 'You speak in the first half second', ok: speechAt <= 0.5, weight: 30, tip: 'Run Smart Cut to trim the quiet start.' },
    { id: 'caption', label: 'Caption on screen from the first second', ok: (segments[0]?.start ?? 99) - removedBefore <= 1, weight: 20, tip: 'Start talking sooner or add a title caption.' },
    { id: 'short', label: 'Opening line is 6 words or fewer', ok: firstLineWords <= 6, weight: 15, tip: 'Shorten the first caption line.' },
    { id: 'length', label: 'Length between 7 and 30 seconds', ok: len >= 7 && len <= 30, weight: 20, tip: len < 7 ? 'Add a little more.' : 'Trim to 30 s or less for best completion.' },
    { id: 'reach', label: 'Captions in 2+ extra languages', ok: extraLangs >= 2, weight: 15, tip: 'Add Bhasha Bridge languages to reach more states.' },
  ];
  return { score: checks.reduce((a, c) => a + (c.ok ? c.weight : 0), 0), checks, length: +len.toFixed(1) };
}

// Sample audience peaks by language (replace with real analytics once live).
export const PEAK_HOURS = { default: ['7–9 pm', '1–2 pm'], ta: ['8–10 pm', '6–7 am'], te: ['8–10 pm', '1–2 pm'], bn: ['7–9 pm', '10–11 pm'], ml: ['8–10 pm', '6–7 am'], mr: ['8–10 pm', '1–2 pm'], gu: ['9–11 pm', '1–2 pm'], pa: ['8–10 pm', '7–8 am'], ur: ['9–11 pm', '1–2 pm'] };
