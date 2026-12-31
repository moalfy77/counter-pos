// Self-contained QR encoder: byte mode, error correction level M, versions 1-20.
(function (root) {
  const ECC = [0,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26];
  const BLK = [0,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16];
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
  function raw(v) {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }
  function divisor(deg) {
    const d = Array(deg).fill(0); d[deg - 1] = 1; let r = 1;
    for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { d[j] = mul(d[j], r); if (j + 1 < deg) d[j] ^= d[j + 1]; } r = mul(r, 2); }
    return d;
  }
  function remainder(data, div) {
    const r = div.map(() => 0);
    for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); }
    return r;
  }
  function align(v) {
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, out = [6];
    for (let p = v * 4 + 10; out.length < n; p -= step) out.splice(1, 0, p);
    return out;
  }
  const MASK = [(x,y)=>(x+y)%2, (x,y)=>y%2, (x,y)=>x%3, (x,y)=>(x+y)%3, (x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2,
    (x,y)=>x*y%2+x*y%3, (x,y)=>(x*y%2+x*y%3)%2, (x,y)=>((x+y)%2+x*y%3)%2];

  function encode(text) {
    const bytes = [...new TextEncoder().encode(text)];
    let v = 1, cap;
    for (;; v++) {
      if (v > 20) throw new Error('Link is too long for a QR code');
      cap = Math.floor(raw(v) / 8) - ECC[v] * BLK[v];
      if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap * 8) break;
    }
    const bits = [], put = (n, len) => { for (let i = len - 1; i >= 0; i--) bits.push((n >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, cap * 8 - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (let p = 0xec; bits.length < cap * 8; p ^= 0xec ^ 0x11) put(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

    const total = Math.floor(raw(v) / 8), nb = BLK[v], short = nb - total % nb, len = Math.floor(total / nb), div = divisor(ECC[v]), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const d = data.slice(k, k + len - ECC[v] + (i < short ? 0 : 1)); k += d.length;
      const e = remainder(d, div); if (i < short) d.push(null); blocks.push(d.concat(e));
    }
    const all = []; for (let i = 0; i < blocks[0].length; i++) blocks.forEach(b => { if (b[i] !== null) all.push(b[i]); });

    const size = v * 4 + 17, m = Array.from({ length: size }, () => Array(size).fill(0)), fn = m.map(r => r.slice());
    const set = (x, y, on) => { m[y][x] = on ? 1 : 0; fn[y][x] = 1; };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
    }
    const a = align(v), L = a.length - 1;
    a.forEach((cx, i) => a.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === L) || (i === L && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    function format(mask) {
      let r = mask; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((mask << 10) | r) ^ 0x5412, g = i => (b >>> i) & 1; // level M has format bits 00
      for (let i = 0; i <= 5; i++) set(8, i, g(i));
      set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, g(i));
      for (let i = 0; i < 8; i++) set(size - 1 - i, 8, g(i));
      for (let i = 8; i < 15; i++) set(8, size - 15 + i, g(i));
      set(8, size - 8, 1);
    }
    format(0);
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const b = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const x = size - 11 + i % 3, y = Math.floor(i / 3); set(x, y, (b >>> i) & 1); set(y, x, (b >>> i) & 1); }
    }
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert;
        if (!fn[y][x] && i < all.length * 8) { m[y][x] = (all[i >>> 3] >>> (7 - (i & 7))) & 1; i++; }
      }
    }
    const flip = k => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASK[k](x, y) === 0) m[y][x] ^= 1; };
    function penalty() {
      let p = 0, dark = 0;
      for (const get of [(a, b) => m[a][b], (a, b) => m[b][a]]) for (let a = 0; a < size; a++) {
        let line = ''; for (let b = 0; b < size; b++) line += get(a, b);
        for (const run of line.match(/0{5,}|1{5,}/g) || []) p += run.length - 2;
        for (let b = 0; b + 11 <= size; b++) { const s = line.substr(b, 11); if (s === '10111010000' || s === '00001011101') p += 40; }
      }
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        dark += m[y][x];
        if (y && x && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3;
      }
      return p + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
    }
    let best = 0, low = Infinity;
    for (let k = 0; k < 8; k++) { flip(k); format(k); const p = penalty(); if (p < low) { low = p; best = k; } flip(k); }
    flip(best); format(best);
    return m;
  }
  function svg(text) {
    const m = encode(text), n = m.length + 8; let d = '';
    m.forEach((r, y) => r.forEach((c, x) => { if (c) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
    return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="Payment QR code"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${d}"/></svg>`;
  }
  root.QR = { encode, svg };
})(typeof window === 'undefined' ? globalThis : window);
