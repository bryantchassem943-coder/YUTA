import crypto from 'crypto';

// Lien d'envoi signé (SigV4, S3) : le téléphone envoie le fichier directement vers le bucket R2, le secret reste sur le serveur.
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
const sha = d => crypto.createHash('sha256').update(d).digest('hex');

export function presign({ method = 'PUT', host, path, region = 'auto', accessKeyId, secretAccessKey, expires = 3600, now = new Date() }) {
  const amz = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const date = amz.slice(0, 8), scope = `${date}/${region}/s3/aws4_request`;
  const q = { 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${accessKeyId}/${scope}`, 'X-Amz-Date': amz, 'X-Amz-Expires': String(expires), 'X-Amz-SignedHeaders': 'host' };
  const query = Object.keys(q).sort().map(k => `${enc(k)}=${enc(q[k])}`).join('&');
  const uri = '/' + path.split('/').map(enc).join('/');
  const canonical = [method, uri, query, `host:${host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', amz, scope, sha(canonical)].join('\n');
  const key = hmac(hmac(hmac(hmac('AWS4' + secretAccessKey, date), region), 's3'), 'aws4_request');
  const signature = crypto.createHmac('sha256', key).update(toSign).digest('hex');
  return `https://${host}${uri}?${query}&X-Amz-Signature=${signature}`;
}

export const r2Config = (env = process.env) => {
  const { R2_ACCOUNT_ID: a, R2_ACCESS_KEY_ID: k, R2_SECRET_ACCESS_KEY: s, R2_BUCKET: b, R2_PUBLIC_URL: p } = env;
  return a && k && s && b && p ? { accountId: a, accessKeyId: k, secretAccessKey: s, bucket: b, publicUrl: p.replace(/\/+$/, '') } : null;
};

export function r2UploadUrl(cfg, key, now = new Date()) {
  const uploadUrl = presign({ method: 'PUT', host: `${cfg.accountId}.r2.cloudflarestorage.com`, path: `${cfg.bucket}/${key}`, accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, expires: 7200, now });
  return { uploadUrl, publicUrl: `${cfg.publicUrl}/${key}` };
}
