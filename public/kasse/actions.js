'use strict';
/* ===== Warenkorb ===== */
function addToCart(pid, vid) {
  const p = prod(pid), v = varOf(p, vid);
  if (!v) return false;
  if (v.stock !== null && v.stock - inCart(pid, vid) <= 0) { toast('Nicht mehr auf Lager'); return false; }
  const line = cart.find(c => c.pid === pid && c.vid === vid);
  if (line) line.qty++; else cart.push({pid, vid, qty:1});
  if (navigator.vibrate) navigator.vibrate(15);
  return true;
}
function finishSale() {
  if (!cart.length) return;
  const pr = pricing(), total = pr.total;
  const items = pr.lines.map(l => l.free
    ? {name:l.name, vname:'', cat:'sonst', catn:'Sonstiges', price:l.price, qty:l.qty, net:l.net, orderId:l.orderId || undefined}
    : {pid:l.pid, vid:l.vid, name:l.name, vname:l.vname, cat:l.cat, catn:l.catn, price:l.price, qty:l.qty, net:l.net, ucost:l.ucost});
  const sale = {id:uid(), t:Date.now(), items, total, discount:pr.gross - total, tip:pay.tip || 0, pay:pay.method,
    given:pay.method === 'bar' ? pay.given : null, market:S.settings.market || ''};
  cart.forEach(c => { if (c.free) return; const v = varOf(prod(c.pid), c.vid); if (v && v.stock !== null) v.stock = Math.max(0, v.stock - c.qty); });
  cart.forEach(c => { if (c.orderId) { const o = S.orders.find(x => x.id === c.orderId); if (o) { o.status = 'abgeholt'; o.contact = ''; o.paidSale = sale.id; } } });
  S.sales.push(sale); save();
  const rueck = sale.given !== null && sale.given > total + sale.tip ? sale.given - total - sale.tip : 0;
  cart = []; layer = null; pay = newPay();
  render();
  toast((rueck ? `✓ ${eur(total)} · Rückgeld ${eur(rueck)}` : `✓ ${eur(total)} kassiert`) + (sale.tip ? ` · Trinkgeld ${eur(sale.tip)}` : ''), 'Rückgängig', () => voidSale(sale.id, true), 7000);
}
function voidSale(id, silent) {
  const s = S.sales.find(x => x.id === id); if (!s || s.void) return;
  if (!silent && !confirm(`Verkauf vom ${uhr(s.t)} (${eur(s.total)}) stornieren?`)) return;
  s.void = true;
  s.items.forEach(i => { const v = varOf(prod(i.pid), i.vid); if (v && v.stock !== null) v.stock += i.qty; });
  s.items.forEach(i => { if (i.orderId) { const o = S.orders.find(x => x.id === i.orderId); if (o && o.paidSale === s.id) { o.status = 'fertig'; delete o.paidSale; } } });
  save(); render();
  if (silent) toast('Verkauf rückgängig gemacht');
}

/* ===== Dateien ===== */
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function shareFile(name, text, type, title) {   // Teilen-Menü, sonst normaler Download
  try {
    const file = new File([text], name, {type});
    if (navigator.canShare && navigator.canShare({files:[file]})) { await navigator.share({files:[file], title}); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  download(name, text, type);
}
const backupShare = () => shareFile(`stolz-kasse-backup-${tag(Date.now())}.json`, JSON.stringify(S), 'application/json', 'st.o.lz Kasse Backup');
function shrink(file) {   // Foto quadratisch zuschneiden und klein speichern
  return new Promise((res, rej) => {
    const im = new Image(), u = URL.createObjectURL(file);
    im.onload = () => {
      const s = 360, c = document.createElement('canvas'); c.width = c.height = s;
      const m = Math.min(im.width, im.height);
      c.getContext('2d').drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, s, s);
      URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.72));
    };
    im.onerror = rej; im.src = u;
  });
}
function csv() {
  const f = c => (c / 100).toFixed(2).replace('.', ',');
  const rows = [['Datum', 'Uhrzeit', 'Markt', 'Zahlart', 'Produkt', 'Variante', 'Kategorie', 'Menge', 'Einzelpreis', 'Zeilensumme nach Rabatt', 'Einkaufspreis je Stück', 'Verkaufssumme', 'Rabatt gesamt', 'Trinkgeld', 'Storniert']];
  S.sales.forEach(s => s.items.forEach(i => rows.push([tag(s.t), uhr(s.t), (market(s.market) || {}).name || '', s.pay, i.name, i.vname, i.catn || catName(i.cat), i.qty,
    f(i.price), f(netOf(i)), i.ucost != null ? f(i.ucost) : '', f(s.total), f(s.discount || 0), f(s.tip || 0), s.void ? 'ja' : ''])));
  const txt = rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
  download(`stolz-verkaeufe-${tag(Date.now())}.csv`, '﻿' + txt, 'text/csv');
}
function hpExport() {   // Produktliste im Format der Homepage-Daten (Texte und Bilder pflegt Claudia dort weiter)
  const arr = S.products.map(p => ({material:catName(p.cat).toLowerCase(), name:p.name, text:'', verkauft:p.variants.every(v => v.stock === 0)}));
  download('produkte-kasse.json', JSON.stringify(arr, null, 2), 'application/json');
  toast('Datei erzeugt: Name, Material und „verkauft“ je Produkt');
}
function printLabels() {
  let html = '<div class="labels">';
  S.products.filter(p => _lab.has(p.id)).forEach(p => p.variants.forEach(v => {
    html += `<div class="label">${qrSvg('STOLZ|' + p.id + '|' + v.id)}<div><div class="ln">${esc(p.name)}</div>${p.variants.length > 1 ? `<div class="lv">${esc(v.name)}</div>` : ''}<div class="lp">${eur(v.price)}</div></div></div>`;
  }));
  $('#printarea').innerHTML = html + '</div>';
  setTimeout(() => window.print(), 150);
}
window.addEventListener('afterprint', () => { $('#printarea').innerHTML = ''; });

/* ===== Scan ===== */
let _scan = null;
async function startScan() {
  const v = $('#vid'), msg = $('#scanmsg');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}, audio:false});
    _scan = {stream, run:true, last:'', lastT:0, n:0};
    v.srcObject = stream; await v.play();
    msg.textContent = 'Etikett in den Rahmen halten.';
    const det = 'BarcodeDetector' in window ? new BarcodeDetector({formats:['qr_code']}) : null;
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', {willReadFrequently:true});
    const tick = async () => {
      if (!_scan || !_scan.run) return;
      if (v.readyState >= 2 && v.videoWidth) {
        let code = null;
        try {
          if (det) { const r = await det.detect(v); code = r[0] && r[0].rawValue; }
          else { const w = Math.min(640, v.videoWidth), h = Math.round(v.videoHeight * w / v.videoWidth); cv.width = w; cv.height = h; ctx.drawImage(v, 0, 0, w, h);
            const r = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, {inversionAttempts:'dontInvert'}); code = r && r.data; }
        } catch (e) {}
        if (code) onScan(code);
      }
      setTimeout(() => requestAnimationFrame(tick), 120);
    };
    tick();
  } catch (e) { msg.textContent = 'Kamera nicht verfügbar (' + (e.message || e) + '). Bitte Kamera-Zugriff erlauben.'; }
}
function stopScan() { if (_scan) { _scan.run = false; _scan.stream.getTracks().forEach(t => t.stop()); _scan = null; } }
function onScan(code) {
  const m = /^STOLZ\|([^|]+)\|([^|]+)$/.exec(code), msg = $('#scanmsg'); if (!m || !_scan) return;
  const now = Date.now(); if (code === _scan.last && now - _scan.lastT < 2500) return;
  _scan.last = code; _scan.lastT = now;
  const p = prod(m[1]), v = varOf(p, m[2]);
  if (!v) { msg.textContent = 'Unbekanntes Etikett (Produkt wurde gelöscht?)'; return; }
  if (addToCart(p.id, v.id)) { _scan.n++; msg.textContent = `✓ ${p.name}${p.variants.length > 1 ? ' · ' + v.name : ''} ${eur(v.price)}`; $('#scanlist').innerHTML = `<p class="hint">${cartCount()} Artikel im Warenkorb</p>`; }
  else msg.textContent = `${p.name}: nicht mehr auf Lager`;
}

/* ===== PIN ===== */
async function pinKey(k) {
  const P = _pin; if (!P) return;
  if (k === 'del') P.val = P.val.slice(0, -1); else if (P.val.length < 4) P.val += k;
  refresh(); if (P.val.length < 4) return;
  const h = await hashPin(P.val), wrong = () => { P.fails++; P.val = ''; toast('Falsche PIN'); refresh(); };
  if (P.mode === 'unlock') {
    if (h === S.settings.pinHash) { ui.unlockUntil = Date.now() + 10 * 60000; ui.tab = P.tab; ui.reset = true; layer = null; render(); } else wrong();
  } else if (P.mode === 'off') {
    if (h === S.settings.pinHash) { S.settings.pinHash = ''; save(); layer = null; render(); toast('PIN entfernt'); } else wrong();
  } else if (P.mode === 'set1') { P.first = P.val; P.val = ''; P.mode = 'set2'; refresh(); }
  else if (P.mode === 'set2') {
    if (P.val === P.first) { S.settings.pinHash = h; save(); ui.unlockUntil = Date.now() + 10 * 60000; layer = null; render(); toast('PIN gesetzt'); }
    else { toast('Die PINs passen nicht zusammen'); P.mode = 'set1'; P.val = ''; P.first = ''; refresh(); }
  }
}

/* ===== Cloud ===== */
async function cloudDo(fn) {
  try { await fn(); } catch (e) { _cloud.msg = e.message || String(e); }
  refresh(); updateSub();
}
async function cloudLoginFlow() {
  const url = $('#curl').value.trim(), key = $('#ckey').value.trim(), mail = $('#cmail').value.trim(), pw = $('#cpw').value;
  if (!/^https:\/\//.test(url) || !key || !mail || !pw) { _cloud.msg = 'Bitte Adresse (https://…), Schlüssel, E-Mail und Passwort ausfüllen.'; return refresh(); }
  cloud.url = url; cloud.key = key; cloud.email = mail; cloudSave();   // bleiben bei einem Fehler im Formular stehen
  await cloudDo(async () => {
    await cloudLogin(mail, pw);
    const f = await cloudFactors();
    if (f.length) { _cloud.step = 'code'; _cloud.factorId = f[0].id; _cloud.msg = ''; }
    else { _cloud.enroll = await cloudEnroll(); _cloud.factorId = _cloud.enroll.id; _cloud.step = 'enroll'; _cloud.msg = ''; }
  });
}

/* ===== Klicks ===== */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act],[data-tab]'); if (!t) return;
  if (t.dataset.tab) {
    const tab = t.dataset.tab;
    if (needPin(tab)) return pinSheet('unlock', tab);
    if (S.settings.pinHash && LOCKED.includes(tab)) ui.unlockUntil = Date.now() + 10 * 60000;
    ui.tab = tab; ui.reset = true; return render();
  }
  const a = t.dataset.act, id = t.dataset.id, i = +t.dataset.i;
  switch (a) {
    case 'bg': if (e.target === t) close(); return;
    case 'close': return close();
    case 'toastact': { const f = toastFn; document.querySelectorAll('.toast').forEach(x => x.remove()); if (f) f(); return; }
    case 'demoOk': S.settings.demo = false; save(); return render();
    /* Kasse */
    case 'cat': ui.cat = id; ui.reset = true; return render();
    case 'tap': { const p = prod(id); if (p.variants.length === 1) { addToCart(id, p.variants[0].id); render(); } else variantSheet(id); return; }
    case 'addv': addToCart(t.dataset.pid, t.dataset.vid); layer = null; return render();
    case 'cart': return cartSheet();
    case 'inc': { const c = cart[i]; const v = c.free ? null : varOf(prod(c.pid), c.vid);
      if (c.free || !(v.stock !== null && v.stock - inCart(c.pid, c.vid) <= 0)) c.qty++; else toast('Nicht mehr auf Lager'); pay.given = null; return refresh(); }
    case 'dec': { if (--cart[i].qty <= 0) cart.splice(i, 1); pay.given = null; if (!cart.length) { layer = null; pay = newPay(); render(); return; } return refresh(); }
    case 'pm': pay.method = id; pay.given = null; return refresh();
    case 'given': pay.given = +t.dataset.v; return refresh();
    case 'tipadd': pay.tip += +t.dataset.v; return refresh();
    case 'tiprest': pay.tip += pay.given - cartTotal() - pay.tip; return refresh();
    case 'disc': { const ty = t.dataset.t, v = +t.dataset.v;
      pay.disc = ty === 'none' || (pay.disc && pay.disc.type === ty && pay.disc.v === v) ? null : {type:ty, v}; pay.given = null; return refresh(); }
    case 'done': return finishSale();
    case 'clear': if (confirm('Warenkorb leeren?')) { cart = []; layer = null; pay = newPay(); render(); } return;
    case 'freePos': return freeSheet();
    case 'freeAdd': { const v = parseEur($('#fp').value); if (isNaN(v) || v <= 0) return toast('Bitte Betrag eingeben');
      cart.push({free:true, name:$('#fn').value.trim() || 'Sonstiges', price:v, qty:1}); layer = null; return render(); }
    case 'scan': return scanSheet();
    /* Produkte */
    case 'new': return editSheet();
    case 'edit': return editSheet(id);
    case 'addvar': readEdit(); _edit.p.variants.push({id:uid(), name:'', price:0, stock:null}); return refresh();
    case 'delv': readEdit(); _edit.p.variants.splice(i, 1); return refresh();
    case 'saveP': {
      readEdit(); const {p, isNew} = _edit;
      if (!p.name.trim()) return toast('Bitte einen Namen eingeben');
      p.name = p.name.trim(); p.variants.forEach((v, k) => { if (!v.name) v.name = p.variants.length > 1 ? 'Variante ' + (k + 1) : 'Standard'; });
      if (isNew) S.products.push(p); else S.products[S.products.findIndex(x => x.id === p.id)] = p;
      S.settings.demo = false; save(); layer = null; return render();
    }
    case 'dup': { readEdit(); const c = JSON.parse(JSON.stringify(_edit.p)); c.id = uid(); c.name += ' (Kopie)'; c.variants.forEach(v => v.id = uid()); S.products.push(c); save(); layer = null; render(); return editSheet(c.id); }
    case 'delP': if (confirm('Produkt wirklich löschen? Bereits verkaufte Artikel bleiben im Abschluss erhalten.')) { S.products = S.products.filter(x => x.id !== _edit.p.id); cart = cart.filter(c => c.free || c.pid !== _edit.p.id); save(); layer = null; render(); } return;
    case 'photo': return $('#photo').click();
    case 'nophoto': readEdit(); delete _edit.p.img; return refresh();
    case 'cats': return catSheet();
    case 'cadd': { const name = $('#cnew').value.trim(); if (!name) return toast('Bitte einen Namen eingeben');
      if (S.cats.some(c => c.name.toLowerCase() === name.toLowerCase())) return toast('Die Kategorie gibt es schon');
      S.cats.push({id:'k' + uid(), name}); save(); return refresh(); }
    case 'cup': case 'cdown': { const j = a === 'cup' ? i - 1 : i + 1; if (j < 0 || j >= S.cats.length) return; [S.cats[i], S.cats[j]] = [S.cats[j], S.cats[i]]; save(); return refresh(); }
    case 'cdel': { const c = S.cats[i], n = S.products.filter(p => p.cat === c.id).length;
      if (S.cats.length < 2) return toast('Eine Kategorie muss bleiben');
      if (n) return toast(`Noch ${n} ${n === 1 ? 'Produkt' : 'Produkte'} drin. Erst umsortieren.`);
      if (confirm(`Kategorie „${c.name}“ löschen?`)) { S.cats.splice(i, 1); save(); refresh(); } return; }
    case 'labels': return labelsSheet();
    case 'labprint': if (!_lab.size) return toast('Bitte mindestens ein Produkt wählen'); return printLabels();
    case 'lowshare': { const txt = 'Nachproduzieren (st.o.lz):\n' + lowList().map(({p, v}) => `- ${p.name}${p.variants.length > 1 ? ' ' + v.name : ''}: ${v.stock === 0 ? 'ausverkauft' : 'noch ' + v.stock}`).join('\n');
      if (navigator.share) navigator.share({text:txt}).catch(() => {}); else { navigator.clipboard && navigator.clipboard.writeText(txt); toast('Liste kopiert'); } return; }
    /* Märkte */
    case 'markets': return marketsSheet();
    case 'msel': S.settings.market = id; save(); return refresh();
    case 'mnew': return marketEditSheet();
    case 'medit': return marketEditSheet(id);
    case 'msave': { const m = _m.m, name = $('#mn').value.trim(); if (!name) return toast('Bitte einen Namen eingeben');
      const g = x => { const v = parseEur($(x).value || '0'); return isNaN(v) || v < 0 ? 0 : v; };
      Object.assign(m, {name, date:$('#md').value, fee:g('#mf'), travel:g('#mt'), other:g('#mo')});
      if (_m.isNew) { S.markets.push(m); if (!S.settings.market) S.settings.market = m.id; } else S.markets[S.markets.findIndex(x => x.id === m.id)] = m;
      save(); return marketsSheet(); }
    case 'mdel': { const m = _m.m;
      if (S.sales.some(s => s.market === m.id)) return toast('Auf diesem Markt gibt es Verkäufe, Löschen nicht möglich');
      if (confirm(`Markt „${m.name}“ löschen?`)) { S.markets = S.markets.filter(x => x.id !== m.id); if (S.settings.market === m.id) S.settings.market = ''; save(); marketsSheet(); } return; }
    /* Abschluss */
    case 'void': return voidSale(id);
    case 'csv': return csv();
    case 'backup': return backupShare();
    case 'restore': return $('#file').click();
    case 'hpexport': return hpExport();
    case 'count': return countSheet();
    case 'csave': { const {gez, soll} = countCalc(); S.counts[ui.day] = {sum:gez, soll, diff:gez - soll, t:Date.now()}; save(); return close(); }
    /* PIN */
    case 'pinset': return pinSheet('set1');
    case 'pinoff': return pinSheet('off');
    case 'pk': return pinKey(t.dataset.k);
    case 'pinreset': if (confirm('Den PIN-Schutz entfernen? Die Daten bleiben erhalten.')) { S.settings.pinHash = ''; save(); layer = null; render(); } return;
    /* Aufträge */
    case 'onew': return orderSheet();
    case 'oedit': return orderSheet(id);
    case 'osave': {
      const o = _o.o, g = x => $(x).value.trim(), name = g('#on'), what = g('#ow');
      if (!name || !what) return toast('Bitte Name und Beschreibung eingeben');
      const pr = parseEur(g('#op') || '0'), dp = parseEur(g('#od') || '0');
      Object.assign(o, {name, contact:g('#oc'), what, price:isNaN(pr) ? 0 : pr, due:g('#odue'), status:g('#os'), note:g('#ono'), dep:g('#om')});
      if (!_o.hadDeposit && dp > 0) {      // Anzahlung sofort als Einnahme buchen
        const sale = {id:uid(), t:Date.now(), items:[{name:'Anzahlung: ' + name, vname:'', cat:'sonst', catn:'Anzahlungen', price:dp, qty:1, net:dp, orderId:undefined}], total:dp, discount:0, tip:0, pay:o.dep, given:null, market:S.settings.market || ''};
        S.sales.push(sale); o.deposit = dp; o.depositSale = sale.id;
      }
      if (o.status === 'abgeholt') o.contact = '';
      if (_o.isNew) S.orders.push(o); else S.orders[S.orders.findIndex(x => x.id === o.id)] = o;
      save(); layer = null; render(); if (!_o.hadDeposit && o.deposit) toast(`Anzahlung ${eur(o.deposit)} gebucht`); return; }
    case 'odel': if (confirm('Auftrag löschen?')) { S.orders = S.orders.filter(x => x.id !== _o.o.id); save(); layer = null; render(); } return;
    case 'ocollect': { const o = S.orders.find(x => x.id === id), rest = orderRest(o);
      if (!rest) { o.status = 'abgeholt'; o.contact = ''; save(); return render(); }
      if (!cart.some(c => c.orderId === o.id)) cart.push({free:true, name:`Auftrag ${o.name} (Rest)`, price:rest, qty:1, orderId:o.id});
      ui.tab = 'kasse'; ui.reset = true; render(); toast('Restbetrag liegt im Warenkorb'); return; }
    /* Cloud */
    case 'cloud': return cloudSheet();
    case 'clogin': return cloudLoginFlow();
    case 'ccodeok': return cloudDo(async () => { await cloudVerify(_cloud.factorId, $('#ccode').value); _cloud.step = 'ready'; _cloud.msg = 'Angemeldet. Die erste Sicherung startet gleich.'; cloudDirty(); cloudPush(true); });
    case 'cpush': return cloudDo(async () => { const ok = await cloudPush(false); _cloud.msg = ok ? 'Gesichert.' : (cloud.conflict ? '' : cloud.err); });
    case 'cforce': return cloudDo(async () => { const ok = await cloudPush(true); _cloud.msg = ok ? 'Cloud überschrieben.' : cloud.err; });
    case 'cpull': return cloudDo(async () => {
      const r = await cloudPull();
      if (!confirm(`Aus der Cloud wiederherstellen? Die Daten auf diesem Gerät werden ersetzt.\nStand der Cloud: ${new Date(r.updated_at).toLocaleString('de-DE')}`)) return;
      S = normalize(r.data); cloud.last = Date.now(); cloud.conflict = false; cloudSave(); save(); cart = []; layer = null; render(); toast('Aus der Cloud wiederhergestellt'); });
    case 'clogout': cloudLogout(); return cloudSheet();
  }
});

/* ===== Eingaben ===== */
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.ci !== undefined) { const v = t.value.trim(); if (v) { S.cats[+t.dataset.ci].name = v; save(); } }
  if (t.dataset.dn !== undefined) { _count[+t.dataset.dn] = Math.max(0, parseInt(t.value, 10) || 0); countCalc(); }
  if (t.id === 'q') { ui.q = t.value; const pos = t.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); }
  if (t.id === 'given') { const v = parseEur(t.value); pay.given = isNaN(v) ? null : v; refreshTyping(t); }
  if (t.id === 'tip') { const v = parseEur(t.value || '0'); pay.tip = isNaN(v) || v < 0 ? 0 : v; refreshTyping(t); }
  if (t.id === 'disc') { const v = parseEur(t.value || '0'); pay.disc = !isNaN(v) && v > 0 ? {type:'eur', v} : null; pay.given = null; refreshTyping(t); }
  if (t.id === 'float') { const v = parseEur(t.value); S.settings.float = isNaN(v) ? 0 : v; save(); }
  if (t.id === 'paypal') { S.settings.paypal = t.value.trim(); save(); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'day') { ui.day = t.value || tag(Date.now()); render(); }
  if (t.id === 'float') render();
  if (t.id === 'amarket') { ui.aMarket = t.value; render(); }
  if (t.dataset.ci !== undefined && !t.value.trim()) refresh();
  if (t.dataset.lp) { if (t.checked) _lab.add(t.dataset.lp); else _lab.delete(t.dataset.lp); }
  if (t.id === 'photo' && t.files[0]) {
    readEdit();
    shrink(t.files[0]).then(d => { _edit.p.img = d; refresh(); }).catch(() => toast('Foto konnte nicht gelesen werden'));
  }
  if (t.id === 'file' && t.files[0]) {
    const r = new FileReader();
    r.onload = () => {
      try { const d = JSON.parse(r.result); if (!d.products || !d.sales) throw 0; if (!confirm('Aktuelle Daten durch das Backup ersetzen?')) return; S = normalize(d); save(); cart = []; render(); toast('Backup geladen'); }
      catch (err) { toast('Datei ist kein gültiges Backup'); }
      t.value = '';
    };
    r.readAsText(t.files[0]);
  }
});
