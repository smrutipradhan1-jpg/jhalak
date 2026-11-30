import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import crypto from 'node:crypto';
import { config } from './config.js';

const enabled = () => !!(config.s3.bucket && config.s3.key && config.s3.secret);
let client;
const s3 = () => client ||= new S3Client({
  region: config.s3.region, endpoint: config.s3.endpoint || undefined,
  credentials: { accessKeyId: config.s3.key, secretAccessKey: config.s3.secret },
});

// The app uploads the finished reel straight to storage with this short-lived URL.
export async function presignUpload(userId, contentType) {
  if (!/^video\/(mp4|webm|quicktime)$/.test(contentType)) { const e = new Error('Only mp4, webm or mov videos'); e.status = 400; throw e; }
  const ext = contentType === 'video/mp4' ? 'mp4' : contentType === 'video/webm' ? 'webm' : 'mov';
  const key = `reels/${userId}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  if (!enabled()) return { key, uploadUrl: null, note: 'Storage not configured (S3_* env vars). Upload skipped in development.' };
  const uploadUrl = await getSignedUrl(s3(), new PutObjectCommand({ Bucket: config.s3.bucket, Key: key, ContentType: contentType }), { expiresIn: 600 });
  return { key, uploadUrl };
}
export const mediaUrl = (key) => (key && config.s3.publicBase ? `${config.s3.publicBase.replace(/\/$/, '')}/${key}` : null);
