# How Jhalak makes money

Jhalak 1.2 has five income streams. Each is switched on and tuned from the owner console (**Pricing, ads and rules**, **Sponsored**, **Revenue**). None of the money passes through the app: the stores, AdMob and your brand customers pay your company's bank account.

| # | Stream | Who pays | How it reaches you | Typical share of revenue |
|---|---|---|---|---|
| 1 | **Jhalak Pro** subscription (₹99/month, ₹699/year): no ads, no watermark, all Bhasha Bridge languages, AI dub, **full Pro-only stories** | Viewers and creators | Google Play / Apple pay monthly, minus 15% | Largest at scale |
| 2 | **AdMob ads** for free users: a full-screen ad after every 8 reels, plus an optional "watch an ad for a watermark-free export" | Advertisers via Google | AdMob pays monthly once you pass the threshold | Steady, grows with users |
| 3 | **Sponsored posts** sold directly to brands: cards in the reels and Stories feeds, targeted by language and city | Local and national brands | You invoice the brand (impressions × CPM) | Highest margin: no middleman |
| 4 | **Boosts**: creators pay to promote a reel or story (₹49 for 1 day, ₹249 for 7 days); labelled "Promoted" | Creators | In-app purchase via the stores, paid monthly minus 15% | Grows with creator count |
| 5 | **Tips** to creators (₹21–₹251) from reels and stories; the creator keeps 90% | Fans | In-app purchase via the stores; you pay creators out | Small, builds loyalty |

The **Revenue** page in the console shows all five for the last 30 days, with a daily chart.

## 1. Subscriptions and Pro-only stories
- Store products: `jhalak_pro_monthly` and `jhalak_pro_yearly` (auto-renewing, 7-day trial). In RevenueCat, attach both to entitlement **`pro`**, in the default offering as `$rc_monthly` and `$rc_annual`.
- Point RevenueCat → Integrations → Webhooks at `https://YOUR-API/webhooks/revenuecat` with the `REVENUECAT_WEBHOOK_AUTH` value. That keeps `pro_until` on the server current, which is how the server decides who can read Pro-only stories.
- Writers tick **Pro readers only** when publishing. Free readers see the first 30% (console setting `premium_preview_pct`) and an **Unlock with Pro** button. The server cuts the text, so it can't be bypassed in the app.
- Consider a writer revenue-share programme later (e.g. a monthly pool split by Pro reads). It isn't built yet. Decide the terms with your lawyer first.

## 2. AdMob
1. Create the Android and iOS apps in AdMob, then one **Interstitial** and one **Rewarded** ad unit for each.
2. Replace Google's test **app IDs**:
   - Android: `app/android/app/src/main/AndroidManifest.xml` (`com.google.android.gms.ads.APPLICATION_ID`)
   - iOS: `app/ios/App/App/Info.plist` (`GADApplicationIdentifier`)
3. Set the ad unit IDs as GitHub variables or in `app/.env`: `VITE_ADMOB_INTERSTITIAL_ANDROID`, `VITE_ADMOB_INTERSTITIAL_IOS`, `VITE_ADMOB_REWARDED_ANDROID` and `VITE_ADMOB_REWARDED_IOS`. Set `VITE_ADS_TESTING=false` only for the store release.
4. In AdMob → Privacy & messaging, create the GDPR consent message. The app shows it automatically, and on iPhone it asks for tracking permission.
5. Tune the ad frequency in the console. Pro members never see ads.

## 3. Sponsored posts (direct brand deals)
- Sell packages to local brands (sweet shops, coaching centres, seed companies, wedding studios). A good starting rate in India is **₹80–₹200 CPM**, depending on city and language.
- In the console's **Sponsored** page, add the brand, headline, button text, link, where to show it (reels, Stories or both), target languages and cities, the CPM and the budget.
- The app shows one Sponsored card per feed load, after every 6 posts (`sponsored_every_n`), to free users only, labelled "Sponsored". Impressions and clicks are counted, and the campaign stops by itself when the budget is spent.
- Invoice the brand from the "Spent" column. Charge GST, and keep the console's numbers as your delivery proof.
- India's advertising rules (ASCI) require ads to be clearly labelled. Don't remove the "Sponsored" label.

## 4. Boosts
- Store products (consumable, non-subscription): `jhalak_boost_1d` (₹49) and `jhalak_boost_7d` (₹249). Create them in Play Console and App Store Connect, and add them to RevenueCat.
- After a purchase, the app calls `POST /boosts` with the store transaction ID. The server checks that the post belongs to the buyer and that the transaction hasn't been used before, then ranks the post higher (reels ×3, stories pinned on top) and labels it "Promoted".
- The prices shown in the app come from the console. Keep them equal to the store prices.

## 5. Tips
- Store products (consumable): `jhalak_tip_21`, `jhalak_tip_51`, `jhalak_tip_101` and `jhalak_tip_251`.
- Both stores require tips to digital creators to use their in-app billing, so the app doesn't use UPI for tips on phones.
- You pay creators their 90% yourself (monthly, by bank transfer). Collect creator KYC (PAN, bank details) first, and check TDS and GST with your accountant.

## Test products in the stores
- **Google Play:** add your Gmail under License testing; test purchases are free.
- **App Store:** use Sandbox testers.
- In the test APK and IPA (demo builds), every purchase is simulated and no money moves.

## Ideas for later
- Creator subscriptions ("Supporters", paying a favourite creator monthly), with a platform share.
- A brand-collaboration marketplace, where brands brief creators and you take a commission.
- A self-serve ads dashboard, so brands buy Sponsored posts without you.
- Regional festival packs (premium templates) as one-time purchases.
