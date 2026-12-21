import test from 'node:test';
import assert from 'node:assert/strict';
import { presign, r2Config, r2UploadUrl } from '../utils/r2.js';

test('signature SigV4 conforme à l\'exemple officiel d\'Amazon S3', () => {
  const url = presign({ method: 'GET', host: 'examplebucket.s3.amazonaws.com', path: 'test.txt', region: 'us-east-1',
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', expires: 86400, now: new Date('2013-05-24T00:00:00Z') });
  assert.ok(url.endsWith('X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404'));
});
test('configuration R2 : tout ou rien', () => {
  assert.equal(r2Config({}), null);
  const c = r2Config({ R2_ACCOUNT_ID: 'a', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's', R2_BUCKET: 'b', R2_PUBLIC_URL: 'https://pub-1.r2.dev/' });
  assert.equal(c.publicUrl, 'https://pub-1.r2.dev');
  const r = r2UploadUrl(c, 'films/x.mp4', new Date('2026-01-01T00:00:00Z'));
  assert.equal(r.publicUrl, 'https://pub-1.r2.dev/films/x.mp4');
  assert.match(r.uploadUrl, /^https:\/\/a\.r2\.cloudflarestorage\.com\/b\/films\/x\.mp4\?X-Amz-Algorithm=/);
});
