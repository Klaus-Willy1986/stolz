'use strict';
/* ===== Gemeinsame Bausteine ===== */
const isWide = () => window.matchMedia('(min-width: 820px)').matches;
const imgCss = u => `background-image:url('${String(u).replace(/'/g, '%27')}')`;
const photo = p => p.img ? `<span class="ph" style="${imgCss(p.img)}"></span>` :
  `<span class="ph" style="background-color:${catColor(p.cat)}"><b>${esc((p.name || '?').trim().charAt(0).toUpperCase())}</b></span>`;
function qrSvg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({cellSize:4, margin:0, scalable:true});
}
const salesOf = d => S.sales.filter(s => tag(s.t) === d);
const netOf = i => i.net != null ? i.net : i.qty * i.price;
const soldMap = () => {            // verkaufte Stückzahl je Variante (ohne stornierte Verkäufe)
  const m = {}; S.sales.filter(s => !s.void).forEach(s => s.items.forEach(i => { if (i.vid) m[i.vid] = (m[i.vid] || 0) + i.qty; })); return m;
};
const lowList = () => {            // Varianten, die knapp oder aus sind
  const sold = soldMap(), out = [];
  S.products.forEach(p => p.variants.forEach(v => { if (v.stock !== null && v.stock <= LOW) out.push({p, v, sold:sold[v.id] || 0}); }));
  return out.sort((a, b) => a.v.stock - b.v.stock);
};
const demoNote = () => S.settings.demo ? `<div class="note"><button data-act="demoOk">OK</button>Beispielprodukte und Beispielpreise. Bitte unter „Produkte“ an Claudias echte Preise anpassen.</div>` : '';

function updateSub() {
  const el = $('#sub'); if (!el) return;
  el.innerHTML = esc(new Date().toLocaleDateString('de-DE', {weekday:'short', day:'numeric', month:'short'})) + (cloudLabel() ? '<br>' + esc(cloudLabel()) : '');
}

/* ===== Rendering ===== */
function render() {
  document.querySelectorAll('nav button').forEach(b => {
    b.classList.toggle('on', b.dataset.tab === ui.tab);
    if (b.dataset.tab === 'produkte') b.innerHTML = 'Produkte' + (lowList().length ? '<span class="dot"></span>' : '');
  });
  updateSub();
  const m = $('#main'), keep = m.scrollTop;
  const sc = ['.left', '.cartpane'].map(s => m.querySelector(s)?.scrollTop || 0);
  const wide = isWide() && ui.tab === 'kasse';
  m.className = wide ? 'wide' : '';
  const views = {kasse:viewKasse, produkte:viewProdukte, auftraege:viewAuftraege, auswertung:viewAuswertung, abschluss:viewAbschluss};
  m.innerHTML = views[ui.tab]();
  if (ui.reset) { m.scrollTop = 0; ui.reset = false; }
  else {
    m.scrollTop = keep;
    ['.left', '.cartpane'].forEach((s, i) => { const el = m.querySelector(s); if (el) el.scrollTop = sc[i]; });
  }
  const cb = $('#cartbar'), n = cartCount();
  cb.classList.toggle('hide', !(ui.tab === 'kasse' && n > 0 && !wide));
  cb.innerHTML = `<span>🧺 ${n} Artikel</span><span>${eur(cartTotal())} &nbsp;›</span>`;
  renderLayer();
}

/* ===== Kasse ===== */
function viewKasse() {
  const left = viewKasseLeft();
  if (!isWide()) return left;
  return `<div class="split"><div class="left">${left}</div><aside class="cartpane"><h2 class="ph2">Warenkorb</h2>${cart.length ? cartBody() : '<div class="leerhinweis">Tippe links auf ein Produkt.</div>'}</aside></div>`;
}
function viewKasseLeft() {
  const cats = ['alle', ...S.cats.map(c => c.id).filter(k => S.products.some(p => p.cat === k))];
  const q = ui.q.trim().toLowerCase();
  const list = S.products.filter(p => (ui.cat === 'alle' || p.cat === ui.cat) &&
    (!q || (p.name + ' ' + p.variants.map(v => v.name).join(' ')).toLowerCase().includes(q)));
  const tiles = list.map(p => {
    const prices = p.variants.map(v => v.price), lo = Math.min(...prices), hi = Math.max(...prices);
    const rest = v => v.stock === null ? Infinity : v.stock - inCart(p.id, v.id);
    const ausverkauft = p.variants.every(v => rest(v) <= 0);
    const low = p.variants.filter(v => rest(v) > 0 && rest(v) <= LOW && v.stock !== null);
    const n = inCart(p.id);
    const stockSum = p.variants.some(v => v.stock === null) ? null : p.variants.reduce((a, v) => a + v.stock, 0);
    const parts = [];
    if (p.variants.length > 1) parts.push(`${p.variants.length} Varianten`); else parts.push(esc(p.variants[0]?.name || ''));
    if (ausverkauft) parts.push('ausverkauft');
    else if (stockSum !== null) parts.push(`${stockSum} da`);
    if (!ausverkauft && low.length) parts.push(low.length === 1 && p.variants.length === 1 ? `nur noch ${rest(low[0])}` : '⚠ knapp');
    const hasBundle = p.bundle && p.bundle.qty > 1;
    return `<button class="tile ${ausverkauft ? 'leer' : ''}" data-act="tap" data-id="${p.id}">
      ${n ? `<span class="badge">${n}</span>` : ''}
      ${photo(p)}
      <span class="tl"><span class="n">${esc(p.name)}</span>
      <span class="p">${lo === hi ? eur(lo) : 'ab ' + eur(lo)}</span>
      <span class="m ${low.length && !ausverkauft ? 'low' : ''}">${parts.join(' · ')}</span>
      ${hasBundle ? `<span class="m">${p.bundle.qty} für ${eur(p.bundle.price)}</span>` : ''}</span>
    </button>`;
  }).join('');
  const mk = market(S.settings.market);
  const chips = cats.map(c => `<button class="chip ${ui.cat === c ? 'on' : ''}" data-act="cat" data-id="${c}">${c === 'alle' ? '' :
    (t => t ? `<span class="th" style="${imgCss(t.img)}"></span>` : '')(S.products.find(p => p.cat === c && p.img))}${c === 'alle' ? 'Alle' : esc(catName(c))}</button>`).join('');
  return `${demoNote()}
    <div class="bar"><input id="q" type="search" placeholder="Suchen …" value="${esc(ui.q)}" autocomplete="off">
      <button class="btn" data-act="scan" title="Etikett scannen">📷</button><button class="btn" data-act="freePos">+ Betrag</button></div>
    <div class="chips"><button class="chip" data-act="markets">📍 ${esc(mk ? mk.name : 'Markt wählen')}</button>${chips}</div>
    ${list.length ? `<div class="grid">${tiles}</div>` : `<div class="leerhinweis">Nichts gefunden.<br>Mit „+ Betrag“ kannst du einen freien Betrag kassieren.</div>`}`;
}

/* ===== Warenkorb und Bezahlen (Sheet am Handy, rechte Spalte am Tablet) ===== */
function cartBody() {
  const pr = pricing(), total = pr.total;
  const rows = pr.lines.map(l => `<div class="row"><div class="grow"><div class="t">${esc(l.name)}</div>
      <div class="s">${esc(l.free ? 'Freier Betrag' : l.vname)} ${eur(l.price)}${l.bundle ? ' · Mengenpreis' : ''}</div></div>
      <div class="step"><button data-act="dec" data-i="${l.i}">−</button><span>${l.qty}</span><button data-act="inc" data-i="${l.i}">+</button></div>
      <b style="min-width:4.5rem;text-align:right">${eur(l.gross)}</b></div>`).join('');
  const need = total + pay.tip;
  const given = pay.given, rueck = given === null ? null : given - need;
  const quicks = [...new Set([need, ...[5, 10, 20, 50, 100].map(x => x * 100).filter(x => x >= need)])].slice(0, 5);
  const d = pay.disc, on = (t, v) => d && d.type === t && (v === undefined || d.v === v) ? 'on' : '';
  let ppHtml = '';
  if (pay.method === 'paypal') {
    const name = String(S.settings.paypal || '').replace(/^https?:\/\/(www\.)?paypal\.me\//i, '').replace(/[^\w.-]/g, '');
    ppHtml = name
      ? `<div class="qrbox">${qrSvg(`https://paypal.me/${name}/${(need / 100).toFixed(2)}EUR`)}<div class="hint">Kunde scannt den Code, Betrag ${eur(need)} ist schon eingetragen.<br>Wenn die Zahlung eingegangen ist, auf „Bezahlt“ tippen.</div></div>`
      : `<div class="note">Für den PayPal-QR-Code den PayPal.me-Namen unter <b>Abschluss → Einstellungen</b> eintragen.</div>`;
  }
  return (rows || '<div class="hint">Warenkorb leer.</div>') + `
    <div class="quick">${[['pct', 5, '−5 %'], ['pct', 10, '−10 %'], ['round', undefined, 'Abrunden']].map(([t, v, l]) =>
      `<button class="${on(t, v)}" data-act="disc" data-t="${t}" data-v="${v ?? 0}">${l}</button>`).join('')}
      <input class="in" id="disc" inputmode="decimal" placeholder="Rabatt €" style="width:6.5rem;padding:.5rem" value="${d && d.type === 'eur' ? eurIn(d.v) : ''}">
      ${d ? '<button data-act="disc" data-t="none">✕</button>' : ''}</div>
    ${pr.bundle || pr.manual ? `<div class="kv sub"><span>Zwischensumme</span><span>${eur(pr.gross)}</span></div>` : ''}
    ${pr.bundle ? `<div class="kv minus"><span>Mengenpreis</span><span>−${eur(pr.bundle)}</span></div>` : ''}
    ${pr.manual ? `<div class="kv minus"><span>Rabatt</span><span>−${eur(pr.manual)}</span></div>` : ''}
    <div class="sum"><span>Summe</span><span>${eur(total)}</span></div>
    <div class="seg">${['bar', 'karte', 'paypal'].map(m => `<button class="${pay.method === m ? 'on' : ''}" data-act="pm" data-id="${m}">${{bar:'Bar', karte:'Karte', paypal:'PayPal'}[m]}</button>`).join('')}</div>
    <label>Trinkgeld (€), optional</label>
    <div style="display:flex;gap:.4rem;align-items:center">
      <input class="in" id="tip" inputmode="decimal" placeholder="0,00" value="${pay.tip ? eurIn(pay.tip) : ''}" style="flex:1">
      <button class="btn small" data-act="tipadd" data-v="100">+1 €</button>
      <button class="btn small" data-act="tipadd" data-v="200">+2 €</button>
    </div>
    ${pay.tip ? `<div class="kv b"><span>Gesamt inkl. Trinkgeld</span><span>${eur(need)}</span></div>` : ''}
    ${ppHtml}
    ${pay.method === 'bar' ? `
      <div class="quick">${quicks.map(q => `<button data-act="given" data-v="${q}">${q === need ? 'passend' : eur(q).replace(',00', '')}</button>`).join('')}</div>
      <input class="in" id="given" inputmode="decimal" placeholder="Erhalten (€)" value="${given === null ? '' : eurIn(given)}">
      ${rueck === null ? '' : `<div class="rueck ${rueck < 0 ? 'fehlt' : ''}"><span>${rueck < 0 ? 'Es fehlen' : 'Rückgeld'}</span><span>${eur(Math.abs(rueck))}</span></div>`}
      ${rueck > 0 ? `<button class="btn" style="width:100%" data-act="tiprest">Rückgeld ${eur(rueck)} als Trinkgeld behalten</button>` : ''}` : ''}
    <button class="btn prim big" style="margin-top:.8rem" data-act="done" ${!cart.length || (pay.method === 'bar' && pay.given !== null && pay.given < need) ? 'disabled' : ''}>Bezahlt · ${eur(need)}</button>
    <button class="btn big rot" style="margin-top:.5rem;padding:.7rem;font-size:1rem" data-act="clear">Warenkorb leeren</button>`;
}

/* ===== Produkte ===== */
function viewProdukte() {
  const low = lowList();
  const groups = S.cats.map(c => {
    const ps = S.products.filter(p => p.cat === c.id);
    if (!ps.length) return '';
    return `<div class="grp">${esc(c.name)}</div><div class="card" style="padding:.2rem 1rem">${ps.map(p => `
      <div class="row" data-act="edit" data-id="${p.id}" style="cursor:pointer">
        <span class="thumb">${photo(p)}</span>
        <div class="grow"><div class="t">${esc(p.name)}</div>
        <div class="s">${p.variants.map(v => `${esc(v.name)} ${eur(v.price)}${v.stock !== null ? ' (' + v.stock + ')' : ''}`).join(' · ')}${p.bundle && p.bundle.qty > 1 ? ` · ${p.bundle.qty} für ${eur(p.bundle.price)}` : ''}</div></div>
        <span>›</span></div>`).join('')}</div>`;
  }).join('');
  return `${demoNote()}<button class="btn prim big" data-act="new">+ Neues Produkt</button>
    <div style="display:flex;gap:.5rem"><button class="btn slim" data-act="cats">Kategorien</button><button class="btn slim" data-act="labels">Etiketten drucken</button></div>
    ${low.length ? `<div class="card" style="margin-top:.8rem"><h3>Nachproduzieren</h3>
      ${low.map(({p, v, sold}) => `<div class="kv"><span>${esc(p.name)}${p.variants.length > 1 ? ' · ' + esc(v.name) : ''}</span>
        <span class="${v.stock === 0 ? 'warn' : ''}"><b>${v.stock === 0 ? 'ausverkauft' : 'noch ' + v.stock}</b>${sold ? ` <span class="hint">· ${sold} verkauft</span>` : ''}</span></div>`).join('')}
      <button class="btn slim" data-act="lowshare">Liste teilen</button></div>` : ''}
    ${groups}
    <p class="hint">Bestand leer lassen = unbegrenzt. Bei Einzelstücken Bestand 1 eintragen, dann ist es nach dem Verkauf automatisch weg.</p>`;
}

/* ===== Aufträge (Bestellungen, z. B. mit Namen gelasert) ===== */
const orderRest = o => Math.max(0, (o.price || 0) - (o.deposit || 0));
function viewAuftraege() {
  const by = st => S.orders.filter(o => o.status === st).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const row = o => `<div class="row" data-act="oedit" data-id="${o.id}" style="cursor:pointer">
      <div class="grow"><div class="t">${esc(o.name)} <span class="status ${o.status}">${o.status}</span></div>
      <div class="s">${esc(o.what)}${o.due ? ' · bis ' + datumDe(o.due) : ''}</div>
      <div class="s">${eur(o.price || 0)}${o.deposit ? ` · Anzahlung ${eur(o.deposit)} · Rest ${eur(orderRest(o))}` : ''}</div></div>
      ${o.status !== 'abgeholt' ? `<button class="btn small prim" data-act="ocollect" data-id="${o.id}">${orderRest(o) ? 'Rest kassieren' : 'Abgeholt'}</button>` : ''}</div>`;
  const block = (t, l) => l.length ? `<div class="grp">${t}</div><div class="card" style="padding:.2rem 1rem">${l.map(row).join('')}</div>` : '';
  return `<button class="btn prim big" data-act="onew">+ Neuer Auftrag</button>
    ${S.orders.length ? '' : '<div class="leerhinweis">Noch keine Aufträge.<br>Z. B. „Lieblingsplatz mit Namen Familie Berg“, mit Anzahlung und Wunschtermin.</div>'}
    ${block('Offen', by('offen'))}${block('Fertig, wartet auf Abholung', by('fertig'))}${block('Abgeholt', by('abgeholt').slice(-8).reverse())}
    <p class="hint">Datenschutz: Kontaktdaten nur für die Abwicklung speichern. Sie werden gelöscht, sobald der Auftrag abgeholt und bezahlt ist.</p>`;
}

/* ===== Zahlen (Auswertung) ===== */
function viewAuswertung() {
  const sel = ui.aMarket;
  const ms = sel === 'alle' ? S.sales : S.sales.filter(s => s.market === sel);
  const ok = ms.filter(s => !s.void);
  if (!ok.length) return `<div class="bar"><select id="amarket">${marketOptions(sel, true)}</select></div><div class="leerhinweis">Noch keine Verkäufe${sel === 'alle' ? '' : ' auf diesem Markt'}.</div>`;
  const turn = sum(ok, s => s.total), tips = sum(ok, s => s.tip || 0);
  const items = ok.flatMap(s => s.items.map(i => Object.assign({}, i, {t:s.t, n:netOf(i)})));
  const wc = items.filter(i => i.ucost != null);
  const cogs = sum(wc, i => i.ucost * i.qty), margin = sum(wc, i => i.n) - cogs;
  const marketIds = [...new Set(ok.map(s => s.market).filter(Boolean))];
  const mcost = id => { const m = market(id); return m ? (m.fee || 0) + (m.travel || 0) + (m.other || 0) : 0; };
  const costs = sum(sel === 'alle' ? marketIds : [sel], mcost);
  const result = turn - cogs - costs;
  const grp = {};
  items.forEach(i => { const k = i.name + (i.vname ? ' · ' + i.vname : ''); const g = grp[k] = grp[k] || {q:0, e:0, c:0, hc:0}; g.q += i.qty; g.e += i.n; if (i.ucost != null) { g.c += i.ucost * i.qty; g.hc += i.n; } });
  const top = Object.entries(grp).sort((a, b) => b[1].q - a[1].q).slice(0, 8), maxQ = top[0][1].q;
  const hours = Array(24).fill(0); ok.forEach(s => { hours[new Date(s.t).getHours()]++; });
  const h0 = Math.max(0, hours.findIndex(x => x) - 0), h1 = 23 - [...hours].reverse().findIndex(x => x), maxH = Math.max(...hours);
  const range = []; for (let h = h0; h <= h1; h++) range.push(h);
  const sold = {}; items.forEach(i => { if (i.vid) sold[i.vid] = (sold[i.vid] || 0) + i.qty; });
  const dead = []; S.products.forEach(p => p.variants.forEach(v => { if (!sold[v.id]) dead.push(p.name + (p.variants.length > 1 ? ' · ' + v.name : '')); }));
  const marg = Object.entries(grp).filter(([, g]) => g.hc > 0).map(([k, g]) => [k, (g.hc - g.c) / g.hc, g.hc - g.c]).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const perMarket = marketIds.map(id => { const sm = ok.filter(s => s.market === id), it = sm.flatMap(s => s.items).filter(i => i.ucost != null);
    const t = sum(sm, s => s.total), c = sum(it, i => i.ucost * i.qty); return {m:market(id), t, cost:mcost(id), res:t - c - mcost(id)}; });
  return `<div class="bar"><select id="amarket">${marketOptions(sel, true)}</select></div>
    <div class="card"><h3>Überblick</h3>
      <div class="kv b"><span>Umsatz</span><span>${eur(turn)}</span></div>
      <div class="kv"><span>Verkäufe</span><span>${ok.length} · Ø ${eur(Math.round(turn / ok.length))}</span></div>
      <div class="kv"><span>Wareneinsatz</span><span>${wc.length ? '−' + eur(cogs) : 'nicht erfasst'}</span></div>
      <div class="kv"><span>Marktkosten</span><span>${costs ? '−' + eur(costs) : '–'}</span></div>
      <div class="kv b"><span>Ergebnis</span><span>${eur(result)}</span></div>
      <div class="kv sub"><span>Trinkgeld (zusätzlich)</span><span>${eur(tips)}</span></div>
      ${wc.length < items.length ? `<p class="hint">Einkaufspreis ist bei ${wc.length} von ${items.length} Positionen hinterlegt. Je mehr, desto genauer das Ergebnis. Trage ihn unter „Produkte“ je Variante ein.</p>` : ''}
    </div>
    ${perMarket.length > 1 ? `<div class="card"><h3>Märkte im Vergleich</h3>${perMarket.sort((a, b) => b.res - a.res).map(x => `<div class="kv"><span>${esc(x.m ? x.m.name : 'Ohne Markt')}</span><span><b>${eur(x.res)}</b> <span class="hint">von ${eur(x.t)}</span></span></div>`).join('')}</div>` : ''}
    <div class="card"><h3>Bestseller</h3>${top.map(([k, g]) => `<div class="kv"><span>${g.q}× ${esc(k)}</span><span>${eur(g.e)}</span></div><div class="hbar"><i style="width:${Math.round(g.q / maxQ * 100)}%"></i></div>`).join('')}</div>
    <div class="card"><h3>Wann wird gekauft?</h3>
      <div class="bars">${range.map(h => `<div style="height:${Math.max(2, Math.round(hours[h] / maxH * 100))}%" title="${h} Uhr: ${hours[h]}"></div>`).join('')}</div>
      <div class="barlab">${range.map(h => `<span>${h}</span>`).join('')}</div>
      <p class="hint">Anzahl Verkäufe pro Stunde (Uhr).</p></div>
    ${marg.length ? `<div class="card"><h3>Beste Marge</h3>${marg.map(([k, p, e]) => `<div class="kv"><span>${esc(k)}</span><span>${Math.round(p * 100)} % <span class="hint">(${eur(e)})</span></span></div>`).join('')}</div>` : ''}
    ${dead.length ? `<div class="card"><h3>Noch nicht verkauft</h3><p class="hint" style="margin:0">${dead.slice(0, 14).map(esc).join(', ')}${dead.length > 14 ? ' …' : ''}</p></div>` : ''}`;
}
function marketOptions(sel, withAll) {
  return (withAll ? `<option value="alle" ${sel === 'alle' ? 'selected' : ''}>Alle Märkte</option>` : '') +
    S.markets.map(m => `<option value="${m.id}" ${sel === m.id ? 'selected' : ''}>${esc(m.name)}${m.date ? ' · ' + datumDe(m.date) : ''}</option>`).join('');
}

/* ===== Abschluss ===== */
function viewAbschluss() {
  const all = salesOf(ui.day), ok = all.filter(s => !s.void);
  const sumBy = f => sum(ok.filter(f), s => s.total);
  const total = sumBy(() => true), bar = sumBy(s => s.pay === 'bar');
  const tips = sum(ok, s => s.tip || 0), tipsBar = sum(ok.filter(s => s.pay === 'bar'), s => s.tip || 0);
  const soll = S.settings.float + bar + tipsBar;
  const per = {}, perCat = {};
  ok.forEach(s => s.items.forEach(i => {
    const k = i.name + (i.vname ? ' – ' + i.vname : ''); per[k] = per[k] || {q:0, e:0}; per[k].q += i.qty; per[k].e += netOf(i);
    const c = i.catn || catName(i.cat); perCat[c] = (perCat[c] || 0) + netOf(i);
  }));
  const top = Object.entries(per).sort((a, b) => b[1].e - a[1].e);
  const cnt = S.counts[ui.day];
  const disc = sum(ok, s => s.discount || 0);
  return `
    <div class="bar"><input id="day" type="date" value="${ui.day}"></div>
    <div class="card"><h3>Tagesabschluss</h3>
      <div class="kv b"><span>Umsatz</span><span>${eur(total)}</span></div>
      <div class="kv"><span>Bar</span><span>${eur(bar)}</span></div>
      <div class="kv"><span>Karte</span><span>${eur(sumBy(s => s.pay === 'karte'))}</span></div>
      <div class="kv"><span>PayPal</span><span>${eur(sumBy(s => s.pay === 'paypal'))}</span></div>
      <div class="kv"><span>Verkäufe</span><span>${ok.length}</span></div>
      ${disc ? `<div class="kv sub"><span>Rabatte gewährt</span><span>${eur(disc)}</span></div>` : ''}
      <div class="kv"><span>Trinkgeld (zusätzlich, nicht im Umsatz)</span><span>${eur(tips)}</span></div>
      <label>Wechselgeld-Anfangsbestand (€)</label>
      <input class="in" id="float" inputmode="decimal" value="${eurIn(S.settings.float)}">
      <div class="kv b" style="margin-top:.6rem"><span>Soll in der Kasse (bar + Trinkgeld bar)</span><span>${eur(soll)}</span></div>
      ${cnt ? `<div class="kv ${Math.abs(cnt.diff) >= 1 ? 'minus' : ''}"><span>Gezählt (${uhr(cnt.t)})</span><span>${eur(cnt.sum)} · Differenz ${cnt.diff > 0 ? '+' : ''}${eur(cnt.diff)}</span></div>` : ''}
      <button class="btn slim" data-act="count">Kassensturz (Geld zählen)</button>
    </div>
    ${Object.keys(perCat).length ? `<div class="card"><h3>Nach Material</h3>${Object.entries(perCat).map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><span>${eur(v)}</span></div>`).join('')}</div>` : ''}
    ${top.length ? `<div class="card"><h3>Verkauft</h3>${top.map(([k, v]) => `<div class="kv"><span>${v.q}× ${esc(k)}</span><span>${eur(v.e)}</span></div>`).join('')}</div>` : ''}
    <div class="card"><h3>Verkäufe</h3>${all.length ? [...all].reverse().map(s => `
      <div class="row"><div class="grow ${s.void ? 'void' : ''}"><div class="t">${uhr(s.t)} · ${eur(s.total)}${s.tip ? ' (+' + eur(s.tip) + ' Trinkgeld)' : ''} · ${s.pay}</div>
      <div class="s">${s.items.map(i => `${i.qty}× ${esc(i.name)}${i.vname ? ' ' + esc(i.vname) : ''}`).join(', ')}${s.discount ? ` · Rabatt ${eur(s.discount)}` : ''}</div></div>
      ${s.void ? '<span class="hint">storniert</span>' : `<button class="btn small rot" data-act="void" data-id="${s.id}">Storno</button>`}</div>`).join('') : '<div class="hint">Noch keine Verkäufe an diesem Tag.</div>'}</div>
    <div class="card"><h3>Einstellungen</h3>
      <label>PayPal.me-Name (für den QR-Code beim Bezahlen)</label>
      <input class="in" id="paypal" placeholder="z. B. claudia-stolz" value="${esc(S.settings.paypal)}" autocapitalize="off" autocomplete="off">
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.7rem">
        <button class="btn" data-act="markets">Märkte</button>
        <button class="btn" data-act="pinset">${S.settings.pinHash ? 'PIN ändern' : 'PIN setzen'}</button>
        ${S.settings.pinHash ? '<button class="btn rot" data-act="pinoff">PIN entfernen</button>' : ''}
        <button class="btn" data-act="cloud">Cloud ${cloudReady() ? '✓' : ''}</button>
      </div>
      <p class="hint">Die PIN schützt „Produkte“, „Zahlen“ und „Abschluss“ vor versehentlichen Änderungen am Stand. Sie ist kein Schutz gegen Fremde.</p>
    </div>
    <div class="card"><h3>Daten sichern</h3>
      <p class="hint">Am Ende des Markttags „Backup“ speichern oder teilen. Ohne Cloud liegen die Daten nur auf diesem Gerät.</p>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap">
        <button class="btn" data-act="csv">Verkäufe als CSV</button>
        <button class="btn" data-act="backup">Backup speichern / teilen</button>
        <button class="btn" data-act="restore">Backup laden</button>
        <button class="btn" data-act="hpexport">Produkte für Homepage</button>
      </div>
      <input type="file" id="file" accept="application/json,.json" hidden>
    </div>
    <p class="hint">Hinweis: Diese App dokumentiert Verkäufe als Hilfsmittel für die Buchführung. Sie ist keine zertifizierte Registrierkasse mit TSE. Bitte mit Steuerberatung klären, was für das Kleingewerbe gilt.</p>`;
}
