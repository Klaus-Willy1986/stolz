'use strict';
/* ===== Sheet-Grundlagen ===== */
function open(html) { layer = html; renderLayer(); }
function close() { if (typeof stopScan === 'function') stopScan(); layer = null; render(); }
function renderLayer() {
  const el = $('#layer');
  if (!layer) { el.innerHTML = ''; return; }
  const typed = document.activeElement && document.activeElement.id;
  el.innerHTML = `<div class="sheetbg" data-act="bg"><div class="sheet" id="sheet">${typeof layer === 'function' ? layer() : layer}</div></div>`;
  if (typed) { const f = document.getElementById(typed); if (f && f.focus && f.tagName === 'INPUT') { f.focus(); try { const l = f.value.length; f.setSelectionRange(l, l); } catch (e) {} } }
}
const head = t => `<h2>${t}<button class="x" data-act="close">×</button></h2>`;
function refresh() { if (isWide() && ui.tab === 'kasse' && !layer) return render(); const sc = $('#sheet')?.scrollTop; renderLayer(); if (sc) $('#sheet').scrollTop = sc; }
function refreshTyping(inp) {   // Sheet neu zeichnen, Cursor im Eingabefeld behalten
  const id = inp.id, pos = inp.selectionStart; refresh();
  const f = document.getElementById(id); if (f) { f.focus(); try { f.setSelectionRange(pos, pos); } catch (e) {} }
}

/* ===== Kasse ===== */
function variantSheet(pid) {
  open(() => {
    const p = prod(pid);
    return head(esc(p.name)) + p.variants.map(v => {
      const rest = v.stock === null ? Infinity : v.stock - inCart(pid, v.id);
      return `<button class="var" data-act="addv" data-pid="${pid}" data-vid="${v.id}" ${rest <= 0 ? 'disabled' : ''}>
        <span>${esc(v.name)}${v.stock !== null ? `<br><span class="hint ${rest <= LOW && rest > 0 ? 'warn' : ''}">${rest <= 0 ? 'ausverkauft' : rest + ' da'}</span>` : ''}</span><b>${eur(v.price)}</b></button>`;
    }).join('');
  });
}
function cartSheet() { pay = newPay(); open(() => head('Kassieren') + cartBody()); }
function freeSheet() {
  open(`${head('Freier Betrag')}
    <label>Betrag (€)</label><input class="in" id="fp" inputmode="decimal" placeholder="z. B. 7,50" autofocus>
    <label>Bezeichnung</label><input class="in" id="fn" placeholder="Sonstiges">
    <button class="btn prim big" style="margin-top:1rem" data-act="freeAdd">In den Warenkorb</button>`);
  setTimeout(() => $('#fp')?.focus(), 50);
}

/* ===== Produkt bearbeiten ===== */
let _edit = null;
function editSheet(id) {
  const isNew = !id;
  const p = isNew ? {id:uid(), name:'', cat:S.cats[0].id, variants:[{id:uid(), name:'Standard', price:0, stock:null}]} : JSON.parse(JSON.stringify(prod(id)));
  _edit = {p, isNew};
  open(() => {
    const e = _edit.p, b = e.bundle || {};
    return head(isNew ? 'Neues Produkt' : 'Produkt bearbeiten') + `
      <label>Name</label><input class="in" id="en" value="${esc(e.name)}" placeholder="z. B. Eichelkörbchen">
      <label>Kategorie</label><select class="in" id="ec">${S.cats.map(c => `<option value="${esc(c.id)}" ${e.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <label>Foto</label>
      <div class="photoRow">${photo(e)}
        <button class="btn small" data-act="photo">Foto aufnehmen / wählen</button>
        ${e.img ? '<button class="btn small rot" data-act="nophoto">Entfernen</button>' : ''}
        <input type="file" id="photo" accept="image/*" hidden></div>
      <label>Varianten (Name · Preis € · Bestand)</label>
      ${e.variants.map((v, i) => `<div class="vblock"><div class="vrow">
        <input class="in" data-vi="${i}" data-f="name" value="${esc(v.name)}" placeholder="Variante">
        <input class="in" data-vi="${i}" data-f="price" inputmode="decimal" value="${v.price ? eurIn(v.price) : ''}" placeholder="€">
        <input class="in" data-vi="${i}" data-f="stock" inputmode="numeric" value="${v.stock === null ? '' : v.stock}" placeholder="∞">
        <button class="x" data-act="delv" data-i="${i}" ${e.variants.length < 2 ? 'disabled' : ''}>×</button></div>
        <div class="vcost">Einkaufspreis € <input class="in" data-vi="${i}" data-f="cost" inputmode="decimal" value="${v.cost != null ? eurIn(v.cost) : ''}" placeholder="optional"></div></div>`).join('')}
      <button class="btn small" data-act="addvar">+ Variante</button>
      <label>Mengenpreis (optional), z. B. 3 Stück für 20 €</label>
      <div style="display:flex;gap:.4rem;align-items:center"><input class="in" id="bq" inputmode="numeric" placeholder="Menge" value="${b.qty || ''}" style="width:5.5rem">
        <span>für</span><input class="in" id="bp" inputmode="decimal" placeholder="€" value="${b.price ? eurIn(b.price) : ''}" style="width:6rem"></div>
      <p class="hint">Der Mengenpreis gilt für die teuersten Stücke, übrige Stücke kosten normal.</p>
      <button class="btn prim big" style="margin-top:1rem" data-act="saveP">Speichern</button>
      ${isNew ? '' : `<div style="display:flex;gap:.5rem;margin-top:.5rem"><button class="btn" style="flex:1" data-act="dup">Kopieren</button><button class="btn rot" style="flex:1" data-act="delP">Löschen</button></div>`}`;
  });
}
function readEdit() {   // Eingaben aus dem offenen Formular in _edit.p übernehmen
  const e = _edit && _edit.p; if (!e || !$('#en')) return;
  e.name = $('#en').value; e.cat = $('#ec').value;
  document.querySelectorAll('[data-vi]').forEach(inp => {
    const v = e.variants[+inp.dataset.vi], f = inp.dataset.f, val = inp.value.trim();
    if (f === 'name') v.name = val;
    if (f === 'price') v.price = val === '' || isNaN(parseEur(val)) ? 0 : parseEur(val);
    if (f === 'stock') v.stock = val === '' ? null : Math.max(0, parseInt(val, 10) || 0);
    if (f === 'cost') { if (val === '' || isNaN(parseEur(val))) delete v.cost; else v.cost = parseEur(val); }
  });
  const q = parseInt($('#bq').value, 10), bp = parseEur($('#bp').value);
  if (q > 1 && bp > 0) e.bundle = {qty:q, price:bp}; else delete e.bundle;
}

/* ===== Kategorien ===== */
function catSheet() {
  open(() => head('Kategorien') + S.cats.map((c, i) => {
    const n = S.products.filter(p => p.cat === c.id).length;
    return `<div class="row"><div class="grow"><input class="in" data-ci="${i}" value="${esc(c.name)}"><div class="s">${n} ${n === 1 ? 'Produkt' : 'Produkte'}</div></div>
      <button class="x" data-act="cup" data-i="${i}" ${i === 0 ? 'disabled' : ''}>↑</button>
      <button class="x" data-act="cdown" data-i="${i}" ${i === S.cats.length - 1 ? 'disabled' : ''}>↓</button>
      <button class="x" data-act="cdel" data-i="${i}">×</button></div>`;
  }).join('') + `<label>Neue Kategorie</label>
    <div style="display:flex;gap:.4rem"><input class="in" id="cnew" placeholder="z. B. Weihnachtsdeko"><button class="btn prim" data-act="cadd">Hinzufügen</button></div>
    <p class="hint">Namen direkt im Feld ändern. Löschen geht nur, wenn kein Produkt mehr in der Kategorie liegt.</p>`);
}

/* ===== Märkte ===== */
let _m = null;
function marketsSheet() {
  open(() => head('Märkte') + (S.markets.length ? S.markets.map(m => {
    const c = (m.fee || 0) + (m.travel || 0) + (m.other || 0), n = S.sales.filter(s => s.market === m.id && !s.void).length;
    return `<div class="row"><button class="x" data-act="msel" data-id="${m.id}" title="Aktueller Markt" style="${S.settings.market === m.id ? 'background:var(--salbei-dunkel);color:#fff' : ''}">${S.settings.market === m.id ? '✓' : ''}</button>
      <div class="grow" data-act="medit" data-id="${m.id}" style="cursor:pointer"><div class="t">${esc(m.name)}</div>
      <div class="s">${datumDe(m.date)}${c ? ' · Kosten ' + eur(c) : ''} · ${n} Verkäufe</div></div><span data-act="medit" data-id="${m.id}">›</span></div>`;
  }).join('') : '<div class="hint">Noch kein Markt angelegt.</div>') +
    `<button class="btn prim big" style="margin-top:.8rem" data-act="mnew">+ Neuer Markt</button>
     <p class="hint">Der Haken zeigt den aktuellen Markt. Alle Verkäufe werden diesem Markt zugeordnet. So siehst du später unter „Zahlen“, welcher Markt sich gelohnt hat.</p>`);
}
function marketEditSheet(id) {
  const m = id ? Object.assign({}, market(id)) : {id:uid(), name:'', date:tag(Date.now()), fee:0, travel:0, other:0};
  _m = {m, isNew:!id};
  open(() => `${head(_m.isNew ? 'Neuer Markt' : 'Markt bearbeiten')}
    <label>Name</label><input class="in" id="mn" value="${esc(m.name)}" placeholder="z. B. Weihnachtsmarkt Assenheim">
    <label>Datum</label><input class="in" id="md" type="date" value="${esc(m.date)}">
    <label>Standgebühr (€)</label><input class="in" id="mf" inputmode="decimal" value="${m.fee ? eurIn(m.fee) : ''}" placeholder="0,00">
    <label>Fahrtkosten (€)</label><input class="in" id="mt" inputmode="decimal" value="${m.travel ? eurIn(m.travel) : ''}" placeholder="0,00">
    <label>Sonstige Kosten (€)</label><input class="in" id="mo" inputmode="decimal" value="${m.other ? eurIn(m.other) : ''}" placeholder="0,00">
    <button class="btn prim big" style="margin-top:1rem" data-act="msave">Speichern</button>
    ${_m.isNew ? '' : '<button class="btn slim rot" data-act="mdel">Löschen</button>'}`);
}

/* ===== Kassensturz ===== */
const DENOMS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];
let _count = {};
function countSheet() {
  _count = {};
  open(() => {
    const ok = salesOf(ui.day).filter(s => !s.void);
    const soll = S.settings.float + sum(ok.filter(s => s.pay === 'bar'), s => s.total) + sum(ok.filter(s => s.pay === 'bar'), s => s.tip || 0);
    const gez = sum(DENOMS, d => d * (_count[d] || 0));
    return head('Kassensturz') + `<p class="hint">Zähle Scheine und Münzen, trage die Anzahl ein.</p>` +
      DENOMS.map(d => `<div class="row" style="padding:.35rem 0"><div class="grow">${d >= 500 ? eur(d).replace(',00', '') + ' Schein' : eur(d) + ' Münze'}</div>
        <input class="in" data-dn="${d}" inputmode="numeric" style="width:5rem;text-align:right" value="${_count[d] || ''}" placeholder="0"></div>`).join('') +
      `<div class="kv b" style="margin-top:.6rem"><span>Gezählt</span><span id="cgez">${eur(gez)}</span></div>
       <div class="kv"><span>Soll</span><span>${eur(soll)}</span></div>
       <div class="kv b" id="cdiff"><span>Differenz</span><span>${gez - soll > 0 ? '+' : ''}${eur(gez - soll)}</span></div>
       <button class="btn prim big" style="margin-top:.8rem" data-act="csave">Speichern</button>`;
  });
}
function countCalc() {   // Summen live aktualisieren, ohne das Formular neu zu zeichnen
  const ok = salesOf(ui.day).filter(s => !s.void);
  const soll = S.settings.float + sum(ok.filter(s => s.pay === 'bar'), s => s.total) + sum(ok.filter(s => s.pay === 'bar'), s => s.tip || 0);
  const gez = sum(DENOMS, d => d * (_count[d] || 0));
  $('#cgez').textContent = eur(gez);
  $('#cdiff').innerHTML = `<span>Differenz</span><span>${gez - soll > 0 ? '+' : ''}${eur(gez - soll)}</span>`;
  return {gez, soll};
}

/* ===== PIN ===== */
let _pin = null;
function pinSheet(mode, tab) {
  _pin = {mode, tab, val:'', first:'', fails:0};
  open(() => {
    const t = {unlock:'PIN eingeben', set1:'Neue PIN (4 Ziffern)', set2:'PIN wiederholen', off:'Aktuelle PIN eingeben'}[_pin.mode];
    return head(t) + `<div class="pin">${[0, 1, 2, 3].map(i => `<i class="${i < _pin.val.length ? 'f' : ''}"></i>`).join('')}</div>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-act="pk" data-k="${n}">${n}</button>`).join('')}
        <button class="blank"></button><button data-act="pk" data-k="0">0</button><button data-act="pk" data-k="del">⌫</button></div>
      ${_pin.fails >= 5 && _pin.mode === 'unlock' ? '<button class="btn slim rot" data-act="pinreset">PIN vergessen: Schutz entfernen</button>' : ''}`;
  });
}

/* ===== Aufträge ===== */
let _o = null;
function orderSheet(id) {
  const o = id ? Object.assign({}, S.orders.find(x => x.id === id)) : {id:uid(), t:Date.now(), name:'', contact:'', what:'', price:0, deposit:0, dep:'bar', due:'', status:'offen', note:''};
  _o = {o, isNew:!id, hadDeposit:!!(o.deposit && o.depositSale)};
  open(() => {
    const o = _o.o;
    return `${head(_o.isNew ? 'Neuer Auftrag' : 'Auftrag')}
      <label>Name des Kunden</label><input class="in" id="on" value="${esc(o.name)}" placeholder="z. B. Familie Berg">
      <label>Kontakt (Telefon oder Mail, optional)</label><input class="in" id="oc" value="${esc(o.contact)}" autocomplete="off">
      <label>Was soll angefertigt werden?</label><textarea class="in" id="ow" placeholder="z. B. Lieblingsplatz mit Schriftzug „Familie Berg“">${esc(o.what)}</textarea>
      <label>Preis (€)</label><input class="in" id="op" inputmode="decimal" value="${o.price ? eurIn(o.price) : ''}" placeholder="0,00">
      <label>Anzahlung (€)${_o.hadDeposit ? ' – bereits kassiert' : ''}</label>
      <div style="display:flex;gap:.4rem"><input class="in" id="od" inputmode="decimal" value="${o.deposit ? eurIn(o.deposit) : ''}" placeholder="0,00" ${_o.hadDeposit ? 'disabled' : ''}>
        <select class="in" id="om" style="width:7rem" ${_o.hadDeposit ? 'disabled' : ''}>${['bar', 'karte', 'paypal'].map(m => `<option value="${m}" ${o.dep === m ? 'selected' : ''}>${{bar:'Bar', karte:'Karte', paypal:'PayPal'}[m]}</option>`).join('')}</select></div>
      <label>Wunschtermin</label><input class="in" id="odue" type="date" value="${esc(o.due)}">
      <label>Status</label><select class="in" id="os">${['offen', 'fertig', 'abgeholt'].map(s => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <label>Notiz</label><input class="in" id="ono" value="${esc(o.note)}">
      <button class="btn prim big" style="margin-top:1rem" data-act="osave">Speichern</button>
      ${_o.isNew ? '' : '<button class="btn slim rot" data-act="odel">Löschen</button>'}
      <p class="hint">Eine Anzahlung wird sofort als Einnahme im Tagesabschluss gebucht. Beim Löschen eines Auftrags bleibt diese Buchung bestehen, ein Storno machst du unter „Abschluss“.</p>`;
  });
}

/* ===== Etiketten ===== */
let _lab = new Set();
function labelsSheet() {
  _lab = new Set(S.products.map(p => p.id));
  open(() => head('Etiketten drucken') + `<p class="hint">Pro Variante ein Etikett mit QR-Code, Name und Preis. Mit der Kamera-Taste in der Kasse scannst du sie. Zum Speichern als PDF im Druckdialog „Als PDF speichern“ wählen.</p>` +
    S.cats.map(c => { const ps = S.products.filter(p => p.cat === c.id); return ps.length ? `<div class="grp">${esc(c.name)}</div>` + ps.map(p => `
      <label style="display:flex;gap:.6rem;align-items:center;margin:0;padding:.4rem 0;color:var(--tinte);font-size:1rem"><input type="checkbox" data-lp="${p.id}" ${_lab.has(p.id) ? 'checked' : ''}>${esc(p.name)} <span class="hint">${p.variants.length} ${p.variants.length === 1 ? 'Etikett' : 'Etiketten'}</span></label>`).join('') : ''; }).join('') +
    `<button class="btn prim big" style="margin-top:1rem" data-act="labprint">Drucken / als PDF</button>`);
}

/* ===== Scan ===== */
function scanSheet() {
  open(`${head('Etikett scannen')}
    <div class="scanwrap"><video id="vid" playsinline muted></video><div class="frame"></div></div>
    <p class="hint" id="scanmsg">Kamera wird gestartet …</p>
    <div id="scanlist"></div>
    <button class="btn prim big" data-act="close">Fertig</button>`);
  startScan();
}

/* ===== Cloud ===== */
let _cloud = {step:'start', msg:'', enroll:null, factorId:''};
function cloudSheet() {
  _cloud = {step:cloudReady() ? 'ready' : 'start', msg:'', enroll:null, factorId:''};
  open(() => {
    const c = _cloud, m = c.msg ? `<div class="note">${esc(c.msg)}</div>` : '';
    if (c.step === 'ready') return head('Cloud-Sicherung') + m + `
      <div class="kv"><span>Konto</span><span>${esc(cloud.email)}</span></div>
      <div class="kv"><span>Letzte Sicherung</span><span>${cloud.last ? new Date(cloud.last).toLocaleString('de-DE') : 'noch keine'}</span></div>
      ${cloud.conflict ? '<div class="note"><b>Konflikt:</b> Ein anderes Gerät hat neuer gesichert. Hole zuerst die Daten aus der Cloud, oder überschreibe die Cloud bewusst mit diesem Gerät.</div>' : ''}
      ${cloud.err ? `<div class="note">Letzter Fehler: ${esc(cloud.err)}</div>` : ''}
      <button class="btn prim big" data-act="cpush">Jetzt sichern</button>
      <button class="btn slim" data-act="cpull">Aus der Cloud wiederherstellen</button>
      ${cloud.conflict ? '<button class="btn slim rot" data-act="cforce">Cloud mit diesem Gerät überschreiben</button>' : ''}
      <button class="btn slim" data-act="clogout">Abmelden</button>
      <p class="hint">Gesichert wird automatisch kurz nach jeder Änderung, sobald Netz da ist. Immer nur ein Gerät sichert aktiv. Das ist eine Sicherungskopie, kein Live-Abgleich.</p>`;
    if (c.step === 'code') return head('Zwei-Faktor-Code') + m + `
      <label>6-stelliger Code aus der Authenticator-App</label>
      <input class="in" id="ccode" inputmode="numeric" autocomplete="one-time-code" maxlength="8" autofocus>
      <button class="btn prim big" style="margin-top:1rem" data-act="ccodeok">Bestätigen</button>`;
    if (c.step === 'enroll') return head('Zwei-Faktor einrichten') + m + `
      <p class="hint">1. Authenticator-App öffnen (z. B. Google Authenticator, Microsoft Authenticator, 2FAS). 2. QR-Code scannen. 3. Den angezeigten Code unten eintragen.</p>
      <div class="qrbox">${qrSvg(c.enroll.totp.uri)}</div>
      <div class="hint" style="word-break:break-all">Oder Schlüssel von Hand eintragen:<br><b>${esc(c.enroll.totp.secret)}</b></div>
      <label>6-stelliger Code</label><input class="in" id="ccode" inputmode="numeric" autocomplete="one-time-code" maxlength="8">
      <button class="btn prim big" style="margin-top:1rem" data-act="ccodeok">Bestätigen</button>`;
    return head('Cloud-Sicherung') + m + `
      <p class="hint">Sichert den gesamten Datenbestand verschlüsselt übertragen in dein Supabase-Projekt, geschützt mit Passwort und Zwei-Faktor-Code. Die Einrichtung steht in <b>KASSE-CLOUD.md</b> im Projektordner.</p>
      <label>Projekt-Adresse</label><input class="in" id="curl" placeholder="https://xxxx.supabase.co" value="${esc(cloud.url)}" autocapitalize="off" autocomplete="off">
      <label>Öffentlicher Schlüssel (anon / publishable key)</label><input class="in" id="ckey" value="${esc(cloud.key)}" autocapitalize="off" autocomplete="off">
      <label>E-Mail</label><input class="in" id="cmail" type="email" value="${esc(cloud.email)}" autocapitalize="off">
      <label>Passwort</label><input class="in" id="cpw" type="password" autocomplete="current-password">
      <button class="btn prim big" style="margin-top:1rem" data-act="clogin">Anmelden</button>`;
  });
}
