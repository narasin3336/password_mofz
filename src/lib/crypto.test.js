import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decrypt, deriveKey, encrypt, randomSalt } from './crypto.js';

test('encrypts and decrypts an entry with the master password', async () => {
  const salt = randomSalt();
  const key = await deriveKey('correct horse battery staple', salt);
  const entry = { title: 'บัญชี', username: 'hello@example.com', password: 'secret' };
  const encrypted = await encrypt(key, entry);
  assert.notEqual(encrypted.ciphertext.includes('secret'), true);
  assert.deepEqual(await decrypt(await deriveKey('correct horse battery staple', salt), encrypted.ciphertext, encrypted.iv), entry);
  assert.notEqual((await encrypt(key, entry)).iv, encrypted.iv);
  await assert.rejects(decrypt(await deriveKey('wrong password', salt), encrypted.ciphertext, encrypted.iv));
  const tampered = `${encrypted.ciphertext[0] === 'A' ? 'B' : 'A'}${encrypted.ciphertext.slice(1)}`;
  await assert.rejects(decrypt(key, tampered, encrypted.iv));
});
