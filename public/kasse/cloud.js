'use strict';
/* ===== Cloud-Sicherung über Supabase (Login + Zwei-Faktor) =====
   Die Kasse bleibt offline-first. Die Cloud ist eine Sicherungskopie des ganzen Datenbestands:
   ein Gerät sichert, ein anderes kann daraus wiederherstellen. Kein Live-Abgleich mehrerer Geräte.
   Zugangsdaten (Projekt-Adresse, öffentlicher Schlüssel, Tokens) liegen getrennt von den Kassendaten
   und landen deshalb nicht in Backups. Das Passwort wird nie gespeichert. */
const CK = 'stolz-kasse-cloud';
const cloud = Object.assign({url:'', key:'', email:'', access:'', refresh:'', exp:0, device:'', last:0, conflict:false, err:''},
  (() => { try { return JSON.parse(localStorage.getItem(CK)) || {}; } catch (e) { return {}; } })());
function cloudSave() { try { localStorage.setItem(CK, JSON.stringify(cloud)); } catch (e) {} }
if (!cloud.device) { cloud.device = uid(); cloudSave(); }

function jwt() { try { return JSON.parse(atob(cloud.access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return {}; } }
const cloudReady = () => !!(cloud.url && cloud.key && cloud.access && jwt().aal === 'aal2');

async function api(path, o = {}) {
  const h = Object.assign({apikey:cloud.key, 'Content-Type':'application/json'}, o.headers || {});
  if (o.auth !== false && cloud.access) h.Authorization = 'Bearer ' + cloud.access;
  const r = await fetch(cloud.url.replace(/\/+$/, '') + path, {method:o.method || 'GET', headers:h, body:o.body ? JSON.stringify(o.body) : undefined});
  let data = null; try { data = await r.json(); } catch (e) {}
  if (!r.ok) {
    const err = new Error((data && (data.msg || data.message || data.error_description || data.error)) || ('Fehler ' + r.status));
    err.status = r.status; throw err;
  }
  return data;
}
function setTokens(t) {
  cloud.access = t.access_token; cloud.refresh = t.refresh_token || cloud.refresh;
  cloud.exp = Date.now() + (t.expires_in || 3600) * 1000 - 60000; cloudSave();
}
async function ensureToken() {
  if (!cloud.access) throw new Error('Nicht angemeldet');
  if (Date.now() < cloud.exp) return;
  try { setTokens(await api('/auth/v1/token?grant_type=refresh_token', {method:'POST', auth:false, body:{refresh_token:cloud.refresh}})); }
  catch (e) { cloud.access = ''; cloud.refresh = ''; cloudSave(); throw new Error('Anmeldung abgelaufen, bitte neu anmelden'); }
}
async function cloudLogin(email, password) {
  const t = await api('/auth/v1/token?grant_type=password', {method:'POST', auth:false, body:{email, password}});
  cloud.email = email; setTokens(t);
}
async function cloudFactors() {
  const u = await api('/auth/v1/user');
  return (u.factors || []).filter(f => f.factor_type === 'totp' && f.status === 'verified');
}
const cloudEnroll = () => api('/auth/v1/factors', {method:'POST', body:{factor_type:'totp', friendly_name:'Kasse ' + cloud.device.slice(-4) + ' ' + Date.now().toString(36)}});
async function cloudVerify(factorId, code) {
  const ch = await api(`/auth/v1/factors/${factorId}/challenge`, {method:'POST', body:{}});
  setTokens(await api(`/auth/v1/factors/${factorId}/verify`, {method:'POST', body:{challenge_id:ch.id, code:String(code).replace(/\s/g, '')}}));
}
function cloudLogout() { cloud.access = ''; cloud.refresh = ''; cloud.conflict = false; cloudSave(); }

/* ----- Sichern ----- */
let cloudTimer = null, cloudBusy = false;
function cloudDirty() {
  if (!cloudReady()) return;
  clearTimeout(cloudTimer); cloudTimer = setTimeout(() => { cloudTimer = null; cloudPush(false); }, 8000);
}
async function cloudRemoteMeta() {
  const r = await api('/rest/v1/kasse_backup?select=device,updated_at&limit=1');
  return r && r[0];
}
async function cloudPush(force) {
  if (cloudBusy || !navigator.onLine || !cloudReady()) return false;
  cloudBusy = true; cloud.err = '';
  try {
    await ensureToken();
    const meta = await cloudRemoteMeta();
    if (!force && meta && meta.device !== cloud.device && new Date(meta.updated_at).getTime() > cloud.last) {
      cloud.conflict = true; cloudSave();
      return false;       // ein anderes Gerät hat neuer gesichert: nichts überschreiben
    }
    await api('/rest/v1/kasse_backup?on_conflict=user_id', {method:'POST', headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
      body:{user_id:jwt().sub, data:S, device:cloud.device, updated_at:new Date().toISOString()}});
    cloud.last = Date.now(); cloud.conflict = false; cloudSave();
    return true;
  } catch (e) { cloud.err = e.message; cloudSave(); return false; }
  finally { cloudBusy = false; if (typeof updateSub === 'function') updateSub(); }
}
async function cloudPull() {
  await ensureToken();
  const r = await api('/rest/v1/kasse_backup?select=data,device,updated_at&limit=1');
  if (!r || !r[0]) throw new Error('In der Cloud liegt noch keine Sicherung');
  return r[0];
}
const cloudLabel = () => !cloud.url ? '' : !cloudReady() ? '☁ nicht angemeldet' : cloud.conflict ? '☁ Konflikt!' :
  cloud.err ? '☁ Fehler' : cloudBusy || cloudTimer ? '☁ …' : cloud.last ? '☁ gesichert ' + uhr(cloud.last) : '☁ bereit';
window.addEventListener('online', () => cloudDirty());
