import crypto from 'crypto';

// Signature d'envoi Cloudinary : paramètres triés, joints en k=v&k=v, + secret, SHA-1.
export function cloudinarySignature(params, secret) {
  const toSign = Object.keys(params)
    .filter(k => params[k] !== undefined && params[k] !== '')
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(toSign + secret).digest('hex');
}
