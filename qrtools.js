/* Раздел «QR-коды»: создание с оформлением, сканер, наклейки пачкой и динамические ссылки.
   Всё, кроме динамических ссылок, работает на устройстве. */
(function () {
  const K = window.ToolKit, tr = K.tr, el = K.el, esc = K.esc;
  const JSQR = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
  const fail = m => new Error(tr(m));

  /* ───── содержимое кода ───── */
  const wesc = s => String(s || '').replace(/([\\;,:"])/g, '\\$1');
  const vesc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([;,])/g, '\\$1');
  const digits = s => String(s || '').replace(/\D/g, '');
  const phone = s => { const d = digits(s); if (d.length < 5) throw fail('Введите номер телефона'); return (/^\s*\+/.test(s) || d.length > 9 ? '+' : '') + d; };
  const need = (v, m) => { const s = String(v || '').trim(); if (!s) throw fail(m); return s; };
  const web = v => { const s = need(v, 'Введите ссылку'); const u = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s; if (!/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(u)) throw fail('Это не похоже на ссылку'); return u; };
  const nick = (v, m) => need(v, m).replace(/^.*(?:t\.me|instagram\.com)\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  const stamp = v => String(v || '').replace(/[-:]/g, '').slice(0, 13) + '00';
  const base64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
  const money = v => { const n = Number(String(v || '').replace(/\s/g, '').replace(',', '.')); if (!(n >= 0)) throw fail('Неверная сумма'); return n; };

  /* поля: [id, подпись, вид, подсказка] */
  const TYPES = {
    url: { name: 'Ссылка', icon: '🔗', f: [['url', 'Адрес сайта', 'text', 'toppro.uz']], make: v => web(v.url) },
    text: { name: 'Текст', icon: '📝', f: [['text', 'Текст', 'area']], make: v => need(v.text, 'Введите текст') },
    wifi: { name: 'Wi-Fi', icon: '📶', f: [['ssid', 'Название сети'], ['pass', 'Пароль'], ['sec', 'Защита', [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP'], ['nopass', 'Без пароля']]], ['hidden', 'Скрытая сеть', 'check']],
      make: v => { const open = v.sec === 'nopass'; if (!open) need(v.pass, 'Введите пароль сети'); return `WIFI:T:${v.sec || 'WPA'};S:${wesc(need(v.ssid, 'Введите название сети'))};${open ? '' : 'P:' + wesc(v.pass) + ';'}${v.hidden ? 'H:true;' : ''};`; } },
    card: { name: 'Визитка', icon: '🪪', f: [['name', 'Имя и фамилия'], ['org', 'Компания'], ['job', 'Должность'], ['tel', 'Телефон'], ['tel2', 'Второй телефон'], ['email', 'E-mail'], ['site', 'Сайт'], ['adr', 'Адрес'], ['note', 'Заметка']],
      make: v => {
        const n = need(v.name, 'Введите имя'), p = n.split(/\s+/);
        return ['BEGIN:VCARD', 'VERSION:3.0', `N:${vesc(p.slice(1).join(' '))};${vesc(p[0])};;;`, 'FN:' + vesc(n), v.org && 'ORG:' + vesc(v.org), v.job && 'TITLE:' + vesc(v.job), v.tel && 'TEL;TYPE=CELL:' + phone(v.tel), v.tel2 && 'TEL;TYPE=WORK:' + phone(v.tel2), v.email && 'EMAIL:' + vesc(v.email.trim()), v.site && 'URL:' + web(v.site), v.adr && 'ADR:;;' + vesc(v.adr) + ';;;;', v.note && 'NOTE:' + vesc(v.note), 'END:VCARD'].filter(Boolean).join('\n');
      } },
    tel: { name: 'Позвонить', icon: '📞', f: [['tel', 'Телефон', 'text', '+998 90 123 45 67']], make: v => 'tel:' + phone(v.tel) },
    sms: { name: 'SMS', icon: '💬', f: [['tel', 'Телефон'], ['text', 'Сообщение', 'area']], make: v => `SMSTO:${phone(v.tel)}:${v.text || ''}` },
    whatsapp: { name: 'WhatsApp', icon: '🟢', f: [['tel', 'Телефон с кодом страны', 'text', '+998 90 123 45 67'], ['text', 'Готовое сообщение', 'area']], make: v => 'https://wa.me/' + digits(phone(v.tel)) + (v.text ? '?text=' + encodeURIComponent(v.text) : '') },
    telegram: { name: 'Telegram', icon: '✈️', f: [['user', 'Имя пользователя или канала', 'text', '@username']], make: v => { const u = nick(v.user, 'Введите имя пользователя'); if (!/^\+?[\w-]{4,40}$/.test(u)) throw fail('Неверное имя пользователя'); return 'https://t.me/' + u; } },
    instagram: { name: 'Instagram', icon: '📸', f: [['user', 'Имя пользователя', 'text', '@username']], make: v => { const u = nick(v.user, 'Введите имя пользователя'); if (!/^[\w.]{1,30}$/.test(u)) throw fail('Неверное имя пользователя'); return 'https://instagram.com/' + u; } },
    email: { name: 'Письмо', icon: '✉️', f: [['to', 'E-mail'], ['subject', 'Тема'], ['body', 'Текст', 'area']], make: v => { const to = need(v.to, 'Введите e-mail'); if (!/^\S+@\S+\.\S+$/.test(to)) throw fail('Неверный e-mail'); const q = [v.subject && 'subject=' + encodeURIComponent(v.subject), v.body && 'body=' + encodeURIComponent(v.body)].filter(Boolean).join('&'); return 'mailto:' + to + (q ? '?' + q : ''); } },
    geo: { name: 'Место на карте', icon: '📍', f: [['lat', 'Широта', 'text', '41.311081'], ['lng', 'Долгота', 'text', '69.240562'], ['map', 'Открывать в', [['google', 'Google Картах'], ['yandex', 'Яндекс Картах'], ['geo', 'любом приложении карт']]]],
      make: v => { const a = Number(String(v.lat || '').replace(',', '.')), b = Number(String(v.lng || '').replace(',', '.')); if (!String(v.lat || '').trim() || !String(v.lng || '').trim() || !(Math.abs(a) <= 90) || !(Math.abs(b) <= 180)) throw fail('Неверные координаты'); return v.map === 'yandex' ? `https://yandex.uz/maps/?pt=${b},${a}&z=16&l=map` : v.map === 'geo' ? `geo:${a},${b}` : `https://maps.google.com/?q=${a},${b}`; } },
    event: { name: 'Событие', icon: '📅', f: [['title', 'Название'], ['from', 'Начало', 'datetime-local'], ['to', 'Окончание', 'datetime-local'], ['place', 'Место'], ['note', 'Описание']],
      make: v => { need(v.from, 'Укажите начало'); return ['BEGIN:VEVENT', 'SUMMARY:' + vesc(need(v.title, 'Введите название')), 'DTSTART:' + stamp(v.from), v.to && 'DTEND:' + stamp(v.to), v.place && 'LOCATION:' + vesc(v.place), v.note && 'DESCRIPTION:' + vesc(v.note), 'END:VEVENT'].filter(Boolean).join('\n'); } },
    click: { name: 'Оплата Click', icon: '💳', f: [['service', 'service_id'], ['merchant', 'merchant_id'], ['amount', 'Сумма, сум'], ['order', 'Номер заказа или счёта']],
      make: v => { const s = digits(v.service), m = digits(v.merchant); if (!s || !m) throw fail('Укажите service_id и merchant_id из кабинета Click'); return `https://my.click.uz/services/pay?service_id=${s}&merchant_id=${m}` + (v.amount ? '&amount=' + money(v.amount) : '') + (v.order ? '&transaction_param=' + encodeURIComponent(v.order) : ''); } },
    payme: { name: 'Оплата Payme', icon: '💠', f: [['merchant', 'ID кассы (merchant)'], ['amount', 'Сумма, сум'], ['field', 'Название реквизита', 'text', 'order_id'], ['order', 'Значение реквизита']],
      make: v => { const m = need(v.merchant, 'Укажите ID кассы из кабинета Payme'); if (!/^\w{10,40}$/.test(m)) throw fail('Неверный ID кассы'); const parts = ['m=' + m]; if (v.order) parts.push(`ac.${(v.field || 'order_id').replace(/[^\w]/g, '')}=${v.order.replace(/;/g, ' ')}`); if (v.amount) parts.push('a=' + Math.round(money(v.amount) * 100)); return 'https://checkout.paycom.uz/' + base64(parts.join(';')); } },
  };
  const payload = (type, values) => TYPES[type].make(values || {});

  /* ───── разбор прочитанного ───── */
  const unesc = s => String(s || '').replace(/\\n/gi, '\n').replace(/\\(.)/g, '$1');
  function parse(text) {
    const t = String(text || ''), out = { kind: 'text', title: 'Текст', rows: [], link: '' };
    if (/^WIFI:/i.test(t)) {
      const m = {}; (t.slice(5).match(/(?:\\.|[^;])+/g) || []).forEach(p => { const i = p.indexOf(':'); if (i > 0) m[p.slice(0, i).toUpperCase()] = unesc(p.slice(i + 1)); });
      return { ...out, kind: 'wifi', title: 'Wi-Fi', rows: [['Название сети', m.S || ''], ['Пароль', m.P || ''], ['Защита', m.T || '']].filter(r => r[1]), secret: m.P || '' };
    }
    if (/^BEGIN:VCARD/i.test(t)) {
      const get = k => t.split(/\r?\n/).filter(l => new RegExp('^' + k + '[;:]', 'i').test(l)).map(l => l.slice(l.indexOf(':') + 1).split(/(?<!\\);/).map(unesc).filter(Boolean).join(' ').trim());
      return { ...out, kind: 'card', title: 'Визитка', rows: [['Имя и фамилия', get('FN')[0] || get('N')[0]], ['Компания', get('ORG')[0]], ['Должность', get('TITLE')[0]], ...get('TEL').map(v => ['Телефон', v]), ['E-mail', get('EMAIL')[0]], ['Сайт', get('URL')[0]], ['Адрес', get('ADR')[0]]].filter(r => r[1]), file: ['contact.vcf', 'text/vcard', t] };
    }
    if (/^BEGIN:(VEVENT|VCALENDAR)/i.test(t)) {
      const get = k => { const m = new RegExp('^' + k + '[^:\\n]*:(.*)$', 'im').exec(t); return m ? unesc(m[1].trim()) : ''; };
      return { ...out, kind: 'event', title: 'Событие', rows: [['Название', get('SUMMARY')], ['Начало', get('DTSTART')], ['Окончание', get('DTEND')], ['Место', get('LOCATION')]].filter(r => r[1]), file: ['event.ics', 'text/calendar', /^BEGIN:VCALENDAR/i.test(t) ? t : 'BEGIN:VCALENDAR\nVERSION:2.0\n' + t + '\nEND:VCALENDAR'] };
    }
    if (/^https?:\/\/\S+$/i.test(t.trim())) {
      let host = ''; try { host = new URL(t.trim()).hostname; } catch { return out; }
      const warn = /^http:/i.test(t) ? 'Соединение не защищено (http)' : /(^|\.)xn--/.test(host) || /@/.test(t.split('/')[2] || '') ? 'Адрес выглядит подозрительно: проверьте его перед открытием' : '';
      return { ...out, kind: 'url', title: 'Ссылка', rows: [['Сайт', host]], link: t.trim(), warn };
    }
    if (/^(tel|mailto|geo):/i.test(t)) return { ...out, kind: 'action', title: /^tel/i.test(t) ? 'Телефон' : /^geo/i.test(t) ? 'Место на карте' : 'Письмо', link: t.trim() };
    const sms = /^SMSTO:([+\d]+):?([\s\S]*)$/i.exec(t);
    if (sms) return { ...out, kind: 'action', title: 'SMS', rows: [['Телефон', sms[1]], ['Сообщение', sms[2]]].filter(r => r[1]), link: 'sms:' + sms[1] + (sms[2] ? '?body=' + encodeURIComponent(sms[2]) : '') };
    return out;
  }

  /* ───── оформление ───── */
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(String(hex).slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const color = (v, d) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : d);
  /* → {svg, w, h} в модулях */
  function draw(text, o) {
    o = o || {};
    const logo = /^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(o.logo || '') ? o.logo : '';
    const m = window.QR.matrix(text, logo ? 'H' : o.ecc || 'M'), n = m.length, q = o.margin == null ? 4 : o.margin, w = n + 2 * q;
    const fg = color(o.fg, '#000000'), bg = color(o.bg, '#ffffff'), fg2 = color(o.fg2, ''), eyeColor = color(o.eyeColor, fg);
    const caption = String(o.caption || '').trim().slice(0, 60), h = w + (caption ? 5 : 0);
    const side = logo ? Math.floor(n * Math.min(0.26, Math.max(0.12, o.logoSize || 0.22))) | 1 : 0, from = (n - side) / 2;
    const inEye = (r, c) => (r < 7 && (c < 7 || c >= n - 7)) || (r >= n - 7 && c < 7);
    const inLogo = (r, c) => side && r >= from && r < from + side && c >= from && c < from + side;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (!m[r][c] || inEye(r, c) || inLogo(r, c)) continue;
      const x = c + q, y = r + q;
      if (o.dot === 'dots' && !window.QR.isGuide(r, c, n)) d += `M${x} ${y + 0.5}a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0z`;
      else if (o.dot === 'dots') d += `M${x} ${y}h1v1h-1z`;
      else if (o.dot === 'round') d += `M${x + 0.35} ${y}h.3q.35 0 .35 .35v.3q0 .35 -.35 .35h-.3q-.35 0 -.35 -.35v-.3q0 -.35 .35 -.35z`;
      else d += `M${x} ${y}h1v1h-1z`;
    }
    const box = (x, y, s, r) => (r ? `M${x + r} ${y}h${s - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${s - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(s - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(s - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z` : `M${x} ${y}h${s}v${s}h${-s}z`);
    const rad = o.eye === 'circle' ? [3.5, 2.5, 1.5] : o.eye === 'round' ? [2, 1.3, 0.8] : [0, 0, 0];
    let eyes = '';
    [[q, q], [q + n - 7, q], [q, q + n - 7]].forEach(([x, y]) => { eyes += box(x, y, 7, rad[0]) + box(x + 1, y + 1, 5, rad[1]) + box(x + 2, y + 2, 3, rad[2]); });
    const paint = fg2 ? 'url(#g)' : fg;
    const text2 = caption ? `<text x="${w / 2}" y="${w + 2.4}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${Math.min(2.8, (w - 2) / (caption.length * 0.6)).toFixed(2)}" fill="${fg}">${esc(caption)}</text>` : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">` + (fg2 ? `<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="${w}"><stop offset="0" stop-color="${fg}"/><stop offset="1" stop-color="${fg2}"/></linearGradient></defs>` : '')
      + (o.transparent ? '' : `<rect width="${w}" height="${h}" fill="${bg}"/>`) + `<path d="${d}" fill="${paint}"${o.dot === 'square' || !o.dot ? ' shape-rendering="crispEdges"' : ''}/><path d="${eyes}" fill="${fg2 && !o.eyeColor ? paint : eyeColor}" fill-rule="evenodd"/>`
      + (side ? `<rect x="${q + from - 0.3}" y="${q + from - 0.3}" width="${side + 0.6}" height="${side + 0.6}" rx="1" fill="${bg}"/><image x="${q + from + 0.2}" y="${q + from + 0.2}" width="${side - 0.4}" height="${side - 0.4}" preserveAspectRatio="xMidYMid meet" href="${logo}"/>` : '') + text2 + '</svg>';
    return { svg, w, h };
  }
  const sized = (r, px) => r.svg.replace('<svg ', `<svg width="${px}" height="${Math.round(px * r.h / r.w)}" `);
  const loadImage = src => new Promise((ok, no) => { const i = new window.Image(); i.onload = () => ok(i); i.onerror = () => no(fail('Не удалось открыть изображение')); i.src = src; });
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  async function raster(text, o, px) {
    const r = draw(text, o), img = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sized(r, px))), c = canvas(px, px * r.h / r.w);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
  }
  const blobOf = (c, type) => new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(fail('Не удалось создать изображение'))), type || 'image/png', 0.92));
  const bytesOf = async blob => new Uint8Array(await blob.arrayBuffer());

  /* ───── чтение ───── */
  const loadJsQR = () => window.PDF.script(JSQR, 'jsQR');
  let detector;
  async function native() {
    if (detector !== undefined) return detector;
    detector = null;
    try { if (window.BarcodeDetector) { const f = await window.BarcodeDetector.getSupportedFormats(); if (f.includes('qr_code')) detector = new window.BarcodeDetector({ formats: f }); } } catch { /* нет поддержки */ }
    return detector;
  }
  async function decodeQR(c) {
    const lib = await loadJsQR(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const r = lib(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' });
    return r ? (r.binaryData && r.binaryData.length ? new TextDecoder().decode(new Uint8Array(r.binaryData)) : r.data) : null;
  }
  async function decode(source, w, h) {
    let prev = 0;
    for (const max of [1600, 900, 600, 450]) {
      const k = Math.min(1, max / Math.max(w, h)); if (k === prev) continue; prev = k;
      const c = canvas(w * k, h * k), g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(source, 0, 0, c.width, c.height);
      const n = await native();
      if (n) { try { const found = await n.detect(c); if (found.length) return { text: found[0].rawValue, format: found[0].format }; } catch { /* пробуем jsQR */ } }
      try { const text = await decodeQR(c); if (text != null) return { text, format: 'qr_code' }; } catch (e) { if (!n) throw e; }
    }
    return null;
  }

  /* ───── сохранённые коды ───── */
  const KEEP = 'qr:saved';
  const saved = () => { try { const v = JSON.parse(localStorage.getItem(KEEP)); return Array.isArray(v) ? v : []; } catch { return []; } };
  const keep = list => { try { localStorage.setItem(KEEP, JSON.stringify(list.slice(0, 40))); } catch { K.toast('Память браузера переполнена'); } };

  /* ───── общие куски интерфейса ───── */
  let preset = null;   // {type, values} — что открыть в конструкторе
  const status = () => el('p', 'hint qrstatus');
  const guard = (st, fn) => async () => { try { st.textContent = ''; await fn(); } catch (e) { st.textContent = '⚠ ' + (e.message || e); } };
  function fieldsFor(type, values, onInput) {
    const box = el('div', 'qrfields'), get = {};
    TYPES[type].f.forEach(([id, label, kind, ph]) => {
      let node;
      if (kind === 'check') { node = K.check(label, !!values[id]); get[id] = () => node.box.checked; box.append(node); node.box.onchange = onInput; return; }
      if (Array.isArray(kind)) node = K.select(kind, values[id] || kind[0][0]);
      else if (kind === 'area') { node = K.area(3, ph); node.value = values[id] || ''; }
      else { node = K.input(values[id] || '', ph, 600); if (kind === 'datetime-local') node.type = kind; }
      node.oninput = node.onchange = onInput; get[id] = () => node.value; box.append(K.field(label, node));
    });
    box.values = () => Object.fromEntries(Object.entries(get).map(([k, f]) => [k, f()]));
    return box;
  }
  function pickImage(label, onImage) {
    return K.filePick(label, false, async l => { try { const url = URL.createObjectURL(l[0]); try { await onImage(await loadImage(url)); } finally { URL.revokeObjectURL(url); } } catch (e) { K.toast(e.message); } });
  }

  /* ───── конструктор ───── */
  function creator(box, startType, kinds) {
    const p = preset; preset = null;
    let type = (p && p.type) || startType, values = (p && p.values) || {}, logo = '', current = null, fields;
    const names = Object.entries(TYPES).filter(([id]) => !kinds || kinds.includes(id)).map(([id, t]) => [id, t.icon + ' ' + tr(t.name)]);
    const pick = K.select(names, type), holder = el('div'), view = el('div', 'qrview'), st = status();
    const fg = el('input'), bg = el('input'), fg2 = el('input'); fg.type = bg.type = fg2.type = 'color'; fg.value = '#000000'; bg.value = '#ffffff'; fg2.value = '#4f46e5';
    const grad = K.check('Градиент', false), clear = K.check('Прозрачный фон', false), dot = K.select([['square', 'Квадраты'], ['round', 'Скруглённые'], ['dots', 'Точки']], 'square'), eye = K.select([['square', 'Квадратные'], ['round', 'Скруглённые'], ['circle', 'Круглые']], 'square');
    const ecc = K.select([['M', 'Обычная (15%)'], ['L', 'Низкая (7%): код мельче'], ['Q', 'Высокая (25%)'], ['H', 'Максимальная (30%)']], 'M'), caption = K.input('', 'Например: Сканируйте меня', 60), px = K.select([['600', '600 px'], ['1200', '1200 px'], ['2400', '2400 px (для печати)']], '1200');
    const style = () => ({ fg: fg.value, bg: bg.value, fg2: grad.box.checked ? fg2.value : '', transparent: clear.box.checked, dot: dot.value, eye: eye.value, ecc: ecc.value, caption: caption.value, logo });
    const hint = el('p', 'hint'), out = el('div', 'qrout');
    function update() {
      try {
        const text = payload(type, fields.values()), r = draw(text, style());
        current = text; view.innerHTML = sized(r, 300); st.textContent = ''; out.hidden = false;
        const worst = Math.min(contrast(fg.value, bg.value), grad.box.checked ? contrast(fg2.value, bg.value) : 99);
        hint.textContent = worst < 4 ? '⚠ ' + tr('Мало контраста: код может не читаться. Сделайте цвет темнее или фон светлее') : lum(fg.value) > lum(bg.value) ? '⚠ ' + tr('Светлый код на тёмном фоне читают не все телефоны') : tr('Размер кода') + ': ' + (r.w - 8) + '×' + (r.w - 8);
      } catch (e) { current = null; view.innerHTML = ''; out.hidden = true; st.textContent = e.message; hint.textContent = ''; }
    }
    const show = () => { holder.innerHTML = ''; fields = fieldsFor(type, values, update); holder.append(fields); if (type === 'geo') holder.append(K.row(K.btn('📍 Моё местоположение', () => { if (!navigator.geolocation) return K.toast('Местоположение недоступно'); navigator.geolocation.getCurrentPosition(g => { values = { ...fields.values(), lat: g.coords.latitude.toFixed(6), lng: g.coords.longitude.toFixed(6) }; show(); update(); }, () => K.toast('Местоположение недоступно')); }))); if (type === 'click' || type === 'payme') holder.append(K.note('Идентификаторы берутся в кабинете платёжной системы. Приложение деньги не принимает и не проверяет: перед печатью сделайте пробный платёж на маленькую сумму.')); };
    pick.onchange = () => { type = pick.value; values = {}; show(); update(); };
    [fg, bg, fg2, dot, eye, ecc, caption, grad.box, clear.box].forEach(n => { n.oninput = n.onchange = update; });
    const logoDrop = pickImage('Логотип в центре (необязательно)', img => { const k = Math.min(1, 360 / Math.max(img.naturalWidth, img.naturalHeight)), c = canvas(img.naturalWidth * k, img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); logo = c.toDataURL('image/png'); update(); });
    const name = () => 'qr-' + type;
    const png = () => raster(current, style(), +px.value);
    async function pdf() {
      const W = 1240, H = 1754, c = canvas(W, H), g = c.getContext('2d'), code = await raster(current, { ...style(), transparent: false }, 900);
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(code, (W - code.width) / 2, (H - code.height) / 2);
      K.download(new Blob([window.DocFile.pdfBytes([{ jpeg: await bytesOf(await blobOf(c, 'image/jpeg')), w: W, h: H, links: [] }])], { type: 'application/pdf' }), name() + '.pdf');
    }
    const list = el('div', 'wklist');
    function drawSaved() {
      list.innerHTML = '';
      saved().forEach(s => {
        const row = el('div', 'wkrow'), mini = el('div', 'qrmini'), body = el('div', 'wkbody', `<b>${esc(s.title)}</b><small>${esc(tr((TYPES[s.type] || TYPES.text).name))} · ${new Date(s.t).toLocaleDateString('ru-RU')}</small>`), x = el('button', 'wkdel', '✕');
        try { mini.innerHTML = sized(draw(payload(s.type, s.values), s.style), 48); } catch { mini.textContent = '▦'; }
        x.type = 'button'; x.onclick = () => { keep(saved().filter(y => y.id !== s.id)); drawSaved(); };
        const openIt = K.btn('Открыть', () => { if (!TYPES[s.type] || (kinds && !kinds.includes(s.type))) { preset = { type: s.type, values: s.values }; location.hash = '#/qr-create'; return; } type = s.type; values = s.values; pick.value = type; const t = s.style || {}; fg.value = t.fg || '#000000'; bg.value = t.bg || '#ffffff'; fg2.value = t.fg2 || '#4f46e5'; grad.box.checked = !!t.fg2; clear.box.checked = !!t.transparent; dot.value = t.dot || 'square'; eye.value = t.eye || 'square'; ecc.value = t.ecc || 'M'; caption.value = t.caption || ''; show(); update(); view.scrollIntoView({ block: 'center' }); });
        row.append(mini, body, openIt, x); list.append(row);
      });
      if (!list.children.length) list.append(K.note('Пока ничего не сохранено'));
    }
    out.append(K.grid(K.field('Размер PNG', px)), K.row(
      K.btn('💾 PNG', guard(st, async () => K.download(await blobOf(await png()), name() + '.png')), 'pr'),
      K.btn('💾 SVG', guard(st, async () => K.download(new Blob([sized(draw(current, style()), +px.value)], { type: 'image/svg+xml' }), name() + '.svg'))),
      K.btn('💾 PDF (A4)', guard(st, pdf)),
      K.btn('✈️ Отправить', guard(st, async () => { const f = new File([await blobOf(await png())], name() + '.png', { type: 'image/png' }); if (K.canShareFiles([f])) await navigator.share({ files: [f] }).catch(() => {}); else K.download(f, f.name); })),
      K.btn('📋 Копировать содержимое', () => K.copy(current)),
      K.btn('✅ Проверить, читается ли', guard(st, async () => { st.textContent = tr('Проверяю…'); const c = await raster(current, { ...style(), transparent: false }, 1000), got = (await decode(c, c.width, c.height))?.text; st.textContent = got === current ? '✓ ' + tr('Код читается') : '⚠ ' + tr('Код не прочитался: уменьшите логотип, увеличьте контраст или выберите квадраты'); })),
      K.btn('⭐ Сохранить в список', () => { const v = fields.values(), title = (caption.value || v.name || v.ssid || v.url || v.text || v.user || v.tel || tr(TYPES[type].name)).toString().slice(0, 60), s = style(); delete s.logo; keep([{ id: Date.now().toString(36), t: Date.now(), type, title, values: v, style: s }, ...saved()]); K.toast('Сохранено'); drawSaved(); })));
    box.append(K.field('Что будет в коде', pick), holder, view, hint, st, out,
      el('h3', '', esc(tr('Оформление'))), K.grid(K.field('Цвет кода', fg), K.field('Цвет фона', bg), K.field('Второй цвет градиента', fg2)), K.row(grad, clear), K.grid(K.field('Точки', dot), K.field('Углы', eye), K.field('Защита от повреждений', ecc)), K.field('Подпись под кодом', caption), logoDrop, K.row(K.btn('✕ Убрать логотип', () => { logo = ''; update(); })),
      el('h3', '', esc(tr('Сохранённые коды'))), list, K.note('Коды создаются на устройстве и работают бессрочно. Пароль Wi-Fi и другие данные видит каждый, кто отсканирует код.'));
    show(); update(); drawSaved();
  }

  /* ───── сканер ───── */
  const SCANS = 'qr:scans';
  function scanner(box) {
    const st = status(), video = el('video', 'qrvideo'), result = el('div'), hist = el('div', 'wklist');
    video.playsInline = true; video.muted = true; video.hidden = true;
    let stream = null, loop = 0;
    const history = () => { try { return JSON.parse(localStorage.getItem(SCANS)) || []; } catch { return []; } };
    function stop() { loop++; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.hidden = true; startBtn.hidden = false; stopBtn.hidden = true; torch.hidden = true; }
    function showResult(text, format, remember) {
      const p = parse(text); result.innerHTML = '';
      const card = el('div', 'qrresult');
      card.append(el('b', '', esc(tr(p.title)) + (format && format !== 'qr_code' ? ' · ' + esc(format.replace(/_/g, '-').toUpperCase()) : '')));
      p.rows.forEach(([k, v]) => card.append(el('div', '', `<small>${esc(tr(k))}</small> ${esc(v)}`)));
      const raw = el('pre', 'qrraw'); raw.textContent = text; card.append(raw);
      if (p.warn) card.append(el('div', 'chwarn', '⚠ ' + esc(tr(p.warn))));
      const actions = [];
      if (p.link) { const a = el('a', 'pcbtn pr', esc(tr(p.kind === 'url' ? 'Открыть ссылку' : 'Открыть'))); a.href = p.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; actions.push(a); }
      if (p.secret) actions.push(K.btn('📋 Копировать пароль', () => K.copy(p.secret), 'pr'));
      if (p.file) actions.push(K.btn(p.kind === 'card' ? '👤 Сохранить контакт' : '📅 Добавить в календарь', () => K.download(new Blob([p.file[2]], { type: p.file[1] }), p.file[0]), 'pr'));
      actions.push(K.btn('📋 Копировать всё', () => K.copy(text)), K.btn('▦ Сделать такой же', () => { preset = p.kind === 'url' ? { type: 'url', values: { url: text } } : { type: 'text', values: { text } }; location.hash = '#/qr-create'; }));
      card.append(K.row(...actions)); result.append(card);
      if (remember) { try { localStorage.setItem(SCANS, JSON.stringify([{ t: Date.now(), text, format }, ...history().filter(h => h.text !== text)].slice(0, 30))); } catch { /* переполнено */ } drawHistory(); }
    }
    function drawHistory() {
      hist.innerHTML = '';
      history().forEach(h => { const row = el('div', 'wkrow'); row.append(el('div', 'wkbody', `<b>${esc(h.text.slice(0, 70))}</b><small>${new Date(h.t).toLocaleString('ru-RU')}</small>`), K.btn('Открыть', () => { showResult(h.text, h.format); result.scrollIntoView({ block: 'center' }); })); hist.append(row); });
      if (hist.children.length) hist.append(K.row(K.btn('Очистить историю', () => { try { localStorage.removeItem(SCANS); } catch { /* нельзя */ } drawHistory(); })));
      else hist.append(K.note('Пока ничего не отсканировано'));
    }
    async function start() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw fail('Камера в этом браузере недоступна. Выберите фото кода');
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); }
      catch { throw fail('Нет доступа к камере. Разрешите его в настройках браузера или выберите фото'); }
      if (!video.isConnected) return stop();
      video.srcObject = stream; video.hidden = false; startBtn.hidden = true; stopBtn.hidden = false; await video.play();
      const track = stream.getVideoTracks()[0], caps = track.getCapabilities ? track.getCapabilities() : {}; torch.hidden = !caps.torch;
      let on = false; torch.onclick = () => { on = !on; track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); };
      st.textContent = tr('Наведите камеру на код');
      const my = ++loop;
      const tick = async () => {
        if (my !== loop) return;
        if (!video.isConnected) return stop();
        if (video.videoWidth) {
          let r = null; try { r = await decode(video, video.videoWidth, video.videoHeight); } catch (e) { stop(); st.textContent = '⚠ ' + e.message; return; }
          if (my !== loop) return;
          if (r) { if (navigator.vibrate) try { navigator.vibrate(60); } catch { /* нельзя */ } stop(); st.textContent = ''; showResult(r.text, r.format, true); return; }
        }
        setTimeout(tick, 200);
      };
      tick();
    }
    const startBtn = K.btn('📷 Сканировать камерой', guard(st, start), 'pr big'), stopBtn = K.btn('⏹ Остановить', () => { stop(); st.textContent = ''; }), torch = K.btn('🔦 Подсветка', () => {});
    stopBtn.hidden = torch.hidden = true;
    const file = pickImage('Фото или скриншот с кодом', async img => { stop(); st.textContent = tr('Ищу код…'); result.innerHTML = ''; try { const r = await decode(img, img.naturalWidth, img.naturalHeight); if (!r) throw fail('Код на изображении не найден. Попробуйте снять ближе и ровнее'); st.textContent = ''; showResult(r.text, r.format, true); } catch (e) { st.textContent = '⚠ ' + e.message; } });
    box.append(K.row(startBtn, stopBtn, torch), video, file, st, result, el('h3', '', esc(tr('История'))), hist,
      K.note('Изображение с камеры никуда не передаётся. Штрихкоды товаров читаются, если это умеет ваш браузер. Не открывайте ссылки из незнакомых кодов, если адрес вызывает сомнения.'));
    if (window.addEventListener) window.addEventListener('hashchange', stop, { once: true });
    drawHistory();
  }

  /* ───── пачкой ───── */
  /* строка: «подпись<TAB>содержимое», «подпись | содержимое» или только содержимое */
  const rows = text => String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const i = l.indexOf('\t'), j = l.indexOf(' | ');
    return i > 0 ? { label: l.slice(0, i).trim(), text: l.slice(i + 1).trim() } : j > 0 ? { label: l.slice(0, j).trim(), text: l.slice(j + 3).trim() } : { label: '', text: l };
  }).filter(r => r.text);
  const fileSafe = (s, i) => String(i + 1).padStart(3, '0') + '-' + (String(s || 'qr').replace(/[^\wа-яё.-]+/gi, '-').slice(0, 30) || 'qr');
  async function sheet(list, cols, onProgress) {
    const W = 1240, H = 1754, M = 60, cw = (W - 2 * M) / cols, lh = Math.max(22, Math.round(cw * 0.09)), ch = cw + lh * 1.6, perPage = cols * Math.max(1, Math.floor((H - 2 * M) / ch)), pages = [];
    for (let p = 0; p * perPage < list.length; p++) {
      const c = canvas(W, H), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < perPage && p * perPage + i < list.length; i++) {
        const r = list[p * perPage + i], x = M + (i % cols) * cw, y = M + Math.floor(i / cols) * ch;
        if (onProgress) onProgress(p * perPage + i + 1, list.length);
        g.strokeStyle = '#d1d5db'; g.setLineDash([6, 6]); g.strokeRect(x, y, cw, ch); g.setLineDash([]);
        const code = await raster(r.text, { margin: 2 }, Math.round(cw * 0.92)); g.drawImage(code, x + cw * 0.04, y + cw * 0.03);
        g.fillStyle = '#000'; g.textAlign = 'center'; g.font = `bold ${lh}px Arial`; g.fillText(r.label || r.text, x + cw / 2, y + cw + lh * 0.7, cw - 16);
      }
      pages.push({ jpeg: await bytesOf(await blobOf(c, 'image/jpeg')), w: W, h: H, links: [] });
    }
    return window.DocFile.pdfBytes(pages);
  }
  function batch(box) {
    const area = K.area(9, 'Труба 40×40 | https://toppro.uz'), cols = K.select([['2', '2 в ряд (крупные)'], ['3', '3 в ряд'], ['4', '4 в ряд'], ['5', '5 в ряд (мелкие)']], '3'), st = status(), count = el('p', 'hint');
    const list = () => { const l = rows(area.value); if (!l.length) throw fail('Добавьте хотя бы одну строку'); if (l.length > 500) throw fail('Не больше 500 кодов за раз'); l.forEach((r, i) => { try { window.QR.matrix(r.text); } catch { throw new Error(tr('Слишком длинная строка') + ': ' + (i + 1)); } }); return l; };
    area.oninput = () => { const n = rows(area.value).length; count.textContent = n ? tr('Кодов') + ': ' + n : ''; };
    const file = el('input'); file.type = 'file'; file.accept = '.csv,.txt,.tsv,text/plain,text/csv'; file.hidden = true;
    file.onchange = async () => { const f = file.files[0]; file.value = ''; if (!f) return; if (f.size > 500000) return K.toast('Файл слишком большой'); const t = await f.text(); area.value = /\.csv$/i.test(f.name) ? t.split(/\r?\n/).map(l => l.replace(/^"?([^";,]*)"?[;,]"?(.*?)"?$/, '$1\t$2')).join('\n') : t; area.oninput(); };
    box.append(K.note('Каждая строка — один код. Подпись отделяется знаком «|» или табуляцией: можно вставить два столбца прямо из Excel.'), K.field('Список', area), K.row(K.btn('📎 Файл CSV или TXT', () => file.click())), file, count, K.grid(K.field('Наклеек на листе A4', cols)),
      K.row(K.btn('🖨 Лист наклеек (PDF)', guard(st, async () => { const l = list(); const bytes = await sheet(l, +cols.value, (i, n) => { st.textContent = tr('Готовлю…') + ' ' + i + '/' + n; }); K.download(new Blob([bytes], { type: 'application/pdf' }), 'qr-labels.pdf'); st.textContent = '✓ ' + tr('Готово'); }), 'pr'),
        K.btn('🗂 Картинки в ZIP', guard(st, async () => { const l = list(), files = []; for (let i = 0; i < l.length; i++) { st.textContent = tr('Готовлю…') + ' ' + (i + 1) + '/' + l.length; files.push({ name: fileSafe(l[i].label, i) + '.png', data: await bytesOf(await blobOf(await raster(l[i].text, { caption: l[i].label }, 600))) }); } K.download(new Blob([await window.PDF.zip(files)], { type: 'application/zip' }), 'qr-codes.zip'); st.textContent = '✓ ' + tr('Готово'); }))), st);
  }

  /* ───── динамические ссылки ───── */
  const ERRORS = { auth: 'Войдите через Telegram, чтобы создавать динамические QR', bad_url: 'Нужна ссылка вида https://…', limit: 'Достигнут предел: 200 ссылок', rate: 'Слишком часто. Попробуйте через час', no_table: 'Сервер ещё не обновлён: нет таблицы в базе', not_found: 'Ссылка не найдена', not_configured: 'Сервер не настроен' };
  async function api(body, all) {
    let r; try { r = await fetch('/api/qr' + (all ? '?all=1' : ''), body ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-requested-with': 'app' }, body: JSON.stringify(body) } : { credentials: 'same-origin', cache: 'no-store' }); } catch { throw fail('Нет связи с сервером'); }
    let j = null; try { j = await r.json(); } catch { throw fail('Динамические QR работают только на сайте с сервером'); }
    if (!r.ok) { const e = fail(ERRORS[j.error] || 'Не удалось сохранить'); e.code = j.error; throw e; }
    return j;
  }
  function dynamic(box) {
    const title = K.input('', 'Например: меню кафе', 80), url = K.input('', 'https://…', 2000), st = status(), list = el('div', 'wklist'), login = el('div'), form = el('div'), allBox = K.check('Показать ссылки всех участников', false);
    allBox.hidden = true;
    const short = id => location.origin + '/q/' + id;
    const refresh = guard(st, async () => {
      try {
        const j = await api(null, allBox.box.checked);
        login.innerHTML = ''; form.hidden = false; allBox.hidden = !j.admin; list.innerHTML = '';
        j.links.forEach(l => {
          const card = el('div', 'qrlink' + (l.off ? ' off' : '')), mini = el('div', 'qrmini'), max = Math.max(1, ...l.days);
          mini.innerHTML = sized(draw(short(l.id), {}), 72);
          const body = el('div', 'wkbody', `<b>${esc(l.title || l.url)}</b><small>${esc(short(l.id))}</small><small>→ ${esc(l.url)}</small><small>${esc(tr('Сканирований'))}: ${l.n}${l.last ? ' · ' + esc(tr('последнее')) + ' ' + new Date(l.last).toLocaleString('ru-RU') : ''}${l.owner ? ' · ' + esc(l.owner) : ''}${l.off ? ' · ' + esc(tr('выключена')) : ''}</small><div class="qrbars" title="${esc(tr('За 14 дней'))}">${l.days.map(n => `<i style="height:${Math.round(n / max * 100)}%"></i>`).join('')}</div>`);
          const head = el('div', 'qrhead'); head.append(mini, body);
          const act = body2 => guard(st, async () => { await api(body2); await refresh(); });
          card.append(head, K.row(
            K.btn('💾 PNG', guard(st, async () => K.download(await blobOf(await raster(short(l.id), {}, 1200)), 'qr-' + l.id + '.png'))),
            K.btn('🎨 Оформить', () => { preset = { type: 'url', values: { url: short(l.id) } }; location.hash = '#/qr-create'; }),
            K.btn('📋 Ссылка', () => K.copy(short(l.id))),
            K.btn('✏️ Изменить адрес', () => { const v = window.prompt(tr('Новый адрес'), l.url); if (v && v.trim() !== l.url) act({ a: 'update', id: l.id, url: v.trim() })(); }),
            K.btn(l.off ? '⏵ Включить' : '⏸ Выключить', act({ a: 'update', id: l.id, off: !l.off })),
            K.btn('🗑 Удалить', () => { if (window.confirm(tr('Удалить ссылку? Напечатанный код перестанет работать.'))) act({ a: 'delete', id: l.id })(); })));
          list.append(card);
        });
        if (!j.links.length) list.append(K.note('Динамических ссылок пока нет'));
      } catch (e) {
        if (e.code === 'auth') { form.hidden = true; list.innerHTML = ''; login.innerHTML = ''; const a = el('a', 'pcbtn pr', esc(tr('Войти через Telegram'))); a.href = '#/account'; login.append(K.note(ERRORS.auth), K.row(a)); return; }
        throw e;
      }
    });
    allBox.box.onchange = refresh; form.hidden = true;
    form.append(K.field('Название', title), K.field('Куда ведёт код', url), K.row(K.btn('＋ Создать динамический QR', guard(st, async () => { await api({ a: 'create', title: title.value, url: url.value.trim() }); title.value = url.value = ''; await refresh(); }), 'pr')));
    box.append(K.note('Динамический QR ведёт на короткую ссылку нашего сайта. Напечатали один раз — адрес можно менять когда угодно и видно, сколько раз код сканировали. Нужен интернет и вход через Telegram.'), login, form, st, allBox, list,
      K.note('Считается только число переходов по дням. Данные о людях, которые сканируют, не сохраняются.'));
    refresh();
  }

  const reg = (id, title, desc, keys, render) => K.register(id, title, desc, keys, render, 'qr');
  reg('qr-create', 'Создать QR-код', 'Ссылка, текст, Telegram, WhatsApp, событие, место и другое с оформлением и логотипом', 'qr код создать генератор логотип kod yaratish', box => creator(box, 'url'));
  reg('qr-scan', 'Сканер QR', 'Прочитать код камерой или с фото: ссылки, Wi-Fi, визитки', 'qr сканер считать прочитать камера штрихкод skaner o‘qish', scanner);
  reg('qr-wifi', 'QR для Wi-Fi', 'Гости подключаются к сети, просто отсканировав код', 'qr wifi вайфай пароль сеть parol tarmoq', box => creator(box, 'wifi', ['wifi']));
  reg('qr-card', 'QR-визитка', 'Контакт сохраняется в телефон одним сканированием', 'qr визитка vcard контакт vizitka', box => creator(box, 'card', ['card']));
  reg('qr-pay', 'QR для оплаты', 'Ссылки оплаты Click и Payme с суммой', 'qr оплата click payme клик пейми to‘lov', box => creator(box, 'click', ['click', 'payme']));
  reg('qr-batch', 'QR пачкой и наклейки', 'Сотни кодов из списка или Excel: лист наклеек A4 или ZIP', 'qr наклейки ценники список пачкой excel yorliq', batch);
  reg('qr-dynamic', 'Динамический QR', 'Менять адрес после печати и считать сканирования', 'qr динамический короткая ссылка статистика dinamik havola', dynamic);

  window.QRT = { TYPES, payload, parse, draw, contrast, rows, raster, decode, decodeQR };

  K.words({
    'QR-коды': 'QR-kodlar', 'Создать, отсканировать, напечатать, считать переходы': 'Yaratish, skanerlash, chop etish, o‘tishlarni sanash',
    'Создать QR-код': 'QR-kod yaratish', 'Ссылка, текст, Telegram, WhatsApp, событие, место и другое с оформлением и логотипом': 'Havola, matn, Telegram, WhatsApp, tadbir, joy va boshqalar, bezak va logotip bilan',
    'Сканер QR': 'QR skaner', 'Прочитать код камерой или с фото: ссылки, Wi-Fi, визитки': 'Kodni kamerada yoki fotodan o‘qish: havola, Wi-Fi, vizitka',
    'QR для Wi-Fi': 'Wi-Fi uchun QR', 'Гости подключаются к сети, просто отсканировав код': 'Mehmonlar kodni skanerlab tarmoqqa ulanadi',
    'QR-визитка': 'QR-vizitka', 'Контакт сохраняется в телефон одним сканированием': 'Kontakt bir skanerlashda telefonga saqlanadi',
    'QR для оплаты': 'To‘lov uchun QR', 'Ссылки оплаты Click и Payme с суммой': 'Summali Click va Payme to‘lov havolalari',
    'QR пачкой и наклейки': 'QR to‘plami va yorliqlar', 'Сотни кодов из списка или Excel: лист наклеек A4 или ZIP': 'Ro‘yxat yoki Excel dan yuzlab kod: A4 yorliq varag‘i yoki ZIP',
    'Динамический QR': 'Dinamik QR', 'Менять адрес после печати и считать сканирования': 'Chop etgandan keyin manzilni o‘zgartirish va skanerlashlarni sanash',
    'Ссылка': 'Havola', 'Текст': 'Matn', 'Визитка': 'Vizitka', 'Позвонить': 'Qo‘ng‘iroq', 'Письмо': 'Xat', 'Место на карте': 'Xaritadagi joy', 'Событие': 'Tadbir', 'Оплата Click': 'Click to‘lovi', 'Оплата Payme': 'Payme to‘lovi',
    'Адрес сайта': 'Sayt manzili', 'Название сети': 'Tarmoq nomi', 'Пароль': 'Parol', 'Защита': 'Himoya', 'Без пароля': 'Parolsiz', 'Скрытая сеть': 'Yashirin tarmoq', 'Имя и фамилия': 'Ism va familiya', 'Компания': 'Kompaniya', 'Должность': 'Lavozim', 'Телефон': 'Telefon', 'Второй телефон': 'Ikkinchi telefon', 'Сайт': 'Sayt', 'Адрес': 'Manzil', 'Заметка': 'Izoh', 'Сообщение': 'Xabar', 'Телефон с кодом страны': 'Davlat kodi bilan telefon', 'Готовое сообщение': 'Tayyor xabar', 'Имя пользователя или канала': 'Foydalanuvchi yoki kanal nomi', 'Имя пользователя': 'Foydalanuvchi nomi', 'Тема': 'Mavzu', 'Широта': 'Kenglik', 'Долгота': 'Uzunlik', 'Открывать в': 'Qayerda ochish', 'Google Картах': 'Google Xaritalar', 'Яндекс Картах': 'Yandex Xaritalar', 'любом приложении карт': 'istalgan xarita ilovasi', 'Название': 'Nomi', 'Начало': 'Boshlanishi', 'Окончание': 'Tugashi', 'Место': 'Joy', 'Описание': 'Tavsif', 'Сумма, сум': 'Summa, so‘m', 'Номер заказа или счёта': 'Buyurtma yoki hisob raqami', 'ID кассы (merchant)': 'Kassa ID (merchant)', 'Название реквизита': 'Rekvizit nomi', 'Значение реквизита': 'Rekvizit qiymati',
    'Введите номер телефона': 'Telefon raqamini kiriting', 'Введите ссылку': 'Havolani kiriting', 'Это не похоже на ссылку': 'Bu havolaga o‘xshamaydi', 'Неверная сумма': 'Summa noto‘g‘ri', 'Введите текст': 'Matn kiriting', 'Введите пароль сети': 'Tarmoq parolini kiriting', 'Введите название сети': 'Tarmoq nomini kiriting', 'Введите имя': 'Ism kiriting', 'Введите имя пользователя': 'Foydalanuvchi nomini kiriting', 'Неверное имя пользователя': 'Foydalanuvchi nomi noto‘g‘ri', 'Введите e-mail': 'E-mail kiriting', 'Неверный e-mail': 'E-mail noto‘g‘ri', 'Неверные координаты': 'Koordinatalar noto‘g‘ri', 'Укажите начало': 'Boshlanish vaqtini kiriting', 'Введите название': 'Nomini kiriting', 'Укажите service_id и merchant_id из кабинета Click': 'Click kabinetidagi service_id va merchant_id ni kiriting', 'Укажите ID кассы из кабинета Payme': 'Payme kabinetidagi kassa ID sini kiriting', 'Неверный ID кассы': 'Kassa ID noto‘g‘ri',
    'Что будет в коде': 'Kodda nima bo‘ladi', 'Оформление': 'Bezak', 'Цвет кода': 'Kod rangi', 'Цвет фона': 'Fon rangi', 'Второй цвет градиента': 'Gradientning ikkinchi rangi', 'Градиент': 'Gradient', 'Прозрачный фон': 'Shaffof fon', 'Точки': 'Nuqtalar', 'Углы': 'Burchaklar', 'Квадраты': 'Kvadrat', 'Скруглённые': 'Yumaloqlangan', 'Квадратные': 'Kvadrat', 'Круглые': 'Dumaloq', 'Защита от повреждений': 'Shikastlanishdan himoya', 'Обычная (15%)': 'Oddiy (15%)', 'Низкая (7%): код мельче': 'Past (7%): kod maydaroq', 'Высокая (25%)': 'Yuqori (25%)', 'Максимальная (30%)': 'Eng yuqori (30%)', 'Подпись под кодом': 'Kod ostidagi yozuv', 'Например: Сканируйте меня': 'Masalan: Meni skanerlang', 'Логотип в центре (необязательно)': 'Markazdagi logotip (ixtiyoriy)', '✕ Убрать логотип': '✕ Logotipni olib tashlash', 'Размер PNG': 'PNG o‘lchami', '2400 px (для печати)': '2400 px (chop etish uchun)', 'Размер кода': 'Kod o‘lchami',
    'Мало контраста: код может не читаться. Сделайте цвет темнее или фон светлее': 'Kontrast kam: kod o‘qilmasligi mumkin. Rangni to‘qroq yoki fonni ochroq qiling', 'Светлый код на тёмном фоне читают не все телефоны': 'Qora fondagi och kodni hamma telefon ham o‘qimaydi',
    '📋 Копировать содержимое': '📋 Mazmunni nusxalash', '✅ Проверить, читается ли': '✅ O‘qilishini tekshirish', 'Проверяю…': 'Tekshirilmoqda…', 'Код читается': 'Kod o‘qiladi', 'Код не прочитался: уменьшите логотип, увеличьте контраст или выберите квадраты': 'Kod o‘qilmadi: logotipni kichraytiring, kontrastni oshiring yoki kvadratni tanlang', '⭐ Сохранить в список': '⭐ Ro‘yxatga saqlash', 'Сохранённые коды': 'Saqlangan kodlar', 'Пока ничего не сохранено': 'Hozircha hech narsa saqlanmagan', 'Память браузера переполнена': 'Brauzer xotirasi to‘lgan',
    '📍 Моё местоположение': '📍 Mening joylashuvim', 'Местоположение недоступно': 'Joylashuv mavjud emas', 'Идентификаторы берутся в кабинете платёжной системы. Приложение деньги не принимает и не проверяет: перед печатью сделайте пробный платёж на маленькую сумму.': 'Identifikatorlar to‘lov tizimi kabinetidan olinadi. Ilova pul qabul qilmaydi va tekshirmaydi: chop etishdan oldin kichik summaga sinov to‘lovi qiling.',
    'Коды создаются на устройстве и работают бессрочно. Пароль Wi-Fi и другие данные видит каждый, кто отсканирует код.': 'Kodlar qurilmada yaratiladi va muddatsiz ishlaydi. Wi-Fi paroli va boshqa ma’lumotlarni kodni skanerlagan har kim ko‘radi.',
    '📷 Сканировать камерой': '📷 Kamerada skanerlash', '🔦 Подсветка': '🔦 Chiroq', 'Наведите камеру на код': 'Kamerani kodga qarating', 'Камера в этом браузере недоступна. Выберите фото кода': 'Bu brauzerda kamera mavjud emas. Kod fotosini tanlang', 'Нет доступа к камере. Разрешите его в настройках браузера или выберите фото': 'Kameraga ruxsat yo‘q. Brauzer sozlamalarida ruxsat bering yoki foto tanlang', 'Фото или скриншот с кодом': 'Kodli foto yoki skrinshot', 'Ищу код…': 'Kod qidirilmoqda…', 'Код на изображении не найден. Попробуйте снять ближе и ровнее': 'Rasmda kod topilmadi. Yaqinroq va tekisroq suratga oling', 'Открыть ссылку': 'Havolani ochish', '📋 Копировать пароль': '📋 Parolni nusxalash', '👤 Сохранить контакт': '👤 Kontaktni saqlash', '📅 Добавить в календарь': '📅 Taqvimga qo‘shish', '📋 Копировать всё': '📋 Hammasini nusxalash', '▦ Сделать такой же': '▦ Shunday kod yaratish', 'Пока ничего не отсканировано': 'Hozircha hech narsa skanerlanmagan', 'Соединение не защищено (http)': 'Ulanish himoyalanmagan (http)', 'Адрес выглядит подозрительно: проверьте его перед открытием': 'Manzil shubhali: ochishdan oldin tekshiring',
    'Изображение с камеры никуда не передаётся. Штрихкоды товаров читаются, если это умеет ваш браузер. Не открывайте ссылки из незнакомых кодов, если адрес вызывает сомнения.': 'Kamera tasviri hech qayerga uzatilmaydi. Tovar shtrix-kodlari brauzeringiz qo‘llasa o‘qiladi. Manzil shubhali bo‘lsa, notanish koddagi havolani ochmang.',
    'Каждая строка — один код. Подпись отделяется знаком «|» или табуляцией: можно вставить два столбца прямо из Excel.': 'Har bir qator — bitta kod. Yozuv «|» belgisi yoki tabulyatsiya bilan ajratiladi: Excel dan ikki ustunni to‘g‘ridan-to‘g‘ri qo‘yish mumkin.', 'Список': 'Ro‘yxat', 'Труба 40×40 | https://toppro.uz': 'Quvur 40×40 | https://toppro.uz', '📎 Файл CSV или TXT': '📎 CSV yoki TXT fayl', 'Файл слишком большой': 'Fayl juda katta', 'Кодов': 'Kodlar', 'Наклеек на листе A4': 'A4 varaqdagi yorliqlar', '2 в ряд (крупные)': 'qatorda 2 ta (yirik)', '3 в ряд': 'qatorda 3 ta', '4 в ряд': 'qatorda 4 ta', '5 в ряд (мелкие)': 'qatorda 5 ta (mayda)', '🖨 Лист наклеек (PDF)': '🖨 Yorliq varag‘i (PDF)', '🗂 Картинки в ZIP': '🗂 Rasmlar ZIP da', 'Готовлю…': 'Tayyorlanmoqda…', 'Добавьте хотя бы одну строку': 'Kamida bitta qator qo‘shing', 'Не больше 500 кодов за раз': 'Bir martada 500 tagacha kod', 'Слишком длинная строка': 'Qator juda uzun',
    'Войдите через Telegram, чтобы создавать динамические QR': 'Dinamik QR yaratish uchun Telegram orqali kiring', 'Нужна ссылка вида https://…': 'https://… ko‘rinishidagi havola kerak', 'Достигнут предел: 200 ссылок': 'Chegara: 200 ta havola', 'Слишком часто. Попробуйте через час': 'Juda tez-tez. Bir soatdan keyin urinib ko‘ring', 'Сервер ещё не обновлён: нет таблицы в базе': 'Server hali yangilanmagan: bazada jadval yo‘q', 'Ссылка не найдена': 'Havola topilmadi', 'Сервер не настроен': 'Server sozlanmagan', 'Нет связи с сервером': 'Server bilan aloqa yo‘q', 'Динамические QR работают только на сайте с сервером': 'Dinamik QR faqat serverli saytda ishlaydi',
    'Например: меню кафе': 'Masalan: kafe menyusi', 'Куда ведёт код': 'Kod qayerga olib boradi', '＋ Создать динамический QR': '＋ Dinamik QR yaratish', 'Показать ссылки всех участников': 'Hamma ishtirokchilar havolalarini ko‘rsatish', 'Сканирований': 'Skanerlashlar', 'последнее': 'oxirgisi', 'выключена': 'o‘chirilgan', 'За 14 дней': '14 kun ichida', '🎨 Оформить': '🎨 Bezash', '📋 Ссылка': '📋 Havola', '✏️ Изменить адрес': '✏️ Manzilni o‘zgartirish', 'Новый адрес': 'Yangi manzil', '⏸ Выключить': '⏸ O‘chirib qo‘yish', '⏵ Включить': '⏵ Yoqish', 'Удалить ссылку? Напечатанный код перестанет работать.': 'Havola o‘chirilsinmi? Chop etilgan kod ishlamay qoladi.', 'Динамических ссылок пока нет': 'Hozircha dinamik havola yo‘q',
    'Динамический QR ведёт на короткую ссылку нашего сайта. Напечатали один раз — адрес можно менять когда угодно и видно, сколько раз код сканировали. Нужен интернет и вход через Telegram.': 'Dinamik QR saytimizning qisqa havolasiga olib boradi. Bir marta chop eting — manzilni istalgan vaqtda o‘zgartirish va necha marta skanerlanganini ko‘rish mumkin. Internet va Telegram orqali kirish kerak.',
    'Считается только число переходов по дням. Данные о людях, которые сканируют, не сохраняются.': 'Faqat kunlik o‘tishlar soni hisoblanadi. Skanerlovchilar haqida ma’lumot saqlanmaydi.',
  });
})();
