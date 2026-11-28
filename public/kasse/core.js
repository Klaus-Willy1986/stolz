'use strict';
/* ===== Hilfen ===== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const eur = c => (c / 100).toLocaleString('de-DE', {style:'currency', currency:'EUR'});
const eurIn = c => (c / 100).toFixed(2).replace('.', ',');                     // für Eingabefelder
const parseEur = s => { const n = parseFloat(String(s).replace(/\s/g, '').replace('€', '').replace(',', '.')); return isFinite(n) ? Math.round(n * 100) : NaN; };
const tag = t => new Date(t).toLocaleDateString('sv-SE');                      // YYYY-MM-DD lokal
const uhr = t => new Date(t).toLocaleTimeString('de-DE', {hour:'2-digit', minute:'2-digit'});
const datumDe = d => d ? new Date(d + 'T12:00').toLocaleDateString('de-DE', {day:'numeric', month:'short', year:'numeric'}) : '';
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);

/* ===== Daten ===== */
const CATS = {holz:'Holz', garn:'Garn', stoff:'Stoff', gips:'Gips', sonst:'Sonstiges'};
const KEY = 'stolz-kasse-v1';
function seed() {
  const p = (name, cat, vars, img) => ({id:uid(), name, cat, img, variants: vars.map(([n, pr, st]) => ({id:uid(), name:n, price:pr, stock:st}))});
  const mid = uid();
  return {
    products: [
      p('Lieblingsplatz', 'holz', [['Standard', 2400, null]], 'fotos/lieblingsplatz.jpg'),
      p('Lichterkrippe', 'holz', [['Klein', 1800, null], ['Groß', 2800, null]], 'fotos/lichterkrippe.jpg'),
      p('Eichelkörbchen', 'garn', [['Natur', 1200, null], ['Salbei', 1200, null], ['Senf', 1200, null]], 'fotos/eichelkoerbchen.jpg'),
      p('Kürbis', 'garn', [['Klein', 600, null], ['Mittel', 900, null], ['Groß', 1400, null]], 'fotos/kuerbis.jpg'),
      p('Häkeltablett', 'garn', [['Rund', 1900, null], ['Eckig', 2200, null]], 'fotos/haekeltablett.jpg'),
      p('Kosmetiktäschchen', 'stoff', [['Blumen', 1500, null], ['Punkte', 1500, null], ['Uni', 1300, null]]),
      p('Utensilo', 'stoff', [['Klein', 1400, null], ['Groß', 2200, null]]),
      p('Kerzenhalter', 'gips', [['Weiß', 1100, null], ['Grau', 1100, null]]),
    ],
    markets: [{id:mid, name:'Assenheimer Weihnachtsmarkt', date:'2026-11-28', fee:0, travel:0, other:0}],
    sales: [],
    settings: {float:0, demo:true, market:mid},
  };
}
// Ältere Daten und Backups bekommen fehlende Felder ergänzt.
function normalize(d) {
  d.settings = Object.assign({float:0, demo:false, paypal:'', pinHash:'', market:''}, d.settings || {});
  d.sales = d.sales || []; d.markets = d.markets || []; d.orders = d.orders || []; d.counts = d.counts || {};
  if (!Array.isArray(d.cats) || !d.cats.length) d.cats = Object.entries(CATS).map(([id, name]) => ({id, name}));
  d.products.forEach(p => { if (!d.cats.some(c => c.id === p.cat)) d.cats.push({id:p.cat, name:CATS[p.cat] || p.cat}); });
  return d;
}
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.products) return normalize(d); } catch (e) {}
  return normalize(seed());
}
let S = load();
function save() {
  S.savedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Speichern fehlgeschlagen! Bitte Backup machen.'); }
  if (typeof cloudDirty === 'function') cloudDirty();
}
const catName = id => (S.cats.find(c => c.id === id) || {}).name || CATS[id] || id;
const PAL = ['#b99a72', '#c79a8a', '#8fa3bd', '#a9aca6', '#8fa392', '#c4a35a', '#9b8fb0', '#7fa8a3'];
const catColor = id => PAL[[...String(id)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % PAL.length];

/* ===== Zustand der Oberfläche ===== */
const ui = {tab:'kasse', cat:'alle', q:'', day:tag(Date.now()), aMarket:'alle', unlockUntil:0, reset:false};
let cart = [];            // {pid, vid, qty} | {free:true, name, price, qty, orderId?}
let layer = null;         // aktuelles Sheet (HTML oder Funktion)
const newPay = () => ({method:'bar', given:null, tip:0, disc:null});
let pay = newPay();

const prod = id => S.products.find(p => p.id === id);
const varOf = (p, vid) => p && p.variants.find(v => v.id === vid);
const inCart = (pid, vid) => cart.filter(c => c.pid === pid && (!vid || c.vid === vid)).reduce((a, c) => a + c.qty, 0);
const cartCount = () => cart.reduce((a, c) => a + c.qty, 0);
const market = id => S.markets.find(m => m.id === id);
const LOW = 2;            // ab so wenigen Stücken gilt eine Variante als knapp

/* ===== Preisberechnung: Mengenpreis, Rabatt, Verteilung auf Positionen ===== */
function allocate(amount, weights) {   // verteilt einen Betrag (Cent) ganzzahlig im Verhältnis der Gewichte
  const tot = weights.reduce((a, b) => a + b, 0);
  if (!tot || !amount) return weights.map(() => 0);
  const out = weights.map(w => Math.floor(amount * w / tot));
  let rest = amount - out.reduce((a, b) => a + b, 0);
  while (rest > 0) { for (let i = out.length - 1; i >= 0 && rest > 0; i--) if (weights[i] > 0) { out[i]++; rest--; } }
  return out;
}
function pricing() {
  const lines = cart.map((c, i) => {
    if (c.free) return {i, free:true, name:c.name, vname:'', cat:'sonst', catn:'Sonstiges', qty:c.qty, price:c.price, orderId:c.orderId || null};
    const p = prod(c.pid), v = varOf(p, c.vid); if (!p || !v) return null;
    return {i, pid:p.id, vid:v.id, p, v, name:p.name, vname:p.variants.length > 1 ? v.name : '', cat:p.cat, catn:catName(p.cat), qty:c.qty, price:v.price, ucost:v.cost};
  }).filter(Boolean);
  lines.forEach(l => { l.gross = l.price * l.qty; l.bundle = 0; });
  const gross = sum(lines, l => l.gross);
  // Mengenpreis, z. B. "3 für 20 €": gilt für die teuersten Stücke, der Rest kostet normal
  const byP = {};
  lines.forEach(l => { if (!l.free && l.p.bundle && l.p.bundle.qty > 1 && l.p.bundle.price > 0) (byP[l.pid] = byP[l.pid] || []).push(l); });
  let bundleSum = 0;
  Object.values(byP).forEach(ls => {
    const b = ls[0].p.bundle, units = [];
    ls.forEach(l => { for (let k = 0; k < l.qty; k++) units.push(l.price); });
    units.sort((a, c) => c - a);
    const sets = Math.floor(units.length / b.qty); if (!sets) return;
    const disc = Math.max(0, sum(units.slice(0, sets * b.qty), x => x) - sets * b.price); if (!disc) return;
    const al = allocate(disc, ls.map(l => l.gross)); ls.forEach((l, k) => { l.bundle = al[k]; }); bundleSum += disc;
  });
  const after = gross - bundleSum;
  let manual = 0; const d = pay.disc;
  if (d && after > 0) {
    if (d.type === 'pct') manual = Math.round(after * d.v / 100);
    else if (d.type === 'eur') manual = Math.min(d.v, after);
    else if (d.type === 'round') manual = after % 100;
  }
  const al2 = allocate(manual, lines.map(l => l.gross - l.bundle));
  lines.forEach((l, k) => { l.net = l.gross - l.bundle - al2[k]; });
  return {lines, gross, bundle:bundleSum, manual, total:after - manual};
}
const cartTotal = () => pricing().total;

/* ===== Hinweis-Einblendung (optional mit Aktion, z. B. Rückgängig) ===== */
let toastT, toastFn = null;
function toast(msg, actionLabel, fn, ms) {
  document.querySelectorAll('.toast').forEach(e => e.remove());
  const d = document.createElement('div'); d.className = 'toast'; d.appendChild(document.createTextNode(msg));
  toastFn = fn || null;
  if (actionLabel) { const b = document.createElement('button'); b.textContent = actionLabel; b.dataset.act = 'toastact'; d.appendChild(b); }
  document.body.appendChild(d);
  clearTimeout(toastT); toastT = setTimeout(() => d.remove(), ms || (actionLabel ? 7000 : 2200));
}

/* ===== PIN (Schutz vor versehentlichen Änderungen, keine echte Sicherheit) ===== */
async function hashPin(p) {
  const s = 'stolz-kasse:' + p;
  if (window.crypto && crypto.subtle) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return 'x' + h;
}
const LOCKED = ['produkte', 'auswertung', 'abschluss'];
const needPin = tab => !!S.settings.pinHash && LOCKED.includes(tab) && Date.now() > ui.unlockUntil;
