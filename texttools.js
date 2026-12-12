/* Раздел «Текст и фото»: общие элементы и инструменты для текста. Всё обрабатывается на устройстве;
   только распознавание текста с фото при первом запуске скачивает библиотеку и словари из интернета. */
(function () {
  const tr = s => (window.AppAPI ? window.AppAPI.tr(s) : s);
  const lang = () => (window.AppAPI ? window.AppAPI.lang() : 'ru');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  /* добавляем переводы, не переписывая уже существующие */
  const words = dict => { const u = window.UZ || (window.UZ = {}); Object.keys(dict).forEach(k => { if (!(k in u)) u[k] = dict[k]; }); };

  /* ───── общие элементы ───── */
  const btn = (label, fn, cls) => { const b = el('button', 'pcbtn' + (cls ? ' ' + cls : ''), esc(tr(label))); b.type = 'button'; b.onclick = () => fn(b); return b; };
  const row = (...x) => { const r = el('div', 'dtrow'); r.append(...x.filter(Boolean)); return r; };
  const note = s => el('p', 'hint', esc(tr(s)));
  const field = (label, node) => { const l = el('label', 'field'); l.append(el('span', '', esc(tr(label))), node); return l; };
  const input = (value, ph, max) => { const i = el('input'); i.type = 'text'; i.value = value || ''; if (ph) i.placeholder = tr(ph); i.maxLength = max || 200; i.autocomplete = 'off'; return i; };
  const area = (rows, ph) => { const a = el('textarea', 'tlarea'); a.rows = rows || 8; if (ph) a.placeholder = tr(ph); a.spellcheck = false; return a; };
  const select = (options, value) => { const s = el('select'); options.forEach(([v, l]) => { const o = el('option', '', esc(tr(l))); o.value = v; s.append(o); }); if (value != null) s.value = value; return s; };
  const check = (label, on) => { const l = el('label', 'bgchk'); const c = el('input'); c.type = 'checkbox'; c.checked = !!on; l.append(c, el('span', '', esc(tr(label)))); l.box = c; return l; };
  const grid = (...x) => { const g = el('div', 'pfgrid'); g.append(...x); return g; };
  function toast(t) { const d = el('div', 'toast', esc(tr(t))); document.body.append(d); setTimeout(() => d.classList.add('show'), 10); setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 300); }, 1800); }
  function copy(text) {
    if (!text) return;
    const old = () => { const a = el('textarea'); a.value = text; document.body.append(a); a.select(); try { document.execCommand('copy'); toast('Скопировано'); } catch { /* нельзя */ } a.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => toast('Скопировано')).catch(old); else old();
  }
  function download(blob, name) { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  const canShareFiles = files => { try { return !!(navigator.canShare && navigator.canShare({ files })); } catch { return false; } };
  /* кнопка выбора файлов (и перетаскивание на неё) */
  function filePick(label, multiple, onFiles) {
    const l = el('label', 'tldrop'), i = el('input'); i.type = 'file'; i.accept = 'image/*,.heic,.heif'; i.multiple = !!multiple; i.hidden = true;
    l.append(el('b', '', '🖼️ ' + esc(tr(label))), el('small', '', esc(tr('Нажмите или перетащите сюда'))), i);
    const take = list => { const f = [...list].filter(x => /^image\//.test(x.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(x.name)); if (f.length) onFiles(multiple ? f : [f[0]]); };
    i.onchange = () => { take(i.files); i.value = ''; };
    l.ondragover = e => { e.preventDefault(); l.classList.add('over'); };
    l.ondragleave = () => l.classList.remove('over');
    l.ondrop = e => { e.preventDefault(); l.classList.remove('over'); take(e.dataTransfer.files); };
    return l;
  }

  /* ───── список инструментов ───── */
  const PAGES = {};
  function register(id, title, desc, keys, render, cat) { PAGES[id] = render; window.CALCS.push({ id, cat: cat || 'media', title, desc, custom: 'tool', keys }); }
  function open(id, box) { box.innerHTML = ''; box.classList.add('dtbox'); if (box.parentElement) box.parentElement.classList.add('dtwrap'); PAGES[id](box); }
  /* текст, который один инструмент передаёт другому (живёт только в памяти) */
  let buffer = '';
  const pass = (text, id) => { buffer = text; location.hash = '#/' + id; };
  const take = () => { const t = buffer; buffer = ''; return t; };

  /* ───────────── узбекский: латиница ↔ кириллица ───────────── */
  const APO = "'`’‘ʻʼ′";
  const isApo = c => !!c && APO.includes(c);
  const CV = 'аеёиоуўэюяы';
  const C2L = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ч: 'ç', ш: 'ş', щ: 'şç', ы: 'i', э: 'e', ю: 'yu', я: 'ya', ё: 'yo', ў: 'õ', қ: 'q', ғ: 'ğ', ҳ: 'h' };
  const isLetter = c => !!c && /\p{L}/u.test(c);
  const isUpper = c => !!c && c !== c.toLowerCase();
  /* регистр: «Ш» → «Sh», а внутри слова из заглавных → «SH» */
  const cased = (out, s, i, len) => {
    if (!isUpper(s[i])) return out;
    const next = s[i + len], prev = s[i - 1];
    const shout = len > 1 ? isUpper(s[i + 1]) : (isLetter(next) ? isUpper(next) : isLetter(prev) && isUpper(prev));
    return shout ? out.toUpperCase() : out.charAt(0).toUpperCase() + out.slice(1);
  };
  function toLatin(src) {
    const s = String(src); let out = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i].toLowerCase(), prev = (s[i - 1] || '').toLowerCase(), next = (s[i + 1] || '').toLowerCase();
      let r = null;
      if (c === 'е') r = !isLetter(prev) || CV.includes(prev) || prev === 'ъ' || prev === 'ь' ? 'ye' : 'e';
      else if (c === 'ц') r = isLetter(prev) && CV.includes(prev) ? 'ts' : 's';
      else if (c === 'ъ') r = 'еёюя'.includes(next) && next ? '' : '’';
      else if (c === 'ь') r = next === 'о' ? 'y' : '';
      else if (c in C2L) r = C2L[c];
      out += r === null ? s[i] : cased(r, s, i, 1);
    }
    return out;
  }
  const L2C = { a: 'а', b: 'б', d: 'д', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з', c: 'с', w: 'в', õ: 'ў', ğ: 'ғ', ş: 'ш', ç: 'ч' };
  function toCyrillic(src) {
    const s = String(src), low = s.toLowerCase(); let out = '';
    for (let i = 0; i < s.length; i++) {
      const c = low[i], n = low[i + 1] || '', prev = low[i - 1] || '';
      let r = null, len = 1;
      if ((c === 'o' || c === 'g') && isApo(n)) { r = c === 'o' ? 'ў' : 'ғ'; len = 2; }
      else if (c === 's' && n === 'h') { r = 'ш'; len = 2; }
      else if (c === 'c' && n === 'h') { r = 'ч'; len = 2; }
      else if (c === 's' && isApo(n) && low[i + 2] === 'h') { r = 'с'; len = 2; }
      else if (c === 'y' && n === 'o' && !isApo(low[i + 2])) { r = 'ё'; len = 2; }
      else if (c === 'y' && (n === 'u' || n === 'a' || n === 'e')) { r = { u: 'ю', a: 'я', e: 'е' }[n]; len = 2; }
      else if (c === 't' && n === 's' && /^ts(iya|ey)/.test(low.slice(i, i + 5))) { r = 'ц'; len = 2; }
      else if (c === 'e') r = !isLetter(prev) && !isApo(prev) || 'aeiouõ'.includes(prev) && prev ? 'э' : 'е';
      else if (isApo(c)) r = isLetter(prev) && isLetter(n) ? 'ъ' : null;
      else if (c in L2C) r = L2C[c];
      if (r === null) { out += s[i]; continue; }
      out += cased(r, s, i, len); i += len - 1;
    }
    return out;
  }
  const count = (s, re) => (String(s).match(re) || []).length;
  const mostlyCyrillic = s => count(s, /[а-яёўқғҳ]/gi) > count(s, /[a-zõğşç]/gi);

  /* ───────────── неправильная раскладка клавиатуры ───────────── */
  const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,./`QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>?~@#$^&";
  const RU = 'йцукенгшщзхъфывапролджэячсмитьбю.ёЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮ,Ё"№;:?';
  const swap = (s, a, b) => [...String(s)].map(c => { const i = a.indexOf(c); return i < 0 ? c : b[i]; }).join('');
  const fixLayout = (s, dir) => ((dir || (mostlyCyrillic(s) ? 'ru2en' : 'en2ru')) === 'en2ru' ? swap(s, EN, RU) : swap(s, RU, EN));

  /* ───────────── очистка и регистр ───────────── */
  function clean(src, o) {
    let s = String(src).replace(/\r\n?/g, '\n');
    if (o.join) s = s.replace(/([^\n.!?:;])-\n(\p{Ll})/gu, '$1$2').replace(/([^\n.!?:;])\n(?=\p{Ll})/gu, '$1 ');
    if (o.spaces) s = s.replace(/[\t   ]+/g, ' ').replace(/ *\n */g, '\n').replace(/ +([,.!?;:])/g, '$1').trim();
    let lines = s.split('\n');
    if (o.empty) lines = lines.filter(l => l.trim());
    if (o.dup) { const seen = new Set(); lines = lines.filter(l => { const k = l.trim().toLowerCase(); if (!k) return true; if (seen.has(k)) return false; seen.add(k); return true; }); }
    if (o.sort) lines = lines.slice().sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
    return lines.join('\n');
  }
  const CASES = {
    upper: s => s.toUpperCase(),
    lower: s => s.toLowerCase(),
    sentence: s => s.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
    title: s => s.toLowerCase().replace(/(^|[\s\-("«])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
  };

  /* ───────────── счётчик и SMS ───────────── */
  const GSM = '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
  const GSM2 = '^{}\\[~]|€';
  function stats(src) {
    const s = String(src), chars = [...s];
    const gsm = chars.every(c => GSM.includes(c) || GSM2.includes(c));
    const units = gsm ? chars.reduce((a, c) => a + (GSM2.includes(c) ? 2 : 1), 0) : s.length;
    const one = gsm ? 160 : 70, many = gsm ? 153 : 67;
    return {
      chars: chars.length, noSpaces: chars.filter(c => !/\s/.test(c)).length, words: count(s, /[\p{L}\p{N}]+(?:[-'’‘ʻ][\p{L}\p{N}]+)*/gu),
      lines: s ? s.split('\n').length : 0, sentences: s.trim() ? s.trim().split(/[.!?…]+(?:\s|$)/).filter(x => x.trim()).length : 0,
      gsm, sms: !units ? 0 : units <= one ? 1 : Math.ceil(units / many),
    };
  }

  /* ───────────── шаблоны сообщений ───────────── */
  const MKEY = 'msg:v1';
  const TEMPLATES = [
    ['pay', 'Напомнить об оплате', 'Здравствуйте, {имя}! Напоминаем об оплате {сумма} сум до {дата}. Спасибо!', 'Assalomu alaykum, {имя}! {дата} gaça {сумма} sõm tõlov qilişni eslatib õtamiz. Rahmat!'],
    ['ready', 'Заказ готов', 'Здравствуйте, {имя}! Ваш заказ «{товар}» готов. К оплате {сумма} сум. Можно забирать.', 'Assalomu alaykum, {имя}! «{товар}» buyurtmangiz tayyor. Tõlov: {сумма} sõm. Olib ketişingiz mumkin.'],
    ['offer', 'Предложить цену', 'Здравствуйте, {имя}! {товар} — {сумма} сум. Цена действует до {дата}. Оформить заказ?', 'Assalomu alaykum, {имя}! {товар} — {сумма} sõm. Narx {дата} gaça amal qiladi. Buyurtma beramizmi?'],
    ['delivery', 'Доставка', 'Здравствуйте, {имя}! {дата} привезём «{товар}». Адрес и время подтвердите, пожалуйста.', 'Assalomu alaykum, {имя}! {дата} kuni «{товар}» ni yetkazib beramiz. Iltimos, manzil va vaqtni tasdiqlang.'],
    ['thanks', 'Спасибо за покупку', 'Здравствуйте, {имя}! Спасибо за покупку. Если появятся вопросы по «{товар}», пишите.', 'Assalomu alaykum, {имя}! Xaridingiz uçun rahmat. «{товар}» bõyiça savol bõlsa, yozing.'],
  ];
  const marks = text => [...new Set((String(text).match(/\{[^{}\n]{1,20}\}/g) || []).map(m => m.slice(1, -1)))];
  const fill = (text, vals) => String(text).replace(/\{([^{}\n]{1,20})\}/g, (m, k) => (vals[k] ? vals[k] : m));
  const own = () => { try { const d = JSON.parse(localStorage.getItem(MKEY)); return Array.isArray(d) ? d : []; } catch { return []; } };
  const saveOwn = list => { try { localStorage.setItem(MKEY, JSON.stringify(list.slice(0, 40))); } catch { /* переполнено */ } };

  /* ───────────── заявление, расписка, доверенность ───────────── */
  const today = () => new Date().toLocaleDateString('ru-RU');
  const FORMS = {
    statement: { name: 'Заявление', fields: [['to', 'Кому (должность, организация, Ф.И.О.)'], ['from', 'От кого (Ф.И.О.)'], ['contact', 'Адрес и телефон'], ['text', 'Текст заявления', 'long'], ['files', 'Приложения (если есть)'], ['date', 'Дата', 'date']] },
    receipt: { name: 'Расписка о получении денег', fields: [['city', 'Город'], ['date', 'Дата', 'date'], ['who', 'Кто получил (Ф.И.О.)'], ['doc', 'Паспорт получателя (серия, номер, кем и когда выдан)'], ['from', 'От кого получены (Ф.И.О.)'], ['sum', 'Сумма', 'num'], ['cur', 'Валюта', 'cur'], ['purpose', 'За что получены деньги'], ['back', 'Вернуть до (если это долг)']] },
    proxy: { name: 'Доверенность', fields: [['city', 'Город'], ['date', 'Дата', 'date'], ['who', 'Доверитель (Ф.И.О.)'], ['doc', 'Паспорт доверителя'], ['to', 'Кому доверяю (Ф.И.О.)'], ['tdoc', 'Паспорт доверенного лица'], ['powers', 'Что поручается', 'long'], ['until', 'Действует до']] },
  };
  function amountWords(sum, cur, lng) {
    const n = String(sum || '').replace(/\s/g, '').replace(',', '.');
    if (!(Number(n) > 0) || !window.numToWords) return '';
    const w = window.numToWords(n, cur); return w && w[lng] ? w[lng] : '';
  }
  /* поля → описание документа для DocFile; пустые значения заменяются чертой для заполнения ручкой */
  function formModel(type, v, lng) {
    const uz = lng === 'uz', g = k => String(v[k] || '').trim() || '________________';
    const o = k => String(v[k] || '').trim();
    const sum = () => { const n = Number(String(v.sum || '').replace(/\s/g, '').replace(',', '.')); if (!(n > 0)) return '________________'; const cur = v.cur === 'usd' ? (uz ? 'AQŞ dollari' : 'долларов США') : (uz ? 'sõm' : 'сум'), w = amountWords(v.sum, v.cur || 'uzs', lng); return `${new Intl.NumberFormat('ru-RU').format(n)} ${cur}${w ? ` (${w})` : ''}`; };
    const date = g('date'), body = []; let title, signs;
    const place = () => body.push({ t: `${uz ? '' : 'г. '}${g('city')}${uz ? ' ş.' : ''}, ${date}`, align: 'right' });
    if (type === 'statement') {
      title = uz ? 'ARIZA' : 'ЗАЯВЛЕНИЕ';
      body.push({ t: (uz ? 'Kimga: ' : 'Кому: ') + g('to'), align: 'right' }, { t: (uz ? 'Kimdan: ' : 'От: ') + g('from') + (o('contact') ? '\n' + o('contact') : ''), align: 'right' }, { t: title, align: 'center', b: 1, big: 1 });
      String(o('text') || '________________').split('\n').filter(x => x.trim()).forEach(p => body.push({ t: p.trim(), indent: 1 }));
      if (o('files')) body.push({ t: (uz ? 'Ilovalar: ' : 'Приложения: ') + o('files') });
      body.push({ t: (uz ? 'Sana: ' : 'Дата: ') + date });
      signs = [[{ l: uz ? 'Imzo' : 'Подпись', name: o('from'), sign: 1 }]];
    } else if (type === 'receipt') {
      title = uz ? 'TILXAT' : 'РАСПИСКА';
      body.push({ t: title, align: 'center', b: 1, big: 1 }); place();
      body.push({ indent: 1, t: uz ? `Men, ${g('who')} (pasport: ${g('doc')}), ${g('from')}dan ${sum()} miqdoridagi pulni oldim.` : `Я, ${g('who')} (паспорт: ${g('doc')}), получил(а) от ${g('from')} денежные средства в размере ${sum()}.` });
      if (o('purpose')) body.push({ indent: 1, t: (uz ? 'Pul oliş sababi: ' : 'Основание получения: ') + o('purpose') + '.' });
      if (o('back')) body.push({ indent: 1, t: uz ? `Olingan pulni ${o('back')} gaça tõliq qaytariş majburiyatini olaman.` : `Обязуюсь вернуть полученную сумму полностью в срок до ${o('back')}.` });
      signs = [[{ l: uz ? 'Pulni oldim' : 'Деньги получил(а)', name: o('who') }], [{ l: uz ? 'Pulni berdim' : 'Деньги передал(а)', name: o('from') }]];
    } else {
      title = uz ? 'IŞONÇNOMA' : 'ДОВЕРЕННОСТЬ';
      body.push({ t: title, align: 'center', b: 1, big: 1 }); place();
      body.push({ indent: 1, t: uz ? `Men, ${g('who')} (pasport: ${g('doc')}), ${g('to')}ga (pasport: ${g('tdoc')}) nomimdan quyidagilarni bajarişga işonç bildiraman:` : `Я, ${g('who')} (паспорт: ${g('doc')}), доверяю ${g('to')} (паспорт: ${g('tdoc')}) от моего имени:` });
      String(o('powers') || '________________').split('\n').filter(x => x.trim()).forEach(p => body.push({ t: p.trim(), indent: 1 }));
      body.push({ indent: 1, t: uz ? `Işonçnoma ${g('until')} gaça amal qiladi.` : `Доверенность действительна до ${g('until')}.` });
      signs = [[{ l: uz ? 'Işonç bildiruvçi imzosi' : 'Подпись доверителя', name: o('who') }], [{ l: uz ? 'Vakil imzosi' : 'Подпись доверенного лица', name: o('to') }]];
    }
    return { kind: 'form', file: { statement: 'zayavlenie', receipt: 'raspiska', proxy: 'doverennost' }[type], title, head: 'none', noqr: true, stamp: false, body, signs };
  }

  /* ───────────── страницы инструментов ───────────── */
  const outBar = (get, targets) => row(btn('📋 Копировать', () => copy(get()), 'pr'), navigator.share ? btn('↗ Поделиться', () => { const t = get(); if (t) navigator.share({ text: t }).catch(() => {}); }) : null, ...(targets || []).map(([label, id]) => btn(label, () => { const t = get(); if (t) pass(t, id); })));

  /* латиница по прежнему алфавиту: õ → oʻ, ş → sh (внутри слова из заглавных — SH) */
  const OLD = { õ: 'oʻ', ğ: 'gʻ', ş: 'sh', ç: 'ch' };
  const toOld = s => String(s).replace(/[õğşç]/gi, (m, i, all) => { const o = OLD[m.toLowerCase()]; if (m === m.toLowerCase()) return o; const next = all[i + 1] || '', prev = all[i - 1] || ''; return isUpper(next) || (!isLetter(next) && isUpper(prev)) ? o.toUpperCase() : o.charAt(0).toUpperCase() + o.slice(1); });
  register('tx-translit', 'Латиница ↔ кириллица (узбекский)', 'Переводит узбекский текст с учётом o‘, g‘, sh и ch', 'транслит транслитерация узбекский lotin kirill krill o‘girish', box => {
    box.classList.add('tl');
    let dir = 'auto', alpha = 'new';
    const src = area(7, 'Вставьте или напечатайте текст на узбекском'), out = el('div', 'tl-out'), head = el('small'), info = el('p', 'hint');
    /* ряд переключателей: выбран один */
    const seg = (items, get, set) => { const g = el('div', 'am-seg'); g.setAttribute('role', 'group'); const paint = () => [...g.children].forEach((b, i) => b.setAttribute('aria-pressed', items[i][0] === get())); items.forEach(([v, name]) => { const b = el('button', '', esc(tr(name))); b.type = 'button'; b.onclick = () => { set(v); paint(); run(); }; g.append(b); }); paint(); return g; };
    const dirs = seg([['auto', 'Само'], ['lat', 'В латиницу'], ['cyr', 'В кириллицу']], () => dir, v => { dir = v; });
    const alphabet = seg([['new', 'Новый: õ ğ ş ç'], ['old', 'Прежний: oʻ gʻ sh ch']], () => alpha, v => { alpha = v; });
    let result = '';
    function run() {
      const text = src.value, to = dir === 'auto' ? (mostlyCyrillic(text) ? 'lat' : 'cyr') : dir;
      result = to === 'lat' ? (alpha === 'old' ? toOld(toLatin(text)) : toLatin(text)) : toCyrillic(text);
      alphabet.hidden = to !== 'lat';
      head.textContent = tr(to === 'lat' ? 'Латиницей' : 'Кириллицей');
      out.textContent = result || tr('Здесь появится перевод'); out.classList.toggle('empty', !result);
      const s = stats(text); info.textContent = text ? tr('Слов') + ': ' + s.words + ', ' + tr('знаков') + ': ' + s.chars : '';
    }
    const file = el('input'); file.type = 'file'; file.accept = '.txt,.csv,.md,text/plain'; file.hidden = true;
    file.onchange = async () => { const f = file.files[0]; file.value = ''; if (!f) return; if (f.size > 1e6) { toast('Файл больше 1 МБ'); return; } src.value = await f.text(); run(); };
    const paste = navigator.clipboard && navigator.clipboard.readText ? btn('📥 Вставить', () => navigator.clipboard.readText().then(x => { src.value = x; run(); }).catch(() => toast('Браузер не разрешил вставку'))) : null;
    src.oninput = run; src.value = take();
    const result_ = el('div', 'tl-res'); result_.append(head, out, outBar(() => result, []), row(
      btn('💾 Скачать', () => { if (result) download(new Blob([result], { type: 'text/plain;charset=utf-8' }), 'matn.txt'); }),
      btn('⇅ Перевести обратно', () => { if (!result) return; src.value = result; dir = 'auto'; [...dirs.children].forEach((b, i) => b.setAttribute('aria-pressed', !i)); run(); })));
    box.append(dirs, alphabet, field('Текст на узбекском', src), row(paste, btn('📄 Открыть файл', () => file.click()), btn('🧹 Очистить', () => { src.value = ''; run(); src.focus(); }), btn('Пример', () => { src.value = 'Салом, дунё! Ўзбекистон Республикаси'; run(); })), file, info, result_,
      note('Апостроф в oʻ и gʻ подходит любой. Имена и заимствованные слова (ц, ь) проверяйте глазами: из латиницы они восстанавливаются не всегда.'));
    run();
  }, 'text');

  register('tx-myip', 'Мой IP-адрес', 'Внешний адрес, страна и провайдер, сведения о браузере', 'мой ip адрес провайдер what is my ip ip manzil', box => {
    const out = el('div', 'ipbox');
    let ip = '';
    const line = (k, v) => '<div class="ipline"><span>' + esc(tr(k)) + '</span><b>' + esc(v || '—') + '</b></div>';
    const local = () => line('Язык', navigator.language) + line('Часовой пояс', (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone) + line('Экран', screen.width + '×' + screen.height) + line('Браузер', navigator.userAgent);
    const load = () => {
      out.innerHTML = '<p class="hint">' + esc(tr('Определяю…')) + '</p>';
      fetch('/api/ip', { cache: 'no-store' }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
        ip = d.ip || '';
        out.innerHTML = '<div class="ipbig">' + esc(ip || '—') + '</div>' + line('Версия', d.v6 ? 'IPv6' : 'IPv4') + line('Страна', d.country) + line('Провайдер', d.org ? d.org + (d.asn ? ' (AS' + d.asn + ')' : '') : '') + local();
      }).catch(() => { ip = ''; out.innerHTML = '<p class="hint">' + esc(tr('Не удалось определить адрес: нужен интернет.')) + '</p>' + local(); });
    };
    box.append(out, row(btn('📋 Копировать адрес', () => copy(ip), 'pr'), btn('↻ Обновить', load)), note('Адрес определяет сервер по вашему запросу и не сохраняет. Страна и провайдер — по данным Cloudflare; город не определяется. Если включён VPN, будет виден адрес VPN.'));
    load();
  }, 'it');

  register('tx-layout', 'Исправить раскладку', '«ghbdtn» → «привет», если забыли переключить клавиатуру', 'раскладка клавиатура английская русская abc', box => {
    const src = area(5, 'Вставьте текст'), out = area(5); out.readOnly = true;
    const dir = select([['', 'Определить самому'], ['en2ru', 'Английская → русская'], ['ru2en', 'Русская → английская']], '');
    const run = () => { out.value = src.value ? fixLayout(src.value, dir.value) : ''; };
    src.oninput = dir.onchange = run; src.value = take(); run();
    box.append(field('Направление', dir), field('Текст', src), field('Результат', out), outBar(() => out.value));
  }, 'text');

  register('tx-clean', 'Очистить текст', 'Лишние пробелы и переносы, регистр букв, повторяющиеся строки', 'пробелы переносы заглавные строчные дубли сортировка регистр', box => {
    const src = area(10, 'Вставьте текст'); src.value = take();
    const opts = [['spaces', 'Убрать лишние пробелы', true], ['join', 'Склеить разорванные строки (после PDF)', false], ['empty', 'Убрать пустые строки', false], ['dup', 'Убрать повторяющиеся строки', false], ['sort', 'Отсортировать строки', false]].map(([k, l, on]) => [k, check(l, on)]);
    let prev = null;
    const undo = btn('↶ Вернуть как было', () => { if (prev !== null) { src.value = prev; prev = null; undo.disabled = true; } }); undo.disabled = true;
    const apply = fn => { if (!src.value) return; prev = src.value; src.value = fn(src.value); undo.disabled = false; };
    const checks = el('div', 'tlchecks'); checks.append(...opts.map(x => x[1]));
    box.append(field('Текст', src), checks,
      row(btn('🧹 Очистить', () => apply(t => clean(t, Object.fromEntries(opts.map(([k, c]) => [k, c.box.checked])))), 'pr'), undo),
      row(btn('АБВ', () => apply(CASES.upper)), btn('абв', () => apply(CASES.lower)), btn('Как в предложении', () => apply(CASES.sentence)), btn('Каждое Слово', () => apply(CASES.title))),
      outBar(() => src.value, [['🔢 Посчитать', 'tx-count']]));
  }, 'text');

  register('tx-count', 'Счётчик текста и SMS', 'Слова, знаки, строки и сколько получится SMS', 'посчитать символы слова смс длина текста', box => {
    const src = area(9, 'Вставьте текст'); src.value = take();
    const t = el('table', 'dttbl'), hint = el('p', 'hint');
    const run = () => {
      const s = stats(src.value); t.innerHTML = '';
      [['Знаков с пробелами', s.chars], ['Знаков без пробелов', s.noSpaces], ['Слов', s.words], ['Предложений', s.sentences], ['Строк', s.lines], ['SMS', s.sms]].forEach(([k, v]) => { const r = t.insertRow(); r.insertCell().textContent = tr(k); r.insertCell().textContent = v; });
      hint.textContent = tr(s.gsm ? 'Только латиница: в одной SMS 160 знаков.' : 'Есть кириллица или особые знаки (например ‘): в одной SMS 70 знаков.');
    };
    src.oninput = run; run(); box.append(field('Текст', src), t, hint);
  }, 'text');

  register('tx-messages', 'Шаблоны сообщений клиентам', 'Готовые ответы на русском и узбекском: подставьте имя и сумму', 'шаблон сообщение клиенту напоминание об оплате заказ готов xabar', box => {
    let lng = lang();
    const lsel = select([['ru', 'Русский'], ['uz', 'Õzbekça']], lng), pick = el('select'), body = area(5), vars = el('div', 'pfgrid'), out = area(5); out.readOnly = true;
    const vals = {};
    const all = () => [...TEMPLATES.map(t => ({ id: t[0], name: tr(t[1]), text: t[lng === 'uz' ? 3 : 2] })), ...own().map(t => ({ id: t.id, name: '★ ' + t.name, text: t.text, mine: true }))];
    const run = () => { out.value = fill(body.value, vals); };
    const drawVars = () => {
      vars.innerHTML = '';
      marks(body.value).forEach(m => { const i = input(vals[m] || '', null, 120); i.oninput = () => { vals[m] = i.value.trim(); run(); }; const l = el('label', 'field'); l.append(el('span', '', esc(lng === 'uz' || lang() === 'uz' ? ({ имя: 'Ism', сумма: 'Summa', дата: 'Sana', товар: 'Mahsulot' }[m] || m) : m.charAt(0).toUpperCase() + m.slice(1))), i); vars.append(l); });
      run();
    };
    const del = btn('🗑 Удалить шаблон', () => { saveOwn(own().filter(t => t.id !== pick.value)); drawList(); });
    const choose = () => { const t = all().find(x => x.id === pick.value) || all()[0]; body.value = t.text; del.hidden = !t.mine; drawVars(); };
    const drawList = id => { pick.innerHTML = ''; all().forEach(t => { const o = el('option', '', esc(t.name)); o.value = t.id; pick.append(o); }); if (id) pick.value = id; choose(); };
    pick.onchange = choose; lsel.onchange = () => { lng = lsel.value; drawList(pick.value); }; body.oninput = drawVars;
    const clients = window.Journal && window.Journal.picker(c => { vals['имя'] = c.n; drawVars(); });
    const save = btn('💾 Сохранить как свой', () => { const name = prompt(tr('Название шаблона')); if (!name || !name.trim() || !body.value.trim()) return; const id = 'u' + Date.now().toString(36); saveOwn([...own(), { id, name: name.trim().slice(0, 60), text: body.value.slice(0, 1500) }]); drawList(id); });
    box.append(grid(field('Шаблон', pick), field('Язык сообщения', lsel)));
    if (clients) box.append(clients);
    box.append(field('Текст шаблона (в фигурных скобках — поля)', body), vars, field('Готовое сообщение', out), outBar(() => out.value), row(save, del));
    drawList();
  }, 'text');

  register('tx-forms', 'Заявление, расписка, доверенность', 'Заполните поля и получите готовый PDF', 'расписка доверенность заявление образец документ ariza tilxat ishonchnoma', box => {
    const type = select(Object.keys(FORMS).map(k => [k, FORMS[k].name]), 'statement'), lsel = select([['ru', 'Русский'], ['uz', 'Õzbekça']], lang()), form = el('div', 'tlform'), vals = {};
    const draw = () => {
      form.innerHTML = '';
      FORMS[type.value].fields.forEach(([k, label, kind]) => {
        let n;
        if (kind === 'long') { n = area(5); n.spellcheck = true; }
        else if (kind === 'cur') n = select([['uzs', 'сум'], ['usd', 'доллары США']], vals[k] || 'uzs');
        else n = input('', null, kind === 'num' ? 20 : 200);
        if (kind !== 'cur') n.value = vals[k] || (kind === 'date' ? today() : '');
        if (kind === 'date' && !vals[k]) vals[k] = n.value;
        if (kind === 'cur' && !vals[k]) vals[k] = n.value;
        if (kind === 'num') n.inputMode = 'decimal';
        n.oninput = n.onchange = () => { vals[k] = n.value; };
        if (kind === 'num' && window.AppAPI.groupInput) window.AppAPI.groupInput(n, c => { vals[k] = c; });
        form.append(field(label, n));
      });
    };
    type.onchange = () => { Object.keys(vals).forEach(k => delete vals[k]); draw(); };
    const model = () => formModel(type.value, vals, lsel.value);
    box.append(grid(field('Документ', type), field('Язык документа', lsel)), form,
      row(btn('🖨 Печать / PDF', () => window.DocFile.print(model()), 'pr'), btn('✈️ Отправить PDF', () => window.DocFile.send(model()))),
      note('Это простые образцы. Для доверенности на сделки, имущество, автомобиль и деньги в банке обычно нужен нотариус. Перед подписанием проверьте текст.'));
    draw();
  }, 'text');

  /* ───── текст с фото ───── */
  const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const loadScript = src => new Promise((ok, no) => { const s = el('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('net')); }; document.head.append(s); });
  register('tx-ocr', 'Текст с фото', 'Снимите документ и скопируйте текст', 'распознать текст с картинки скриншота ocr сканировать', box => {
    const lsel = select([['rus+eng', 'Русский и английский'], ['uzb+eng', 'Узбекский (латиница)'], ['uzb_cyrl+rus', 'Узбекский (кириллица)'], ['eng', 'Английский']], lang() === 'uz' ? 'uzb+eng' : 'rus+eng');
    const status = el('p', 'hint'), out = area(12); let busy = false;
    const run = async files => {
      if (busy) return; busy = true; status.textContent = tr('Загружаю распознавание… (первый раз нужен интернет)');
      try {
        if (!window.Tesseract) await loadScript(TESSERACT);
        let n = 0;
        const worker = await window.Tesseract.createWorker(lsel.value, 1, { logger: m => { if (m.status === 'recognizing text') status.textContent = `${tr('Распознаю')} ${n + 1}/${files.length}: ${Math.round(m.progress * 100)}%`; } });
        const parts = [];
        try { for (; n < files.length; n++) { const { data } = await worker.recognize(files[n]); parts.push(data.text.trim()); } } finally { await worker.terminate(); }
        out.value = parts.filter(Boolean).join('\n\n'); status.textContent = out.value ? tr('Готово. Проверьте цифры и фамилии.') : tr('Текст не найден. Снимите ровнее и при хорошем свете.');
      } catch { status.textContent = tr('Не удалось распознать. Проверьте интернет и попробуйте другое фото.'); }
      busy = false;
    };
    box.append(field('Язык на фото', lsel), filePick('Выбрать фото', true, run), status, field('Распознанный текст', out), outBar(() => out.value, [['🧹 Очистить текст', 'tx-clean'], ['🔤 Латиница ↔ кириллица', 'tx-translit']]), note('Фото никуда не отправляется: текст распознаётся на вашем устройстве.'));
  }, 'text');

  words({"Само":"Õzi","Новый: õ ğ ş ç":"Yangi: õ ğ ş ç","Прежний: oʻ gʻ sh ch":"Eski: oʻ gʻ sh ch","Вставьте или напечатайте текст на узбекском":"Õzbekça matnni qõying yoki yozing","Латиницей":"Lotinda","Кириллицей":"Kirillda","Здесь появится перевод":"Tarjima şu yerda çiqadi","Текст на узбекском":"Õzbekça matn","Файл больше 1 МБ":"Fayl 1 MB dan katta","📥 Вставить":"📥 Qõyiş","Браузер не разрешил вставку":"Brauzer qõyişga ruxsat bermadi","⇅ Перевести обратно":"⇅ Orqaga õgiriş","📄 Открыть файл":"📄 Fayl oçiş","Апостроф в oʻ и gʻ подходит любой. Имена и заимствованные слова (ц, ь) проверяйте глазами: из латиницы они восстанавливаются не всегда.":"oʻ va gʻ da istalgan apostrof bõladi. Ism va özlaşma sõzlarni (ц, ь) kõz bilan tekşiring.","Смотреть раздел":"Bõlimni kõriş"});
  window.ToolKit = { toLatin, toCyrillic, pass, take, tr, esc, el, btn, row, note, field, input, area, select, check, grid, toast, copy, download, canShareFiles, filePick, register, words };
  window.Tools = { open };
  window.TextTools = { toLatin, toCyrillic, fixLayout, clean, CASES, stats, marks, fill, formModel, FORMS };

  words({
    'Текст и фото': 'Matn va rasm', 'Text Assistant, чат с ИИ, документы, фото и сканер': 'Text Assistant, AI suhbat, hujjatlar, rasm va skaner',
    'Нажмите или перетащите сюда': 'Bosing yoki şu yerga taşlang', 'Копировать': 'Nusxalaş', '📋 Копировать': '📋 Nusxalaş', 'Скопировано': 'Nusxalandi', '↗ Поделиться': '↗ Ulaşiş',
    'Латиница ↔ кириллица (узбекский)': 'Lotin ↔ kirill (õzbekça)', 'Переводит узбекский текст с учётом o‘, g‘, sh и ch': 'Õzbekça matnni õ, ğ, sh, ch bilan õgiradi',
    'Вставьте текст': 'Matnni qõying', 'Направление': 'Yõnaliş', 'Определить самому': 'Õzi aniqlasin', 'В латиницу': 'Lotinga', 'В кириллицу': 'Kirillga', 'Текст': 'Matn', 'Результат': 'Natija',
    '🧹 Очистить текст': '🧹 Matnni tozalaş', '🔤 Латиница ↔ кириллица': '🔤 Lotin ↔ kirill', 'Имена и заимствованные слова (ц, ь) проверяйте глазами: из латиницы они восстанавливаются не всегда.': 'Ismlar va õzlaşma sõzlarni (ц, ь) tekşiring: lotindan har doim ham tiklanmaydi.',
    'Исправить раскладку': 'Klaviatura tilini tuzatiş', '«ghbdtn» → «привет», если забыли переключить клавиатуру': 'Til almaştirilmay yozilgan matn: «ghbdtn» → «привет»', 'Английская → русская': 'Inglizça → rusça', 'Русская → английская': 'Rusça → inglizça',
    'Очистить текст': 'Matnni tozalaş', 'Лишние пробелы и переносы, регистр букв, повторяющиеся строки': 'Ortiqça bõşliq va qatorlar, harf registri, takroriy qatorlar',
    'Убрать лишние пробелы': 'Ortiqça bõşliqlarni olib taşlaş', 'Склеить разорванные строки (после PDF)': 'Uzilgan qatorlarni ulaş (PDF dan keyin)', 'Убрать пустые строки': 'Bõş qatorlarni olib taşlaş', 'Убрать повторяющиеся строки': 'Takroriy qatorlarni olib taşlaş', 'Отсортировать строки': 'Qatorlarni saralaş',
    '↶ Вернуть как было': '↶ Avvalgi holat', '🧹 Очистить': '🧹 Tozalaş', 'АБВ': 'ABC', 'абв': 'abc', 'Как в предложении': 'Gapdagidek', 'Каждое Слово': 'Har Bir Sõz', '🔢 Посчитать': '🔢 Sanaş',
    'Счётчик текста и SMS': 'Matn va SMS hisoblagiç', 'Слова, знаки, строки и сколько получится SMS': 'Sõz, belgi, qator va SMS soni', 'Знаков с пробелами': 'Belgilar (bõşliq bilan)', 'Знаков без пробелов': 'Belgilar (bõşliqsiz)', 'Слов': 'Sõzlar', 'Предложений': 'Gaplar', 'Строк': 'Qatorlar',
    'Только латиница: в одной SMS 160 знаков.': 'Faqat lotin: bitta SMS da 160 belgi.', 'Есть кириллица или особые знаки (например ‘): в одной SMS 70 знаков.': 'Kirill yoki maxsus belgilar bor (masalan ‘): bitta SMS da 70 belgi.',
    'Шаблоны сообщений клиентам': 'Mijozlarga xabar şablonlari', 'Готовые ответы на русском и узбекском: подставьте имя и сумму': 'Rusça va õzbekça tayyor javoblar: ism va summani qõying',
    'Напомнить об оплате': 'Tõlovni eslatiş', 'Заказ готов': 'Buyurtma tayyor', 'Предложить цену': 'Narx taklif qiliş', 'Доставка': 'Yetkazib beriş', 'Спасибо за покупку': 'Xarid uçun rahmat',
    'Шаблон': 'Şablon', 'Язык сообщения': 'Xabar tili', 'Текст шаблона (в фигурных скобках — поля)': 'Şablon matni (figurali qavsda — maydonlar)', 'Готовое сообщение': 'Tayyor xabar', '💾 Сохранить как свой': '💾 Õzimnikidek saqlaş', '🗑 Удалить шаблон': '🗑 Şablonni õçiriş', 'Название шаблона': 'Şablon nomi',
    'Заявление, расписка, доверенность': 'Ariza, tilxat, işonçnoma', 'Заполните поля и получите готовый PDF': 'Maydonlarni tõldiring va tayyor PDF oling', 'Заявление': 'Ariza', 'Расписка о получении денег': 'Pul olinganligi haqida tilxat', 'Доверенность': 'Işonçnoma',
    'Документ': 'Hujjat', 'Язык документа': 'Hujjat tili', 'Кому (должность, организация, Ф.И.О.)': 'Kimga (lavozim, taşkilot, F.I.Sh.)', 'От кого (Ф.И.О.)': 'Kimdan (F.I.Sh.)', 'Адрес и телефон': 'Manzil va telefon', 'Текст заявления': 'Ariza matni', 'Приложения (если есть)': 'Ilovalar (bõlsa)', 'Дата': 'Sana',
    'Город': 'Şahar', 'Кто получил (Ф.И.О.)': 'Kim oldi (F.I.Sh.)', 'Паспорт получателя (серия, номер, кем и когда выдан)': 'Oluvçi pasporti (seriya, raqam, kim va qaçon bergan)', 'От кого получены (Ф.И.О.)': 'Kimdan olindi (F.I.Sh.)', 'Сумма': 'Summa', 'Валюта': 'Valyuta', 'доллары США': 'AQŞ dollari', 'За что получены деньги': 'Pul nima uçun olindi', 'Вернуть до (если это долг)': 'Qaytariş muddati (qarz bõlsa)',
    'Доверитель (Ф.И.О.)': 'Işonç bildiruvçi (F.I.Sh.)', 'Паспорт доверителя': 'Işonç bildiruvçi pasporti', 'Кому доверяю (Ф.И.О.)': 'Kimga işonaman (F.I.Sh.)', 'Паспорт доверенного лица': 'Vakil pasporti', 'Что поручается': 'Nima topşiriladi', 'Действует до': 'Amal qiliş muddati',
    '🖨 Печать / PDF': '🖨 Çop etiş / PDF', '✈️ Отправить PDF': '✈️ PDF yuboriş', 'Это простые образцы. Для доверенности на сделки, имущество, автомобиль и деньги в банке обычно нужен нотариус. Перед подписанием проверьте текст.': 'Bu oddiy namunalar. Bitim, mulk, avtomobil va bankdagi pul uçun işonçnomaga odatda notarius kerak. Imzolaşdan oldin matnni tekşiring.',
    'Текст с фото': 'Rasmdan matn', 'Снимите документ и скопируйте текст': 'Hujjatni suratga oling va matnni nusxalang', 'Русский и английский': 'Rusça va inglizça', 'Узбекский (латиница)': 'Õzbekça (lotin)', 'Узбекский (кириллица)': 'Õzbekça (kirill)', 'Английский': 'Inglizça',
    'Загружаю распознавание… (первый раз нужен интернет)': 'Aniqlaş yuklanmoqda… (birinçi marta internet kerak)', 'Распознаю': 'Aniqlanmoqda', 'Готово. Проверьте цифры и фамилии.': 'Tayyor. Raqam va familiyalarni tekşiring.', 'Текст не найден. Снимите ровнее и при хорошем свете.': 'Matn topilmadi. Tekisroq va yoruğda suratga oling.', 'Не удалось распознать. Проверьте интернет и попробуйте другое фото.': 'Aniqlab bõlmadi. Internetni tekşirib, boşqa rasm bilan urinib kõring.',
    'Язык на фото': 'Rasmdagi til', 'Выбрать фото': 'Rasm tanlaş', 'Распознанный текст': 'Aniqlangan matn', 'Фото никуда не отправляется: текст распознаётся на вашем устройстве.': 'Rasm heç qayerga yuborilmaydi: matn qurilmangizda aniqlanadi.',
  });
})();
