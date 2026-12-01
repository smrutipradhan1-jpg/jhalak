import fs from 'node:fs';
// Minimal .env loader (no dependency). Real environment variables win.
if (fs.existsSync(new URL('../.env', import.meta.url))) {
  for (const line of fs.readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}
const e = process.env;
export const config = {
  port: +(e.PORT || 8080),
  jwtSecret: e.JWT_SECRET || 'dev-secret',
  adminToken: e.ADMIN_TOKEN || 'dev-admin',
  dbPath: e.DB_PATH || './data/jhalak.db',
  corsOrigins: (e.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  captionProvider: e.CAPTION_PROVIDER || 'mock',
  sarvam: { key: e.SARVAM_API_KEY || '', sttModel: e.SARVAM_STT_MODEL || 'saaras:v3', translateModel: e.SARVAM_TRANSLATE_MODEL || 'sarvam-translate:v1' },
  otpProvider: e.OTP_PROVIDER || 'console',
  msg91: { key: e.MSG91_AUTH_KEY || '', template: e.MSG91_TEMPLATE_ID || '' },
  s3: { endpoint: e.S3_ENDPOINT || '', region: e.S3_REGION || 'auto', bucket: e.S3_BUCKET || '', key: e.S3_ACCESS_KEY_ID || '', secret: e.S3_SECRET_ACCESS_KEY || '', publicBase: e.MEDIA_PUBLIC_BASE || '' },
  rcWebhookAuth: e.REVENUECAT_WEBHOOK_AUTH || '',
  production: e.NODE_ENV === 'production',
  // TESTING ONLY: show the login code in the app when no SMS provider is set up. Anyone could sign in
  // as any number while this is on. Turn it off (and set OTP_PROVIDER=msg91) before real users join.
  otpShowCode: e.OTP_SHOW_CODE === 'true',
  seedSampleData: e.SEED_SAMPLE_DATA === 'true',
};
if (config.production) {
  for (const [k, v] of [['JWT_SECRET', config.jwtSecret], ['ADMIN_TOKEN', config.adminToken]]) {
    if (!v || v.startsWith('dev-') || v.startsWith('change-me')) throw new Error(`${k} must be set to a strong value in production`);
  }
}
