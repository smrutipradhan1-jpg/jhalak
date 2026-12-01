// Jhalak Pro via RevenueCat on phones; a labelled demo in the browser.
import { Capacitor } from '@capacitor/core';
import { Purchases } from '@revenuecat/purchases-capacitor';

const platform = Capacitor.getPlatform();
const native = platform === 'ios' || platform === 'android';
const KEY = { ios: import.meta.env.VITE_RC_IOS_KEY, android: import.meta.env.VITE_RC_ANDROID_KEY }[platform];
const listeners = new Set();
let pro = false, pkgs = {}, demoMem = false;
const emit = () => listeners.forEach((f) => f());
const fromInfo = (i) => { pro = !!i?.entitlements?.active?.pro; emit(); };
const demoPro = () => { try { return demoMem || localStorage.getItem('jhalak-pro') === '1'; } catch { return demoMem; } };

export const billing = {
  demo: !native || !KEY,
  async init(userId) {
    if (this.demo) return;
    await Purchases.configure({ apiKey: KEY, appUserID: userId ? String(userId) : undefined });
    await Purchases.addCustomerInfoUpdateListener(fromInfo);
    fromInfo((await Purchases.getCustomerInfo()).customerInfo);
    const list = (await Purchases.getOfferings()).current?.availablePackages || [];
    pkgs = { y: list.find((p) => p.identifier === '$rc_annual'), m: list.find((p) => p.identifier === '$rc_monthly') };
    emit();
  },
  onChange: (f) => listeners.add(f),
  isPro() { return this.demo ? demoPro() : pro; },
  price(plan, fallback) { return pkgs[plan]?.product?.priceString || fallback; },
  async buy(plan) {
    if (this.demo) { demoMem = true; try { localStorage.setItem('jhalak-pro', '1'); } catch {} emit(); return true; }
    if (!pkgs[plan]) throw new Error('Plan not available yet. Check your connection.');
    try { fromInfo((await Purchases.purchasePackage({ aPackage: pkgs[plan] })).customerInfo); return pro; }
    catch (e) { if (e?.userCancelled || e?.code === '1') return false; throw e; }
  },
  // One-time purchases: boosts (jhalak_boost_1d / jhalak_boost_7d) and tips (jhalak_tip_21 / 51 / 101 / 251).
  // Returns the store transaction id, which the server records so a purchase can't be reused.
  async buyConsumable(productId) {
    if (this.demo) return 'demo-' + Date.now();
    const { products } = await Purchases.getProducts({ productIdentifiers: [productId], type: 'NON_SUBSCRIPTION' });
    if (!products?.length) throw new Error('This item is not available yet. Check your connection.');
    try {
      const r = await Purchases.purchaseStoreProduct({ product: products[0] });
      return r.transaction?.transactionIdentifier || r.productIdentifier + '-' + Date.now();
    } catch (e) { if (e?.userCancelled || e?.code === '1') return null; throw e; }
  },
  async restore() { if (this.demo) return demoPro(); fromInfo((await Purchases.restorePurchases()).customerInfo); return pro; },
  resetDemo() { demoMem = false; try { localStorage.removeItem('jhalak-pro'); } catch {} emit(); },
};
