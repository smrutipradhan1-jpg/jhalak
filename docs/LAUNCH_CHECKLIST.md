# Launch checklist

## Accounts and company
- [ ] Company registered, with a bank account and GST registration
- [ ] Domain (e.g. jhalak.in) and email (support@, grievance@, legal@)
- [ ] Google Play Console ($25 once), Apple Developer ($99/year)
- [ ] RevenueCat, a Sarvam AI key (or another speech provider), an SMS provider with DLT registration, S3/R2 storage, a UPI payment gateway

## Server (`server/`)
- [ ] Deploy with the Dockerfile on any cloud with a persistent volume, ideally in an Indian region (Mumbai or Hyderabad)
- [ ] Set strong `JWT_SECRET` and `ADMIN_TOKEN`, `NODE_ENV=production`, and `CORS_ORIGINS`
- [ ] Set `CAPTION_PROVIDER=sarvam` and `SARVAM_API_KEY`. Check the model names on docs.sarvam.ai.
- [ ] Set `OTP_PROVIDER=msg91` with a DLT-approved template
- [ ] Set `S3_*` and `MEDIA_PUBLIC_BASE` (CDN)
- [ ] Point the RevenueCat webhook at `/webhooks/revenuecat` with the Authorization value set
- [ ] HTTPS, daily database backup, uptime monitoring
- [ ] Rate limiting at the proxy (OTP and uploads especially)

## App (`app/`)
- [ ] `appId` decided, and icon and splash created
- [ ] `.env` / CI variables: `API_URL`, RevenueCat keys, terms and privacy URLs
- [ ] Store products: `jhalak_pro_monthly` (₹99) and `jhalak_pro_yearly` (₹699) with a 7-day trial, entitlement `pro`, offering packages `$rc_monthly` / `$rc_annual`
- [ ] Test on low-end Android phones (2 GB RAM, Android 10) and an iPhone SE
- [ ] Test export, captions and login on real 4G and 3G

## Content and safety
- [ ] Native speakers review the sample text in Console → Languages for the 9 flagged languages, then tick them
- [ ] Community guidelines published, and a moderation rota with an on-call person every day
- [ ] Nudity, violence and CSAM scanning connected to the upload pipeline
- [ ] Music: original audio only until you have licences

## Legal (see COMPLIANCE_INDIA.md)
- [ ] Lawyer reviews `docs/legal/*` and the compliance guide
- [ ] Grievance Officer named and published
- [ ] Parental consent flow for 13–17, or minimum age 18

## Go to market
- [ ] Seed 200–500 creators across 6–8 languages before opening to everyone
- [ ] Start editor-first: creators can export to Instagram and YouTube with the watermark
- [ ] Soft launch in 2–3 cities, then track D1 retention, posts per creator, Pro trial starts and the share of reels with Bhasha Bridge captions
