// Renders the finished reel on the device: video/scene + burned-in captions + watermark,
// with Smart Cut ranges skipped. Uses canvas.captureStream + MediaRecorder (Android WebView,
// iOS 14.5+ WKWebView, desktop browsers). Output is MP4 where supported, otherwise WebM.
import { Capacitor } from '@capacitor/core';
import { SCENES } from './scenes.js';
import { toSource, cutLength } from '../../shared/smart.js';
import { fontFor, byCode } from '../../shared/languages.js';

export const canExport = () => typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;

function pickMime() {
  for (const m of ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']) {
    if (MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return '';
}

// Wraps text into lines that fit `max` pixels.
function wrap(c, words, max) {
  const lines = [[]];
  for (let i = 0; i < words.length; i++) {
    const test = [...lines.at(-1), words[i]].join(' ');
    if (lines.at(-1).length && c.measureText(test).width > max) lines.push([]);
    lines.at(-1).push(i);
  }
  return lines;
}

export function drawCaption(c, W, H, text, hl, style, lang) {
  if (!text) return;
  const size = Math.round(W * 0.066), words = text.split(' '), rtl = !!byCode(lang)?.rtl;
  c.save();
  c.font = `700 ${size}px ${fontFor(lang)}`;
  c.textBaseline = 'middle';
  c.direction = rtl ? 'rtl' : 'ltr';
  const lines = wrap(c, words, W * 0.84), lh = size * 1.35, y0 = H * 0.5 - ((lines.length - 1) * lh) / 2;
  if (style === 'stk') { c.translate(W / 2, H / 2); c.rotate(-0.035); c.translate(-W / 2, -H / 2); }
  lines.forEach((idx, li) => {
    const parts = idx.map((i) => words[i]), full = parts.join(' '), tw = c.measureText(full).width, y = y0 + li * lh;
    let x = (W - tw) / 2;
    if (style === 'box' || style === 'stk') {
      c.fillStyle = style === 'box' ? 'rgba(0,0,0,.78)' : '#fff1d6';
      c.fillRect(x - size * 0.25, y - lh / 2, tw + size * 0.5, lh);
    }
    const order = rtl ? [...idx].reverse() : idx;
    for (const i of order) {
      const w = words[i], ww = c.measureText(w).width, sp = c.measureText(' ').width, on = i === hl;
      if (style === 'pop') { c.lineWidth = size * 0.18; c.strokeStyle = '#000'; c.lineJoin = 'round'; c.strokeText(w, rtl ? x + ww : x, y); c.fillStyle = on ? '#ff9f1c' : '#fff'; }
      else if (style === 'box') c.fillStyle = on ? '#ff9f1c' : '#fff';
      else { if (on) { c.fillStyle = '#ff9f1c'; c.fillRect(x - 2, y - lh / 2, ww + 4, lh); } c.fillStyle = '#1b0f05'; }
      c.textAlign = rtl ? 'right' : 'left';
      c.fillText(w, rtl ? x + ww : x, y);
      x += ww + sp;
    }
  });
  c.restore();
}

function drawWatermark(c, W, H) {
  const s = Math.round(W * 0.034);
  c.save();
  c.font = `800 ${s}px 'Baloo 2', sans-serif`;
  const tw = c.measureText('jhalak').width, pad = s * 0.4, bx = W - tw - s * 2.4, by = H - s * 2.6;
  c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(bx, by, tw + s * 1.8, s * 1.6);
  const g = c.createLinearGradient(bx + pad, 0, bx + pad + s * 0.8, 0); g.addColorStop(0, '#ff9f1c'); g.addColorStop(1, '#e5197a');
  c.fillStyle = g; c.fillRect(bx + pad, by + s * 0.4, s * 0.8, s * 0.8);
  c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText('jhalak', bx + pad + s * 1.1, by + s * 0.8);
  c.restore();
}

// Returns the caption segment + highlighted word index at a source time.
export function captionAt(segments, t) {
  const seg = segments.find((s, i) => t >= s.start - 0.15 && t < (segments[i + 1]?.start ?? Infinity) - 0.15 && t <= s.end + 1.2);
  if (!seg) return { text: '', hl: -1 };
  const ws = (seg.words || []).filter((w) => !w.filler);
  const hl = ws.findIndex((w) => t >= w.start && t <= w.end + 0.1);
  return { text: seg.text, hl: hl >= 0 ? hl : t > seg.end ? -1 : 0 };
}

export async function renderReel({ video, scene, duration, cuts, segments, style, lang, watermark, quality, fps = 30, onProgress }) {
  const W = quality === 1080 ? 1080 : 720, H = Math.round((W * 16) / 9);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const stream = cv.captureStream(fps);
  let audioCtx;
  if (video) {
    try {
      audioCtx = new AudioContext();
      const src = audioCtx.createMediaElementSource(video), dest = audioCtx.createMediaStreamDestination();
      src.connect(dest); src.connect(audioCtx.destination);
      dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    } catch (e) { console.warn('audio capture unavailable', e); }
  }
  const mime = pickMime();
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: quality === 1080 ? (fps === 60 ? 12e6 : 8e6) : 4e6 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));
  const total = duration - cutLength(cuts);
  if (video) { video.muted = false; video.currentTime = toSource(0, cuts); await video.play(); }
  rec.start(250);
  const t0 = performance.now();
  await new Promise((resolve) => {
    const tick = () => {
      const et = (performance.now() - t0) / 1000;
      if (et >= total) return resolve();
      const st = toSource(et, cuts);
      if (video) {
        if (Math.abs(video.currentTime - st) > 0.25) video.currentTime = st; // jump over cut ranges
        const vw = video.videoWidth || W, vh = video.videoHeight || H, k = Math.max(W / vw, H / vh);
        c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
        c.drawImage(video, (W - vw * k) / 2, (H - vh * k) / 2, vw * k, vh * k);
      } else SCENES[scene](c, W, H, st);
      const cap = captionAt(segments, st);
      drawCaption(c, W, H, cap.text, cap.hl, style, lang);
      if (watermark) drawWatermark(c, W, H);
      onProgress?.(et / total);
      requestAnimationFrame(tick);
    };
    tick();
  });
  rec.stop();
  await done;
  if (video) { video.pause(); video.muted = true; }
  audioCtx?.close();
  return new Blob(chunks, { type: (mime || 'video/webm').split(';')[0] });
}

// Saves to the phone and opens the share sheet (WhatsApp, Instagram, YouTube...).
export async function saveAndShare(blob) {
  if (!Capacitor.isNativePlatform()) return { url: URL.createObjectURL(blob), native: false };
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');
  const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
  const name = `jhalak-${Date.now()}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
  const { uri } = await Filesystem.writeFile({ path: name, data: b64, directory: Directory.Cache });
  await Share.share({ title: 'My Jhalak reel', files: [uri] });
  return { uri, native: true };
}
