'use strict';
const KEY = 'counter.v1';
const COLORS = ['#D9412B', '#F28C28', '#2E8B57', '#2A6FBB', '#7A4FA3', '#33475F'];
const METHODS = ['zelle', 'venmo', 'cashapp', 'other', 'cash'];
const blank = () => ({
  shop: { name: '', tax: 0, tips: false },
  items: [], orders: [], cart: [], nextNo: 1, tap: '',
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
  const d = blank(), n = (v, f = 0) => Number.isFinite(+v) && +v >= 0 ? +v : f, s = v => v == null ? '' : String(v);
  if (!x || typeof x !== 'object') return d;
  Object.assign(d.shop, { name: s(x.shop?.name), tax: n(x.shop?.tax), tips: !!x.shop?.tips });
  const line = i => ({ id: s(i.id) || uid(), name: s(i.name), price: Math.round(n(i.price)), taxable: i.taxable !== false });
  const arr = v => Array.isArray(v) ? v.filter(i => i && typeof i === 'object') : [];
  d.items = arr(x.items).map(i => ({ ...line(i), cat: s(i.cat), color: COLORS.includes(i.color) ? i.color : COLORS[3] }));
  d.cart = arr(x.cart).map(i => ({ ...line(i), qty: Math.max(1, Math.round(n(i.qty, 1))) }));
  d.orders = arr(x.orders).map(o => ({
    id: s(o.id) || uid(), no: n(o.no), at: n(o.at), lines: arr(o.lines).map(i => ({ ...line(i), qty: Math.max(1, Math.round(n(i.qty, 1))) })),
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
  return d;
}
let db, loadFailed = false;
try { db = clean(JSON.parse(localStorage.getItem(KEY) || 'null')); }
catch { db = blank(); loadFailed = true; localStorage.setItem(KEY + '.damaged', localStorage.getItem(KEY) || ''); }
let view = 'sell', cat = '', day = dayOf(Date.now()), pay = null, wake = null;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch { toast('Not saved: storage is full. Download a backup in Setup.'); return false; }
}
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }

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
  const old = $('.page,.grid')?.scrollTop || 0;
  $('#app').innerHTML = `<header><h1>${esc(db.shop.name || 'Counter')}</h1><nav>${[['sell', 'Sell'], ['sales', 'Sales'], ['setup', 'Setup']]
    .map(([k, n]) => `<button data-a="view" data-v="${k}" ${view === k ? 'aria-current="page"' : ''}>${n}</button>`).join('')}</nav></header>${{ sell, sales, setup }[view]()}`;
  const s = $('.page,.grid'); if (s) s.scrollTop = old;
}

function sell() {
  const cats = [...new Set(db.items.map(i => i.cat).filter(Boolean))];
  if (cat && !cats.includes(cat)) cat = '';
  const t = totals(), items = db.items.filter(i => !cat || i.cat === cat), dark = c => c === '#F28C28' ? '#10264A' : '#fff';
  return `<main class="sell"><section class="shelf" aria-label="Items">
  ${cats.length ? `<div class="cats">${['', ...cats].map(c => `<button data-a="cat" data-v="${esc(c)}" aria-pressed="${c === cat}">${esc(c || 'All items')}</button>`).join('')}</div>` : ''}
  <div class="grid">${db.items.length ? '' : `<div class="empty"><h2>Add what you sell</h2><p>Each item becomes a button here. You can also charge a custom amount without adding anything.</p><div class="row"><button class="btn fill" data-a="item">Add an item</button><button class="btn" data-a="sample">Try sample items</button></div></div>`}
  ${items.map(i => `<button class="tile" style="--c:${i.color};--t:${dark(i.color)}" data-a="add" data-v="${esc(i.id)}"><span>${esc(i.name)}</span><span class="num">${money(i.price)}</span></button>`).join('')}
  <button class="tile custom" data-a="custom"><span>Custom amount</span></button></div></section>
  <aside class="ticket" aria-label="Current order"><div class="ticket-head"><span>Order ${db.nextNo}</span>${db.cart.length ? '<button data-a="clear">Clear order</button>' : ''}</div>
  <div class="lines">${db.cart.map(l => `<div class="line"><span class="name">${esc(l.name)}</span><span class="qty"><button data-a="less" data-v="${esc(l.id)}" aria-label="One fewer ${esc(l.name)}">−</button><span class="num">${l.qty}</span><button data-a="more" data-v="${esc(l.id)}" aria-label="One more ${esc(l.name)}">+</button></span><span class="amt num">${money(l.price * l.qty)}</span></div>`).join('') || '<p class="hint">Tap items to start the order.</p>'}</div>
  ${db.shop.tax && db.cart.length ? `<div class="sums"><div><span>Subtotal</span><span class="num">${money(t.sub)}</span></div><div><span>Tax ${db.shop.tax}%</span><span class="num">${money(t.tax)}</span></div></div>` : ''}
  <button class="charge" data-a="charge" ${t.total > 0 ? '' : 'disabled'}><span>Charge</span><span class="num">${money(t.total)}</span></button></aside></main>`;
}

function sales() {
  const list = db.orders.filter(o => dayOf(o.at) === day).reverse(), good = list.filter(o => !o.refunded), by = {};
  for (const o of good) { const b = by[o.label] ||= { n: 0, total: 0, fee: 0 }; b.n++; b.total += o.total; b.fee += o.fee; }
  const sum = k => good.reduce((a, o) => a + o[k], 0);
  return `<main class="page"><div class="wrap"><div class="day"><button class="btn" data-a="day" data-v="-1" aria-label="Previous day">‹</button><input type="date" id="day" aria-label="Day" value="${day}"><button class="btn" data-a="day" data-v="1" aria-label="Next day">›</button></div>
  ${list.length ? `<h2>Totals</h2><table><tr><th>Paid with</th><th class="r">Orders</th><th class="r">Taken</th><th class="r">Est. fees</th><th class="r">You keep</th></tr>
  ${Object.entries(by).map(([k, b]) => `<tr><td>${esc(k)}</td><td class="r">${b.n}</td><td class="r">${money(b.total)}</td><td class="r">${money(b.fee)}</td><td class="r">${money(b.total - b.fee)}</td></tr>`).join('')}
  <tr class="total"><td>All</td><td class="r">${good.length}</td><td class="r">${money(sum('total'))}</td><td class="r">${money(sum('fee'))}</td><td class="r">${money(sum('total') - sum('fee'))}</td></tr></table>
  <p class="note" style="margin-top:12px">Includes ${money(sum('tax'))} tax and ${money(sum('tip'))} tips. Refunded orders are left out.</p>
  <h2>Orders</h2><table>${list.map(o => `<tr class="${o.refunded ? 'void' : ''}"><td class="num">${o.no}</td><td>${new Date(o.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</td><td>${esc(o.lines.map(l => `${l.qty} ${l.name}`).join(', '))}</td><td>${esc(o.refunded ? 'Refunded' : o.label)}</td><td class="r tot">${money(o.total)}</td><td class="r"><button class="btn" data-a="refund" data-v="${esc(o.id)}">${o.refunded ? 'Undo' : 'Refund'}</button></td></tr>`).join('')}</table>`
    : '<h2>No orders on this day</h2><p class="note">Orders appear here as soon as you mark them paid.</p>'}
  <h2>Export</h2><p class="note">Every order from every day, ready for a spreadsheet or your accountant.</p><button class="btn" data-a="csv" ${db.orders.length ? '' : 'disabled'}>Export all orders</button></div></main>`;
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
  <h2>Items</h2>${db.items.length ? `<table>${db.items.map(i => `<tr><td><span class="swatch" style="background:${i.color}"></span>${esc(i.name)}</td><td>${esc(i.cat)}</td><td class="r">${money(i.price)}</td><td class="r"><button class="btn" data-a="item" data-v="${esc(i.id)}">Edit</button></td></tr>`).join('')}</table>` : ''}<div class="row" style="margin-top:12px"><button class="btn fill" data-a="item">Add an item</button></div>
  <h2>Backup</h2><p class="note">Everything is stored only on this iPad. Save a backup somewhere else regularly: deleting the app deletes your sales.</p><div class="row"><button class="btn" data-a="backup">Save backup</button><button class="btn" data-a="restore">Restore backup</button><input type="file" id="rest" accept=".json,application/json" hidden></div></div></main>`;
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
  const el = $('#pay'); el.className = 'on' + (pay.step === 'done' ? ' done' : '');
  const top = `<div class="pay-top"><button class="big" data-a="cancel">Back to order</button><strong class="hide">${esc(db.shop.name)}</strong>${pay.step === 'pay' ? '<button class="big fill" data-a="paid">Mark as paid</button>' : '<span></span>'}</div>`;
  if (pay.step === 'done') {
    el.innerHTML = `<div class="pay-main one"><div class="due">${pay.change > 0 ? money(pay.change) : 'Paid'}</div><p class="say">${pay.change > 0 ? 'change due' : 'Thank you'}</p><button class="big" data-a="cancel">Start next order</button></div>`; return;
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
  const order = { id: uid(), no: pay.no, at: Date.now(), lines: db.cart, sub: pay.sub, tax: pay.tax, tip: pay.tip, total: pay.total, fee: feeFor(pay.method, pay.total), method: pay.method, label: label(pay.method), refunded: false };
  const cart = db.cart;
  db.orders.push(order); db.cart = []; db.nextNo++;
  if (!save()) { db.orders.pop(); db.cart = cart; db.nextNo--; return; }
  pay.change = pay.method === 'cash' && pay.given !== null ? pay.given - pay.total : 0; pay.step = 'done'; day = dayOf(Date.now()); renderPay();
}

// Dialogs
function ask(html, onSubmit) {
  const d = $('#dlg'); d.innerHTML = `<form method="dialog">${html}<p class="err" role="alert"></p></form>`;
  d.querySelector('form').onsubmit = e => { e.preventDefault(); const r = onSubmit(new FormData(e.target)); if (r) d.querySelector('.err').textContent = r; else d.close(); };
  d.showModal();
}
const buttons = (ok, extra = '', cls = 'fill') => `<div class="row"><button class="btn ${cls}">${ok}</button><button type="button" class="btn" data-a="close">Cancel</button>${extra}</div>`;
const confirmBox = (title, text, ok, fn) => ask(`<h2 style="margin:0">${title}</h2><p>${text}</p>${buttons(ok, '', 'danger')}`, () => { fn(); });
function itemDialog(id) {
  const i = db.items.find(x => x.id === id) || { name: '', price: null, cat: cat, color: COLORS[db.items.length % COLORS.length], taxable: true };
  ask(`<h2 style="margin:0">${id ? 'Edit item' : 'Add an item'}</h2><label><span>Name</span><input name="name" required maxlength="60" value="${esc(i.name)}"></label>
  <label><span>Price</span><input name="price" required inputmode="decimal" placeholder="0.00" value="${i.price === null ? '' : plain(i.price)}"></label>
  <label><span>Category (optional)</span><input name="cat" maxlength="30" value="${esc(i.cat)}"></label>
  <fieldset class="colors" aria-label="Button color">${COLORS.map((c, n) => `<input type="radio" name="color" value="${c}" style="--c:${c}" aria-label="Color ${n + 1}" ${c === i.color ? 'checked' : ''}>`).join('')}</fieldset>
  <label class="check"><input type="checkbox" name="taxable" ${i.taxable ? 'checked' : ''}><span style="margin:0">Charge sales tax</span></label>
  ${buttons(id ? 'Save item' : 'Add item', id ? `<button type="button" class="btn danger" data-a="delitem" data-v="${esc(id)}">Delete</button>` : '')}`, f => {
    const price = cents(f.get('price')), name = f.get('name').trim();
    if (!name) return 'Give the item a name.';
    if (Number.isNaN(price)) return 'Enter a price like 4.50.';
    const n = { id: id || uid(), name, price, cat: f.get('cat').trim(), color: f.get('color'), taxable: !!f.get('taxable') };
    if (id) db.items[db.items.findIndex(x => x.id === id)] = n; else db.items.push(n);
    save(); render();
  });
}
async function give(name, type, text) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000);
}
function csv() {
  const q = v => { v = String(v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const rows = [['Order', 'Date', 'Time', 'Items', 'Subtotal', 'Tax', 'Tip', 'Total', 'Paid with', 'Estimated fee', 'Refunded']];
  for (const o of db.orders) rows.push([o.no, dayOf(o.at), new Date(o.at).toLocaleTimeString('en-US'), o.lines.map(l => `${l.qty} x ${l.name}`).join('; '), plain(o.sub), plain(o.tax), plain(o.tip), plain(o.total), o.label, plain(o.fee), o.refunded ? 'Yes' : 'No']);
  return rows.map(r => r.map(q).join(',')).join('\r\n');
}

const act = {
  view: v => { view = v; render(); }, cat: v => { cat = v; render(); },
  add: v => { const i = db.items.find(x => x.id === v), l = db.cart.find(x => x.id === v && x.price === i.price); if (l) l.qty++; else db.cart.push({ id: db.cart.some(x => x.id === v) ? uid() : v, name: i.name, price: i.price, taxable: i.taxable, qty: 1 }); save(); render(); const b = $('.lines'); if (!l) b.scrollTop = b.scrollHeight; },
  more: v => { db.cart.find(x => x.id === v).qty++; save(); render(); },
  less: v => { const l = db.cart.find(x => x.id === v); if (--l.qty < 1) db.cart = db.cart.filter(x => x !== l); save(); render(); },
  clear: () => confirmBox('Clear this order?', 'All items will be removed from the order.', 'Clear order', () => { db.cart = []; save(); render(); }),
  custom: () => ask(`<h2 style="margin:0">Custom amount</h2><label><span>Amount</span><input name="price" required inputmode="decimal" placeholder="0.00" autofocus></label><label><span>What is it for? (optional)</span><input name="name" maxlength="60"></label><label class="check"><input type="checkbox" name="taxable" checked><span style="margin:0">Charge sales tax</span></label>${buttons('Add to order')}`, f => {
    const price = cents(f.get('price')); if (!(price > 0)) return 'Enter an amount like 4.50.';
    db.cart.push({ id: uid(), name: f.get('name').trim() || 'Custom amount', price, taxable: !!f.get('taxable'), qty: 1 }); save(); render();
  }),
  item: v => itemDialog(v), close: () => $('#dlg').close(),
  delitem: v => { $('#dlg').close(); confirmBox('Delete this item?', 'Past orders keep it.', 'Delete item', () => { db.items = db.items.filter(i => i.id !== v); save(); render(); }); },
  sample: () => { db.items = [['Coffee', 350, 'Drinks', 5], ['Iced latte', 525, 'Drinks', 3], ['Lemonade', 400, 'Drinks', 1], ['Croissant', 425, 'Food', 0], ['Banana bread', 475, 'Food', 0], ['Turkey sandwich', 950, 'Food', 2], ['Tote bag', 1800, 'Goods', 4]].map(([name, price, c, n]) => ({ id: uid(), name, price, cat: c, color: COLORS[n], taxable: true })); save(); render(); },
  charge: openPay, cancel: closePay, paid: markPaid,
  tip: v => { pay.tip = +v; pay.total = pay.base + pay.tip; pay.step = 'pay'; renderPay(); },
  method: v => { pay.method = v; renderPay(); }, given: v => { pay.given = +v; renderPay(); },
  day: v => { const d = new Date(day + 'T12:00'); d.setDate(d.getDate() + +v); day = dayOf(d); render(); },
  refund: v => { const o = db.orders.find(x => x.id === v); if (o.refunded) { o.refunded = false; save(); return render(); } confirmBox(`Refund order ${o.no}?`, `This only updates your records. Send the ${money(o.total)} back yourself, by ${esc(o.label)}.`, 'Mark refunded', () => { o.refunded = true; save(); render(); }); },
  noimg: () => { db.pay.zelle.img = ''; save(); render(); },
  copy: async () => { try { await navigator.clipboard.writeText(tapLink(db.tap)); toast('Link copied'); } catch { toast('Press and hold the link to copy it.'); } },
  csv: () => give(`orders-${dayOf(Date.now())}.csv`, 'text/csv', csv()),
  backup: () => give(`counter-backup-${dayOf(Date.now())}.json`, 'application/json', JSON.stringify(db)),
  restore: () => $('#rest').click(),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) act[b.dataset.a](b.dataset.v); });

document.addEventListener('change', async e => {
  const el = e.target;
  if (el.id === 'day') { if (el.value) { day = el.value; render(); } return; }
  if (el.id === 'given') { const c = cents(el.value); if (Number.isNaN(c)) return toast('Enter an amount like 20.00.'); pay.given = c; return renderPay(); }
  if (el.id === 'zimg' && el.files[0]) {
    const img = new Image(), url = URL.createObjectURL(el.files[0]);
    img.onload = () => { const s = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); db.pay.zelle.img = c.toDataURL('image/jpeg', .85); URL.revokeObjectURL(url); save(); render(); };
    img.onerror = () => toast('That picture could not be opened. Try a screenshot.'); img.src = url; return;
  }
  if (el.id === 'rest' && el.files[0]) {
    let x; try { x = JSON.parse(await el.files[0].text()); } catch { /* handled below */ }
    el.value = '';
    if (!x || !Array.isArray(x.items) || !Array.isArray(x.orders)) return toast('That file is not a Counter backup.');
    return confirmBox('Replace everything on this iPad?', `The backup has ${x.items.length} items and ${x.orders.length} orders. It replaces the ${db.orders.length} orders here now.`, 'Restore backup', () => { db = clean(x); if (save()) toast('Backup restored'); render(); });
  }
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

render();
if (loadFailed) toast('Saved data could not be read. Restore a backup in Setup.');
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
