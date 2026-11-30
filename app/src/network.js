// Network-aware video quality. Phones don't reliably tell apps "this is 5G" (Android needs
// phone-state permission, iOS never says), so Jhalak measures real throughput and picks a tier.
// 5G-class speed (or fast Wi-Fi) unlocks 1080p playback, deeper preloading and 60 fps export.
import { Capacitor } from '@capacitor/core';

export const TIERS = {
  saver:    { id: 'saver',    badge: '2G', name: 'Data saver', res: 240,  preload: 0, dpr: 1,   note: 'Lowest data use: 240p, nothing preloaded' },
  standard: { id: 'standard', badge: '4G', name: 'Standard',   res: 720,  preload: 1, dpr: 1.5, note: '720p, preloads the next reel' },
  high:     { id: 'high',     badge: '5G', name: 'High',       res: 1080, preload: 3, dpr: 2,   note: '1080p, preloads 3 reels, 60 fps export' },
};
const HIGH_MBPS = 40, STANDARD_MBPS = 4; // thresholds on measured download speed

const state = { type: 'unknown', mbps: null, saveData: false, measuredAt: 0 };
const listeners = new Set();
const emit = () => listeners.forEach((f) => f(state));
export const onNetworkChange = (f) => listeners.add(f);
export const networkState = () => ({ ...state });

function readBrowser() {
  const c = navigator.connection;
  if (!c) return;
  state.saveData = !!c.saveData;
  if (state.type === 'unknown' && c.type) state.type = c.type === 'wifi' || c.type === 'ethernet' ? 'wifi' : c.type === 'cellular' ? 'cellular' : state.type;
  state.effective = c.effectiveType; // 'slow-2g' | '2g' | '3g' | '4g' (browsers cap here; 5G also reports '4g')
  state.downlink = c.downlink;       // Mbps estimate, capped at 10 by browsers
}

// Times a download from the server's /speedtest endpoint (256 KB warm-up, then 1.5 MB).
export async function measure(apiBase) {
  if (!apiBase) return null;
  try {
    await fetch(`${apiBase}/speedtest?kb=64`, { cache: 'no-store' });
    const kb = state.type === 'cellular' ? 768 : 1536, t0 = performance.now();
    const r = await fetch(`${apiBase}/speedtest?kb=${kb}`, { cache: 'no-store' });
    const bytes = (await r.arrayBuffer()).byteLength, secs = (performance.now() - t0) / 1000;
    state.mbps = +((bytes * 8) / 1e6 / Math.max(secs, 0.01)).toFixed(1);
    state.measuredAt = Date.now();
    emit();
    return state.mbps;
  } catch { return null; }
}

export async function initNetwork(apiBase) {
  readBrowser();
  if (Capacitor.isNativePlatform()) {
    const { Network } = await import('@capacitor/network');
    const s = await Network.getStatus();
    state.type = s.connected ? s.connectionType : 'none';
    Network.addListener('networkStatusChange', (n) => { state.type = n.connected ? n.connectionType : 'none'; state.mbps = null; emit(); measure(apiBase); });
  } else {
    navigator.connection?.addEventListener?.('change', () => { readBrowser(); emit(); });
  }
  emit();
  measure(apiBase);
}

// What "Auto" resolves to right now, and why.
export function autoTier() {
  if (state.type === 'none') return { tier: TIERS.saver, why: 'Offline' };
  if (state.saveData) return { tier: TIERS.saver, why: 'Phone data saver is on' };
  if (state.mbps != null) {
    if (state.mbps >= HIGH_MBPS) return { tier: TIERS.high, why: `${state.mbps} Mbps measured (5G-class)` };
    if (state.mbps >= STANDARD_MBPS) return { tier: TIERS.standard, why: `${state.mbps} Mbps measured (4G-class)` };
    return { tier: TIERS.saver, why: `${state.mbps} Mbps measured (slow)` };
  }
  if (['slow-2g', '2g', '3g'].includes(state.effective)) return { tier: TIERS.saver, why: `${state.effective.toUpperCase()} connection` };
  if (state.type === 'wifi') return { tier: TIERS.high, why: 'Wi-Fi' };
  return { tier: TIERS.standard, why: state.effective ? '4G or faster' : 'Not measured yet' };
}
export const resolveTier = (pref) => (pref && pref !== 'auto' && TIERS[pref] ? { tier: TIERS[pref], why: 'Chosen by you' } : autoTier());

// Picks the best rendition at or below the tier's resolution from { "240": url, "720": url, ... }.
export function pickVideo(videos, res) {
  if (!videos) return null;
  const keys = Object.keys(videos).map(Number).filter((n) => n).sort((a, b) => a - b);
  if (!keys.length) return videos.orig || Object.values(videos)[0] || null;
  const fit = keys.filter((k) => k <= res).at(-1) ?? keys[0];
  return videos[fit];
}
