import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGoogleStorage } from './google.js';

function fakeGoogle() {
  const files = [];
  let rows = [];
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url: String(url), ...options });
    assert.equal(options.headers.Authorization, 'Bearer token');
    const parsed = new URL(url);
    const path = decodeURIComponent(parsed.pathname);
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    let data;
    if (path === '/drive/v3/files' && method === 'GET') data = { files };
    else if (path === '/drive/v3/files' && method === 'POST') {
      assert.deepEqual(body.appProperties, { mofzVault: 'v1' });
      files.push({ id: 'sheet-1', name: body.name });
      data = { id: 'sheet-1' };
    } else if (path === '/v4/spreadsheets/sheet-1') data = { sheets: [{ properties: { title: "Test's sheet" } }] };
    else if (path.endsWith("'Test''s sheet'!A1:E3") && method === 'PUT') { rows = body.values; data = {}; }
    else if (path.endsWith("'Test''s sheet'!A2:C2") && method === 'PUT') { rows[1] = body.values[0]; data = {}; }
    else if (path.endsWith("'Test''s sheet'!A1:E") && method === 'GET') data = { values: rows };
    else if (path.endsWith("'Test''s sheet'!A4:E:append") && method === 'POST') {
      assert.equal(parsed.searchParams.get('valueInputOption'), 'RAW');
      rows.push(body.values[0]);
      data = {};
    } else throw new Error(`Unexpected request: ${method} ${url}`);
    return { ok: true, json: async () => data };
  };
  return { fetch, files, calls, get rows() { return rows; } };
}

test('creates and reopens a personal sheet; persists settings and encrypted entry history', async () => {
  const api = fakeGoogle();
  const storage = createGoogleStorage('token', api.fetch);
  const id = await storage.findOrCreateVault();
  assert.equal(await storage.findOrCreateVault(), id);
  assert.equal(await storage.getSettings(id), null);
  const settings = { salt: 'salt', verifier: 'encrypted-verifier', verifier_iv: 'nonce' };
  await storage.createSettings(id, settings);
  assert.deepEqual(await storage.getSettings(id), settings);
  await assert.rejects(storage.createSettings(id, settings), /มีรหัสผ่านหลักแล้ว/);
  await storage.appendEntry(id, { id: 'one', ciphertext: 'encrypted-1', iv: 'iv-1', updated_at: 'first', action: 'save' });
  await storage.appendEntry(id, { id: 'two', ciphertext: 'encrypted-2', iv: 'iv-2', updated_at: 'second', action: 'save' });
  await storage.appendEntry(id, { id: 'one', ciphertext: 'encrypted-new', iv: 'iv-new', updated_at: 'third', action: 'save' });
  assert.deepEqual(await storage.listEntries(id), [
    { id: 'one', ciphertext: 'encrypted-new', iv: 'iv-new', updated_at: 'third' },
    { id: 'two', ciphertext: 'encrypted-2', iv: 'iv-2', updated_at: 'second' },
  ]);
  await storage.appendEntry(id, { id: 'one', updated_at: 'fourth', action: 'delete' });
  assert.deepEqual(await storage.listEntries(id), [{ id: 'two', ciphertext: 'encrypted-2', iv: 'iv-2', updated_at: 'second' }]);
  assert.equal(api.rows.length, 7);
});

test('refuses duplicate vaults and reports expired access', async () => {
  const api = fakeGoogle();
  api.files.push({ id: 'one' }, { id: 'two' });
  await assert.rejects(createGoogleStorage('token', api.fetch).findOrCreateVault(), /หลายไฟล์/);
  const unauthorized = async () => ({ ok: false, status: 401 });
  await assert.rejects(createGoogleStorage('token', unauthorized).findOrCreateVault(), /หมดอายุ/);
});

test('rejects malformed or incomplete sheet data instead of treating it as an empty vault', async () => {
  const api = fakeGoogle();
  const storage = createGoogleStorage('token', api.fetch);
  const id = await storage.findOrCreateVault();
  api.rows[1] = ['salt'];
  await assert.rejects(storage.getSettings(id), /ไม่ครบ/);
  api.rows[1] = [];
  api.rows.push(['entry-id', '', '', 'date', 'save']);
  await assert.rejects(storage.listEntries(id), /ไม่ถูกต้อง/);
});
