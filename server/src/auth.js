import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { config } from './config.js';

export const signUser = (u) => jwt.sign({ sub: u.id, kind: 'user' }, config.jwtSecret, { expiresIn: '60d' });

export function requireUser(req, res, next) {
  const t = (req.get('authorization') || '').replace(/^Bearer /, '');
  try {
    const p = jwt.verify(t, config.jwtSecret);
    if (p.kind !== 'user') throw new Error('wrong kind');
    req.userId = p.sub;
    next();
  } catch { res.status(401).json({ error: 'Sign in required' }); }
}

export function optionalUser(req, _res, next) {
  const t = (req.get('authorization') || '').replace(/^Bearer /, '');
  try { const p = jwt.verify(t, config.jwtSecret); if (p.kind === 'user') req.userId = p.sub; } catch {}
  next();
}

const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

export function requireAdmin(req, res, next) {
  const t = (req.get('authorization') || '').replace(/^Bearer /, '');
  if (!t || !safeEq(t, config.adminToken)) return res.status(401).json({ error: 'Admin token required' });
  req.admin = 'owner';
  next();
}

export function checkWebhook(req) { return !!config.rcWebhookAuth && safeEq(req.get('authorization') || '', config.rcWebhookAuth); }

export async function sendOtp(phone, code) {
  if (config.otpProvider === 'console') { console.log(`[otp] ${phone} -> ${code}`); return; }
  if (config.otpProvider === 'msg91') {
    // MSG91 OTP API. Check current docs; template must be DLT-registered in India.
    const r = await fetch(`https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(config.msg91.template)}&mobile=${encodeURIComponent(phone.replace('+', ''))}&otp=${code}`, {
      method: 'POST', headers: { authkey: config.msg91.key },
    });
    if (!r.ok) throw new Error('SMS provider error ' + r.status);
    return;
  }
  throw new Error('Unknown OTP_PROVIDER');
}
