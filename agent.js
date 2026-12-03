/* Помощник: понимает текст, списки позиций, скриншоты и фото, PDF, Excel/Word/CSV/TXT и голос — и находит нужные расчёты.
   1) Мгновенно и офлайн: локальный разбор текста (agent-router.js).
   2) Если указан ключ Claude: ИИ читает изображения, PDF и сложные формулировки (запрос идёт напрямую на api.anthropic.com).
   3) Без ключа: изображения читает OCR (Tesseract.js), PDF — pdf.js, Excel — SheetJS, Word — mammoth (библиотеки подгружаются из интернета при первом использовании). */
(function () {
  const A = window.AppAPI, tr = A.tr;
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const S = { get(k, d) { try { const v = localStorage.getItem('agent:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('agent:' + k, JSON.stringify(v)); } catch { /* ignore */ } }, del(k) { try { localStorage.removeItem('agent:' + k); } catch { /* ignore */ } } };

  const MODELS = [['claude-opus-5-5', 'Claude Opus 5.5 — точнее (рекомендуется)'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5 — быстрее и дешевле'], ['claude-haiku-5-5', 'Claude Haiku 5.5 — самый дешёвый']];
  const EXAMPLES = ['труба 57x3,5 6 м 10 шт', 'кредит 100 млн 24% 36 мес', '15% от 2 000 000', 'болт М10х40 1000 шт', 'фланец Ду100 Ру16', 'алюминиевый лист 2x1250x2500 5 штук', 'сто двадцать тысяч сум прописью'];
  const FILE_ACCEPT = 'image/*,.pdf,.txt,.csv,.tsv,.md,.json,.xml,.html,.htm,.xlsx,.xls,.ods,.docx';
  const CDN = { tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js', xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', mammoth: 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js', pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.min.mjs', pdfWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs' };
  const MAX_TEXT = 20000;

  let state = { images: [], docs: [], busy: false, token: 0 };
  let root, ta, results, status, filesBox, micBtn, rec = null;

  /* ───── панель ───── */
  function build() {
    root = el('div', 'agent'); root.hidden = true;
    root.innerHTML = `
      <div class="ag-back"></div>
      <div class="ag-sheet" role="dialog" aria-modal="true">
        <div class="ag-head"><b>✨ <span>Помощник</span></b><button class="ag-x" aria-label="close">✕</button></div>
        <p class="ag-sub"></p>
        <textarea class="ag-ta" rows="3"></textarea>
        <div class="ag-files" hidden></div>
        <div class="ag-bar">
          <button class="ag-tool ag-attach" type="button">📎 <span></span></button>
          <button class="ag-tool ag-cam" type="button">📷 <span></span></button>
          <button class="ag-tool ag-mic" type="button">🎤 <span></span></button>
          <input type="file" class="ag-file" accept="${FILE_ACCEPT}" multiple hidden>
          <input type="file" class="ag-camin" accept="image/*" capture="environment" hidden>
          <span class="ag-hint"></span>
          <button class="ag-go" type="button"></button>
        </div>
        <div class="ag-ex"></div>
        <div class="ag-status"></div>
        <div class="ag-results"></div>
        <details class="ag-set"><summary></summary><div class="ag-setbody"></div></details>
      </div>`;
    document.body.append(root);
    ta = $('.ag-ta', root); results = $('.ag-results', root); status = $('.ag-status', root); filesBox = $('.ag-files', root); micBtn = $('.ag-mic', root);
    $('.ag-back', root).onclick = close; $('.ag-x', root).onclick = close; $('.ag-go', root).onclick = run;
    const file = $('.ag-file', root), cam = $('.ag-camin', root);
    $('.ag-attach', root).onclick = () => file.click(); $('.ag-cam', root).onclick = () => cam.click(); micBtn.onclick = toggleMic;
    file.onchange = () => { addFiles([...file.files]); file.value = ''; }; cam.onchange = () => { addFiles([...cam.files]); cam.value = ''; };
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } });
    const onPaste = e => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); addFiles(fs); } };
    ta.addEventListener('paste', onPaste);
    document.addEventListener('paste', e => { if (!root.hidden && e.target !== ta) onPaste(e); });
    const sheet = $('.ag-sheet', root);
    ['dragenter', 'dragover'].forEach(ev => sheet.addEventListener(ev, e => { e.preventDefault(); sheet.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(ev => sheet.addEventListener(ev, e => { e.preventDefault(); sheet.classList.remove('drag'); }));
    sheet.addEventListener('drop', e => { const fs = [...(e.dataTransfer?.files || [])]; if (fs.length) addFiles(fs); else { const t = e.dataTransfer?.getData('text'); if (t) appendText(t); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !root.hidden) close(); });
    buildSettings(); localize();
  }
  function localize() {
    $('.ag-sub', root).textContent = tr('Напишите задачу, вставьте список позиций или скриншот, прикрепите PDF, Excel, Word, CSV, сфотографируйте или продиктуйте — помощник найдёт расчёты и подставит числа.');
    ta.placeholder = tr('Например: труба 57x3,5 длина 6 м 10 штук, кредит 100 млн 24% на 36 месяцев, 15% от 2 000 000… Можно несколько строк — каждая будет посчитана отдельно.');
    $('.ag-attach span', root).textContent = tr('Файл'); $('.ag-cam span', root).textContent = tr('Фото'); micBtn.querySelector('span').textContent = tr('Голос');
    $('.ag-go', root).textContent = tr('Найти расчёт'); $('.ag-hint', root).textContent = 'Ctrl+Enter';
    $('.ag-set summary', root).textContent = '⚙ ' + tr('Подключить ИИ Claude (по желанию)');
    const ex = $('.ag-ex', root); ex.innerHTML = '';
    EXAMPLES.forEach(x => { const b = el('button', 'ag-chip', esc(x)); b.type = 'button'; b.onclick = () => { ta.value = x; run(); }; ex.append(b); });
    $('.ag-head b span', root).textContent = tr('Помощник');
  }
  function buildSettings() {
    const body = $('.ag-setbody', root);
    body.innerHTML = `
      <p class="ag-note"></p>
      <label class="ag-f"><span></span><input type="password" class="ag-key" autocomplete="off" placeholder="sk-ant-…"></label>
      <label class="ag-f"><span></span><select class="ag-model"></select></label>
      <div class="ag-setbtns"><button type="button" class="ag-save"></button><button type="button" class="ag-clear"></button></div>`;
    const spans = body.querySelectorAll('.ag-f span');
    $('.ag-note', body).textContent = tr('Без ключа всё работает офлайн: помощник разбирает текст на устройстве, скриншот читается распознаванием текста (OCR). С ключом Claude понимает скриншоты, таблицы и сложные формулировки. Ключ хранится только в этом браузере и отправляется только на api.anthropic.com вместе с вашим запросом.');
    spans[0].textContent = tr('API-ключ Anthropic'); spans[1].textContent = tr('Модель');
    const sel = $('.ag-model', body); MODELS.forEach(([v, n]) => { const o = el('option', '', esc(tr(n))); o.value = v; sel.append(o); });
    sel.value = S.get('model', MODELS[0][0]); $('.ag-key', body).value = S.get('key', '');
    $('.ag-save', body).textContent = tr('Сохранить'); $('.ag-clear', body).textContent = tr('Удалить ключ');
    $('.ag-save', body).onclick = () => { const k = $('.ag-key', body).value.trim(); k ? S.set('key', k) : S.del('key'); S.set('model', sel.value); toast(k ? tr('Сохранено') : tr('Ключ удалён')); };
    $('.ag-clear', body).onclick = () => { S.del('key'); $('.ag-key', body).value = ''; toast(tr('Ключ удалён')); };
  }
  function toast(t) { status.textContent = t; setTimeout(() => { if (status.textContent === t) status.textContent = ''; }, 3000); }
  function open() { if (!root) build(); localize(); root.hidden = false; document.body.classList.add('agent-on'); setTimeout(() => ta.focus(), 50); }
  function close() { root.hidden = true; document.body.classList.remove('agent-on'); if (rec) try { rec.stop(); } catch { /* ignore */ } }
  const appendText = t => { ta.value = (ta.value ? ta.value.replace(/\s+$/, '') + '\n' : '') + String(t).trim(); };

  /* ───── вложения ───── */
  function drawFiles() {
    filesBox.innerHTML = ''; filesBox.hidden = !(state.images.length || state.docs.length);
    state.images.forEach((f, i) => { const w = el('div', 'ag-thumb', '<img alt=""><button type="button" aria-label="remove">✕</button>'); $('img', w).src = URL.createObjectURL(f); $('button', w).onclick = () => { state.images.splice(i, 1); drawFiles(); }; filesBox.append(w); });
    state.docs.forEach((f, i) => { const w = el('div', 'ag-doc', `📄 <span>${esc(f.name)}</span><button type="button" aria-label="remove">✕</button>`); $('button', w).onclick = () => { state.docs.splice(i, 1); drawFiles(); }; filesBox.append(w); });
  }
  async function addFiles(files) { for (const f of files) { try { await addFile(f); } catch (e) { toast('⚠ ' + (f.name || '') + ': ' + (e.message || e)); } } }
  async function addFile(f) {
    const name = (f.name || '').toLowerCase(), type = f.type || '';
    if (type.startsWith('image/')) { if (state.images.length >= 6) throw new Error(tr('Не более 6 изображений')); state.images.push(f); drawFiles(); return; }
    if (type === 'application/pdf' || name.endsWith('.pdf')) { if (f.size > 25e6) throw new Error(tr('Файл слишком большой')); state.docs.push(f); drawFiles(); return; }
    status.textContent = tr('Читаю файл…');
    const text = await fileToText(f); status.textContent = '';
    if (!text.trim()) throw new Error(tr('В файле не найден текст'));
    appendText(text.slice(0, MAX_TEXT));
  }
  const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(tr('Не удалось загрузить библиотеку (нужен интернет)'))); document.head.append(s); });
  async function fileToText(f) {
    const name = (f.name || '').toLowerCase();
    if (/\.(xlsx|xls|ods)$/.test(name)) {
      if (!window.XLSX) await loadScript(CDN.xlsx);
      const wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array' });
      return wb.SheetNames.map(n => window.XLSX.utils.sheet_to_csv(wb.Sheets[n], { FS: ' ', RS: '\n', blankrows: false })).join('\n');
    }
    if (name.endsWith('.docx')) {
      if (!window.mammoth) await loadScript(CDN.mammoth);
      return (await window.mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value;
    }
    let t = await f.text();
    if (/\.(html?|xml)$/.test(name)) t = t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ');
    return t.replace(/[ \t]+\n/g, '\n');
  }
  async function pdfText(f) {
    const pdfjs = await import(CDN.pdfjs); pdfjs.GlobalWorkerOptions.workerSrc = CDN.pdfWorker;
    const pdf = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise, out = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 30); i++) {
      const page = await (await pdf.getPage(i)).getTextContent(); let line = '', y = null;
      page.items.forEach(it => { const ny = Math.round(it.transform[5]); if (y !== null && Math.abs(ny - y) > 3) { out.push(line.trim()); line = ''; } line += it.str + ' '; y = ny; });
      out.push(line.trim());
    }
    return out.filter(Boolean).join('\n');
  }
  async function imageToJpegBase64(file, max = 1568) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }
  const fileToBase64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
  async function ocr(files) {
    if (!window.Tesseract) await loadScript(CDN.tesseract);
    const worker = await window.Tesseract.createWorker('rus+eng'), parts = [];
    try { for (const f of files) { const { data } = await worker.recognize(f); if (data.text) parts.push(data.text); } } finally { await worker.terminate(); }
    return parts.join('\n');
  }

  /* ───── голос ───── */
  function toggleMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast(tr('Голосовой ввод не поддерживается этим браузером')); return; }
    if (rec) { try { rec.stop(); } catch { /* ignore */ } return; }
    rec = new SR(); rec.lang = A.lang() === 'uz' ? 'uz-UZ' : 'ru-RU'; rec.interimResults = true; rec.continuous = false;
    const base = ta.value;
    rec.onresult = e => { let t = ''; for (const r of e.results) t += r[0].transcript; ta.value = (base ? base.replace(/\s+$/, '') + ' ' : '') + t; };
    rec.onerror = e => { toast('⚠ ' + (e.error === 'not-allowed' ? tr('Нет доступа к микрофону') : e.error)); };
    rec.onend = () => { rec = null; micBtn.classList.remove('on'); if (ta.value.trim() && ta.value !== base) run(); };
    micBtn.classList.add('on'); status.textContent = '🎤 ' + tr('Говорите…'); try { rec.start(); } catch { rec = null; micBtn.classList.remove('on'); }
  }

  /* ───── каталог расчётов для ИИ ───── */
  let catalogCache = null;
  function buildCatalog() {
    if (catalogCache) return catalogCache;
    const lines = [];
    const optsOf = (f, vals) => typeof f.options === 'function' ? f.options(vals) : f.options;
    const describe = (f, vals) => {
      let t = `${f.id} = ${f.label}`;
      if (f.type === 'select') {
        const opts = optsOf(f, vals);
        t += opts.length <= 14 || f.re ? ` [выбор: ${opts.slice(0, 40).map(o => o[0] + '=' + o[1]).join(' | ')}]` : ` [выбор из ${opts.length} вариантов: передавайте текст варианта, напр. «${String(opts[0][1]).split(' — ')[0]}»]`;
      } else if (f.type === 'date') t += ' [дата YYYY-MM-DD]'; else if (f.type === 'text') t += ' [текст]'; else t += ' [число]';
      return t;
    };
    A.calcs.forEach(c => {
      if (c.custom === 'devtest') { lines.push(`[${c.id}] ${c.title} — ${c.desc} (инструмент проверки устройства, без полей)`); return; }
      if (c.custom === 'tool') { lines.push(`[${c.id}] ${c.title} — ${c.desc} (инструмент для текста или фото, без полей)`); return; }
      if (c.custom) { lines.push(`[${c.id}] ${c.title} — ${c.desc} (обычный калькулятор выражений: без полей)`); return; }
      const v0 = {}; A.normalizeSelects(c, v0);
      const f0 = A.fieldsOf(c, v0), seen = new Map();
      f0.forEach(f => seen.set(f.id, describe(f, v0)));
      const sel = typeof c.fields === 'function' ? f0.find(f => f.type === 'select' && f.re && optsOf(f, v0).length > 2) : null;
      let extra = '';
      if (sel) {
        const opts = optsOf(sel, v0).slice(0, 40), perVariant = [];
        opts.forEach(o => { const v = { ...v0, [sel.id]: String(o[0]) }; A.normalizeSelects(c, v); const fs = A.fieldsOf(c, v); fs.forEach(f => { if (!seen.has(f.id)) seen.set(f.id, describe(f, v)); }); perVariant.push([o, fs.map(f => f.id)]); });
        const common = perVariant[0][1].filter(id => perVariant.every(p => p[1].includes(id)));
        extra = `\n   поля по значению ${sel.id}: ` + perVariant.map(([o, ids]) => `${o[0]} → ${ids.filter(id => !common.includes(id)).join(', ') || '—'}`).join('; ');
      }
      lines.push(`[${c.id}] ${c.title} — ${c.desc}\n   поля: ${[...seen.values()].join('; ')}${extra}`);
    });
    return (catalogCache = lines.join('\n'));
  }
  const SYSTEM = `Ты — модуль маршрутизации в приложении-калькуляторе для Узбекистана и СНГ (деньги в сумах, размеры в мм, масса в кг, стандарты ГОСТ).
Пользователь присылает текст, список позиций, скриншот, фото, PDF, таблицу или чертёж (счёт, спецификация, чат, ведомость). Выбери подходящие калькуляторы из КАТАЛОГА и извлеки значения полей.
Правила:
- Используй только id калькуляторов и id полей из каталога. Не считай результат сам — приложение посчитает.
- Числа передавай строкой с точкой как десятичным разделителем; «1 млн» = 1000000; числа словами переводи в цифры.
- Не выдумывай значения, которых нет во вводе: пропусти поле.
- Для полей с выбором передавай значение из списка (до знака «=») либо текст варианта.
- Если на входе таблица или список позиций, верни по одному совпадению на каждую позицию (не более 15 всего), в порядке следования.
- Если подходит несколько калькуляторов, верни до 3 вариантов по убыванию уверенности (confidence 0–1).
- Пиши summary и reason на языке пользователя (русский или узбекский), по 1 короткому предложению.
КАТАЛОГ:
`;
  const SCHEMA = {
    type: 'object', additionalProperties: false, required: ['summary', 'matches'],
    properties: {
      summary: { type: 'string' },
      matches: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['calc', 'confidence', 'reason', 'values'], properties: {
        calc: { type: 'string' }, confidence: { type: 'number' }, reason: { type: 'string' },
        values: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['field', 'value'], properties: { field: { type: 'string' }, value: { type: 'string' } } } },
      } } },
    },
  };

  /* ───── вызов Claude (Messages API, напрямую из браузера) ───── */
  async function askClaude(text, images, docs, key, model) {
    const content = [];
    for (const f of images) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await imageToJpegBase64(f) } });
    for (const f of docs) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: await fileToBase64(f) } });
    content.push({ type: 'text', text: text || 'Определи расчёты по вложениям.' });
    const body = {
      model, max_tokens: 8000,
      system: [{ type: 'text', text: SYSTEM + buildCatalog(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    };
    const useFallback = /opus|sonnet/.test(model);
    const send = async withFallback => {
      const headers = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
      const b = { ...body }; if (withFallback) { b.fallbacks = 'default'; headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; }
      return fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(b) });
    };
    let res = await send(useFallback);
    if (res.status === 400 && useFallback) { const t = await res.clone().text(); if (/fallback|beta/i.test(t)) res = await send(false); }
    if (!res.ok) {
      let msg = ''; try { msg = (await res.json()).error?.message || ''; } catch { /* ignore */ }
      const e = new Error(res.status === 401 ? tr('Неверный API-ключ') : res.status === 429 ? tr('Слишком много запросов, попробуйте позже') : (msg || 'HTTP ' + res.status)); e.status = res.status; throw e;
    }
    const data = await res.json();
    if (data.stop_reason === 'refusal') throw new Error(tr('Claude отклонил запрос'));
    const block = (data.content || []).find(b => b.type === 'text');
    if (!block) throw new Error(tr('Пустой ответ'));
    return JSON.parse(block.text);
  }

  /* ───── результаты ───── */
  function totalsOf(pv) {
    const t = { kg: 0, sum: 0 };
    if (!pv.ok) return t;
    pv.items.forEach(i => { if (i.n == null) return; if (/^(Общая масса|Масса партии)$/.test(i.l) && i.u === 'кг') t.kg += i.n; if (i.l === 'Стоимость' && i.u === 'сум') t.sum += i.n; });
    return t;
  }
  function cardFor(c, vals, meta) {
    const calc = A.calcs.find(x => x.id === c.id); if (!calc) return null;
    const ap = A.applyValues(calc, vals), pv = A.preview(calc, ap.vals), cat = A.cats.find(x => x.id === calc.cat);
    const card = el('div', 'ag-card'); card.style.setProperty('--c', cat.color);
    card.innerHTML = `<div class="ag-ch"><span class="ico" style="--c:${cat.color}">${(window.CALC_ICONS || {})[calc.id] || cat.icon}</span><div><b>${esc(tr(calc.title))}</b><small>${meta.badge ? '<em>' + esc(meta.badge) + '</em> ' : ''}${esc(meta.reason || '')}</small></div></div>`;
    if (meta.line) card.append(el('div', 'ag-line', '«' + esc(meta.line.slice(0, 120)) + '»'));
    if (ap.applied.length) card.append(el('div', 'ag-chips', ap.applied.slice(0, 8).map(a => `<span>${esc(tr(a.label).replace(/,.*$/, '').slice(0, 26))}: <b>${esc(tr(a.text).split(' — ')[0].slice(0, 30))}</b></span>`).join('')));
    if (pv.ok) {
      const rows = pv.items.filter(i => i.main).concat(pv.items.filter(i => !i.main)).slice(0, 3);
      card.append(el('div', 'ag-res', rows.map((i, k) => `<div class="${k === 0 ? 'main' : ''}"><span>${esc(tr(i.l))}</span><b>${esc(i.v)}${i.u ? ' <i>' + esc(tr(i.u)) + '</i>' : ''}</b></div>`).join('')));
    } else if (pv.missing) card.append(el('div', 'ag-miss', esc(tr('Нужно указать')) + ': ' + esc(pv.missing.map(m => tr(m).replace(/,.*$/, '')).join(', '))));
    else if (pv.error) card.append(el('div', 'ag-miss', esc(tr(pv.error))));
    const go = el('button', 'ag-open', esc(tr('Открыть калькулятор') + ' →')); go.type = 'button';
    go.onclick = () => { close(); A.openWith(c.id, ap.vals); };
    card.append(go); card._totals = totalsOf(pv);
    if (window.Estimate && pv.ok && card._totals.kg > 0) {
      const ad = el('button', 'ag-open ag-est', '＋ ' + esc(tr('В смету'))); ad.type = 'button';
      ad.onclick = () => { if (window.Estimate.addFromCalc(calc, ap.vals)) { ad.disabled = true; ad.textContent = '✓ ' + tr('Добавлено в смету'); } };
      card._add = () => { if (!ad.disabled) ad.click(); }; card.append(ad);
    }
    return card;
  }
  function exprCard(text) {
    const t = text.trim().replace(/,/g, '.');
    if (!/^[\d\s+\-*/().^%×÷−]+$/.test(t) || !/[+\-*/^×÷−]/.test(t)) return null;
    try { const r = A.evalExpr(t); if (!isFinite(r)) return null; const card = el('div', 'ag-card'); card.innerHTML = `<div class="ag-ch"><span class="ico" style="--c:#6366f1">🧮</span><div><b>${esc(tr('Калькулятор'))}</b><small>${esc(t)}</small></div></div><div class="ag-res"><div class="main"><span>${esc(tr('Результат'))}</span><b>${esc(A.fmt(r, 10))}</b></div></div>`; return card; } catch { return null; }
  }
  function totalsRow(cards) {
    const tot = cards.reduce((a, c) => { const t = c._totals || { kg: 0, sum: 0 }; return { kg: a.kg + t.kg, sum: a.sum + t.sum }; }, { kg: 0, sum: 0 });
    if (!(tot.kg > 0 || tot.sum > 0) || cards.length < 2) return null;
    const bar = el('div', 'ag-total', `<b>${esc(tr('Итого'))}</b>${tot.kg > 0 ? `<span>${esc(tr('масса'))}: <b>${esc(A.fmt(tot.kg, 3))} ${esc(tr('кг'))}</b> (${esc(A.fmt(tot.kg / 1000, 4))} ${esc(tr('т'))})</span>` : ''}${tot.sum > 0 ? `<span>${esc(tr('стоимость'))}: <b>${esc(A.fmt(tot.sum, 0))} ${esc(tr('сум'))}</b></span>` : ''}`);
    if (window.Estimate && cards.some(c => c._add)) { const all = el('button', 'ag-allest', '＋ ' + esc(tr('Всё в смету'))); all.type = 'button'; all.onclick = () => { cards.forEach(c => c._add && c._add()); all.disabled = true; all.textContent = '✓ ' + tr('Добавлено в смету'); }; bar.append(all); }
    return bar;
  }
  function render(list, ai) {
    results.innerHTML = '';
    if (ai && ai.summary) results.append(el('div', 'ag-sum', '✨ ' + esc(ai.summary)));
    const cards = [];
    list.forEach(m => { const c = cardFor(m, m.vals, m); if (c) { results.append(c); cards.push(c); } });
    const tot = totalsRow(cards); if (tot) results.prepend(tot);
    if (!cards.length) results.append(el('p', 'ag-empty', esc(tr('Не нашёл подходящего расчёта. Уточните задачу или откройте список калькуляторов.'))));
  }
  const route = text => window.AgentRouter.route(text, A.calcs).map(x => ({ ...x, badge: x.weak ? tr('поиск') : tr('на устройстве'), reason: x.weak ? tr('по названию') : tr(x.why) }));
  /* список позиций: каждая строка — отдельный расчёт */
  function batchOf(text) {
    const lines = text.split(/\n+/).map(s => s.trim()).filter(s => s.length > 2);
    if (lines.length < 2) return null;
    const rows = lines.map(line => { const r = route(line).find(x => !x.weak && x.score >= 6); return { line, r }; });
    return rows.filter(x => x.r).length >= 2 ? rows : null;
  }
  function renderBatch(rows) {
    results.innerHTML = ''; const cards = [], skipped = [];
    rows.forEach(({ line, r }) => { if (!r) { skipped.push(line); return; } const c = cardFor(r, r.vals, { ...r, line }); if (c) { results.append(c); cards.push(c); } });
    const tot = totalsRow(cards); if (tot) results.prepend(tot);
    if (skipped.length) { const d = el('details', 'ag-skip', `<summary>${esc(tr('Не распознано строк'))}: ${skipped.length}</summary>${skipped.map(s => '<div>' + esc(s) + '</div>').join('')}`); results.append(d); }
  }

  /* ───── запуск ───── */
  async function run() {
    if (state.busy) return;
    const my = ++state.token;
    if (!ta.value.trim() && !state.images.length && !state.docs.length) { toast(tr('Введите задачу или добавьте файл')); ta.focus(); return; }
    state.busy = true; results.innerHTML = ''; status.textContent = '';
    const key = S.get('key', ''), model = S.get('model', MODELS[0][0]), go = $('.ag-go', root); go.disabled = true;
    try {
      const attachments = state.images.length + state.docs.length > 0;
      // 1) без ключа: читаем вложения на устройстве (PDF → текст, изображения → OCR)
      if (attachments && !key) {
        try {
          for (const d of state.docs) { status.textContent = tr('Читаю PDF…'); const t = await pdfText(d); if (t.trim()) appendText(t.slice(0, MAX_TEXT)); else toast(tr('В PDF нет текста (скан) — подключите ключ Claude или сделайте скриншот')); }
          if (state.images.length) { status.textContent = tr('Распознаю текст на изображении…'); const t = await ocr(state.images); if (t.trim()) appendText(t); }
          status.textContent = ta.value.trim() ? tr('Текст прочитан — проверьте и при необходимости поправьте') : tr('Текст не найден');
        } catch (e) { status.textContent = '⚠ ' + tr('Не удалось прочитать вложения офлайн. Подключите ключ Claude (⚙ ниже) или введите текст.'); }
        state.docs = []; state.images = []; drawFiles();
      }
      const text = ta.value.trim();
      // 2) мгновенный локальный разбор
      const ex = text && !text.includes('\n') ? exprCard(text) : null;
      const batch = text ? batchOf(text) : null;
      if (batch) renderBatch(batch);
      else { const local = text ? route(text) : []; render(local.filter(x => !x.weak || !local.some(y => !y.weak)).slice(0, 4)); }
      if (ex) results.prepend(ex);
      // 3) ИИ: уточняет результат и читает вложения
      if (key && (attachments || text)) {
        status.textContent = '✨ ' + tr('Claude уточняет…');
        try {
          const ai = await askClaude(text, state.images, state.docs, key, model);
          if (my !== state.token) return;
          const aiList = (ai.matches || []).map(m => ({ id: m.calc, vals: Object.fromEntries((m.values || []).map(v => [v.field, v.value])), badge: 'Claude', reason: m.reason, score: m.confidence })).filter(m => A.calcs.some(c => c.id === m.id));
          if (aiList.length) { render(aiList, ai); if (ex) results.prepend(ex); }
          status.textContent = '';
        } catch (e) { status.textContent = '⚠ ' + (e.message || e) + (text ? ' — ' + tr('показан локальный разбор') : ''); }
      }
    } finally { state.busy = false; go.disabled = false; }
  }

  window.AgentFiles = { fileToText, pdfText, imageToJpegBase64, fileToBase64, ocr };
  window.openAgent = open; window.AgentDebug = { buildCatalog, SYSTEM, SCHEMA };
  const btn = document.getElementById('agentBtn'); if (btn) btn.onclick = open;
  window.addEventListener('hashchange', () => { if (root && !root.hidden) close(); });
  const langBtn = document.getElementById('lang'); if (langBtn) langBtn.addEventListener('click', () => { if (root) { catalogCache = null; setTimeout(() => { buildSettings(); localize(); }, 0); } });
})();
