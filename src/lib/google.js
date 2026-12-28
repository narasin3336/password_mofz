export const clientId = import.meta.env?.VITE_GOOGLE_CLIENT_ID;
export const isConfigured = Boolean(clientId && !clientId.startsWith('your-client-id'));
export const driveScope = 'https://www.googleapis.com/auth/drive.file';

const driveUrl = 'https://www.googleapis.com/drive/v3/files';
const sheetsUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
const marker = 'mofz-vault-v1';
const headers = ['id', 'ciphertext', 'iv', 'updated_at', 'action'];

export function createGoogleStorage(accessToken, fetchImpl = fetch) {
  async function request(url, options = {}) {
    const response = await fetchImpl(url, {
      ...options,
      headers: { Authorization: `Bearer ${accessToken}`, ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    });
    if (!response.ok) {
      if (response.status === 401) throw new Error('สิทธิ์ Google หมดอายุ กรุณาออกจากระบบและเข้าสู่ระบบอีกครั้ง');
      let detail = '';
      try { detail = (await response.json()).error?.message || ''; } catch { /* The server may not return JSON. */ }
      throw new Error(`Google API (${response.status}): ${detail || response.statusText || 'คำขอไม่สำเร็จ'}`);
    }
    return response.json();
  }

  function valuesUrl(id, range) {
    return `${sheetsUrl}/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}`;
  }

  async function sheetRange(id) {
    const data = await request(`${sheetsUrl}/${encodeURIComponent(id)}?fields=sheets.properties`);
    const sheets = data.sheets;
    if (!Array.isArray(sheets) || sheets.length !== 1 || !sheets[0]?.properties?.title) {
      throw new Error('โครงสร้าง Google Sheet ไม่ถูกต้อง กรุณาตรวจสอบไฟล์ก่อนดำเนินการต่อ');
    }
    return `'${sheets[0].properties.title.replaceAll("'", "''")}'`;
  }

  async function readRows(id) {
    const sheet = await sheetRange(id);
    const data = await request(valuesUrl(id, `${sheet}!A1:E`));
    const rows = data.values || [];
    if (rows[0]?.[0] !== marker || headers.some((header, index) => rows[2]?.[index] !== header)) {
      throw new Error('รูปแบบตู้นิรภัยไม่ถูกต้องหรือการสร้างไฟล์ไม่สมบูรณ์ กรุณาตรวจสอบ Google Sheet โดยไม่แก้ไขข้อมูล');
    }
    return { sheet, rows };
  }

  async function findOrCreateVault() {
    const files = [];
    let pageToken;
    do {
      const params = new URLSearchParams({
        q: "'me' in owners and trashed = false and appProperties has { key='mofzVault' and value='v1' }",
        fields: 'files(id,name),nextPageToken,incompleteSearch',
        pageSize: '100',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const page = await request(`${driveUrl}?${params}`);
      if (page.incompleteSearch) throw new Error('ค้นหา Google Sheet ไม่ครบ กรุณาลองอีกครั้ง');
      files.push(...(page.files || []));
      pageToken = page.nextPageToken;
    } while (pageToken);
    if (files.length > 1) throw new Error('พบตู้นิรภัยหลายไฟล์ กรุณาตรวจสอบ Google Drive และเก็บไฟล์ที่ถูกต้องไว้เพียงไฟล์เดียว');
    if (files.length === 1) return files[0].id;

    const file = await request(`${driveUrl}?fields=id`, {
      method: 'POST',
      body: JSON.stringify({ name: 'mofz Vault', mimeType: 'application/vnd.google-apps.spreadsheet', appProperties: { mofzVault: 'v1' } }),
    });
    if (!file.id) throw new Error('Google Drive ไม่ได้ส่ง ID ของไฟล์ที่สร้างกลับมา');
    try {
      const sheet = await sheetRange(file.id);
      await request(`${valuesUrl(file.id, `${sheet}!A1:E3`)}?valueInputOption=RAW`, {
        method: 'PUT',
        body: JSON.stringify({ values: [[marker], [], headers] }),
      });
    } catch (error) {
      throw new Error(`สร้างไฟล์แล้วแต่ตั้งค่าไม่สำเร็จ (${error.message}) กรุณาตรวจสอบไฟล์ mofz Vault ใน Google Drive ก่อนลองอีกครั้ง`);
    }
    return file.id;
  }

  async function getSettings(id) {
    const { rows } = await readRows(id);
    const values = rows[1] || [];
    if (values.length === 0) return null;
    if (values.length !== 3 || values.some((value) => !value)) throw new Error('ข้อมูลรหัสผ่านหลักใน Google Sheet ไม่ครบ กรุณาตรวจสอบไฟล์');
    return { salt: values[0], verifier: values[1], verifier_iv: values[2] };
  }

  async function createSettings(id, settings) {
    if (await getSettings(id)) throw new Error('ตู้นิรภัยนี้มีรหัสผ่านหลักแล้ว กรุณาเข้าสู่ระบบใหม่');
    const sheet = await sheetRange(id);
    await request(`${valuesUrl(id, `${sheet}!A2:C2`)}?valueInputOption=RAW`, {
      method: 'PUT',
      body: JSON.stringify({ values: [[settings.salt, settings.verifier, settings.verifier_iv]] }),
    });
  }

  async function listEntries(id) {
    const { rows } = await readRows(id);
    const entries = new Map();
    for (const row of rows.slice(3)) {
      if (!row.length) continue;
      const [entryId, ciphertext, iv, updatedAt, action] = row;
      if (!entryId || !updatedAt || !['save', 'delete'].includes(action) || (action === 'save' && (!ciphertext || !iv))) {
        throw new Error('ข้อมูลรายการใน Google Sheet ไม่ถูกต้อง กรุณาตรวจสอบไฟล์');
      }
      entries.delete(entryId);
      if (action === 'save') entries.set(entryId, { id: entryId, ciphertext, iv, updated_at: updatedAt });
    }
    return [...entries.values()].reverse();
  }

  async function appendEntry(id, entry) {
    const { sheet } = await readRows(id);
    await request(`${valuesUrl(id, `${sheet}!A4:E`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      method: 'POST',
      body: JSON.stringify({ values: [[entry.id, entry.ciphertext || '', entry.iv || '', entry.updated_at, entry.action]] }),
    });
  }

  return { findOrCreateVault, getSettings, createSettings, listEntries, appendEntry };
}
