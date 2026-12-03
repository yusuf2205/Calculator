/* Генератор QR-кода (собственная реализация, ISO/IEC 18004): режим «байты», все версии 1–40 и уровни коррекции L, M, Q, H.
   window.QR.svg(text, {size, margin, dark, light, ecc}) → строка SVG; window.QR.matrix(text, ecc) → двумерный массив true/false. */
(function () {
  // GF(256), полином 0x11D
  const EXP = new Array(512), LOG = new Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  function rsGen(n) { let g = [1]; for (let i = 0; i < n; i++) { const ng = new Array(g.length + 1).fill(0); for (let j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= mul(g[j], EXP[i]); } g = ng; } return g; }
  function rsEncode(data, n) { const g = rsGen(n), res = new Array(n).fill(0); for (const b of data) { const f = b ^ res[0]; res.shift(); res.push(0); if (f) for (let i = 0; i < n; i++) res[i] ^= mul(g[i + 1], f); } return res; }

  /* по уровням: проверочных слов в блоке и число блоков для версий 1–40 */
  const ECW = { L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30] };
  const NB = { L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81] };
  const FORMAT = { L: 1, M: 0, Q: 3, H: 2 };
  /* сколько кодовых слов помещается в символ версии v */
  function rawWords(v) { let r = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v >= 7) r -= 36; } return Math.floor(r / 8); }
  const dataWords = (v, ecc) => rawWords(v) - ECW[ecc][v - 1] * NB[ecc][v - 1];
  const capacity = (v, ecc) => dataWords(v, ecc) - (v < 10 ? 2 : 3);
  function alignment(v) {
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, out = [6];
    for (let pos = 17 + 4 * v - 7; out.length < n; pos -= step) out.splice(1, 0, pos);
    return out;
  }

  function bits(data, ver, ecc) {
    const total = dataWords(ver, ecc) * 8, out = [];
    const put = (v, n) => { for (let i = n - 1; i >= 0; i--) out.push((v >>> i) & 1); };
    put(4, 4); put(data.length, ver < 10 ? 8 : 16);
    data.forEach(b => put(b, 8));
    for (let i = 0; i < 4 && out.length < total; i++) out.push(0);
    while (out.length % 8) out.push(0);
    for (let p = 0xEC; out.length < total; p ^= 0xEC ^ 0x11) put(p, 8);
    const bytes = []; for (let i = 0; i < out.length; i += 8) { let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | out[i + j]; bytes.push(v); }
    return bytes;
  }
  function codewords(bytes, ver, ecc) {
    const nb = NB[ecc][ver - 1], ecw = ECW[ecc][ver - 1], raw = rawWords(ver), short = nb - raw % nb, len = Math.floor(raw / nb) - ecw, blocks = [], ecs = [];
    for (let i = 0, at = 0; i < nb; i++) { const n = len + (i < short ? 0 : 1), b = bytes.slice(at, at + n); at += n; blocks.push(b); ecs.push(rsEncode(b, ecw)); }
    const out = [];
    for (let i = 0; i <= len; i++) blocks.forEach(b => { if (i < b.length) out.push(b[i]); });
    for (let i = 0; i < ecw; i++) ecs.forEach(e => out.push(e[i]));
    return out;
  }
  function formatBits(mask, ecc) {
    const data = (FORMAT[ecc] << 3) | mask; let r = data << 10;
    for (let i = 14; i >= 10; i--) if ((r >>> i) & 1) r ^= 0x537 << (i - 10);
    return ((data << 10) | r) ^ 0x5412;
  }
  function build(bytes, ver, ecc, mask) {
    const n = 17 + 4 * ver, m = Array.from({ length: n }, () => new Array(n).fill(null)), fn = Array.from({ length: n }, () => new Array(n).fill(false));
    const set = (r, c, v) => { m[r][c] = v; fn[r][c] = true; };
    const finder = (r0, c0) => { for (let dy = -1; dy <= 7; dy++) for (let dx = -1; dx <= 7; dx++) { const r = r0 + dy, c = c0 + dx; if (r < 0 || c < 0 || r >= n || c >= n) continue; const d = Math.max(Math.abs(dy - 3), Math.abs(dx - 3)); set(r, c, d !== 2 && d !== 4); } };
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
    for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const al = alignment(ver);
    al.forEach(r => al.forEach(c => { if ((r === 6 && c === 6) || (r === 6 && c === al[al.length - 1]) || (c === 6 && r === al[al.length - 1])) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(r + dy, c + dx, Math.max(Math.abs(dy), Math.abs(dx)) !== 1); }));
    set(n - 8, 8, true);
    if (ver >= 7) { let rem = ver; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25); const info = (ver << 12) | rem; for (let i = 0; i < 18; i++) { const v = ((info >>> i) & 1) === 1, a = n - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, v); set(b, a, v); } }
    // зарезервировать область формата
    for (let i = 0; i < 9; i++) { if (!fn[8][i]) set(8, i, false); if (!fn[i][8]) set(i, 8, false); }
    for (let i = 0; i < 8; i++) { if (!fn[8][n - 1 - i]) set(8, n - 1 - i, false); if (!fn[n - 1 - i][8]) set(n - 1 - i, 8, false); }
    // данные
    const cw = codewords(bytes, ver, ecc), bitsArr = []; cw.forEach(b => { for (let i = 7; i >= 0; i--) bitsArr.push((b >>> i) & 1); });
    const maskFn = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0][mask];
    let k = 0, up = true;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < n; i++) { const r = up ? n - 1 - i : i; for (let dc = 0; dc < 2; dc++) { const c = col - dc; if (fn[r][c]) continue; let v = k < bitsArr.length ? bitsArr[k] === 1 : false; k++; if (maskFn(r, c)) v = !v; m[r][c] = v; } }
      up = !up;
    }
    // формат
    const fb = formatBits(mask, ecc), bit = i => ((fb >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) m[i][8] = bit(i);
    m[7][8] = bit(6); m[8][8] = bit(7); m[8][7] = bit(8);
    for (let i = 9; i < 15; i++) m[8][14 - i] = bit(i);
    for (let i = 0; i < 8; i++) m[8][n - 1 - i] = bit(i);
    for (let i = 8; i < 15; i++) m[n - 15 + i][8] = bit(i);
    m[n - 8][8] = true;
    return m;
  }
  function penalty(m) {
    const n = m.length; let p = 0;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
      let run = 1, prev = null;
      for (let j = 0; j < n; j++) { const v = pass ? m[j][i] : m[i][j]; if (v === prev) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { run = 1; prev = v; } }
    }
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) { const v = m[r][c]; if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) p += 3; }
    const pat = [true, false, true, true, true, false, true, false, false, false, false], pat2 = pat.slice().reverse();
    const has = (get) => { let c = 0; for (let i = 0; i <= n - 11; i++) { let a = true, b = true; for (let j = 0; j < 11; j++) { const v = get(i + j); if (v !== pat[j]) a = false; if (v !== pat2[j]) b = false; } if (a) c++; if (b) c++; } return c; };
    for (let i = 0; i < n; i++) { p += 40 * has(j => m[i][j]); p += 40 * has(j => m[j][i]); }
    let dark = 0; m.forEach(row => row.forEach(v => { if (v) dark++; }));
    p += Math.floor(Math.abs(dark * 20 / (n * n) - 10)) * 10;
    return p;
  }
  function matrix(text, ecc) {
    ecc = ECW[ecc] ? ecc : 'M';
    const data = Array.from(new TextEncoder().encode(String(text)));
    let ver = 0; for (let v = 1; v <= 40; v++) if (data.length <= capacity(v, ecc)) { ver = v; break; }
    if (!ver) throw new Error('QR: слишком длинный текст (максимум ' + capacity(40, ecc) + ' байт)');
    const bytes = bits(data, ver, ecc); let best = null, bp = 1e9;
    for (let mask = 0; mask < 8; mask++) { const m = build(bytes, ver, ecc, mask), p = penalty(m); if (p < bp) { bp = p; best = m; } }
    return best;
  }
  function svg(text, o) {
    o = o || {}; const m = matrix(text, o.ecc), n = m.length, q = o.margin == null ? 4 : o.margin, size = o.size || 256, dark = o.dark || '#000', light = o.light || '#fff';
    let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) d += `M${c + q} ${r + q}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="100%" height="100%" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
  }
  /* служебные линии разметки и узоры выравнивания: их нельзя искажать оформлением */
  function isGuide(r, c, n) {
    if (r === 6 || c === 6) return true;
    const al = alignment((n - 17) / 4), last = al[al.length - 1];
    return al.some(a => al.some(b => !((a === 6 && b === 6) || (a === 6 && b === last) || (b === 6 && a === last)) && Math.abs(r - a) <= 2 && Math.abs(c - b) <= 2));
  }
  window.QR = { matrix, svg, capacity, isGuide };
})();
