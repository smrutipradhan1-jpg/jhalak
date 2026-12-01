// AdMob for free users: a full-screen ad after every N reels watched, and an optional
// rewarded ad that unlocks one watermark-free export. Pro members never see ads.
// On the web (demo) nothing is shown; the app behaves as if no ad was available.
import { Capacitor } from '@capacitor/core';

const platform = Capacitor.getPlatform();
const native = platform === 'ios' || platform === 'android';
const TEST = { interstitial: { android: 'ca-app-pub-3940256099942544/1033173712', ios: 'ca-app-pub-3940256099942544/4411468910' }, rewarded: { android: 'ca-app-pub-3940256099942544/5224354917', ios: 'ca-app-pub-3940256099942544/1712485313' } };
const env = import.meta.env;
const ids = {
  interstitial: (platform === 'ios' ? env.VITE_ADMOB_INTERSTITIAL_IOS : env.VITE_ADMOB_INTERSTITIAL_ANDROID) || TEST.interstitial[platform],
  rewarded: (platform === 'ios' ? env.VITE_ADMOB_REWARDED_IOS : env.VITE_ADMOB_REWARDED_ANDROID) || TEST.rewarded[platform],
};
const testing = env.VITE_ADS_TESTING !== 'false';
let AdMob = null, ready = false, seen = 0, lastAt = 0;
let cfg = { ads_enabled: true, ad_every_n_reels: 8, rewarded_export: true };

export const ads = {
  native,
  configure(c) { if (c) cfg = { ...cfg, ...c }; },
  async init() {
    if (!native) return;
    try {
      ({ AdMob } = await import('@capacitor-community/admob'));
      await AdMob.initialize({ initializeForTesting: testing });
      try { const i = await AdMob.requestConsentInfo(); if (i.isConsentFormAvailable && i.status === 'REQUIRED') await AdMob.showConsentForm(); } catch {}
      if (platform === 'ios') { try { const { status } = await AdMob.trackingAuthorizationStatus(); if (status === 'notDetermined') await AdMob.requestTrackingAuthorization(); } catch {} }
      ready = true; this.preload();
    } catch (e) { console.warn('[Jhalak] ads unavailable', e); }
  },
  async preload() {
    if (!ready) return;
    try { await AdMob.prepareInterstitial({ adId: ids.interstitial, isTesting: testing }); } catch {}
  },
  // Call when a reel becomes visible. Returns true if an ad was shown.
  async reelSeen(isPro, onShown) {
    if (!native || !ready || isPro || !cfg.ads_enabled) return false;
    seen++;
    if (seen < 3 || seen % Math.max(3, cfg.ad_every_n_reels) !== 0 || Date.now() - lastAt < 60e3) return false;
    try { await AdMob.showInterstitial(); lastAt = Date.now(); onShown?.('interstitial'); this.preload(); return true; } catch { this.preload(); return false; }
  },
  rewardedAvailable: () => native && ready && cfg.ads_enabled && cfg.rewarded_export,
  // Resolves true only if the person watched to the end.
  async rewarded(onShown) {
    if (!this.rewardedAvailable()) return false;
    try {
      await AdMob.prepareRewardVideoAd({ adId: ids.rewarded, isTesting: testing });
      const reward = await AdMob.showRewardVideoAd();
      onShown?.('rewarded');
      return !!reward;
    } catch { return false; }
  },
};
