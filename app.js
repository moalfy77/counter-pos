'use strict';
const KEY = 'counter.v1', IMG = 'counter.v1.img';
const METHODS = ['zelle', 'venmo', 'cashapp', 'other', 'cash'];
// Order of the drinks in drinks.webp, five to a row.
const ART = ['espresso', 'doppio', 'ristretto', 'lungo', 'americano', 'americano-iced', 'macchiato', 'con-panna', 'cortado', 'cortado-iced', 'flat-white', 'flat-white-iced', 'cappuccino', 'latte', 'latte-iced', 'latte-macchiato', 'mocha', 'mocha-iced', 'affogato', 'shakerato', 'espresso-tonic', 'cold-brew'];
const ROWS = Math.ceil(ART.length / 5);
// name, price in cents, category, picture, can also be iced, description
const CLASSICS = [
  ['Espresso', 350, 'Espresso', 'espresso', 0, 'Fudge, cherries, consistency'],
  ['Doppio', 450, 'Espresso', 'doppio', 0, 'Double shot'],
  ['Ristretto', 350, 'Espresso', 'ristretto', 0, 'Short pull, syrupy and sweet'],
  ['Lungo', 400, 'Espresso', 'lungo', 0, 'Long pull, lighter body'],
  ['Americano', 400, 'Espresso', 'americano', 1, 'Espresso, water'],
  ['Macchiato', 400, 'Espresso', 'macchiato', 0, 'Espresso, a spot of foam'],
  ['Con Panna', 450, 'Espresso', 'con-panna', 0, 'Espresso, whipped cream'],
  ['Cortado', 500, 'With milk', 'cortado', 1, 'Equal espresso and milk'],
  ['Flat White', 550, 'With milk', 'flat-white', 1, 'Double shot, thin microfoam'],
  ['Cappuccino', 600, 'With milk', 'cappuccino', 0, 'Espresso, milk, deep foam, cocoa'],
  ['Latte', 650, 'With milk', 'latte', 1, 'Espresso, silky milk'],
  ['Latte Macchiato', 650, 'With milk', 'latte-macchiato', 0, 'Milk stained with espresso'],
  ['Mocha', 600, 'With milk', 'mocha', 1, 'Espresso, chocolate, milk, cream'],
  ['Affogato', 650, 'Chilled', 'affogato', 0, 'Espresso over vanilla ice cream'],
  ['Shakerato', 550, 'Chilled', 'shakerato', 0, 'Espresso shaken hard over ice'],
  ['Espresso Tonic', 600, 'Chilled', 'espresso-tonic', 0, 'Espresso, tonic, ice'],
  ['Cold Brew', 550, 'Chilled', 'cold-brew', 0, 'Dark chocolate, cola, cherry'],
];
const OLD_SAMPLES = { Coffee: 350, 'Iced latte': 525, Lemonade: 400, Croissant: 425, 'Banana bread': 475, 'Turkey sandwich': 950, 'Tote bag': 1800 };
const classicItems = () => CLASSICS.map(([name, price, cat, art, ice, desc]) => ({ id: uid(), name, price, cat, art, iced: ice ? art + '-iced' : '', desc, taxable: true }));

// Inside the iPad app, data goes to a file through the native side. In a browser it stays in browser storage.
const native = window.webkit?.messageHandlers?.mo2;
const store = {
  get: k => native ? window.MO2_DATA?.[k] ?? null : localStorage.getItem(k),
  set: (k, v) => { if (native) { (window.MO2_DATA ||= {})[k] = v; native.postMessage({ op: 'save', key: k, value: v }); } else localStorage.setItem(k, v); },
};
window.nativeSaveFailed = () => toast('Not saved: the iPad could not write the file. Check free storage.');

const blank = () => ({
  v: 2, shop: { name: 'Cafe Mo2', tax: 0, tips: false },
  items: [], orders: [], cart: [], who: '', nextNo: 1, tap: '',
  pay: {
    zelle: { on: false, name: '', contact: '', link: '', img: '', pct: 0, fix: 0 },
    venmo: { on: false, user: '', pct: 1.9, fix: 10 },
    cashapp: { on: false, user: '', pct: 2.6, fix: 15 },
    other: { on: false, label: '', link: '', pct: 0, fix: 0 },
    cash: { on: true, pct: 0, fix: 0 },
  },
});
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = c => (c < 0 ? '-' : '') + '$' + (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const plain = c => (c / 100).toFixed(2);
const cents = s => { const t = String(s).replace(/[$,\s]/g, ''); return /^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(t) ? Math.round(parseFloat(t) * 100) : NaN; };
const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const httpsLink = s => { try { return new URL(s).protocol === 'https:' ? s : ''; } catch { return ''; } };

// Rebuilds saved or imported data field by field, so a bad backup can't break the app.
function clean(x) {
  const d = blank(), n = (v, f = 0) => Number.isFinite(+v) && +v >= 0 ? +v : f, s = v => v == null ? '' : String(v), pic = v => ART.includes(v) ? v : '';
  if (!x || typeof x !== 'object') { d.items = classicItems(); return d; }
  Object.assign(d.shop, { name: s(x.shop?.name) || d.shop.name, tax: n(x.shop?.tax), tips: !!x.shop?.tips });
  const line = i => ({ id: s(i.id) || uid(), name: s(i.name), price: Math.round(n(i.price)), taxable: i.taxable !== false, art: pic(i.art) });
  const sold = i => ({ ...line(i), item: s(i.item), qty: Math.max(1, Math.round(n(i.qty, 1))) });
  const arr = v => Array.isArray(v) ? v.filter(i => i && typeof i === 'object') : [];
  d.items = arr(x.items).map(i => ({ ...line(i), cat: s(i.cat), desc: s(i.desc), iced: pic(i.iced) }));
  d.cart = arr(x.cart).map(sold); d.who = s(x.who);
  d.orders = arr(x.orders).map(o => ({
    id: s(o.id) || uid(), no: n(o.no), at: n(o.at), who: s(o.who), lines: arr(o.lines).map(sold),
    sub: Math.round(n(o.sub)), tax: Math.round(n(o.tax)), tip: Math.round(n(o.tip)), total: Math.round(n(o.total)), fee: Math.round(n(o.fee)),
    method: METHODS.includes(o.method) ? o.method : 'other', label: s(o.label), refunded: !!o.refunded,
  }));
  d.nextNo = Math.max(1, n(x.nextNo, 1), ...d.orders.map(o => o.no + 1));
  for (const k of METHODS) for (const f in d.pay[k]) {
    const v = x.pay?.[k]?.[f]; if (v === undefined) continue;
    d.pay[k][f] = f === 'on' ? !!v : f === 'pct' || f === 'fix' ? n(v) : s(v);
  }
  if (!/^data:image\//.test(d.pay.zelle.img)) d.pay.zelle.img = '';
  d.tap = METHODS.includes(x.tap) ? x.tap : '';
  if (x.v !== 2) { // First run of the Cafe Mo2 version: swap the old samples for the classics, keep everything the shop added.
    d.items = d.items.filter(i => OLD_SAMPLES[i.name] !== i.price);
    const have = new Set(d.items.map(i => i.name.toLowerCase()));
    d.items = [...classicItems().filter(i => !have.has(i.name.toLowerCase())), ...d.items];
  }
  return d;
}
const cleanPics = x => Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([, v]) => /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(v)));
let db, pics = {}, loadFailed = false;
try { const raw = store.get(KEY); db = clean(JSON.parse(raw || 'null')); }
catch { loadFailed = true; store.set(KEY + '.damaged', store.get(KEY) || ''); db = clean(null); }
try { pics = cleanPics(JSON.parse(store.get(IMG) || '{}')); } catch { pics = {}; }
let view = 'sell', cat = '', query = '', day = dayOf(Date.now()), pay = null, wake = null, printNext = false;
const cold = new Set(); // items currently switched to iced

const full = () => toast('Not saved: storage is full. Save a backup in Setup, then remove some photos.');
function save() { try { store.set(KEY, JSON.stringify(db)); return true; } catch { full(); return false; } }
function savePics() { try { store.set(IMG, JSON.stringify(pics)); return true; } catch { full(); return false; } }
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }

const ICON = {
  cup: '<path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10.5h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2.5M12.5 3v2.5"/>',
  bars: '<path d="M5 20v-7M12 20V4M19 20v-11"/>', gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', find: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  hot: '<path d="M8 20c-3-4 3-5 0-9s2-5 1-7M15 20c-3-4 3-5 0-9s2-5 1-7"/>', ice: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/>',
  prev: '<path d="m15 5-7 7 7 7"/>', next: '<path d="m9 5 7 7-7 7"/>',
};
const icon = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
// Picture for an item or order line: the shop's own photo, a built-in drink, or the first letter.
function art(key, id, name) {
  if (id && pics[id]) return `<span class="art photo" style="background-image:url(${pics[id]})"></span>`;
  const n = ART.indexOf(key);
  if (n < 0) return `<span class="art none">${esc((name || '?').trim()[0]?.toUpperCase() || '?')}</span>`;
  return `<span class="art" style="background-image:url(drinks.webp);background-size:500% ${ROWS * 100}%;background-position:${n % 5 * 25}% ${Math.floor(n / 5) * 100 / (ROWS - 1)}%"></span>`;
}

function totals() {
  let sub = 0, taxable = 0;
  for (const l of db.cart) { sub += l.price * l.qty; if (l.taxable) taxable += l.price * l.qty; }
  const tax = Math.round(taxable * db.shop.tax / 100);
  return { sub, tax, total: sub + tax };
}
const LABEL = { zelle: 'Zelle', venmo: 'Venmo', cashapp: 'Cash App', cash: 'Cash' };
const label = m => m === 'other' ? db.pay.other.label || 'Other' : LABEL[m];
const venmoUser = () => encodeURIComponent(db.pay.venmo.user.trim().replace(/^@/, ''));
const cashTag = () => encodeURIComponent(db.pay.cashapp.user.trim().replace(/^\$/, ''));
// Link with the amount filled in, where the payment app supports it.
function payLink(m, amount, no) {
  const p = db.pay[m];
  if (m === 'venmo') return venmoUser() && `https://venmo.com/${venmoUser()}?txn=pay&amount=${plain(amount)}&note=${encodeURIComponent('Order ' + no)}`;
  if (m === 'cashapp') return cashTag() && `https://cash.app/$${cashTag()}/${plain(amount)}`;
  if (m === 'zelle') return httpsLink(p.link);
  if (m === 'other') return httpsLink(p.link.replaceAll('{amount}', plain(amount)));
  return '';
}
// Fixed link for the NFC sticker. A sticker can't know the amount.
function tapLink(m) {
  if (m === 'venmo') return venmoUser() && `https://venmo.com/u/${venmoUser()}`;
  if (m === 'cashapp') return cashTag() && `https://cash.app/$${cashTag()}`;
  if (m === 'zelle') return httpsLink(db.pay.zelle.link);
  if (m === 'other') return db.pay.other.link.includes('{amount}') ? '' : httpsLink(db.pay.other.link);
  return '';
}
const amountInLink = m => m === 'venmo' || m === 'cashapp' || (m === 'other' && db.pay.other.link.includes('{amount}'));
const ready = m => db.pay[m].on && (m === 'cash' || !!payLink(m, 100, 1) || (m === 'zelle' && !!(db.pay.zelle.img || db.pay.zelle.contact)));
const feeFor = (m, t) => t ? Math.round(t * db.pay[m].pct / 100) + Math.round(db.pay[m].fix) : 0;

function render() {
  const keep = ['.grid', '.feed', '.page', '.cats'].map(q => [q, $(q)?.scrollTop || 0, $(q)?.scrollLeft || 0]);
  const h = new Date().getHours(), hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const head = { sell: ['Menu', `${hello}. What are we pouring?`], sales: ['Sales', 'What the day brought in.'], setup: ['Setup', 'Payments, drinks and backups.'] }[view];
  $('#app').innerHTML = `<header><span class="logo"></span><div><h1>${esc(db.shop.name || 'Cafe Mo2')}<i>${head[0]}</i></h1><p>${head[1]}</p></div></header>
  ${{ sell, sales, setup }[view]()}
  <div class="rail"><span class="clock num">${clock()}</span><nav aria-label="Sections">${[['sell', 'Menu', 'cup'], ['sales', 'Sales', 'bars'], ['setup', 'Setup', 'gear']].map(([k, n, i]) => `<button data-a="view" data-v="${k}" aria-label="${n}" ${view === k ? 'aria-current="page"' : ''}>${icon(i)}</button>`).join('')}</nav></div>`;
  for (const [q, t, l] of keep) { const e = $(q); if (e) { e.scrollTop = t; e.scrollLeft = l; } }
  printNext = false; filter();
}
const clock = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, '');
setInterval(() => { const c = $('.clock'); if (c) c.textContent = clock(); }, 10000);

function card(i) {
  const ice = i.iced && cold.has(i.id), n = db.cart.filter(l => l.item === i.id).reduce((a, l) => a + l.qty, 0);
  return `<article class="card ${ice || (!i.iced && i.cat === 'Chilled') ? 'iced' : ''}" data-name="${esc(i.name.toLowerCase() + ' ' + i.desc.toLowerCase())}"><button class="stage" data-a="add" data-v="${esc(i.id)}" aria-label="Add ${esc(i.name)}">${art(ice ? i.iced : i.art, i.id, i.name)}${n ? `<span class="count num">${n}</span>` : ''}</button>
  ${i.iced ? `<button class="temp ${ice ? 'cold' : ''}" data-a="temp" data-v="${esc(i.id)}" aria-label="${esc(i.name)} is ${ice ? 'iced. Switch to hot' : 'hot. Switch to iced'}">${icon(ice ? 'ice' : 'hot')}</button>` : ''}
  <h3>${esc(i.name)}</h3><p>${esc(i.desc)}</p><div class="buy"><span class="num">${money(i.price)}</span><button data-a="add" data-v="${esc(i.id)}" aria-label="Add ${esc(i.name)}">${icon('plus')}</button></div></article>`;
}
function sell() {
  const cats = [...new Set(db.items.map(i => i.cat).filter(Boolean))];
  if (cat && !cats.includes(cat)) cat = '';
  const t = totals(), items = db.items.filter(i => !cat || i.cat === cat), count = db.cart.reduce((a, l) => a + l.qty, 0);
  return `<main class="sell"><section class="menu" aria-label="Menu"><div class="bar"><label class="find">${icon('find')}<input id="find" type="search" placeholder="Find" aria-label="Find a drink" value="${esc(query)}"></label>
  <div class="cats">${['', ...cats].map(c => `<button data-a="cat" data-v="${esc(c)}" aria-pressed="${c === cat}">${esc(c || 'All drinks')}</button>`).join('')}</div></div>
  <div class="grid"><h2>${esc(cat || 'All drinks')}</h2>${items.map(card).join('')}
  <article class="card own"><button class="stage" data-a="custom" aria-label="Add a custom amount">${icon('plus')}</button><h3>Custom amount</h3><p>Anything not on the menu</p></article></div></section>
  <aside class="till" aria-label="Current order"><div class="slot"></div><div class="feed"><div class="paper ${printNext ? 'print' : ''}"><span class="logo"></span><div class="who"><b>${esc(db.shop.name)}</b>${new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</div>
  ${db.cart.map(l => `<div class="line"><span class="name">${esc(l.name)}</span><span class="num">${money(l.price * l.qty)}</span><div class="qty"><button data-a="less" data-v="${esc(l.id)}" aria-label="One fewer ${esc(l.name)}">${icon('minus')}</button><span class="num">${l.qty}</span><button data-a="more" data-v="${esc(l.id)}" aria-label="One more ${esc(l.name)}">${icon('plus')}</button></div></div>`).join('') || '<p class="hint"><i>Ready when you are</i>Tap a drink to print the first line.</p>'}
  ${db.shop.tax && db.cart.length ? `<div class="sums num"><div><span>Subtotal</span><span>${money(t.sub)}</span></div><div><span>Tax ${db.shop.tax}%</span><span>${money(t.tax)}</span></div></div>` : ''}</div></div>
  <div class="due-card"><div class="due-top"><b>Order ${db.nextNo}</b>${db.cart.length ? '<button data-a="clear">Clear</button>' : ''}</div>
  ${db.cart.length ? `<div class="thumbs">${db.cart.slice(-4).map(l => art(l.art, l.item, l.name)).join('')}<b>${count} ${count === 1 ? 'item' : 'items'}</b></div><input id="who" maxlength="40" placeholder="Name for the cup" aria-label="Name for the cup" value="${esc(db.who)}">` : ''}
  <button class="charge" data-a="charge" ${t.total > 0 ? '' : 'disabled'}><span>Charge</span><span class="num">${money(t.total)}</span></button></div></aside></main>`;
}
function filter() { const q = query.trim().toLowerCase(); document.querySelectorAll('.card[data-name]').forEach(c => { c.hidden = !!q && !c.dataset.name.includes(q); }); }

const shift = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return dayOf(x); };
function sales() {
  const list = db.orders.filter(o => dayOf(o.at) === day).reverse(), good = list.filter(o => !o.refunded), by = {}, top = {};
  for (const o of good) { const b = by[o.label] ||= { n: 0, total: 0, fee: 0 }; b.n++; b.total += o.total; b.fee += o.fee; for (const l of o.lines) { const k = l.item || l.name, p = top[k] ||= { ...l, n: 0 }; p.n += l.qty; p.name = db.items.find(i => i.id === l.item)?.name || l.name; } }
  const sum = k => good.reduce((a, o) => a + o[k], 0), fav = Object.values(top).sort((a, b) => b.n - a.n).slice(0, 5);
  const week = Array.from({ length: 7 }, (_, i) => { const d = shift(day, i - 6); return { d, t: db.orders.filter(o => !o.refunded && dayOf(o.at) === d).reduce((a, o) => a + o.total, 0) }; });
  const peak = Math.max(...week.map(w => w.t)), base = 10 ** Math.floor(Math.log10(Math.max(peak / 200, 1))), step = [1, 2, 5, 10].map(k => k * base * 100).find(k => k * 2 >= peak) || base * 1000, max = step * 2;
  const name = new Date(day + 'T12:00').toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  return `<main class="page"><div class="wrap"><div class="day"><button class="btn" data-a="day" data-v="-1" aria-label="Previous day">${icon('prev')}</button><input type="date" id="day" aria-label="Day" value="${day}"><button class="btn" data-a="day" data-v="1" aria-label="Next day">${icon('next')}</button></div>
  <div class="tiles num"><div><span>${name}</span><b>${money(sum('total'))}</b></div><div><span>Orders</span><b>${good.length}</b></div><div><span>Average order</span><b>${money(good.length ? Math.round(sum('total') / good.length) : 0)}</b></div><div><span>You keep</span><b>${money(sum('total') - sum('fee'))}</b></div></div>
  <div class="two"><section><h2>Seven days</h2><div class="chart num"><div class="ticks">${[0, 1, 2].map(k => `<span style="bottom:${k * 50}%">$${(k * step / 100).toLocaleString('en-US')}</span>`).join('')}</div><div class="plot"><hr style="bottom:50%"><hr style="bottom:100%">${week.map(w => `<button data-a="goto" data-v="${w.d}" aria-pressed="${w.d === day}" aria-label="${w.d}: ${money(w.t)}"><i style="height:${w.t / max * 100}%"></i>${w.t && (w.d === day || w.t === peak) ? `<b style="bottom:${w.t / max * 100}%">${money(w.t)}</b>` : ''}</button>`).join('')}</div><div class="days">${week.map(w => `<span>${new Date(w.d + 'T12:00').toLocaleDateString([], { weekday: 'short' })}</span>`).join('')}</div></div></section>
  <section><h2>Most poured</h2>${fav.map(p => `<div class="top">${art(p.art, p.item, p.name)}<b>${esc(p.name)}</b><span class="num">${p.n}</span></div>`).join('') || '<p class="note">The day’s favorites show up after the first sale.</p>'}</section></div>
  ${list.length ? `<h2>How they paid</h2><table><tr><th>Paid with</th><th class="r">Orders</th><th class="r">Taken</th><th class="r">Est. fees</th><th class="r">You keep</th></tr>
  ${Object.entries(by).map(([k, b]) => `<tr><td>${esc(k)}</td><td class="r">${b.n}</td><td class="r">${money(b.total)}</td><td class="r">${money(b.fee)}</td><td class="r">${money(b.total - b.fee)}</td></tr>`).join('')}</table>
  <p class="note" style="margin-top:12px">Includes ${money(sum('tax'))} tax and ${money(sum('tip'))} tips. Refunded orders are left out.</p>
  <h2>Orders</h2><table>${list.map(o => `<tr class="${o.refunded ? 'void' : ''}"><td class="num">${o.no}</td><td class="num">${new Date(o.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</td><td>${o.who ? `<b>${esc(o.who)}</b><br>` : ''}${esc(o.lines.map(l => `${l.qty} ${l.name}`).join(', '))}</td><td>${esc(o.refunded ? 'Refunded' : o.label)}</td><td class="r tot">${money(o.total)}</td><td class="r"><button class="btn" data-a="refund" data-v="${esc(o.id)}">${o.refunded ? 'Undo' : 'Refund'}</button></td></tr>`).join('')}</table>` : ''}
  <h2>Export</h2><p class="note">Every order from every day, ready for a spreadsheet or your accountant.</p><button class="btn fill" data-a="csv" ${db.orders.length ? '' : 'disabled'}>Export all orders</button></div></main>`;
}

const field = (path, name, val, extra = '', help = '') => `<label><span>${name}</span><input data-f="${path}" value="${esc(val)}" ${extra}>${help ? `<small>${help}</small>` : ''}</label>`;
function setup() {
  const p = db.pay, T = 'autocapitalize="off" autocorrect="off" spellcheck="false"';
  const m = (k, title, about, body) => `<div class="method"><label class="check"><input type="checkbox" data-f="pay.${k}.on" ${p[k].on ? 'checked' : ''}><span style="margin:0">${title}<br><small>${about}</small></span></label>${p[k].on && body ? `<div class="fields">${body}${k === 'cash' ? '' : field(`pay.${k}.pct`, 'Fee percent', p[k].pct, 'inputmode="decimal"') + field(`pay.${k}.fix`, 'Fee per payment', plain(p[k].fix), 'inputmode="decimal"')}</div>` : ''}${p[k].on && !ready(k) ? '<p style="color:var(--stop);margin-top:10px">Fill this in to show it at checkout.</p>' : ''}</div>`;
  const taps = METHODS.filter(k => db.pay[k].on && tapLink(k));
  const tl = db.tap && taps.includes(db.tap) ? tapLink(db.tap) : '';
  return `<main class="page"><div class="wrap"><h2>Shop</h2><div class="fields">${field('shop.name', 'Shop name', db.shop.name)}${field('shop.tax', 'Sales tax percent', db.shop.tax, 'inputmode="decimal"')}</div>
  <label class="check"><input type="checkbox" data-f="shop.tips" ${db.shop.tips ? 'checked' : ''}><span style="margin:0">Ask for a tip before payment</span></label>
  <h2>Ways to get paid</h2><p class="note">Money goes from the customer straight to your account. This app never touches it, so it can't see it arrive either: check your phone, then mark the order paid. Fees are estimates you can correct.</p>
  ${m('zelle', 'Zelle', 'Bank to bank. Zelle charges nothing; a few banks charge business accounts.', field('pay.zelle.name', 'Name customers will see', p.zelle.name) + field('pay.zelle.contact', 'Zelle phone or email', p.zelle.contact, T) + field('pay.zelle.link', 'Link inside your QR code', p.zelle.link, T + ' inputmode="url" placeholder="https://"', 'Scan your bank’s Zelle QR code with a phone camera and copy the link.') + `<label><span>Or a picture of the code</span><input type="file" accept="image/*" id="zimg"></label>` + (p.zelle.img ? `<div><img src="${esc(p.zelle.img)}" alt="Your Zelle QR code"><br><button class="btn" data-a="noimg">Remove picture</button></div>` : ''))}
  ${m('venmo', 'Venmo', 'Business profiles pay a fee on each sale.', field('pay.venmo.user', 'Venmo username', p.venmo.user, T))}
  ${m('cashapp', 'Cash App', 'Business accounts pay a fee on each sale.', field('pay.cashapp.user', 'Cashtag', p.cashapp.user, T + ' placeholder="$yourshop"'))}
  ${m('other', 'Another payment link', 'Any link that takes payment.', field('pay.other.label', 'Name', p.other.label) + field('pay.other.link', 'Link', p.other.link, T + ' inputmode="url" placeholder="https://"', 'Put {amount} where the total belongs.'))}
  ${m('cash', 'Cash', 'Works out the change for you.', '')}
  <h2>Tap sticker</h2><p class="note">Stick a blank NFC tag (NTAG213 or NTAG215) next to the iPad. Customers tap it with their phone and your payment page opens. The sticker always opens the same page, so the customer types the amount shown on the iPad.</p>
  <label style="max-width:320px"><span>Sticker opens</span><select data-f="tap"><option value="">No sticker</option>${taps.map(k => `<option value="${k}" ${db.tap === k ? 'selected' : ''}>${esc(label(k))}</option>`).join('')}</select></label>
  ${tl ? `<div class="linkbox">${esc(tl)}</div><p class="note">Write this link to the sticker from an iPhone with any free NFC writing app, as a URL record. Then lock the tag so nobody can swap your link.</p><button class="btn" data-a="copy">Copy link</button>` : ''}
  <h2>Items</h2>${db.items.length ? `<table>${db.items.map(i => `<tr><td>${art(i.art, i.id, i.name)}</td><td>${esc(i.name)}</td><td>${esc(i.cat)}</td><td class="r">${money(i.price)}</td><td class="r"><button class="btn" data-a="item" data-v="${esc(i.id)}">Edit</button></td></tr>`).join('')}</table>` : ''}<div class="row" style="margin-top:12px"><button class="btn fill" data-a="item">Add an item</button><button class="btn" data-a="classics">Add missing classics</button></div>
  <h2>Backup</h2><p class="note">Everything is stored only on this iPad. Save a backup somewhere else regularly: deleting the app deletes your sales. The backup includes your photos.</p><div class="row"><button class="btn" data-a="backup">Save backup</button><button class="btn" data-a="restore">Restore backup</button><input type="file" id="rest" accept=".json,application/json" hidden></div></div></main>`;
}

// Customer screen
function openPay() {
  const t = totals(), ms = METHODS.filter(ready);
  if (!t.total) return;
  if (!ms.length) { view = 'setup'; render(); return toast('Turn on a way to get paid first.'); }
  pay = { ...t, base: t.total, tip: 0, no: db.nextNo, step: db.shop.tips ? 'tip' : 'pay', method: ms[0], ms, given: null };
  navigator.wakeLock?.request('screen').then(w => { if (pay) wake = w; else w.release(); }).catch(() => {});
  renderPay();
}
function closePay() { pay = null; wake?.release(); wake = null; $('#pay').className = ''; $('#pay').innerHTML = ''; render(); }
function renderPay() {
  const el = $('#pay'), was = el.classList.contains('in'); el.className = (was ? 'on in' : 'on') + (pay.step === 'done' ? ' done' : '');
  const top = `<div class="pay-top"><button class="big" data-a="cancel">Back to order</button><span class="logo" role="img" aria-label="${esc(db.shop.name)}"></span>${pay.step === 'pay' ? '<button class="big fill" data-a="paid">Mark as paid</button>' : '<span></span>'}</div>`;
  if (pay.step === 'done') {
    el.innerHTML = `<div class="pay-main one"><span class="logo" style="width:200px"></span><div class="due">${pay.change > 0 ? money(pay.change) : '<em>Thank you</em>'}</div><p class="say">${pay.change > 0 ? 'change due' : pay.who ? `Order ${pay.no} for ${esc(pay.who)}` : `Order ${pay.no} is paid`}</p><button class="big" data-a="cancel">Start next order</button></div>`; return;
  }
  if (pay.step === 'tip') {
    el.innerHTML = top + `<div class="pay-main one"><p class="say">Add a tip?</p><div class="due">${money(pay.base)}</div><div class="opts">${[0, 10, 15, 20].map(x => { const c = Math.round(pay.sub * x / 100); return `<button class="big" data-a="tip" data-v="${c}">${x ? x + '%' : 'No tip'}${x ? `<small>${money(c)}</small>` : ''}</button>`; }).join('')}</div></div>`; return;
  }
  const k = pay.method, tapHere = db.tap === k && tapLink(k), link = payLink(k, pay.total, pay.no);
  let left, right = '';
  if (k === 'cash') {
    const quick = [...new Set([pay.total, ...[500, 1000, 2000, 5000, 10000].map(n => Math.ceil(pay.total / n) * n)])].sort((a, b) => a - b).slice(0, 5);
    const ch = pay.given === null ? null : pay.given - pay.total;
    left = `<p class="say" style="max-width:none">${ch === null ? 'Cash received' : ch < 0 ? `${money(-ch)} short` : `${money(ch)} change`}</p>`;
    right = `<div><div class="opts">${quick.map(q => `<button class="big ${pay.given === q ? 'fill' : ''}" data-a="given" data-v="${q}">${q === pay.total ? 'Exact' : money(q)}</button>`).join('')}</div><div class="opts" style="margin-top:14px"><input class="tender num" id="given" inputmode="decimal" placeholder="Other" aria-label="Cash received"></div></div>`;
  } else {
    const hasCode = link || (k === 'zelle' && db.pay.zelle.img);
    left = `<p class="say">${tapHere ? `Tap your phone on the sticker${hasCode ? ', or scan the code' : ''}` : hasCode ? `Scan with your camera to pay by ${esc(label(k))}` : `Pay by ${esc(label(k))}`}</p>`;
    if (!amountInLink(k)) left += `<p class="say2">Enter ${money(pay.total)} when asked for the amount.</p>`;
    else if (tapHere) left += `<p class="say2">Scanning fills in the amount. If you tap, enter ${money(pay.total)}.</p>`;
    if (k === 'zelle' && (db.pay.zelle.name || db.pay.zelle.contact)) left += `<p class="say2">To ${esc([db.pay.zelle.name, db.pay.zelle.contact].filter(Boolean).join(', '))}</p>`;
    if (k === 'venmo') left += `<p class="say2">To @${esc(db.pay.venmo.user.trim().replace(/^@/, ''))}</p>`;
    if (k === 'cashapp') left += `<p class="say2">To $${esc(db.pay.cashapp.user.trim().replace(/^\$/, ''))}</p>`;
    if (link) { try { right = `<div class="code">${QR.svg(link)}</div>`; } catch (e) { right = `<p>${esc(e.message)}</p>`; } }
    else if (hasCode) right = `<div class="code"><img src="${esc(db.pay.zelle.img)}" alt="Zelle QR code"></div>`;
  }
  el.innerHTML = top + `<div class="pay-main ${right ? '' : 'one'}"><div><div class="due">${money(pay.total)}</div>${left}</div>${right}</div>
  ${pay.ms.length > 1 ? `<div class="tabs">${pay.ms.map(m => `<button data-a="method" data-v="${m}" aria-pressed="${m === k}">${esc(label(m))}</button>`).join('')}</div>` : ''}`;
}
function markPaid() {
  if (!pay || pay.step !== 'pay') return;
  if (pay.method === 'cash' && pay.given !== null && pay.given < pay.total) return toast('Cash received is less than the total.');
  const order = { id: uid(), no: pay.no, at: Date.now(), who: db.who, lines: db.cart, sub: pay.sub, tax: pay.tax, tip: pay.tip, total: pay.total, fee: feeFor(pay.method, pay.total), method: pay.method, label: label(pay.method), refunded: false };
  const cart = db.cart, who = db.who;
  db.orders.push(order); db.cart = []; db.who = ''; cold.clear(); db.nextNo++;
  if (!save()) { db.orders.pop(); db.cart = cart; db.who = who; db.nextNo--; return; }
  pay.change = pay.method === 'cash' && pay.given !== null ? pay.given - pay.total : 0; pay.who = who; pay.step = 'done'; day = dayOf(Date.now()); renderPay();
}

// Dialogs
function ask(html, onSubmit) {
  const d = $('#dlg'); d.innerHTML = `<form method="dialog">${html}<p class="err" role="alert"></p></form>`;
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const r = onSubmit(new FormData(e.target)); if (r) d.querySelector('.err').textContent = r; else d.close(); };
  d.showModal();
}
const buttons = (ok, extra = '', cls = 'fill') => `<div class="row"><button class="btn ${cls}">${ok}</button><button type="button" class="btn" data-a="close">Cancel</button>${extra}</div>`;
const confirmBox = (title, text, ok, fn) => ask(`<h2>${title}</h2><p>${text}</p>${buttons(ok, '', 'danger')}`, () => { fn(); });

function itemDialog(id) {
  const i = db.items.find(x => x.id === id) || { name: '', price: null, cat, desc: '', art: '', iced: '', taxable: true }, mine = id && pics[id];
  let photo = mine || '';
  ask(`<h2>${id ? 'Edit item' : 'Add an item'}</h2><label><span>Name</span><input name="name" required maxlength="60" value="${esc(i.name)}"></label>
  <div class="fields"><label><span>Price</span><input name="price" required inputmode="decimal" placeholder="0.00" value="${i.price === null ? '' : plain(i.price)}"></label><label><span>Category</span><input name="cat" maxlength="30" list="catlist" value="${esc(i.cat)}"></label></div><datalist id="catlist">${[...new Set(db.items.map(x => x.cat).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>
  <label><span>Description (optional)</span><input name="desc" maxlength="80" value="${esc(i.desc)}"></label>
  <div><b style="font-weight:600">Picture</b><fieldset class="pics"><label id="mine" ${photo ? '' : 'hidden'}><input type="radio" name="art" value="*" ${photo ? 'checked' : ''} aria-label="Your photo"><span class="art photo" ${photo ? `style="background-image:url(${photo})"` : ''}></span></label>${['', ...ART].map(a => `<label><input type="radio" name="art" value="${a}" aria-label="${a || 'No picture'}" ${!photo && a === i.art ? 'checked' : ''}>${art(a, '', i.name || 'A')}</label>`).join('')}</fieldset></div>
  <label><span>Or use your own photo</span><input type="file" accept="image/*" id="shot"></label>
  <label class="check"><input type="checkbox" name="taxable" ${i.taxable ? 'checked' : ''}><span style="margin:0">Charge sales tax</span></label>
  <label class="check" id="icebox"><input type="checkbox" name="iced" ${i.iced ? 'checked' : ''}><span style="margin:0">Offer it hot or iced</span></label>
  ${buttons(id ? 'Save item' : 'Add item', id ? `<button type="button" class="btn danger" data-a="delitem" data-v="${esc(id)}">Delete</button>` : '')}`, f => {
    const price = cents(f.get('price')), name = f.get('name').trim(), a = f.get('art') || '';
    if (!name) return 'Give the item a name.';
    if (Number.isNaN(price)) return 'Enter a price like 4.50.';
    const own = a === '*', base = own ? i.art : a, key = id || uid();
    const ice = f.get('iced') ? (ART.includes(base + '-iced') ? base + '-iced' : i.iced || base || 'latte-iced') : '';
    const n = { id: key, name, price, cat: f.get('cat').trim(), desc: f.get('desc').trim(), art: base, iced: ice, taxable: !!f.get('taxable') };
    const before = pics[key]; if (own) pics[key] = photo; else delete pics[key];
    if (before !== pics[key] && !savePics()) { if (before) pics[key] = before; else delete pics[key]; return 'That photo does not fit in storage. Pick a drink picture instead.'; }
    if (id) db.items[db.items.findIndex(x => x.id === id)] = n; else db.items.push(n);
    save(); render();
  });
  $('#shot').onchange = async e => { try { photo = await shrink(e.target.files[0], 420); const m = $('#mine'); m.hidden = false; m.querySelector('.art').style.backgroundImage = `url(${photo})`; m.querySelector('input').checked = true; m.parentElement.scrollLeft = 0; } catch { toast('That picture could not be opened. Try a screenshot.'); } };
}
// Scales a chosen picture down so many photos fit on the iPad.
const shrink = (file, size) => new Promise((ok, no) => {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => { const s = Math.min(1, size / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', .85)); };
  img.onerror = no; img.src = url;
});
async function give(name, type, text) {
  if (native) return native.postMessage({ op: 'share', name, value: text });
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000);
}
function csv() {
  const q = v => { v = String(v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const rows = [['Order', 'Date', 'Time', 'Name', 'Items', 'Subtotal', 'Tax', 'Tip', 'Total', 'Paid with', 'Estimated fee', 'Refunded']];
  for (const o of db.orders) rows.push([o.no, dayOf(o.at), new Date(o.at).toLocaleTimeString('en-US'), o.who, o.lines.map(l => `${l.qty} x ${l.name}`).join('; '), plain(o.sub), plain(o.tax), plain(o.tip), plain(o.total), o.label, plain(o.fee), o.refunded ? 'Yes' : 'No']);
  return rows.map(r => r.map(q).join(',')).join('\r\n');
}

// The cup hops from its card to the order.
function fly(from) {
  const a = from?.querySelector('.art'), to = $('.due-card'); if (!a || !to || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const r = a.getBoundingClientRect(), e = to.getBoundingClientRect(), c = a.cloneNode(true); c.classList.add('fly');
  Object.assign(c.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', margin: 0 }); document.body.append(c);
  const x = e.left + 50 - r.left - r.width / 2, y = e.top + 90 - r.top - r.height / 2;
  c.animate([{ transform: 'none' }, { transform: `translate(${x * .5}px,${y * .5 - 90}px) scale(.7)`, offset: .5 }, { transform: `translate(${x}px,${y}px) scale(.25)`, opacity: .6 }], { duration: 420, easing: 'cubic-bezier(.4,0,.5,1)' });
  setTimeout(() => c.remove(), 420);
}
function sweep() { document.querySelectorAll('.fly').forEach(f => f.remove()); const s = document.createElement('div'); s.className = 'sweep'; s.innerHTML = '<i></i><i></i><i></i>'; document.body.append(s); setTimeout(() => s.remove(), 620); const p = $('#pay'); p.classList.remove('in'); void p.offsetWidth; p.classList.add('in'); }

const act = {
  view: v => { document.querySelectorAll('.fly').forEach(f => f.remove()); view = v; query = ''; render(); }, cat: v => { cat = v; render(); $('.grid').scrollTop = 0; $('.cats [aria-pressed=true]').scrollIntoView({ inline: 'nearest', block: 'nearest' }); },
  temp: v => { if (!cold.delete(v)) cold.add(v); render(); },
  add: (v, b) => {
    const i = db.items.find(x => x.id === v), ice = i.iced && cold.has(v), name = ice ? i.name + ', iced' : i.name;
    const l = db.cart.find(x => x.item === v && x.name === name && x.price === i.price);
    fly(b.closest('.card')); if (l) l.qty++; else { db.cart.push({ id: uid(), item: v, name, price: i.price, taxable: i.taxable, art: ice ? i.iced : i.art, qty: 1 }); printNext = true; }
    save(); render(); if (!l) $('.feed').scrollTop = 1e6;
  },
  more: v => { db.cart.find(x => x.id === v).qty++; save(); render(); },
  less: v => { const l = db.cart.find(x => x.id === v); if (--l.qty < 1) db.cart = db.cart.filter(x => x !== l); save(); render(); },
  clear: () => confirmBox('Clear this order?', 'All items will be removed from the order.', 'Clear order', () => { db.cart = []; db.who = ''; save(); render(); }),
  custom: () => ask(`<h2>Custom amount</h2><label><span>Amount</span><input name="price" required inputmode="decimal" placeholder="0.00" autofocus></label><label><span>What is it for? (optional)</span><input name="name" maxlength="60"></label><label class="check"><input type="checkbox" name="taxable" checked><span style="margin:0">Charge sales tax</span></label>${buttons('Add to order')}`, f => {
    const price = cents(f.get('price')); if (!(price > 0)) return 'Enter an amount like 4.50.';
    db.cart.push({ id: uid(), item: '', name: f.get('name').trim() || 'Custom amount', price, taxable: !!f.get('taxable'), art: '', qty: 1 }); printNext = true; save(); render();
  }),
  item: v => itemDialog(v), close: () => $('#dlg').close(),
  delitem: v => { $('#dlg').close(); confirmBox('Delete this item?', 'Past orders keep it.', 'Delete item', () => { db.items = db.items.filter(i => i.id !== v); delete pics[v]; savePics(); save(); render(); }); },
  classics: () => { const have = new Set(db.items.map(i => i.name.toLowerCase())), add = classicItems().filter(i => !have.has(i.name.toLowerCase())); db.items.push(...add); save(); render(); toast(add.length ? `${add.length} drinks added` : 'All the classics are already there'); },
  charge: () => { openPay(); if (pay) sweep(); }, cancel: closePay, paid: () => { markPaid(); if (pay?.step === 'done') sweep(); },
  tip: v => { pay.tip = +v; pay.total = pay.base + pay.tip; pay.step = 'pay'; renderPay(); },
  method: v => { pay.method = v; renderPay(); }, given: v => { pay.given = +v; renderPay(); },
  day: v => { day = shift(day, +v); render(); }, goto: v => { day = v; render(); },
  refund: v => { const o = db.orders.find(x => x.id === v); if (o.refunded) { o.refunded = false; save(); return render(); } confirmBox(`Refund order ${o.no}?`, `This only updates your records. Send the ${money(o.total)} back yourself, by ${esc(o.label)}.`, 'Mark refunded', () => { o.refunded = true; save(); render(); }); },
  noimg: () => { db.pay.zelle.img = ''; save(); render(); },
  copy: async () => { try { await navigator.clipboard.writeText(tapLink(db.tap)); toast('Link copied'); } catch { toast('Press and hold the link to copy it.'); } },
  csv: () => give(`orders-${dayOf(Date.now())}.csv`, 'text/csv', csv()),
  backup: () => give(`cafe-mo2-backup-${dayOf(Date.now())}.json`, 'application/json', JSON.stringify({ ...db, pics })),
  restore: () => $('#rest').click(),
};

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) act[b.dataset.a](b.dataset.v, b); });

document.addEventListener('change', async e => {
  const el = e.target;
  if (el.id === 'day') { if (el.value) { day = el.value; render(); } return; }
  if (el.id === 'given') { const c = cents(el.value); if (Number.isNaN(c)) return toast('Enter an amount like 20.00.'); pay.given = c; return renderPay(); }
  if (el.id === 'zimg' && el.files[0]) {
    try { db.pay.zelle.img = await shrink(el.files[0], 900); save(); render(); } catch { toast('That picture could not be opened. Try a screenshot.'); }
    return;
  }
  if (el.id === 'rest' && el.files[0]) {
    let x; try { x = JSON.parse(await el.files[0].text()); } catch { /* handled below */ }
    el.value = '';
    if (!x || !Array.isArray(x.items) || !Array.isArray(x.orders)) return toast('That file is not a Cafe Mo2 backup.');
    return confirmBox('Replace everything on this iPad?', `The backup has ${x.items.length} items and ${x.orders.length} orders. It replaces the ${db.orders.length} orders here now.`, 'Restore backup', () => { db = clean(x); pics = cleanPics(x.pics); if (savePics() && save()) toast('Backup restored'); render(); });
  }
  if (el.id === 'who') { db.who = el.value.trim(); save(); return; }
  const f = el.dataset.f; if (!f) return;
  const path = f.split('.'), last = path.pop(), obj = path.reduce((o, k) => o[k], db);
  let v = el.type === 'checkbox' ? el.checked : el.value.trim();
  if (last === 'fix') { v = cents(v); if (Number.isNaN(v)) { toast('Enter a fee like 0.10.'); return render(); } }
  if (last === 'tax' || last === 'pct') { v = Number(v); if (!(v >= 0 && v < 100)) { toast('Enter a percent from 0 to 99.'); return render(); } }
  if (last === 'link' && v && !httpsLink(v.replaceAll('{amount}', '1'))) toast('The link must start with https://');
  obj[last] = v; save();
  // Wait for focus to settle so tabbing between fields is not interrupted.
  setTimeout(() => { const at = document.activeElement?.dataset?.f; render(); if (at) document.querySelector(`[data-f="${at}"]`)?.focus(); }, 0);
});

document.addEventListener('input', e => { if (e.target.id === 'find') { query = e.target.value; filter(); } else if (e.target.id === 'who') db.who = e.target.value.trim(); });

save(); render();
if (loadFailed) toast('Saved data could not be read. Restore a backup in Setup.');
navigator.storage?.persist?.();
if (!native && 'serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});

