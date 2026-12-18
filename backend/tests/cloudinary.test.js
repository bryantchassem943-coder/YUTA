import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudinarySignature } from '../utils/cloudinary.js';

test('signature Cloudinary conforme à l\'exemple de la documentation', () => {
  const sig = cloudinarySignature({ eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop', public_id: 'sample_image', timestamp: '1315060510' }, 'abcd');
  assert.equal(sig, 'bfd09f95f331f558cbd1320e67aa8d488770583e');
});
