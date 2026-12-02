/* Генератор QR-кода (собственная реализация, ISO/IEC 18004): режим «байты», уровень коррекции M, версии 1–6 (до 106 символов).
   window.QR.svg(text, {size, margin, dark, light}) → строка SVG; window.QR.matrix(text) → двумерный массив true/false. */
(function () {
  // GF(256), полином 0x11D
  const EXP = new Array(512), LOG = new Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11D; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  function rsGen(n) { let g = [1]; for (let i = 0; i < n; i++) { const ng = new Array(g.length + 1).fill(0); for (let j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= mul(g[j], EXP[i]); } g = ng; } return g; }
  function rsEncode(data, n) { const g = rsGen(n), res = new Array(n).fill(0); for (const b of data) { const f = b ^ res[0]; res.shift(); res.push(0); if (f) for (let i = 0; i < n; i++) res[i] ^= mul(g[i + 1], f); } return res; }

  // уровень M: версия → [кодовых слов данных в блоке, число блоков, EC слов в блоке]
  const VER = { 1: [16, 1, 10], 2: [28, 1, 16], 3: [44, 1, 26], 4: [32, 2, 18], 5: [43, 2, 24], 6: [27, 4, 16] };
  const ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34] };

  function bits(data, ver) {
    const [dcw, nb] = VER[ver], total = dcw * nb * 8, out = [];
    const put = (v, n) => { for (let i = n - 1; i >= 0; i--) out.push((v >>> i) & 1); };
    put(4, 4); put(data.length, 8);
    data.forEach(b => put(b, 8));
    for (let i = 0; i < 4 && out.length < total; i++) out.push(0);
    while (out.length % 8) out.push(0);
    for (let p = 0xEC; out.length < total; p ^= 0xEC ^ 0x11) put(p, 8);
    const bytes = []; for (let i = 0; i < out.length; i += 8) { let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | out[i + j]; bytes.push(v); }
    return bytes;
  }
  function codewords(bytes, ver) {
    const [dcw, nb, ecw] = VER[ver], blocks = [], ecs = [];
    for (let i = 0; i < nb; i++) { const b = bytes.slice(i * dcw, (i + 1) * dcw); blocks.push(b); ecs.push(rsEncode(b, ecw)); }
    const out = [];
    for (let i = 0; i < dcw; i++) blocks.forEach(b => out.push(b[i]));
    for (let i = 0; i < ecw; i++) ecs.forEach(e => out.push(e[i]));
    return out;
  }
  function formatBits(mask) { // уровень M = 00
    const data = (0 << 3) | mask; let r = data << 10;
    for (let i = 14; i >= 10; i--) if ((r >>> i) & 1) r ^= 0x537 << (i - 10);
    return ((data << 10) | r) ^ 0x5412;
  }
  function build(bytes, ver, mask) {
    const n = 17 + 4 * ver, m = Array.from({ length: n }, () => new Array(n).fill(null)), fn = Array.from({ length: n }, () => new Array(n).fill(false));
    const set = (r, c, v) => { m[r][c] = v; fn[r][c] = true; };
    const finder = (r0, c0) => { for (let dy = -1; dy <= 7; dy++) for (let dx = -1; dx <= 7; dx++) { const r = r0 + dy, c = c0 + dx; if (r < 0 || c < 0 || r >= n || c >= n) continue; const d = Math.max(Math.abs(dy - 3), Math.abs(dx - 3)); set(r, c, d !== 2 && d !== 4); } };
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
    for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const al = ALIGN[ver];
    al.forEach(r => al.forEach(c => { if ((r === 6 && c === 6) || (r === 6 && c === al[al.length - 1]) || (c === 6 && r === al[al.length - 1])) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(r + dy, c + dx, Math.max(Math.abs(dy), Math.abs(dx)) !== 1); }));
    set(n - 8, 8, true);
    // зарезервировать область формата
    for (let i = 0; i < 9; i++) { if (!fn[8][i]) set(8, i, false); if (!fn[i][8]) set(i, 8, false); }
    for (let i = 0; i < 8; i++) { if (!fn[8][n - 1 - i]) set(8, n - 1 - i, false); if (!fn[n - 1 - i][8]) set(n - 1 - i, 8, false); }
    // данные
    const cw = codewords(bytes, ver), bitsArr = []; cw.forEach(b => { for (let i = 7; i >= 0; i--) bitsArr.push((b >>> i) & 1); });
    const maskFn = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0][mask];
    let k = 0, up = true;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < n; i++) { const r = up ? n - 1 - i : i; for (let dc = 0; dc < 2; dc++) { const c = col - dc; if (fn[r][c]) continue; let v = k < bitsArr.length ? bitsArr[k] === 1 : false; k++; if (maskFn(r, c)) v = !v; m[r][c] = v; } }
      up = !up;
    }
    // формат
    const fb = formatBits(mask), bit = i => ((fb >>> i) & 1) === 1;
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
  function matrix(text) {
    const data = Array.from(new TextEncoder().encode(String(text)));
    let ver = 0; for (let v = 1; v <= 6; v++) { const cap = VER[v][0] * VER[v][1] - 2; if (data.length <= cap) { ver = v; break; } }
    if (!ver) throw new Error('QR: слишком длинный текст (максимум 106 байт)');
    const bytes = bits(data, ver); let best = null, bp = 1e9;
    for (let mask = 0; mask < 8; mask++) { const m = build(bytes, ver, mask), p = penalty(m); if (p < bp) { bp = p; best = m; } }
    return best;
  }
  function svg(text, o) {
    o = o || {}; const m = matrix(text), n = m.length, q = o.margin == null ? 4 : o.margin, size = o.size || 256, dark = o.dark || '#000', light = o.light || '#fff';
    let d = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) d += `M${c + q} ${r + q}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="100%" height="100%" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
  }
  window.QR = { matrix, svg };
})();
