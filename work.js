/* Раздел «Рабочий стол»: планировщик, финансы, файловый ассистент, анализ таблиц, редактор изображений, связь и интеграции.
   Всё работает на устройстве; библиотеки для PDF и Excel скачиваются из интернета при первом использовании. */
(function () {
  const K = window.ToolKit, tr = K.tr, el = K.el, esc = K.esc;
  const J = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
  const W = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { K.toast('Не удалось сохранить: мало места на устройстве'); return false; } };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const money = n => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(n);
  const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(new Date(s + 'T12:00:00')) === s;
  const isTime = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  /* «1 000,5», «1,000.50», «-12» → число; иначе NaN */
  function num(v) {
    if (typeof v === 'number') return v;
    let s = String(v == null ? '' : v).replace(/[\s  ]/g, '');
    if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else s = s.replace(',', '.');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
  }

  /* ═════════ задачи ═════════ */
  const REPEAT = [['', 'Не повторять'], ['day', 'Каждый день'], ['week', 'Каждую неделю'], ['month', 'Каждый месяц']];
  const tasks = () => J('tasks:v1', []);
  const saveTasks = l => W('tasks:v1', l);
  function addTask(o) {
    const title = String((o && o.title) || '').trim().slice(0, 300);
    if (!title) throw new Error(tr('Напишите название задачи'));
    const due = String(o.due || ''), time = String(o.time || '');
    if (due && !isDate(due)) throw new Error(tr('Неверная дата'));
    if (time && !isTime(time)) throw new Error(tr('Неверное время'));
    const t = { id: uid(), title, due, time: due ? time : '', repeat: due && REPEAT.some(r => r[0] === o.repeat) ? o.repeat : '', done: 0, note: String(o.note || '').slice(0, 1000) };
    saveTasks([...tasks(), t]); return t;
  }
  /* следующая дата повторяющейся задачи; 31-е число в коротком месяце становится последним днём */
  function nextDate(due, repeat) {
    const [y, m, d] = due.split('-').map(Number);
    if (repeat === 'month') return iso(new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate()), 12));
    return iso(new Date(y, m - 1, d + (repeat === 'week' ? 7 : 1), 12));
  }
  function doneTask(id, now = Date.now()) {
    const l = tasks(), t = l.find(x => x.id === id); if (!t) throw new Error(tr('Задача не найдена'));
    if (t.repeat) { t.due = nextDate(t.due, t.repeat); t.reminded = ''; } else t.done = t.done ? 0 : now;
    saveTasks(l); return t;
  }
  const delTask = id => saveTasks(tasks().filter(t => t.id !== id));
  const sortTasks = l => l.slice().sort((a, b) => (!!a.done - !!b.done) || (a.due || '9').localeCompare(b.due || '9') || (a.time || '9').localeCompare(b.time || '9'));
  /* невыполненные с наступившим сроком */
  function dueTasks(now = new Date()) {
    const day = iso(now), hm = pad(now.getHours()) + ':' + pad(now.getMinutes());
    return tasks().filter(t => !t.done && t.due && (t.due < day || (t.due === day && (!t.time || t.time <= hm))));
  }
  function ics(list) {
    const e = s => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
    const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const events = list.filter(t => t.due).map(t => ['BEGIN:VEVENT', 'UID:' + t.id + '@toppro.uz', 'DTSTAMP:' + stamp,
      t.time ? 'DTSTART:' + t.due.replace(/-/g, '') + 'T' + t.time.replace(':', '') + '00' : 'DTSTART;VALUE=DATE:' + t.due.replace(/-/g, ''),
      'SUMMARY:' + e(t.title), t.note ? 'DESCRIPTION:' + e(t.note) : '', t.repeat ? 'RRULE:FREQ=' + { day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY' }[t.repeat] : '',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(t.title), 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT'].filter(Boolean).join('\r\n'));
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TopPro//Calculator//RU', ...events, 'END:VCALENDAR', ''].join('\r\n');
  }
  function systemNotify(title, hash) {
    K.toast(title);
    if (typeof window.Notification !== 'function' || window.Notification.permission !== 'granted') return;
    const opt = { body: 'TopPro', icon: 'icons/icon-192.png', tag: title };
    const plain = () => { try { const n = new window.Notification(title, opt); n.onclick = () => { window.focus(); location.hash = hash; n.close(); }; } catch { /* только через service worker */ } };
    if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => (r ? r.showNotification(title, opt) : plain())).catch(plain); else plain();
  }
  /* напоминания, пока приложение открыто: каждая задача — один раз на свой срок */
  function remind() {
    const due = dueTasks().filter(t => t.time && t.reminded !== t.due + t.time);
    if (!due.length) return;
    const l = tasks();
    due.forEach(t => { const x = l.find(y => y.id === t.id); if (x) x.reminded = t.due + t.time; systemNotify('⏰ ' + t.title, '#/wk-tasks'); });
    saveTasks(l);
  }
  if (window.setInterval) { window.setInterval(remind, 30000); window.setTimeout(remind, 4000); }

  const askNotify = () => {
    if (typeof window.Notification !== 'function' || window.Notification.permission !== 'default') return null;
    return K.btn('🔔 Разрешить уведомления', async b => { await window.Notification.requestPermission(); b.remove(); });
  };
  const when = t => (t.due ? t.due.split('-').reverse().join('.') + (t.time ? ' ' + t.time : '') : tr('без срока'));

  K.register('wk-tasks', 'Планировщик', 'Задачи, сроки, повторы, напоминания и экспорт в календарь', 'задачи дела напоминание календарь план vazifa reja', box => {
    const title = K.input('', 'Что нужно сделать', 300), date = el('input'), time = el('input'), rep = K.select(REPEAT, ''), list = el('div', 'wklist'), showDone = K.check('Показать выполненные', false), status = el('p', 'hint');
    date.type = 'date'; time.type = 'time';
    function draw() {
      list.innerHTML = '';
      const overdue = new Set(dueTasks().map(t => t.id));
      const l = sortTasks(tasks()).filter(t => showDone.box.checked || !t.done);
      l.forEach(t => {
        const r = el('div', 'wkrow' + (t.done ? ' done' : '') + (overdue.has(t.id) ? ' late' : ''));
        const ok = el('button', 'wkok', t.done ? '✓' : '○'), x = el('button', 'wkdel', '✕'); ok.type = x.type = 'button';
        ok.title = tr('Выполнено'); x.title = tr('Удалить');
        ok.onclick = () => { doneTask(t.id); draw(); }; x.onclick = () => { delTask(t.id); draw(); };
        r.append(ok, el('div', 'wkbody', `<b>${esc(t.title)}</b><small>${esc(when(t))}${t.repeat ? ' · ' + esc(tr(REPEAT.find(v => v[0] === t.repeat)[1])) : ''}${t.note ? ' · ' + esc(t.note) : ''}</small>`), x);
        list.append(r);
      });
      if (!l.length) list.append(K.note('Задач нет'));
    }
    const add = () => { try { addTask({ title: title.value, due: date.value || (time.value ? iso(new Date()) : ''), time: time.value, repeat: rep.value }); title.value = ''; date.value = ''; time.value = ''; rep.value = ''; status.textContent = ''; draw(); } catch (e) { status.textContent = '⚠ ' + e.message; } };
    title.onkeydown = e => { if (e.key === 'Enter') add(); };
    showDone.box.onchange = draw;
    box.append(K.field('Новая задача', title), K.grid(K.field('Дата', date), K.field('Время', time), K.field('Повтор', rep)), K.row(K.btn('＋ Добавить', add, 'pr'), askNotify()), status, list, showDone,
      K.row(K.btn('📅 Скачать для календаря (.ics)', () => { const l = tasks().filter(t => !t.done && t.due); if (!l.length) { K.toast('Нет задач со сроком'); return; } K.download(new Blob([ics(l)], { type: 'text/calendar;charset=utf-8' }), 'tasks.ics'); })),
      K.note('Напоминания приходят, пока приложение открыто. Чтобы напоминание сработало при закрытом приложении, добавьте задачи в календарь телефона файлом .ics.'));
    draw();
  }, 'work');

  /* ═════════ финансы ═════════ */
  const CATS_OUT = ['Продукты', 'Транспорт', 'Жильё и связь', 'Материалы', 'Зарплата сотрудникам', 'Налоги', 'Здоровье', 'Прочее'];
  const CATS_IN = ['Продажи', 'Зарплата', 'Услуги', 'Прочее'];
  const monthKey = d => 'mn:' + String(d).slice(0, 7);
  const records = month => J('mn:' + month, []);
  function addMoney(o) {
    const sum = num(o && o.sum), date = String((o && o.date) || iso(new Date()));
    if (!(sum > 0) || sum > 1e15) throw new Error(tr('Введите сумму больше нуля'));
    if (!isDate(date)) throw new Error(tr('Неверная дата'));
    const type = o.type === 'in' ? 'in' : 'out';
    const r = { id: uid(), date, type, sum, cat: String(o.cat || 'Прочее').trim().slice(0, 40) || 'Прочее', note: String(o.note || '').slice(0, 300) };
    const m = date.slice(0, 7); if (!W(monthKey(date), [...records(m), r])) throw new Error(tr('Не удалось сохранить: мало места на устройстве'));
    return r;
  }
  const delMoney = (month, id) => W('mn:' + month, records(month).filter(r => r.id !== id));
  function totals(list) {
    const t = { in: 0, out: 0, cats: {} };
    list.forEach(r => { t[r.type] += r.sum; if (r.type === 'out') t.cats[r.cat] = (t.cats[r.cat] || 0) + r.sum; });
    t.balance = t.in - t.out;
    t.cats = Object.entries(t.cats).sort((a, b) => b[1] - a[1]);
    return t;
  }
  const bars = pairs => { const max = Math.max(...pairs.map(p => Math.abs(p[1])), 0) || 1; return el('div', 'wkbars', pairs.map(([n, v]) => `<div class="wkbar"><span>${esc(n)}</span><i><u style="width:${Math.max(1, Math.round(Math.abs(v) / max * 100))}%"></u></i><b>${esc(money(v))}</b></div>`).join('')); };

  K.register('wk-money', 'Учёт денег', 'Доходы и расходы по месяцам, категории, остаток и выгрузка', 'финансы расходы доходы бюджет касса pul xarajat daromad', box => {
    const type = K.select([['out', 'Расход'], ['in', 'Доход']], 'out'), sum = K.input('', 'Сумма, сум', 20), cat = el('select'), date = el('input'), noteI = K.input('', 'Комментарий', 300), month = el('input'), out = el('div'), status = el('p', 'hint');
    date.type = 'date'; date.value = iso(new Date()); month.type = 'month'; month.value = iso(new Date()).slice(0, 7); sum.inputMode = 'decimal';
    if (window.AppAPI.groupInput) window.AppAPI.groupInput(sum);
    const fill = () => { cat.innerHTML = ''; (type.value === 'in' ? CATS_IN : CATS_OUT).forEach(c => { const o = el('option', '', esc(tr(c))); o.value = c; cat.append(o); }); };
    type.onchange = fill; fill();
    const m = () => (/^\d{4}-\d{2}$/.test(month.value) ? month.value : iso(new Date()).slice(0, 7));
    const csv = () => '﻿' + [['Дата', 'Тип', 'Категория', 'Сумма', 'Комментарий'].map(x => tr(x)), ...records(m()).map(r => [r.date, tr(r.type === 'in' ? 'Доход' : 'Расход'), tr(r.cat), String(r.sum).replace('.', ','), r.note])]
      .map(row => row.map(v => { let s = String(v); if (/^[=+\-@]/.test(s)) s = '\'' + s; return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\n');
    function draw() {
      out.innerHTML = '';
      const l = records(m()).slice().sort((a, b) => b.date.localeCompare(a.date)), t = totals(l);
      out.append(el('div', 'wkstats', [['Доход', t.in, 'in'], ['Расход', t.out, 'out'], ['Остаток', t.balance, t.balance < 0 ? 'out' : 'in']].map(([n, v, c]) => `<div class="${c}"><small>${esc(tr(n))}</small><b>${esc(money(v))}</b></div>`).join('')));
      if (t.cats.length) out.append(el('h3', '', esc(tr('Расходы по категориям'))), bars(t.cats.map(([n, v]) => [tr(n), v])));
      const list = el('div', 'wklist');
      l.forEach(r => {
        const row = el('div', 'wkrow'), x = el('button', 'wkdel', '✕'); x.type = 'button'; x.title = tr('Удалить'); x.onclick = () => { if (confirm(tr('Удалить запись?'))) { delMoney(m(), r.id); draw(); } };
        row.append(el('div', 'wkbody', `<b class="${r.type}">${r.type === 'in' ? '+' : '−'} ${esc(money(r.sum))}</b><small>${esc(r.date.split('-').reverse().join('.'))} · ${esc(tr(r.cat))}${r.note ? ' · ' + esc(r.note) : ''}</small>`), x);
        list.append(row);
      });
      if (!l.length) list.append(K.note('За этот месяц записей нет'));
      out.append(list);
    }
    const add = () => { try { const r = addMoney({ type: type.value, sum: sum.value, cat: cat.value, date: date.value, note: noteI.value }); sum.value = ''; noteI.value = ''; status.textContent = ''; month.value = r.date.slice(0, 7); draw(); } catch (e) { status.textContent = '⚠ ' + e.message; } };
    month.onchange = draw;
    box.append(K.grid(K.field('Тип', type), K.field('Сумма', sum), K.field('Категория', cat), K.field('Дата', date)), K.field('Комментарий', noteI), K.row(K.btn('＋ Добавить', add, 'pr')), status,
      K.field('Месяц', month), out, K.row(K.btn('💾 Выгрузить в CSV', () => K.download(new Blob([csv()], { type: 'text/csv;charset=utf-8' }), 'money-' + m() + '.csv'))),
      K.note('Это учёт, а не платежи: приложение не списывает и не переводит деньги.'));
    draw();
  }, 'work');

  /* ═════════ файловый ассистент ═════════ */
  /* «1-3, 5» → номера страниц с нуля */
  function pageList(spec, total) {
    const out = [];
    String(spec).split(',').map(s => s.trim()).filter(Boolean).forEach(p => {
      const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(p), a = m && +m[1], b = m && +(m[2] || m[1]);
      if (!m || a < 1 || b < a || b > total) throw new Error(tr('Неверные номера страниц') + ': ' + p);
      for (let i = a; i <= b; i++) out.push(i - 1);
    });
    if (!out.length) throw new Error(tr('Укажите номера страниц'));
    return out;
  }
  function findIn(docs, q) {
    const s = String(q || '').trim().toLowerCase(), out = [];
    if (!s) return out;
    docs.forEach(d => {
      const low = d.text.toLowerCase(); let at = low.indexOf(s), n = 0;
      while (at >= 0 && n < 20) { out.push({ name: d.name, before: d.text.slice(Math.max(0, at - 60), at), hit: d.text.slice(at, at + s.length), after: d.text.slice(at + s.length, at + s.length + 60) }); at = low.indexOf(s, at + s.length); n++; }
    });
    return out;
  }
  const PDFLIB = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
  const script = (src, name) => (window[name] ? Promise.resolve(window[name]) : new Promise((ok, no) => { const s = el('script'); s.src = src; s.onload = () => ok(window[name]); s.onerror = () => { s.remove(); no(new Error(tr('Не удалось загрузить библиотеку (нужен интернет)'))); }; document.head.append(s); }));
  const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  const picker = (label, accept, multiple, onFiles) => {
    const l = el('label', 'tldrop'), i = el('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.hidden = true;
    l.append(el('b', '', '📁 ' + esc(tr(label))), el('small', '', esc(tr('Нажмите или перетащите сюда'))), i);
    i.onchange = () => { const f = [...i.files]; i.value = ''; if (f.length) onFiles(f); };
    l.ondragover = e => { e.preventDefault(); l.classList.add('over'); }; l.ondragleave = () => l.classList.remove('over');
    l.ondrop = e => { e.preventDefault(); l.classList.remove('over'); const f = [...e.dataTransfer.files]; if (f.length) onFiles(multiple ? f : [f[0]]); };
    return l;
  };

  K.register('wk-files', 'Файловый ассистент', 'Объединить и разделить PDF, достать текст, искать по нескольким файлам', 'pdf объединить разделить страницы поиск файл word excel fayl birlashtirish', box => {
    let files = [], docs = null;
    const list = el('div', 'wklist'), status = el('p', 'hint'), pages = K.input('', 'Например: 1-3, 5', 100), q = K.input('', 'Слово или фраза', 100), found = el('div', 'wkfound'), text = K.area(10);
    text.hidden = true;
    function draw() {
      list.innerHTML = '';
      files.forEach((f, i) => {
        const row = el('div', 'wkrow'), up = el('button', 'wkok', '↑'), x = el('button', 'wkdel', '✕'); up.type = x.type = 'button'; up.disabled = !i;
        up.onclick = () => { files.splice(i - 1, 0, files.splice(i, 1)[0]); docs = null; draw(); }; x.onclick = () => { files.splice(i, 1); docs = null; draw(); };
        row.append(up, el('div', 'wkbody', `<b>${esc(f.name)}</b><small>${Math.max(1, Math.round(f.size / 1024))} KB</small>`), x); list.append(row);
      });
    }
    const run = async (label, fn) => { status.textContent = tr(label); try { await fn(); } catch (e) { status.textContent = '⚠ ' + (e.message || e); } };
    const open = async f => { const L = await script(PDFLIB, 'PDFLib'); try { return await L.PDFDocument.load(await f.arrayBuffer()); } catch { throw new Error(f.name + ': ' + tr('не удалось открыть PDF (возможно, он защищён паролем)')); } };
    const save = async (doc, name) => { K.download(new Blob([await doc.save()], { type: 'application/pdf' }), name); status.textContent = tr('Готово: файл сохранён'); };
    const pdfs = () => { const l = files.filter(isPdf); if (!l.length) throw new Error(tr('Добавьте PDF-файл')); return l; };
    const merge = () => run('Объединяю…', async () => {
      const src = pdfs(); if (src.length < 2) throw new Error(tr('Добавьте хотя бы два PDF'));
      const L = await script(PDFLIB, 'PDFLib'), out = await L.PDFDocument.create();
      for (const f of src) { const d = await open(f); (await out.copyPages(d, d.getPageIndices())).forEach(p => out.addPage(p)); }
      await save(out, 'merged.pdf');
    });
    const pick = mode => run('Обрабатываю…', async () => {
      const src = pdfs(), L = await script(PDFLIB, 'PDFLib'), d = await open(src[0]);
      if (mode === 'rotate') { const idx = pages.value.trim() ? pageList(pages.value, d.getPageCount()) : d.getPageIndices(); idx.forEach(i => { const p = d.getPage(i); p.setRotation(L.degrees((p.getRotation().angle + 90) % 360)); }); return save(d, 'rotated.pdf'); }
      let idx = pageList(pages.value, d.getPageCount());
      if (mode === 'remove') { const drop = new Set(idx); idx = d.getPageIndices().filter(i => !drop.has(i)); if (!idx.length) throw new Error(tr('Нельзя удалить все страницы')); }
      const out = await L.PDFDocument.create(); (await out.copyPages(d, idx)).forEach(p => out.addPage(p));
      await save(out, 'pages.pdf');
    });
    async function extract() {
      if (!files.length) throw new Error(tr('Сначала добавьте файлы'));
      if (docs) return docs;
      const res = [];
      for (const f of files) {
        status.textContent = tr('Читаю файл…') + ' ' + f.name;
        const t = isPdf(f) ? await window.AgentFiles.pdfText(f) : /^image\//.test(f.type) ? await window.AgentFiles.ocr([f]) : (await window.AI.readFile(f)).text;
        res.push({ name: f.name, text: t || '' });
      }
      status.textContent = ''; return (docs = res);
    }
    const showText = () => run('Читаю файл…', async () => { const d = await extract(); text.value = d.map(x => (d.length > 1 ? '═══ ' + x.name + ' ═══\n' : '') + x.text).join('\n\n'); text.hidden = false; });
    const search = () => run('Ищу…', async () => {
      const r = findIn(await extract(), q.value); found.innerHTML = '';
      found.append(...r.map(x => el('div', 'wkhit', `<b>${esc(x.name)}</b> …${esc(x.before)}<mark>${esc(x.hit)}</mark>${esc(x.after)}…`)));
      status.textContent = r.length ? tr('Найдено совпадений') + ': ' + r.length : tr('Ничего не найдено');
    });
    q.onkeydown = e => { if (e.key === 'Enter') search(); };
    box.append(picker('Выбрать файлы', window.AI.FILE_ACCEPT, true, f => { files.push(...f.slice(0, 20 - files.length)); docs = null; draw(); }), list, status,
      el('h3', '', esc(tr('PDF'))), K.field('Номера страниц первого PDF', pages),
      K.row(K.btn('🔗 Объединить все PDF', merge, 'pr'), K.btn('✂️ Взять эти страницы', () => pick('take')), K.btn('➖ Убрать эти страницы', () => pick('remove')), K.btn('🔄 Повернуть', () => pick('rotate'))),
      el('h3', '', esc(tr('Текст из файлов'))), K.field('Поиск по всем файлам', q), K.row(K.btn('🔍 Найти', search, 'pr'), K.btn('📄 Показать текст', showText), K.btn('💾 Скачать .txt', () => run('Читаю файл…', async () => { const d = await extract(); K.download(new Blob([d.map(x => x.text).join('\n\n')], { type: 'text/plain;charset=utf-8' }), 'text.txt'); })),
        K.btn('🤖 Спросить ИИ-агента', () => run('Читаю файл…', async () => { if (!files.length) throw new Error(tr('Сначала добавьте файлы')); const att = []; for (const f of files.slice(0, 8)) att.push(await window.AI.readFile(f)); window.AIAgent.ask('', att, 'agent'); }))),
      found, text, K.row(K.btn('📄 Все инструменты PDF', () => { location.hash = '#/c/pdf'; })), K.note('Файлы обрабатываются на устройстве. К ИИ они уходят только по кнопке «Спросить ИИ-агента» и после запуска задачи.'));
  }, 'work');

  /* ═════════ анализ таблиц ═════════ */
  const isNumCol = (rows, c) => { const v = rows.map(r => String(r[c] == null ? '' : r[c]).trim()).filter(Boolean); return v.length > 0 && v.filter(x => !isNaN(num(x))).length >= v.length * 0.9; };
  function colStats(head, rows) {
    return head.map((name, c) => {
      const v = rows.map(r => String(r[c] == null ? '' : r[c]).trim()).filter(Boolean);
      if (!isNumCol(rows, c)) return { name, numeric: false, filled: v.length, unique: new Set(v).size };
      const n = v.map(num).filter(x => !isNaN(x)), sum = n.reduce((a, b) => a + b, 0);
      return { name, numeric: true, filled: v.length, sum, avg: sum / n.length, min: n.reduce((a, b) => Math.min(a, b)), max: n.reduce((a, b) => Math.max(a, b)) };
    });
  }
  /* сводная: по значениям столбца by считаем fn по столбцу val */
  function groupBy(rows, by, val, fn) {
    const g = new Map();
    rows.forEach(r => { const k = String(r[by] == null ? '' : r[by]).trim() || '—'; if (!g.has(k)) g.set(k, []); const n = num(r[val]); if (fn === 'count') g.get(k).push(1); else if (!isNaN(n)) g.get(k).push(n); });
    return [...g].map(([k, v]) => [k, !v.length ? 0 : fn === 'avg' ? v.reduce((a, b) => a + b, 0) / v.length : fn === 'max' ? v.reduce((a, b) => Math.max(a, b)) : fn === 'min' ? v.reduce((a, b) => Math.min(a, b)) : v.reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1]);
  }
  function sortRows(rows, c, desc) {
    const numeric = isNumCol(rows, c);
    return rows.slice().sort((a, b) => { const r = numeric ? (num(a[c]) || 0) - (num(b[c]) || 0) : String(a[c] || '').localeCompare(String(b[c] || ''), 'ru'); return desc ? -r : r; });
  }
  const XLSXJS = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  async function readTable(f) {
    if (/\.(xlsx|xls|ods)$/i.test(f.name)) {
      const X = await script(XLSXJS, 'XLSX'), wb = X.read(await f.arrayBuffer(), { type: 'array' });
      return X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, blankrows: false, defval: '' });
    }
    return window.TextAI.parseTable(await f.text());
  }
  const toCsv = rows => window.TextAI.convert(rows, 'csv');

  K.register('wk-table', 'Анализ таблиц', 'Excel и CSV: итоги по столбцам, сводная, фильтр, сортировка, диаграмма', 'excel csv таблица анализ сводная диаграмма сумма jadval tahlil', box => {
    let data = null, name = 'table';
    const status = el('p', 'hint'), out = el('div'), paste = K.area(5, 'Или вставьте таблицу из Excel сюда');
    function load(rows, n) {
      if (!rows || rows.length < 2) { status.textContent = '⚠ ' + tr('Не получилось разобрать таблицу: нужна строка заголовков и хотя бы одна строка данных'); return; }
      const width = Math.max(...rows.slice(0, 50).map(r => r.length));
      data = { head: Array.from({ length: width }, (x, i) => String(rows[0][i] || tr('Столбец') + ' ' + (i + 1))), rows: rows.slice(1, 20001) };
      name = n; status.textContent = tr('Строк') + ': ' + data.rows.length + (rows.length > 20001 ? ' — ' + tr('взяты первые 20 000') : ''); draw();
    }
    function draw() {
      out.innerHTML = '';
      const cols = data.head.map((h, i) => [String(i), h]), num0 = data.head.findIndex((h, i) => isNumCol(data.rows, i));
      const filter = K.input('', 'Фильтр по любому слову', 100), sort = K.select([['', 'Как в файле'], ...cols], ''), desc = K.check('По убыванию', true), view = el('div', 'mdtable'), stats = el('div'), pivot = el('div');
      const by = K.select(cols, '0'), val = K.select(cols, String(Math.max(0, num0))), fn = K.select([['sum', 'Сумма'], ['count', 'Количество'], ['avg', 'Среднее'], ['max', 'Максимум'], ['min', 'Минимум']], 'sum');
      let shown = data.rows;
      const refresh = () => {
        const s = filter.value.trim().toLowerCase();
        shown = s ? data.rows.filter(r => r.some(v => String(v).toLowerCase().includes(s))) : data.rows;
        if (sort.value !== '') shown = sortRows(shown, +sort.value, desc.box.checked);
        view.innerHTML = `<table><thead><tr>${data.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${shown.slice(0, 100).map(r => `<tr>${data.head.map((h, i) => `<td>${esc(r[i] == null ? '' : r[i])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
        stats.innerHTML = '';
        stats.append(el('p', 'hint', esc(tr('Показано строк') + ': ' + Math.min(100, shown.length) + ' / ' + shown.length)),
          el('div', 'wkcols', colStats(data.head, shown).map(c => `<div><b>${esc(c.name)}</b><small>${c.numeric ? [[tr('Сумма'), c.sum], [tr('Среднее'), c.avg], [tr('Минимум'), c.min], [tr('Максимум'), c.max]].map(([k, v]) => esc(k + ': ' + money(v))).join('<br>') : esc(tr('Заполнено') + ': ' + c.filled) + '<br>' + esc(tr('Разных значений') + ': ' + c.unique)}</small></div>`).join('')));
        const g = groupBy(shown, +by.value, +val.value, fn.value);
        pivot.innerHTML = ''; pivot.append(bars(g.slice(0, 20)));
        if (g.length > 20) pivot.append(K.note('На диаграмме первые 20 групп, в выгрузке — все'));
      };
      [filter, sort, desc.box, by, val, fn].forEach(x => { x.oninput = x.onchange = refresh; });
      const dl = (rows, n) => K.download(new Blob(['﻿' + toCsv(rows)], { type: 'text/csv;charset=utf-8' }), n + '.csv');
      out.append(K.field('Фильтр', filter), K.grid(K.field('Сортировать по', sort), desc), view, stats,
        el('h3', '', esc(tr('Сводная и диаграмма'))), K.grid(K.field('Группировать по', by), K.field('Считать по столбцу', val), K.field('Что считать', fn)), pivot,
        K.row(K.btn('💾 Таблицу в CSV', () => dl([data.head, ...shown], name)), K.btn('💾 Сводную в CSV', () => dl([[data.head[+by.value], data.head[+val.value]], ...groupBy(shown, +by.value, +val.value, fn.value).map(([k, v]) => [k, String(Math.round(v * 100) / 100).replace('.', ',')])], 'pivot')),
          K.btn('🤖 Спросить ИИ-агента', () => window.AIAgent.ask(tr('Проанализируй таблицу: главные выводы, странности и что проверить.'), [{ kind: 'text', name: name + '.csv', text: toCsv([data.head, ...shown]).slice(0, 150000) }], 'agent'))));
      refresh();
    }
    paste.onchange = () => { if (paste.value.trim()) load(window.TextAI.parseTable(paste.value), 'table'); };
    box.append(picker('Выбрать Excel или CSV', '.xlsx,.xls,.ods,.csv,.tsv,.txt', false, async f => { status.textContent = tr('Читаю файл…'); try { load(await readTable(f[0]), f[0].name.replace(/\.\w+$/, '')); } catch (e) { status.textContent = '⚠ ' + (e.message || e); } }), paste,
      K.row(K.btn('Разобрать вставленное', () => load(window.TextAI.parseTable(paste.value), 'table'))), status, out);
  }, 'work');

  /* ═════════ изображения ═════════ */
  /* яркость, контраст и насыщенность: -100…100 */
  function adjust(px, o) {
    const b = (o.b || 0) * 2.55, c = (o.c || 0) * 2.55, k = (259 * (c + 255)) / (255 * (259 - c)), s = o.gray ? 0 : 1 + (o.s || 0) / 100;
    for (let i = 0; i < px.length; i += 4) {
      const r = k * (px[i] + b - 128) + 128, g = k * (px[i + 1] + b - 128) + 128, bl = k * (px[i + 2] + b - 128) + 128, l = 0.299 * r + 0.587 * g + 0.114 * bl;
      px[i] = l + (r - l) * s; px[i + 1] = l + (g - l) * s; px[i + 2] = l + (bl - l) * s;
    }
    return px;
  }
  /* прозрачность вместо однотонного фона: заливка от краёв по цвету, близкому к левому верхнему углу */
  function clearBg(px, w, h, tol) {
    const base = [px[0], px[1], px[2]], seen = new Uint8Array(w * h), stack = [];
    const push = p => { if (!seen[p]) { seen[p] = 1; stack.push(p); } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    let n = 0;
    while (stack.length) {
      const p = stack.pop(), i = p * 4;
      if (Math.abs(px[i] - base[0]) + Math.abs(px[i + 1] - base[1]) + Math.abs(px[i + 2] - base[2]) > tol * 3) continue;
      px[i + 3] = 0; n++;
      const x = p % w; if (x) push(p - 1); if (x < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < w * (h - 1)) push(p + w);
    }
    return n;
  }
  /* из ответа ИИ берём только сам SVG; показываем его картинкой, поэтому скрипты внутри не выполняются */
  function svgOf(text) {
    const m = /<svg[\s>][\s\S]*<\/svg>/i.exec(String(text)); if (!m) return null;
    return /\sxmlns=/.test(m[0].slice(0, m[0].indexOf('>'))) ? m[0] : m[0].replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  const range = (min, max, v) => { const i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.value = v; return i; };

  K.register('wk-image', 'Редактор и рисунки', 'Обрезать, повернуть, поправить цвет, убрать фон, надпись; рисунки и логотипы от ИИ', 'фото редактор обрезать фон надпись логотип баннер svg rasm tahrirlash', box => {
    let source = null;
    const canvas = el('canvas', 'wkcanvas'), editor = el('div'), status = el('p', 'hint');
    editor.hidden = true;
    const crop = K.select([['', 'Без обрезки'], ['1', 'Квадрат 1:1'], ['1.3333', '4:3'], ['1.7778', '16:9'], ['0.75', '3:4'], ['0.5625', '9:16']], ''), br = range(-100, 100, 0), co = range(-100, 100, 0), sa = range(-100, 100, 0), gray = K.check('Чёрно-белое', false), bg = K.check('Убрать однотонный фон', false), tol = range(5, 100, 30), caption = K.input('', 'Надпись на картинке', 100);
    let turn = 0, flip = false;
    function paint() {
      if (!source) return;
      const rot = turn % 2 === 1, sw = rot ? source.height : source.width, sh = rot ? source.width : source.height;
      const tmp = el('canvas'); tmp.width = sw; tmp.height = sh;
      const t = tmp.getContext('2d'); t.translate(sw / 2, sh / 2); if (flip) t.scale(-1, 1); t.rotate(turn * Math.PI / 2); t.drawImage(source, -source.width / 2, -source.height / 2);
      let w = sw, h = sh; const a = +crop.value; if (a) { if (sw / sh > a) w = Math.round(sh * a); else h = Math.round(sw / a); }
      canvas.width = w; canvas.height = h;
      const g = canvas.getContext('2d', { willReadFrequently: true }); g.drawImage(tmp, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h); if (bg.box.checked) clearBg(d.data, w, h, +tol.value); adjust(d.data, { b: +br.value, c: +co.value, s: +sa.value, gray: gray.box.checked }); g.putImageData(d, 0, 0);
      if (caption.value.trim()) {
        const size = Math.max(14, Math.round(w / 18)); g.font = `bold ${size}px sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = size / 5; g.strokeStyle = '#000'; g.fillStyle = '#fff';
        g.strokeText(caption.value, w / 2, h - size, w * 0.94); g.fillText(caption.value, w / 2, h - size, w * 0.94);
      }
    }
    let timer = null; const later = () => { clearTimeout(timer); timer = setTimeout(paint, 80); };
    [crop, br, co, sa, gray.box, bg.box, tol, caption].forEach(x => { x.oninput = x.onchange = later; });
    const open = async f => {
      status.textContent = tr('Читаю файл…');
      try {
        const bmp = await createImageBitmap(f[0]), k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), c = el('canvas');
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        source = c; turn = 0; flip = false; editor.hidden = false; status.textContent = ''; paint();
      } catch { status.textContent = '⚠ ' + tr('Не удалось открыть изображение'); }
    };
    const save = type => canvas.toBlob(b => K.download(b, 'image.' + (type === 'image/png' ? 'png' : 'jpg')), type, 0.92);
    editor.append(canvas, K.row(K.btn('↻ Повернуть', () => { turn = (turn + 1) % 4; paint(); }), K.btn('⇋ Отразить', () => { flip = !flip; paint(); })), K.grid(K.field('Обрезка', crop), K.field('Яркость', br), K.field('Контраст', co), K.field('Насыщенность', sa)), gray, bg, K.field('Чувствительность удаления фона', tol), K.field('Надпись', caption),
      K.row(K.btn('💾 PNG', () => save('image/png'), 'pr'), K.btn('💾 JPG', () => save('image/jpeg'))));

    /* рисунки от ИИ (векторные) */
    const prompt = K.area(3, 'Например: логотип пекарни, колос и тёплые цвета'), art = el('div', 'wkart'), aiStatus = el('p', 'hint');
    let busy = null;
    const go = K.btn('🎨 Нарисовать', async () => {
      if (busy) { busy.abort(); return; }
      if (!prompt.value.trim()) return;
      if (!window.AI.ready()) { keys.open = true; aiStatus.textContent = '⚠ ' + window.AI.why(); return; }
      busy = new AbortController(); go.textContent = tr('⏹ Остановить'); aiStatus.textContent = tr('Рисую…'); art.innerHTML = '';
      try {
        const r = await window.AI.stream({ model: window.AI.defModel(), effort: 'medium', system: 'Нарисуй то, что просит пользователь, одним самодостаточным SVG с атрибутами width, height и viewBox. Без внешних ссылок, шрифтов и скриптов. В ответе только SVG.', messages: [{ role: 'user', content: prompt.value.trim() }] }, {}, busy.signal);
        const svg = svgOf(r.text); if (!svg) throw new Error(tr('ИИ не вернул рисунок, уточните описание'));
        const img = el('img'); img.alt = prompt.value.trim(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        img.onerror = () => { aiStatus.textContent = '⚠ ' + tr('ИИ не вернул рисунок, уточните описание'); };
        art.append(img, K.row(K.btn('💾 SVG', () => K.download(new Blob([svg], { type: 'image/svg+xml' }), 'drawing.svg')), K.btn('💾 PNG', () => { const c = el('canvas'), w = img.naturalWidth || 1024, h = img.naturalHeight || 1024, k = 1600 / Math.max(w, h); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob(b => K.download(b, 'drawing.png')); })));
        aiStatus.textContent = '';
      } catch (e) { aiStatus.textContent = e.name === 'AbortError' ? tr('Остановлено') : '⚠ ' + e.message; }
      busy = null; go.textContent = tr('🎨 Нарисовать');
    }, 'pr');
    const keys = window.AI.keyBox(() => { aiStatus.textContent = ''; });
    box.append(el('h3', '', esc(tr('Редактор фото'))), picker('Выбрать фото', 'image/*', false, open), status, editor,
      el('h3', '', esc(tr('Рисунки от ИИ'))), K.note('ИИ Claude рисует векторную графику: логотипы, значки, схемы, баннеры. Фотореалистичные картинки он не создаёт: для этого нужен отдельный сервис генерации, он пока не подключён.'), K.field('Что нарисовать', prompt), K.row(go), aiStatus, art, keys);
  }, 'work');

  /* ═════════ связь и интеграции ═════════ */
  function links(m) {
    const to = String(m.to || '').trim(), subject = String(m.subject || ''), text = String(m.text || ''), digits = to.replace(/\D/g, ''), tg = /^@?([A-Za-z]\w{3,31})$/.exec(to);
    const full = (subject ? subject + '\n\n' : '') + text, q = encodeURIComponent;
    return {
      email: 'mailto:' + (/^[^\s@]+@[^\s@]+$/.test(to) ? q(to).replace('%40', '@') : '') + '?subject=' + q(subject) + '&body=' + q(text),
      telegram: tg ? 'https://t.me/' + tg[1] + '?text=' + q(full) : 'https://t.me/share/url?url=' + q('https://toppro.uz') + '&text=' + q(full),
      whatsapp: 'https://wa.me/' + (digits.length >= 9 ? digits : '') + '?text=' + q(full),
      sms: 'sms:' + (digits.length >= 7 ? '+' + digits : '') + '?body=' + q(full),
    };
  }
  /* кнопки отправки: письмо открывается в программе пользователя, отправляет его он сам */
  function sendButtons(get) {
    const go = ch => () => { const m = get(); if (!String(m.text || '').trim()) { K.toast('Напишите текст сообщения'); return; } const u = links(m)[ch]; if (/^https:/.test(u)) window.open(u, '_blank', 'noopener'); else location.href = u; };
    return K.row(K.btn('✉️ Почта', go('email')), K.btn('✈️ Telegram', go('telegram')), K.btn('💬 WhatsApp', go('whatsapp')), K.btn('📱 SMS', go('sms')), K.btn('📋 Копировать', () => { const m = get(); K.copy((m.subject ? m.subject + '\n\n' : '') + m.text); }));
  }

  K.register('wk-connect', 'Связь и интеграции', 'Письма и сообщения через ваши приложения и список подключений', 'почта email telegram whatsapp sms интеграции сообщение xabar ulanish', box => {
    const to = K.input('', 'E-mail, телефон или @username', 100), subject = K.input('', 'Тема', 200), text = K.area(7, 'Текст сообщения');
    const hub = el('div', 'wklist');
    const user = window.Sync && window.Sync.user && window.Sync.user();
    const item = (icon, title, state, on, href) => { const r = el('div', 'wkrow'); r.append(el('div', 'wkok', icon), el('div', 'wkbody', `<b>${esc(tr(title))}</b><small class="${on ? 'in' : ''}">${esc(tr(state))}</small>`)); if (href) { const a = el('a', 'pcbtn', esc(tr('Открыть'))); a.href = href; r.append(a); } return r; };
    hub.append(
      item('🤖', 'ИИ Claude', window.AI.ready() ? 'Подключён' : window.AI.why(), window.AI.ready(), '#/ai-agent'),
      item('✈️', 'Аккаунт Telegram и синхронизация', user ? 'Вы вошли' : 'Не выполнен вход', !!user, '#/account'),
      item('✉️', 'Почта, WhatsApp, SMS, Telegram', 'Работает: открывается ваше приложение с готовым текстом', true),
      item('📅', 'Календарь телефона', 'Работает: файл .ics из планировщика', true, '#/wk-tasks'),
      item('📊', 'Excel, CSV, Word, PDF', 'Работает: чтение и выгрузка файлов', true, '#/wk-files'));
    box.append(el('h3', '', esc(tr('Написать сообщение'))), K.field('Кому', to), K.field('Тема', subject), K.field('Текст', text), sendButtons(() => ({ to: to.value, subject: subject.value, text: text.value })),
      K.row(K.btn('🤖 Составить с ИИ', () => window.AIAgent.ask(tr('Составь вежливое деловое сообщение и подготовь черновик для отправки. О чём:') + ' ' + (text.value || subject.value), [], 'assistant', false))),
      K.note('Приложение ничего не отправляет само: сообщение уходит, только когда вы нажмёте «Отправить» в почте или мессенджере.'),
      el('h3', '', esc(tr('Подключения'))), hub,
      K.note('Пока не подключены: чтение входящей почты, Google Диск и Календарь, автоматическая отправка клиентам. Для них нужен сервер и регистрация приложения в этих сервисах.'));
  }, 'work');

  window.Work = { num, iso, tasks, addTask, doneTask, delTask, nextDate, sortTasks, dueTasks, ics, records, addMoney, delMoney, totals, pageList, findIn, colStats, groupBy, sortRows, adjust, clearBg, svgOf, links, sendButtons, systemNotify, money, bars };

  K.words({
    'Планировщик': 'Rejalashtirgich', 'Задачи, сроки, повторы, напоминания и экспорт в календарь': 'Vazifalar, muddatlar, takrorlash, eslatmalar va kalendarga eksport', 'Напишите название задачи': 'Vazifa nomini yozing', 'Неверная дата': 'Sana noto‘g‘ri', 'Неверное время': 'Vaqt noto‘g‘ri', 'Задача не найдена': 'Vazifa topilmadi', 'Не повторять': 'Takrorlanmasin', 'Каждый день': 'Har kuni', 'Каждую неделю': 'Har hafta', 'Каждый месяц': 'Har oy', 'без срока': 'muddatsiz', 'Что нужно сделать': 'Nima qilish kerak', 'Показать выполненные': 'Bajarilganlarni ko‘rsatish', 'Выполнено': 'Bajarildi', 'Задач нет': 'Vazifa yo‘q', 'Новая задача': 'Yangi vazifa', 'Время': 'Vaqt', 'Повтор': 'Takrorlash', '＋ Добавить': '＋ Qo‘shish', '🔔 Разрешить уведомления': '🔔 Bildirishnomaga ruxsat berish', '📅 Скачать для календаря (.ics)': '📅 Kalendar uchun yuklab olish (.ics)', 'Нет задач со сроком': 'Muddatli vazifa yo‘q', 'Напоминания приходят, пока приложение открыто. Чтобы напоминание сработало при закрытом приложении, добавьте задачи в календарь телефона файлом .ics.': 'Eslatmalar ilova ochiq turganda keladi. Ilova yopiq bo‘lsa ham eslatishi uchun vazifalarni .ics fayli bilan telefon kalendariga qo‘shing.',
    'Учёт денег': 'Pul hisobi', 'Доходы и расходы по месяцам, категории, остаток и выгрузка': 'Oylar bo‘yicha daromad va xarajat, toifalar, qoldiq va yuklab olish', 'Расход': 'Xarajat', 'Доход': 'Daromad', 'Остаток': 'Qoldiq', 'Сумма, сум': 'Summa, so‘m', 'Комментарий': 'Izoh', 'Тип': 'Turi', 'Категория': 'Toifa', 'Месяц': 'Oy', 'Введите сумму больше нуля': 'Noldan katta summa kiriting', 'Расходы по категориям': 'Toifalar bo‘yicha xarajat', 'Удалить запись?': 'Yozuv o‘chirilsinmi?', 'За этот месяц записей нет': 'Bu oyda yozuv yo‘q', '💾 Выгрузить в CSV': '💾 CSV ga yuklash', 'Это учёт, а не платежи: приложение не списывает и не переводит деньги.': 'Bu hisob yuritish, to‘lov emas: ilova pul yechmaydi va o‘tkazmaydi.', 'Продукты': 'Oziq-ovqat', 'Транспорт': 'Transport', 'Жильё и связь': 'Uy-joy va aloqa', 'Материалы': 'Materiallar', 'Зарплата сотрудникам': 'Xodimlar maoshi', 'Налоги': 'Soliqlar', 'Здоровье': 'Sog‘liq', 'Прочее': 'Boshqa', 'Продажи': 'Sotuv', 'Зарплата': 'Maosh', 'Услуги': 'Xizmatlar',
    'Файловый ассистент': 'Fayl yordamchisi', 'Объединить и разделить PDF, достать текст, искать по нескольким файлам': 'PDF birlashtirish va ajratish, matnni olish, bir nechta fayldan qidirish', 'Например: 1-3, 5': 'Masalan: 1-3, 5', 'Слово или фраза': 'So‘z yoki ibora', 'Неверные номера страниц': 'Sahifa raqamlari noto‘g‘ri', 'Укажите номера страниц': 'Sahifa raqamlarini kiriting', 'Не удалось загрузить библиотеку (нужен интернет)': 'Kutubxonani yuklab bo‘lmadi (internet kerak)', 'не удалось открыть PDF (возможно, он защищён паролем)': 'PDF ochilmadi (parol qo‘yilgan bo‘lishi mumkin)', 'Готово: файл сохранён': 'Tayyor: fayl saqlandi', 'Добавьте PDF-файл': 'PDF fayl qo‘shing', 'Добавьте хотя бы два PDF': 'Kamida ikkita PDF qo‘shing', 'Объединяю…': 'Birlashtirilmoqda…', 'Обрабатываю…': 'Ishlanmoqda…', 'Нельзя удалить все страницы': 'Hamma sahifani o‘chirib bo‘lmaydi', 'Сначала добавьте файлы': 'Avval fayl qo‘shing', 'Читаю файл…': 'Fayl o‘qilmoqda…', 'Ищу…': 'Qidirilmoqda…', 'Найдено совпадений': 'Topilgan mosliklar', 'Ничего не найдено': 'Hech narsa topilmadi', 'Выбрать файлы': 'Fayllarni tanlash', 'Номера страниц первого PDF': 'Birinchi PDF sahifa raqamlari', '🔗 Объединить все PDF': '🔗 Hamma PDF ni birlashtirish', '✂️ Взять эти страницы': '✂️ Shu sahifalarni olish', '➖ Убрать эти страницы': '➖ Shu sahifalarni olib tashlash', '🔄 Повернуть': '🔄 Burish', 'Текст из файлов': 'Fayllardan matn', 'Поиск по всем файлам': 'Hamma fayllardan qidirish', '🔍 Найти': '🔍 Topish', '📄 Показать текст': '📄 Matnni ko‘rsatish', '💾 Скачать .txt': '💾 .txt yuklab olish', '🤖 Спросить ИИ-агента': '🤖 AI-agentdan so‘rash', 'Файлы обрабатываются на устройстве. К ИИ они уходят только по кнопке «Спросить ИИ-агента» и после запуска задачи.': 'Fayllar qurilmada ishlanadi. AI ga faqat «AI-agentdan so‘rash» tugmasi bosilib, vazifa ishga tushirilganda yuboriladi.',
    'Анализ таблиц': 'Jadval tahlili', 'Excel и CSV: итоги по столбцам, сводная, фильтр, сортировка, диаграмма': 'Excel va CSV: ustun jamlari, svodka, filtr, saralash, diagramma', 'Или вставьте таблицу из Excel сюда': 'Yoki Excel dan jadvalni shu yerga qo‘ying', 'Не получилось разобрать таблицу: нужна строка заголовков и хотя бы одна строка данных': 'Jadvalni o‘qib bo‘lmadi: sarlavha qatori va kamida bitta ma’lumot qatori kerak', 'Столбец': 'Ustun', 'Строк': 'Qatorlar', 'взяты первые 20 000': 'birinchi 20 000 tasi olindi', 'Фильтр по любому слову': 'Istalgan so‘z bo‘yicha filtr', 'Как в файле': 'Fayldagidek', 'Фильтр': 'Filtr', 'По убыванию': 'Kamayish bo‘yicha', 'Сумма': 'Summa', 'Количество': 'Soni', 'Среднее': 'O‘rtacha', 'Максимум': 'Eng katta', 'Минимум': 'Eng kichik', 'Показано строк': 'Ko‘rsatilgan qatorlar', 'Заполнено': 'To‘ldirilgan', 'Разных значений': 'Turli qiymatlar', 'На диаграмме первые 20 групп, в выгрузке — все': 'Diagrammada birinchi 20 guruh, yuklamada hammasi', 'Сортировать по': 'Saralash', 'Сводная и диаграмма': 'Svodka va diagramma', 'Группировать по': 'Guruhlash', 'Считать по столбцу': 'Qaysi ustun bo‘yicha', 'Что считать': 'Nimani hisoblash', '💾 Таблицу в CSV': '💾 Jadvalni CSV ga', '💾 Сводную в CSV': '💾 Svodkani CSV ga', 'Проанализируй таблицу: главные выводы, странности и что проверить.': 'Jadvalni tahlil qil: asosiy xulosalar, g‘alati joylar va nimani tekshirish kerak.', 'Выбрать Excel или CSV': 'Excel yoki CSV tanlash', 'Разобрать вставленное': 'Qo‘yilgan matnni o‘qish',
    'Редактор и рисунки': 'Tahrirlagich va chizmalar', 'Обрезать, повернуть, поправить цвет, убрать фон, надпись; рисунки и логотипы от ИИ': 'Qirqish, burish, rang to‘g‘rilash, fonni olib tashlash, yozuv; AI chizgan rasm va logotiplar', 'Без обрезки': 'Qirqmasdan', 'Квадрат 1:1': 'Kvadrat 1:1', 'Чёрно-белое': 'Oq-qora', 'Убрать однотонный фон': 'Bir rangli fonni olib tashlash', 'Надпись на картинке': 'Rasmdagi yozuv', 'Не удалось открыть изображение': 'Rasmni ochib bo‘lmadi', '↻ Повернуть': '↻ Burish', '⇋ Отразить': '⇋ Aks ettirish', 'Обрезка': 'Qirqish', 'Яркость': 'Yorqinlik', 'Контраст': 'Kontrast', 'Насыщенность': 'To‘yinganlik', 'Чувствительность удаления фона': 'Fonni olib tashlash sezgirligi', 'Надпись': 'Yozuv', 'Например: логотип пекарни, колос и тёплые цвета': 'Masalan: novvoyxona logotipi, boshoq va iliq ranglar', '🎨 Нарисовать': '🎨 Chizish', '⏹ Остановить': '⏹ To‘xtatish', 'Рисую…': 'Chizilmoqda…', 'ИИ не вернул рисунок, уточните описание': 'AI rasm qaytarmadi, tavsifni aniqlashtiring', 'Остановлено': 'To‘xtatildi', 'Редактор фото': 'Rasm tahrirlagich', 'Выбрать фото': 'Rasm tanlash', 'Рисунки от ИИ': 'AI chizmalari', 'ИИ Claude рисует векторную графику: логотипы, значки, схемы, баннеры. Фотореалистичные картинки он не создаёт: для этого нужен отдельный сервис генерации, он пока не подключён.': 'Claude AI vektor grafika chizadi: logotip, belgi, sxema, banner. Fotorealistik rasm yaratmaydi: buning uchun alohida xizmat kerak, u hali ulanmagan.', 'Что нарисовать': 'Nima chizish',
    'Связь и интеграции': 'Aloqa va ulanishlar', 'Письма и сообщения через ваши приложения и список подключений': 'Ilovalaringiz orqali xat va xabarlar hamda ulanishlar ro‘yxati', 'Напишите текст сообщения': 'Xabar matnini yozing', '✉️ Почта': '✉️ Pochta', '📋 Копировать': '📋 Nusxalash', 'E-mail, телефон или @username': 'E-mail, telefon yoki @username', 'Тема': 'Mavzu', 'Текст сообщения': 'Xabar matni', 'ИИ Claude': 'Claude AI', 'Подключён: ключ на этом устройстве': 'Ulangan: kalit shu qurilmada', 'Не подключён: нужен ваш API-ключ': 'Ulanmagan: API kalitingiz kerak', 'Аккаунт Telegram и синхронизация': 'Telegram akkaunt va sinxronlash', 'Не выполнен вход': 'Kirilmagan', 'Почта, WhatsApp, SMS, Telegram': 'Pochta, WhatsApp, SMS, Telegram', 'Работает: открывается ваше приложение с готовым текстом': 'Ishlaydi: tayyor matn bilan ilovangiz ochiladi', 'Календарь телефона': 'Telefon kalendari', 'Работает: файл .ics из планировщика': 'Ishlaydi: rejalashtirgichdan .ics fayli', 'Работает: чтение и выгрузка файлов': 'Ishlaydi: fayllarni o‘qish va yuklash', 'Открыть': 'Ochish', 'Написать сообщение': 'Xabar yozish', 'Кому': 'Kimga', 'Текст': 'Matn', '🤖 Составить с ИИ': '🤖 AI bilan tuzish', 'Составь вежливое деловое сообщение и подготовь черновик для отправки. О чём:': 'Xushmuomala ish xabarini tuz va yuborish uchun qoralama tayyorla. Mavzu:', 'Приложение ничего не отправляет само: сообщение уходит, только когда вы нажмёте «Отправить» в почте или мессенджере.': 'Ilova o‘zi hech narsa yubormaydi: xabar faqat pochta yoki messenjerda «Yuborish»ni bosganingizda ketadi.', 'Подключения': 'Ulanishlar', 'Пока не подключены: чтение входящей почты, Google Диск и Календарь, автоматическая отправка клиентам. Для них нужен сервер и регистрация приложения в этих сервисах.': 'Hozircha ulanmagan: kiruvchi pochtani o‘qish, Google Disk va Kalendar, mijozlarga avtomatik yuborish. Ular uchun server va shu xizmatlarda ilovani ro‘yxatdan o‘tkazish kerak.',
  });
})();
