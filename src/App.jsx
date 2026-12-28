import { useCallback, useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowLeft, ArrowRight, Check, ChevronDown, CircleHelp, Clipboard, Eye, EyeOff, KeyRound, LayoutGrid, LockKeyhole, LogOut, Plus, Search, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react';
import { decrypt, deriveKey, encrypt, randomSalt } from './lib/crypto.js';
import { clientId, createGoogleStorage, driveScope, isConfigured } from './lib/google.js';

const emptyEntry = { title: '', username: '', password: '', url: '', notes: '', category: 'ทั่วไป' };
const categories = ['ทั้งหมด', 'ทั่วไป', 'งาน', 'ส่วนตัว', 'การเงิน'];
const verifierText = 'mofz-vault-verifier-v1';

function Brand({ light = false }) {
  return <div className={`brand ${light ? 'brand-light' : ''}`}><span className="brand-mark"><LockKeyhole size={19} strokeWidth={2.2} /></span><span>mofz<span className="brand-dot">.</span><small>vault</small></span></div>;
}

function ErrorMessage({ children }) {
  return children ? <div className="alert" role="alert">{children}</div> : null;
}

function SetupScreen() {
  return <div className="auth-page"><div className="auth-card setup-card"><Brand /><div className="auth-icon"><ShieldCheck size={26} /></div><p className="eyebrow">ALMOST THERE</p><h1>มาเริ่มตั้งค่ากันก่อน</h1><p className="muted">เชื่อมต่อ Google เพื่อเก็บข้อมูลใน Google Sheet ส่วนตัวของคุณ</p><div className="setup-steps"><p><b>01</b> สร้าง Google Cloud project และเปิด Google Drive API กับ Google Sheets API</p><p><b>02</b> ตั้งค่า OAuth consent screen และสร้าง OAuth Client ID แบบ Web application</p><p><b>03</b> คัดลอก <code>.env.example</code> เป็น <code>.env</code> แล้วใส่ Client ID</p><p><b>04</b> รีสตาร์ตเซิร์ฟเวอร์เพื่อเริ่มใช้งาน</p></div><p className="fine-print">ดูขั้นตอนและข้อควรระวังเพิ่มเติมใน README</p></div></div>;
}

function AuthScreen({ onConnect }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function signIn() {
    setError(''); setBusy(true);
    try {
      if (!window.google?.accounts?.oauth2) throw new Error('โหลด Google Sign-In ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตหรือการบล็อกสคริปต์ แล้วลองอีกครั้ง');
      const google = window.google.accounts.oauth2;
      const tokenClient = google.initTokenClient({
        client_id: clientId,
        scope: driveScope,
        callback: async (response) => {
          try {
            if (response.error || !response.access_token || !google.hasGrantedAllScopes(response, driveScope)) {
              throw new Error('ไม่ได้รับสิทธิ์เข้าถึงไฟล์ Google Drive กรุณาลองอีกครั้ง');
            }
            await onConnect(response.access_token);
          } catch (err) { setError(err.message || 'เชื่อมต่อ Google ไม่สำเร็จ'); }
          finally { setBusy(false); }
        },
        error_callback: () => { setError('ไม่สามารถเปิดหรือดำเนินการหน้าต่าง Google Sign-In ให้เสร็จ กรุณาลองอีกครั้ง'); setBusy(false); },
      });
      tokenClient.requestAccessToken();
    } catch (err) {
      setError(err.message || 'ไม่สามารถเข้าสู่ระบบได้ กรุณาลองอีกครั้ง');
      setBusy(false);
    }
  }

  return <div className="auth-page">
    <div className="auth-side"><Brand light /><div className="auth-side-content"><span className="side-pill"><ShieldCheck size={15} /> YOUR DIGITAL SAFE SPACE</span><h2>ชีวิตดิจิทัล<br />ที่เบาขึ้น <em>เริ่มตรงนี้</em></h2><p>ทุกบัญชีที่สำคัญ เก็บไว้อย่างเป็นระเบียบ<br />และปลอดภัยในที่เดียว</p><div className="auth-decoration"><LockKeyhole size={64} strokeWidth={1} /><span>MADE FOR YOUR PEACE OF MIND</span></div></div><div className="side-footer">© {new Date().getFullYear()} mofz vault <span>KEEP IT CLOSE. KEEP IT SAFE.</span></div></div>
    <div className="auth-main"><div className="auth-form-wrap"><div className="mobile-brand"><Brand /></div><p className="eyebrow">WELCOME TO YOUR VAULT</p><h1>ยินดีต้อนรับ</h1><p className="muted">เข้าสู่ระบบด้วย Google เพื่อเก็บบัญชีใน Google Sheet ส่วนตัวของคุณ</p><div className="auth-form">
      <ErrorMessage>{error}</ErrorMessage>
      <button className="primary full" type="button" onClick={signIn} disabled={busy}>{busy ? 'กำลังเชื่อมต่อ...' : 'เข้าสู่ระบบด้วย Google'} <ArrowRight size={17} /></button>
    </div><div className="auth-secure"><ShieldCheck size={15} /> เข้ารหัสข้อมูลก่อนจัดเก็บบน Google Drive</div></div></div>
  </div>;
}

function UnlockScreen({ storage, sheetId, settings, onUnlock, onSignOut }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const firstTime = !settings;

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (firstTime && password.length < 12) { setError('รหัสผ่านหลักต้องมีอย่างน้อย 12 ตัวอักษร'); return; }
    if (firstTime && password !== confirmation) { setError('รหัสผ่านหลักไม่ตรงกัน'); return; }
    setBusy(true);
    try {
      const salt = settings?.salt || randomSalt();
      const key = await deriveKey(password, salt);
      let nextSettings = settings;
      if (firstTime) {
        const check = await encrypt(key, verifierText);
        nextSettings = { salt, verifier: check.ciphertext, verifier_iv: check.iv };
        await storage.createSettings(sheetId, nextSettings);
      } else {
        let valid = false;
        try { valid = (await decrypt(key, settings.verifier, settings.verifier_iv)) === verifierText; } catch { /* An incorrect key cannot authenticate the verifier. */ }
        if (!valid) throw new Error('รหัสผ่านหลักไม่ถูกต้อง หรือข้อมูลตู้นิรภัยเสียหาย');
      }
      onUnlock(key, nextSettings);
    } catch (err) { setError(err.message || 'ไม่สามารถปลดล็อกได้ กรุณาลองอีกครั้ง'); }
    finally { setBusy(false); }
  }

  return <div className="auth-page"><div className="auth-card"><Brand /><div className="auth-icon"><LockKeyhole size={26} /></div><p className="eyebrow">YOUR PRIVATE SPACE</p><h1>{firstTime ? 'สร้างรหัสผ่านหลัก' : 'ปลดล็อกตู้นิรภัย'}</h1><p className="muted">{firstTime ? 'รหัสผ่านนี้ใช้เข้ารหัสข้อมูลบนอุปกรณ์ของคุณ และแตกต่างจากรหัสผ่านเข้าสู่ระบบ' : 'กรอกรหัสผ่านหลักเพื่อเข้าถึงบัญชีของคุณ'}</p><form className="auth-form" onSubmit={submit}>
    <label>รหัสผ่านหลัก<div className="input-icon"><input type={visible ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={firstTime ? 'new-password' : 'current-password'} required /><button type="button" className="icon-button" onClick={() => setVisible(!visible)} aria-label={visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
    {firstTime && <label>ยืนยันรหัสผ่านหลัก<input type="password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" required /></label>}
    {firstTime && <div className="warning"><ShieldCheck size={18} /><span>โปรดจดจำรหัสผ่านหลักให้ดี หากลืมจะไม่สามารถกู้คืนข้อมูลที่เข้ารหัสได้</span></div>}
    <ErrorMessage>{error}</ErrorMessage><button className="primary full" disabled={busy}>{busy ? 'กำลังดำเนินการ...' : firstTime ? 'สร้างตู้นิรภัย' : 'ปลดล็อก'} <ArrowRight size={17} /></button>
  </form><button className="back-button" onClick={onSignOut}><ArrowLeft size={15} /> ออกจากระบบ</button></div></div>;
}

function EntryModal({ entry, onClose, onSave, busy, error }) {
  const [form, setForm] = useState(entry || emptyEntry);
  const [visible, setVisible] = useState(false);
  const change = (field) => (event) => setForm({ ...form, [field]: event.target.value });
  return <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div className="modal-heading"><div><p className="eyebrow">YOUR VAULT</p><h2 id="modal-title">{entry ? 'แก้ไขบัญชี' : 'เพิ่มบัญชีใหม่'}</h2><p className="muted">เก็บรายละเอียดสำคัญไว้ในที่ปลอดภัย</p></div><button className="icon-button close-button" onClick={onClose} aria-label="ปิด"><X size={20} /></button></div>
    <form className="entry-form" onSubmit={(e) => { e.preventDefault(); onSave(form); }}>
      <label>ชื่อบัญชี <span>*</span><input autoFocus value={form.title} onChange={change('title')} placeholder="เช่น Google, Netflix" maxLength={100} required /></label>
      <label>ชื่อผู้ใช้ หรืออีเมล <span>*</span><input value={form.username} onChange={change('username')} placeholder="ชื่อผู้ใช้หรืออีเมล" maxLength={254} required autoComplete="off" /></label>
      <label>รหัสผ่าน <span>*</span><div className="input-icon"><input type={visible ? 'text' : 'password'} value={form.password} onChange={change('password')} placeholder="รหัสผ่านของบัญชีนี้" maxLength={1000} required autoComplete="new-password" /><button type="button" className="icon-button" onClick={() => setVisible(!visible)} aria-label={visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
      <div className="form-row"><label>เว็บไซต์<input type="url" value={form.url} onChange={change('url')} placeholder="https://example.com" maxLength={2048} /></label><label>หมวดหมู่<select value={form.category} onChange={change('category')}>{categories.slice(1).map((category) => <option key={category}>{category}</option>)}</select></label></div>
      <label>โน้ต <span className="optional">ไม่บังคับ</span><textarea value={form.notes} onChange={change('notes')} placeholder="รายละเอียดเพิ่มเติม" rows="3" maxLength={4000} /></label>
      <ErrorMessage>{error}</ErrorMessage><div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>ยกเลิก</button><button className="primary" disabled={busy}>{busy ? 'กำลังบันทึก...' : 'บันทึกบัญชี'} <ArrowRight size={16} /></button></div>
    </form>
  </div></div>;
}

function Vault({ storage, sheetId, vaultKey, onLock, onSignOut }) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ทั้งหมด');
  const [modal, setModal] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [revealed, setRevealed] = useState({});
  const [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await storage.listEntries(sheetId);
      const decrypted = await Promise.all(data.map(async (row) => ({ ...await decrypt(vaultKey, row.ciphertext, row.iv), id: row.id, updatedAt: row.updated_at })));
      setEntries(decrypted);
    } catch (err) { setError(`โหลดข้อมูลไม่สำเร็จ: ${err.message || 'ไม่สามารถถอดรหัสข้อมูลได้'}`); }
    finally { setLoading(false); }
  }, [storage, sheetId, vaultKey]);

  useEffect(() => { load(); }, [load]);

  async function save(form) {
    if (!form.title.trim() || !form.username.trim() || !form.password) { setSaveError('กรุณากรอกชื่อบัญชี ชื่อผู้ใช้ และรหัสผ่าน'); return; }
    setSaving(true); setSaveError('');
    try {
      const encrypted = await encrypt(vaultKey, { title: form.title.trim(), username: form.username.trim(), password: form.password, url: form.url.trim(), notes: form.notes, category: form.category });
      await storage.appendEntry(sheetId, { ...encrypted, id: modal.entry?.id || crypto.randomUUID(), updated_at: new Date().toISOString(), action: 'save' });
      setModal(null);
      await load();
    } catch (err) { setSaveError(err.message || 'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง'); }
    finally { setSaving(false); }
  }

  async function remove(entry) {
    if (!window.confirm(`ลบบัญชี "${entry.title}" ใช่ไหม? การลบไม่สามารถย้อนกลับได้`)) return;
    setError('');
    try {
      await storage.appendEntry(sheetId, { id: entry.id, updated_at: new Date().toISOString(), action: 'delete' });
      await load();
    } catch (err) { setError(`ลบไม่สำเร็จ: ${err.message}`); }
  }

  async function copy(entry) {
    try {
      await navigator.clipboard.writeText(entry.password);
      setCopied(entry.id);
      window.setTimeout(() => setCopied((current) => current === entry.id ? '' : current), 2000);
    } catch { setError('คัดลอกรหัสผ่านไม่สำเร็จ โปรดตรวจสอบสิทธิ์คลิปบอร์ดของเบราว์เซอร์'); }
  }

  const visibleEntries = entries.filter((entry) => (category === 'ทั้งหมด' || entry.category === category) && `${entry.title} ${entry.username} ${entry.url}`.toLowerCase().includes(query.toLowerCase().trim()));
  const displayName = 'Google';

  return <div className="app-shell">
    <aside className="sidebar"><Brand /><div className="sidebar-label">WORKSPACE</div><div className="sidebar-active"><LayoutGrid size={18} /> บัญชีทั้งหมด <span>{entries.length}</span></div><div className="sidebar-label categories-label">หมวดหมู่</div><div className="sidebar-categories">{categories.slice(1).map((item, index) => <button key={item} className={category === item ? 'selected' : ''} onClick={() => setCategory(item)}><span className={`category-dot dot-${index}`} />{item}<span className="category-count">{entries.filter((entry) => entry.category === item).length}</span></button>)}</div><div className="sidebar-bottom"><div className="sidebar-note"><div className="note-icon"><Sparkles size={17} /></div><strong>พื้นที่ของคุณ ปลอดภัยเสมอ</strong><p>ข้อมูลถูกเข้ารหัสก่อนจัดเก็บ เพื่อให้คุณสบายใจในทุกวัน</p></div><button className="sidebar-action" onClick={onLock}><LockKeyhole size={17} /> ล็อกตู้นิรภัย</button><button className="sidebar-action" onClick={onSignOut}><LogOut size={17} /> ออกจากระบบ</button><div className="user"><span className="avatar">{displayName[0].toUpperCase()}</span><div><strong>{displayName}</strong><small>บัญชีส่วนตัว</small></div><ChevronDown size={16} /></div></div></aside>
    <main className="main"><header className="topbar"><div className="mobile-brand"><Brand /></div><div className="breadcrumb">พื้นที่ของฉัน <span>/</span> <b>บัญชีทั้งหมด</b></div><div className="top-actions"><span className="secure-label"><span /> พื้นที่ปลอดภัย</span><button className="mobile-lock icon-button" onClick={onLock} aria-label="ล็อกตู้นิรภัย"><LockKeyhole size={19} /></button><button className="mobile-lock icon-button" onClick={onSignOut} aria-label="ออกจากระบบ"><LogOut size={19} /></button><span className="top-avatar">{displayName[0].toUpperCase()}</span></div></header>
      <div className="content"><section className="welcome"><div><div className="welcome-label"><span /> YOUR PERSONAL VAULT</div><h1>สวัสดี, {displayName} <span>✳</span></h1><p>ทุกบัญชีที่สำคัญ อยู่ด้วยกันอย่างปลอดภัยในที่เดียว</p></div><button className="primary add-button" onClick={() => { setSaveError(''); setModal({ entry: null }); }}><Plus size={19} /> เพิ่มบัญชีใหม่</button></section>
      <section className="summary-row"><div className="summary-card"><div className="summary-icon"><KeyRound size={20} /></div><div><p>บัญชีทั้งหมด</p><strong>{entries.length}</strong><span> บัญชี</span></div><ArrowDownLeft size={18} className="summary-arrow" /></div><div className="summary-card"><div className="summary-icon sage"><ShieldCheck size={20} /></div><div><p>สถานะตู้นิรภัย</p><strong className="status-text">ปลอดภัย</strong><span> พร้อมใช้งาน</span></div><div className="status-check"><Check size={14} /></div></div><div className="summary-quote"><span className="quote-star">✳</span><div><strong>ความสบายใจ เริ่มจากตรงนี้</strong><p>ข้อมูลของคุณ ถูกเข้ารหัสก่อนจัดเก็บเสมอ</p></div></div></section>
      <section className="vault-section"><div className="section-heading"><div><p className="eyebrow">ALL YOUR ACCOUNTS</p><h2>บัญชีของฉัน <span>{entries.length}</span></h2><p>จัดการบัญชีทั้งหมดของคุณได้ที่นี่</p></div><div className="section-icon"><LayoutGrid size={18} /></div></div><div className="toolbar"><div className="search"><Search size={19} /><input placeholder="ค้นหาบัญชี หรือชื่อผู้ใช้..." value={query} onChange={(e) => setQuery(e.target.value)} aria-label="ค้นหาบัญชี" /><span>⌘ K</span></div><div className="filter-wrap"><select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="เลือกหมวดหมู่">{categories.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={16} /></div></div>
      <ErrorMessage>{error}</ErrorMessage>
      {loading ? <div className="empty-state">กำลังโหลดบัญชี...</div> : error && !entries.length ? <div className="empty-state"><button className="text-button" onClick={load}>ลองโหลดอีกครั้ง</button></div> : visibleEntries.length === 0 ? <div className="empty-state"><div className="empty-icon"><KeyRound size={25} /></div><h3>{entries.length ? 'ไม่พบบัญชีที่ค้นหา' : 'เริ่มเก็บบัญชีแรกของคุณ'}</h3><p>{entries.length ? 'ลองเปลี่ยนคำค้นหาหรือหมวดหมู่ดูอีกครั้ง' : 'เพิ่มบัญชีที่สำคัญ เพื่อให้ทุกอย่างอยู่ในที่เดียว'}</p>{!entries.length && <button className="text-button" onClick={() => { setSaveError(''); setModal({ entry: null }); }}>+ เพิ่มบัญชีใหม่</button>}</div> : <div className="entries"><div className="table-heading"><span>บัญชี</span><span>ชื่อผู้ใช้</span><span>รหัสผ่าน</span><span>จัดการ</span></div>{visibleEntries.map((entry, index) => <div className="entry" key={entry.id}><div className="entry-name"><div className={`entry-icon color-${index % 4}`}>{entry.title.charAt(0).toUpperCase()}</div><div><strong>{entry.title}</strong><small>{entry.category || 'ทั่วไป'}</small></div></div><div className="entry-username">{entry.username}</div><div className="entry-password"><span>{revealed[entry.id] ? entry.password : '••••••••••'}</span><button className="icon-button" onClick={() => setRevealed({ ...revealed, [entry.id]: !revealed[entry.id] })} aria-label={revealed[entry.id] ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}>{revealed[entry.id] ? <EyeOff size={16} /> : <Eye size={16} />}</button><button className="icon-button" onClick={() => copy(entry)} aria-label="คัดลอกรหัสผ่าน">{copied === entry.id ? <Check size={16} /> : <Clipboard size={16} />}</button></div><div className="entry-actions"><button className="edit-button" onClick={() => { setSaveError(''); setModal({ entry }); }}>แก้ไข</button><button className="icon-button delete-button" onClick={() => remove(entry)} aria-label={`ลบ ${entry.title}`}><Trash2 size={16} /></button></div></div>)}</div>}
      </section><footer className="footer"><span><ShieldCheck size={15} /> เข้ารหัสข้อมูลบนอุปกรณ์ของคุณ</span><span>MADE FOR YOUR PEACE OF MIND <CircleHelp size={15} /></span></footer></div>
    </main>{modal && <EntryModal entry={modal.entry} onClose={() => !saving && setModal(null)} onSave={save} busy={saving} error={saveError} />}
  </div>;
}

export default function App() {
  const [vault, setVault] = useState(null);
  const [vaultKey, setVaultKey] = useState(null);

  async function connect(token) {
    const storage = createGoogleStorage(token);
    const sheetId = await storage.findOrCreateVault();
    const settings = await storage.getSettings(sheetId);
    setVault({ storage, sheetId, settings });
  }

  function signOut() {
    setVaultKey(null);
    setVault(null);
  }

  if (!isConfigured) return <SetupScreen />;
  if (!vault) return <AuthScreen onConnect={connect} />;
  if (!vaultKey) return <UnlockScreen storage={vault.storage} sheetId={vault.sheetId} settings={vault.settings} onUnlock={(key, nextSettings) => { setVault({ ...vault, settings: nextSettings }); setVaultKey(key); }} onSignOut={signOut} />;
  return <Vault storage={vault.storage} sheetId={vault.sheetId} vaultKey={vaultKey} onLock={() => setVaultKey(null)} onSignOut={signOut} />;
}
