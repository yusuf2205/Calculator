(function () {
  const $ = s => document.querySelector(s);
  const CALCS = window.CALCS, CATS = window.CATS;
  const shown = () => CALCS.filter(x => !(window.DUPS || {})[x.id]);   // список без повторов
  const view = $('#view');
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  };

  /* ───── язык ───── */
  /* языки: ru, uz, en. Адрес вида /?lang=en (ссылки со страниц /en/k/) важнее сохранённого выбора */
  const LANGS = ['ru', 'uz', 'en'], NL = (navigator.language || '').toLowerCase(), QL = new URLSearchParams(location.search).get('lang');
  let lang = LANGS.includes(QL) ? QL : store.get('lang') || (NL.startsWith('uz') ? 'uz' : NL.startsWith('en') ? 'en' : 'ru');
  if (LANGS.includes(QL) && store.get('lang') !== QL) store.set('lang', QL);
  const EN_TOK = [[' кг/м', ' kg/m'], [' кг', ' kg'], [' мм', ' mm'], ['(легкая)', '(light)'], ['(обыкновенная)', '(regular)'], ['(усиленная)', '(reinforced)'], ['ГОСТ', 'GOST'], ['Ду ', 'DN '], ['Ру ', 'PN '], ['МПа', 'MPa'], ['(не рекомендуется)', '(not recommended)'], ['с соединительным выступом', 'with raised face'], ['(отверстие ', '(bore '], ['dв', 'd_b'], ['Курс 1 ', 'Rate of 1 '], [' г. ', ' y '], [' мес. ', ' mo '], [' дн.', ' d'], [' нед. ', ' wk '], [' ч ', ' h '], [' мин', ' min'], [' МПа', ' MPa']];
  // динамические подписи (типоразмеры): переводим только единицы и классы труб
  const UZ_TOK = [[' кг/м', ' kg/m'], [' кг', ' kg'], [' мм', ' mm'], ['(легкая)', '(yengil)'], ['(обыкновенная)', '(oddiy)'], ['(усиленная)', '(kuçaytirilgan)'], ['№ ', '№ '], [' г. ', ' yoş '], [' мес. ', ' oy '], [' дн.', ' kun'], [' нед. ', ' hafta '], [' ч ', ' soat '], [' мин', ' daq']];
  const tr = s => {
    if (lang === 'en') {
      if (window.EN && window.EN[s]) return window.EN[s];
      const dm = /^Делим на (\d+)$/.exec(String(s)); if (dm) return 'Divide by ' + dm[1];
      return /[А-Яа-я]/.test(String(s)) ? EN_TOK.reduce((a, [r, u]) => a.split(r).join(u), String(s)) : s;
    }
    if (lang !== 'uz') return s;
    if (window.UZ[s]) return window.UZ[s];
    const dm = /^Делим на (\d+)$/.exec(String(s)); if (dm) return dm[1] + " ga bõlamiz";
    return /кг|мм|\(| мес\.| дн\.| нед\.| ч /.test(String(s)) ? UZ_TOK.reduce((a, [r, u]) => a.split(r).join(u), String(s)) : s;
  };
  /* английский словарь большой: подгружается только тем, кто его выбрал */
  const loadEN = () => new Promise(ok => { const s = document.createElement('script'); s.src = 'i18n-en.js'; s.onload = s.onerror = () => { window.EN = window.EN || {}; ok(); }; document.head.append(s); });
  const NEXT = { ru: 'uz', uz: 'en', en: 'ru' }, LANG_NAME = { ru: 'Русский', uz: 'Õzbekça', en: 'English' };
  const setLang = l => { if (l === 'en' && !window.EN) { loadEN().then(() => setLang(l)); return; } lang = l; store.set('lang', l); document.documentElement.lang = l; $('#lang').textContent = NEXT[l].toUpperCase(); $('#lang').title = LANG_NAME[NEXT[l]]; $('#logo').textContent = '🧮 ' + tr('Калькулятор'); $('#foot').textContent = tr('Работает без интернета · Расчёты метизов и металлов приблизительные (по номинальным размерам)'); setNet(); if ($('#install')) $('#install').textContent = tr('Установить'); if (window.Estimate) window.Estimate.badge(); document.querySelectorAll('[data-tr]').forEach(a => { a.textContent = tr(a.dataset.tr); }); route(); };

  const fmt = (x, d = 6) => {
    if (typeof x !== 'number') return String(x);
    if (!isFinite(x)) return '—';
    return new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ru-RU', { maximumFractionDigits: d }).format(+x.toFixed(d));
  };
  /* разряды при вводе: 1 000 000,5 (в значении хранится число без пробелов) */
  const NB = ' ', SP = /[\s  ]/g;
  const groupNum = str => { const s0 = String(str == null ? '' : str).replace(SP, ''), m = /^(-?)(\d*)([.,]?)(\d*)$/.exec(s0); if (!m) return String(str == null ? '' : str); return m[1] + m[2].replace(/\B(?=(\d{3})+(?!\d))/g, NB) + m[3] + m[4]; };
  const cleanNum = str => String(str == null ? '' : str).replace(SP, '');
  function groupInput(inp, onChange) {
    inp.value = groupNum(inp.value);
    inp.addEventListener('input', () => {
      const v0 = inp.value, caret = inp.selectionStart == null ? v0.length : inp.selectionStart;
      const before = v0.slice(0, caret).replace(SP, '').length, g = groupNum(v0);
      if (g !== v0) {
        inp.value = g; let n = 0, pos = 0;
        while (pos < g.length && n < before) { if (!/[\s  ]/.test(g[pos])) n++; pos++; }
        try { inp.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
      }
      if (onChange) onChange(cleanNum(inp.value));
    });
  }
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  /* ───── безопасный разбор выражений ───── */
  function evalExpr(src) {
    const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/,/g, '.').replace(/\s+/g, '').toLowerCase();
    let i = 0;
    const fail = () => { throw new Error('syntax'); };
    const FN = { sqrt: Math.sqrt, sin: x => Math.sin(x * Math.PI / 180), cos: x => Math.cos(x * Math.PI / 180), tan: x => Math.tan(x * Math.PI / 180), ln: Math.log, log: Math.log10, abs: Math.abs, exp: Math.exp };
    function expr() { let v = term(); while (s[i] === '+' || s[i] === '-') { const o = s[i++], r = term(); v = o === '+' ? v + r : v - r; } return v; }
    function term() { let v = unary(); while (s[i] === '*' || s[i] === '/') { const o = s[i++], r = unary(); v = o === '*' ? v * r : v / r; } return v; }
    function unary() { if (s[i] === '-') { i++; return -unary(); } if (s[i] === '+') { i++; return unary(); } return pow(); }
    function pow() { const b = post(); if (s[i] === '^') { i++; return Math.pow(b, unary()); } return b; }
    function post() { let v = prim(); while (s[i] === '%') { i++; v /= 100; } return v; }
    function prim() {
      if (s[i] === '(') { i++; const v = expr(); if (s[i++] !== ')') fail(); return v; }
      const rest = s.slice(i);
      let m = /^\d*\.?\d+(e[+-]?\d+)?/.exec(rest) || /^\d+\./.exec(rest);
      if (m) { i += m[0].length; return parseFloat(m[0]); }
      m = /^[a-z]+/.exec(rest);
      if (!m) fail();
      i += m[0].length;
      if (m[0] === 'pi') return Math.PI;
      if (m[0] === 'e') return Math.E;
      if (!FN[m[0]] || s[i] !== '(') fail();
      i++; const a = expr(); if (s[i++] !== ')') fail();
      return FN[m[0]](a);
    }
    if (!s) throw new Error('empty');
    const r = expr();
    if (i < s.length) fail();
    return r;
  }

  /* ───── главная ───── */
  /* пользовательский порядок блоков: перетаскивание за значок ⠿, порядок хранится на устройстве */
  const sortByOrder = (arr, ord, idOf) => {
    if (!Array.isArray(ord) || !ord.length) return arr.slice();
    const pos = new Map(ord.map((id, i) => [id, i])), rank = (x, i) => (pos.has(idOf(x)) ? pos.get(idOf(x)) : 1e6 + i);
    return arr.map((x, i) => [x, rank(x, i)]).sort((a, b) => a[1] - b[1]).map(p => p[0]);
  };
  function orderTools(grid, key, itemSel, redraw, quiet) {
    if (grid.querySelectorAll(itemSel).length < 2) return document.createDocumentFragment(); // одну плитку переставлять некуда
    // перестановка без отдельного режима: мышью — потянуть блок; на телефоне — зажать и потянуть. Обычное нажатие открывает блок.
    const bar = el('div', 'orderbar'), hint = el('span', 'orderhint', esc(tr('Блоки можно переставлять: потяните плитку (на телефоне — зажмите и потяните)'))), reset = el('button', 'orderbtn ghost', esc(tr('Сбросить порядок')));
    reset.type = 'button'; reset.hidden = !((store.get(key) || []).length);
    reset.onclick = () => { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } redraw(); };
    if (quiet) { bar.classList.add('quiet'); bar.hidden = reset.hidden; bar.append(reset); } else bar.append(hint, reset);
    grid.querySelectorAll(itemSel).forEach(it => { it.draggable = false; });
    let pend = null, drag = null, suppressUntil = 0;
    const clear = () => { if (pend && pend.timer) clearTimeout(pend.timer); pend = null; };
    const startDrag = () => {
      if (!pend) return;
      drag = pend.item; grid.classList.add('sorting'); drag.classList.add('dragging');
      try { drag.setPointerCapture(pend.id); } catch (er) { /* ignore */ }
      if (navigator.vibrate) try { navigator.vibrate(15); } catch (er) { /* ignore */ }
      clearTimeout(pend.timer);
    };
    grid.addEventListener('dragstart', e => e.preventDefault());
    grid.addEventListener('contextmenu', e => { if ((pend || drag) && e.target.closest(itemSel)) e.preventDefault(); });
    grid.addEventListener('pointerdown', e => {
      if (e.button != null && e.button !== 0) return;
      const it = e.target.closest(itemSel); if (!it || drag) return;
      pend = { item: it, x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType !== 'mouse', timer: null };
      if (pend.touch) pend.timer = setTimeout(startDrag, 380);
    });
    grid.addEventListener('pointermove', e => {
      if (pend && !drag) {
        const d = Math.hypot(e.clientX - pend.x, e.clientY - pend.y);
        if (pend.touch) { if (d > 10) clear(); } else if (d > 6) startDrag();
        return;
      }
      if (!drag) return;
      e.preventDefault();
      const over = document.elementsFromPoint(e.clientX, e.clientY).map(n => n.closest && n.closest(itemSel)).find(n => n && n !== drag && n.parentNode === grid);
      if (over) { const items = [...grid.querySelectorAll(itemSel)]; if (items.indexOf(drag) < items.indexOf(over)) over.after(drag); else over.before(drag); }
      if (e.clientY < 70) window.scrollBy(0, -14); else if (e.clientY > innerHeight - 70) window.scrollBy(0, 14);
    });
    grid.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });
    const end = () => {
      if (drag) {
        drag.classList.remove('dragging'); grid.classList.remove('sorting'); suppressUntil = Date.now() + 450;
        store.set(key, [...grid.querySelectorAll(itemSel)].map(n => n.dataset.id)); reset.hidden = false; bar.hidden = false; drag = null;
      }
      clear();
    };
    grid.addEventListener('pointerup', end); grid.addEventListener('pointercancel', end);
    grid.addEventListener('click', e => { if (Date.now() < suppressUntil) { e.preventDefault(); e.stopPropagation(); } }, true);
    return bar;
  }
  let homeState = { q: '', cat: '' };
  /* «Популярное» на главной: берутся только существующие инструменты */
  const TRENDING = ['percent-of', 'vat', 'num2words', 'loan', 'metal-weight', 'bmi', 'pdf-merge', 'qr-create'];
  /* Ctrl/⌘+K и «/» — к поиску из любого места (кроме полей ввода для «/») */
  const focusSearch = () => { const i = document.querySelector('.hero .search input'); if (!i) return false; i.focus(); i.select(); return true; };
  document.addEventListener('keydown', e => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) || e.target.isContentEditable;
    const k = (e.key || '').toLowerCase();
    if (((e.ctrlKey || e.metaKey) && k === 'k') || (k === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) {
      e.preventDefault();
      if (!focusSearch()) { location.hash = '#/'; setTimeout(focusSearch, 80); }
    }
  });
  const CAT_DESC = {
    pct: 'Процент от числа, НДС, скидка, наценка', text: 'Прописью, латиница и кириллица, шаблоны, документы', fin: 'Кредит, вклад, зарплата, курсы валют',
    metal: 'Вес металлопроката по ГОСТ, трубы, листы', fast: 'Болты, гайки, шайбы, заклёпки, штифты', build: 'Бетон, кирпич, плитка, краска, обои, кровля',
    dev: 'JSON, Base64, UUID, хэши, пароли, регулярные выражения', ai: 'Агент, чат, Text Assistant, автоматизации', work: 'Задачи, деньги, файлы, таблицы, рисунки, связь', pdf: 'Объединить, сжать, конвертировать, подписать, защитить', qr: 'QR: создать и отсканировать. Штрихкоды для товаров', media: 'Фото, сканер, конвертеры файлов', math: 'Дроби, уравнения, корни, системы счисления', geo: 'Площадь, объём, теорема Пифагора', unit: 'Длина, масса, температура, площадь', life: 'Даты, ИМТ и другие расчёты', it: 'Конфигуратор ПК, ИБП, сеть, диски', test: 'Тесты для ноутбука, компьютера и телефона',
  };
  /* разделы на главной, собранные по смыслу */
  const GROUPS = [['docs', 'Документы и ИИ', ['pdf', 'qr', 'ai', 'media', 'work']], ['calc', 'Расчёты', ['pct', 'text', 'fin', 'math', 'geo', 'unit', 'life']], ['build', 'Стройка и металл', ['build', 'metal', 'fast']], ['tech', 'Техника', ['it', 'dev', 'test']]];
  /* ───── избранное и недавние ───── */
  const list = k => { const v = store.get(k); return Array.isArray(v) ? v : []; };
  const byId = ids => ids.map(id => CALCS.find(c => c.id === id)).filter(Boolean);
  let missTimer = 0;
  const isFav = id => list('fav:v1').includes(id);
  const toggleFav = id => { const f = list('fav:v1'); store.set('fav:v1', f.includes(id) ? f.filter(x => x !== id) : [id, ...f].slice(0, 40)); return isFav(id); };
  const remember = id => store.set('recent:v1', [id, ...list('recent:v1').filter(x => x !== id)].slice(0, 12));
  function favButton(id) {
    const b = el('button', 'favbtn');
    const paint = () => { const on = isFav(id); b.textContent = on ? '★' : '☆'; b.classList.toggle('on', on); b.title = tr(on ? 'Убрать из избранного' : 'Добавить в избранное'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', b.title); };
    b.type = 'button'; b.onclick = () => { const on = toggleFav(id); if (on) hit('fav'); toast(tr(on ? 'Добавлено в избранное' : 'Убрано из избранного')); paint(); }; paint();
    return b;
  }
  const iconOf = (c, cat) => (window.CALC_ICONS || {})[c.id] || cat.icon;
  function card(x) {
    const cat = CATS.find(c => c.id === x.cat) || {};
    const a = el('a', 'card', `<span class="cico" aria-hidden="true">${iconOf(x, cat)}</span><span class="ctx"><b>${esc(tr(x.title))}</b><small>${esc(tr(x.desc))}</small></span>`);
    a.href = '#/' + x.id; a.dataset.id = x.id; a.style.setProperty('--c', cat.color); return a;
  }
  function quickBlock(parent) {
    const box = el('div', 'quickbox'); parent.prepend(box); drawQuick(box);
  }
  /* cleared: список «Недавние» до очистки, пока его ещё можно вернуть */
  function drawQuick(box, cleared) {
    box.innerHTML = '';
    const favs = byId(list('fav:v1')), recent = byId(list('recent:v1').filter(id => !isFav(id))).slice(0, 6);
    const chips = (title, items) => {
      const g = el('div', 'quick'); items.forEach(x => { const cat = CATS.find(c => c.id === x.cat) || {}, a = el('a', '', `<span aria-hidden="true">${iconOf(x, cat)}</span><b>${esc(tr(x.title))}</b>`); a.href = '#/' + x.id; a.style.setProperty('--c', cat.color); g.append(a); });
      box.append(el('h2', 'cat plain', esc(title)), g);
    };
    if (favs.length) chips('⭐ ' + tr('Избранное'), favs);
    if (recent.length) {
      chips('🕘 ' + tr('Недавние'), recent);
      const wipe = el('button', 'quickclear', '✕ ' + esc(tr('Очистить'))); wipe.type = 'button'; wipe.title = tr('Очистить недавние'); wipe.setAttribute('aria-label', wipe.title);
      wipe.onclick = () => { const was = list('recent:v1'); store.set('recent:v1', []); drawQuick(box, was); };
      box.lastChild.previousSibling.append(wipe);
    }
    if (!favs.length && recent.length) box.append(el('p', 'orderhint homehint', esc(tr('Нажмите ☆ на странице инструмента, чтобы он всегда был здесь'))));
    if (cleared) {
      const note = el('p', 'orderhint quickundo', esc(tr('Список «Недавние» очищен')) + ' '), back = el('button', 'quickclear', '↩ ' + esc(tr('Вернуть'))); back.type = 'button';
      back.onclick = () => { store.set('recent:v1', cleared); drawQuick(box); };
      note.append(back); box.append(note);
    }
  }

  function home(catId) {
    const cur = catId ? CATS.find(c => c.id === catId) : null;
    document.title = tr(cur ? cur.name : 'Калькулятор — все расчёты') + (cur ? ' — ' + tr('Калькулятор') : '');
    view.innerHTML = '';
    const hero = el('section', 'hero');
    hero.innerHTML = cur
      ? `<h1>${tr('Все расчёты в одном приложении')}</h1><p>${tr('Проценты, суммы прописью, налоги, кредиты, металлы и метизы — в сумах')}</p>`
      : `<h1>${tr('Быстрые онлайн-инструменты и расчёты')}</h1><p>${tr('Калькуляторы, PDF, QR, конвертеры и утилиты — прямо на вашем устройстве, без регистрации')}</p>`;
    const input = el('input'); input.type = 'search'; input.placeholder = tr('Поиск: проценты, вес трубы, болт…'); input.value = homeState.q;
    const sb = el('div', 'search'); sb.append(el('span', 'mag', '⌕'), input);
    if (!cur) sb.append(el('kbd', 'kbdhint', /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘K' : 'Ctrl K'));
    hero.append(sb);
    if (!cur) {
      /* популярное: показываем только то, что есть в каталоге */
      const hot = byId(TRENDING);
      if (hot.length) {
        const row = el('div', 'trend', `<span>${esc(tr('Популярное'))}</span>`);
        hot.forEach(x => { const cat = CATS.find(c => c.id === x.cat) || {}, a = el('a', '', `<i aria-hidden="true">${iconOf(x, cat)}</i><b>${esc(tr(x.title))}</b>`); a.href = '#/' + x.id; row.append(a); });
        hero.append(row);
      }
      hero.append(el('p', 'herostat', [`<b>${shown().length}</b> ${esc(tr('инструментов'))}`, `<b>${CATS.length}</b> ${esc(tr('разделов'))}`, esc(tr('на устройстве')), esc(tr('без регистрации'))].map(x => `<span>${x}</span>`).join('')));
    }
    const acts = el('div', 'heroacts'), agent = el('a', 'askbtn', '🤖 ' + esc(tr('ИИ-агент'))), ask = el('button', 'askbtn', '✨ ' + esc(tr('Описать задачу или вставить скриншот')));
    agent.href = '#/ai-agent'; ask.type = 'button'; ask.onclick = () => window.openAgent && window.openAgent();
    if (window.AIAgent) acts.append(agent); acts.append(ask); hero.append(acts);
    view.append(hero); watchHero(hero);
    const desk = el('div', 'desk'); if (!cur) view.append(desk);
    const drawDesk = () => { desk.hidden = !!input.value.trim(); };
    if (!cur) { quickBlock(desk); if (window.AIAgent) todayBlock(desk); }
    const area = el('div', 'homearea'); view.append(area);
    const draw = () => {
      homeState.q = input.value;
      area.innerHTML = '';
      const ql = input.value.trim().toLowerCase();
      if (!ql && !cur) {
        // категории по группам
        const known = GROUPS.flatMap(g => g[2]), groups = [...GROUPS, ['other', 'Другое', CATS.map(c => c.id).filter(id => !known.includes(id))]];
        groups.forEach(([gid, name, ids]) => {
          const list = ids.map(id => CATS.find(c => c.id === id)).filter(c => c && shown().some(x => x.cat === c.id));
          if (!list.length) return;
          const key = 'order:cats:' + gid, g = el('div', 'tiles slim');
          sortByOrder(list, store.get(key) || store.get('order:cats'), c => c.id).forEach(c => {
            const n = shown().filter(x => x.cat === c.id).length;
            const a = el('a', 'tile', `<span class="ico" style="--c:${c.color}">${c.icon}</span><span class="tx"><b>${esc(tr(c.name))}</b><small>${esc(tr(CAT_DESC[c.id] || ''))}</small></span><em>${n}</em>`);
            a.href = '#/c/' + c.id; a.dataset.id = c.id; a.style.setProperty('--c', c.color); g.append(a);
          });
          area.append(el('h2', 'cat plain', esc(tr(name))), g, orderTools(g, key, '.tile', draw, true));
        });
        area.append(el('p', 'orderhint homehint', esc(tr('Блоки можно переставлять: потяните плитку (на телефоне — зажмите и потяните)'))));
        /* все инструменты одним списком с фильтром по разделу */
        const catsWith = CATS.filter(c => shown().some(x => x.cat === c.id));
        if (homeState.cat && !catsWith.some(c => c.id === homeState.cat)) homeState.cat = '';
        const all = el('section', 'allsec'), bar = el('div', 'chips allbar'), grid = el('div', 'catlist');
        const paint = () => {
          grid.innerHTML = '';
          catsWith.filter(c => !homeState.cat || c.id === homeState.cat).forEach(c => {
            const tools = shown().filter(x => x.cat === c.id), g = el('div', 'grid'), h = el('div', 'cathead');
            h.innerHTML = `<h3><span class="ico" style="--c:${c.color}" aria-hidden="true">${c.icon}</span>${esc(tr(c.name))}<em>${tools.length}</em></h3><a href="#/c/${c.id}">${esc(tr('Смотреть раздел'))} →</a>`;
            tools.forEach(x => g.append(card(x))); grid.append(h, g);
          });
          bar.querySelectorAll('.chip').forEach(b => b.classList.toggle('on', (b.dataset.cat || '') === (homeState.cat || '')));
        };
        const chip = (id, label) => { const b = el('button', 'chip', esc(label)); b.type = 'button'; b.dataset.cat = id; b.onclick = () => { homeState.cat = id; paint(); }; const c = CATS.find(x => x.id === id); if (c) b.style.setProperty('--c', c.color); bar.append(b); };
        chip('', tr('Все'));
        catsWith.forEach(c => chip(c.id, tr(c.name)));
        all.append(el('h2', 'cat plain', `${esc(tr('Все инструменты'))}<em>${shown().length}</em>`), bar, grid);
        area.append(all); paint();
        /* приватность: только то, что действительно так работает */
        area.append(el('section', 'privband', `<h2>${esc(tr('Работает на вашем устройстве'))}</h2><p>${esc(tr('Расчёты, PDF, QR-коды и обработка фото выполняются в браузере: файлы и данные не отправляются на сервер. Инструменты с ИИ — отдельные: им нужна передача текста, об этом сказано на их страницах.'))}</p><ul><li><b>${shown().length}</b><span>${esc(tr('инструментов'))}</span></li><li><b>0</b><span>${esc(tr('файлов загружается на сервер при работе с PDF и фото'))}</span></li><li><b>0</b><span>${esc(tr('регистраций для расчётов'))}</span></li><li><b>0 ${esc(tr('сум'))}</b><span>${esc(tr('стоимость использования'))}</span></li></ul><p class="privlinks"><a href="/privacy">${esc(tr('Конфиденциальность'))}</a> · <a href="/about">${esc(tr('О проекте'))}</a> · <a href="/terms">${esc(tr('Условия'))}</a> · <a href="/data-deletion">${esc(tr('Удаление данных'))}</a> · <a href="/contact">${esc(tr('Контакты'))}</a></p>`));
        return;
      }
      if (!ql && cur) {
        const back = el('a', 'back', tr('← Все категории')); back.href = '#/';
        area.append(back, el('h2', 'cat', `<span class="ico" style="--c:${cur.color}">${cur.icon}</span>${esc(tr(cur.name))}<em>${shown().filter(x => x.cat === cur.id).length}</em>`));
      }
      if (ql) {
        // поиск по смыслу: самое подходящее сверху
        const found = window.Search.find(shown(), input.value, tr);
        clearTimeout(missTimer); if (!found.length && ql.length > 2) missTimer = setTimeout(() => hit('search_miss'), 1500); // сам запрос не передаётся
        if (!found.length) { const p = el('p', 'empty', esc(tr('Ничего не найдено')) + ' '); const a = el('a', '', esc(tr('Чего не хватает? Напишите нам'))); a.href = '#/feedback'; p.append(el('br'), a); area.append(p); return; }
        const g = el('div', 'grid'); found.forEach(x => g.append(card(x)));
        area.append(el('h2', 'cat plain', esc(tr('Найдено')) + ' · ' + found.length), g);
        return;
      }
      const items = shown().filter(x => x.cat === cur.id), g = el('div', 'grid');
      sortByOrder(items, store.get('order:calcs:' + cur.id), x => x.id).forEach(x => g.append(card(x)));
      area.append(orderTools(g, 'order:calcs:' + cur.id, '.card', draw), g);
    };
    input.oninput = () => { draw(); drawDesk(); }; input.onkeydown = e => { if (e.key !== 'Enter') return; const first = input.value.trim() && area.querySelector('.card'); if (first) location.hash = first.getAttribute('href'); }; draw(); drawDesk();
  }

  /* на главной: то, что требует внимания сегодня */
  function todayBlock(box) {
    const ag = window.AIAgent, W = window.Work;
    const due = W.dueTasks(), next = W.sortTasks(W.tasks()).filter(t => !t.done).slice(0, 3), month = W.records(W.iso(new Date()).slice(0, 7)), news = ag.autos().filter(a => a.changed);
    if (!next.length && !month.length && !news.length) return;
    const today = el('div', 'today');
    const tile = (href, title, body) => { const a = el('a', '', `<small>${esc(title)}</small>${body}`); a.href = href; today.append(a); };
    if (next.length) tile('#/wk-tasks', tr('Ближайшие задачи') + (due.length ? ' · ' + tr('пора') + ': ' + due.length : ''), next.map(t => `<div>${due.some(d => d.id === t.id) ? '⏰ ' : ''}${esc(t.title)}</div>`).join(''));
    if (month.length) { const t = W.totals(month); tile('#/wk-money', tr('Остаток за месяц'), `<b>${esc(W.money(t.balance))}</b><div>+ ${esc(W.money(t.in))} · − ${esc(W.money(t.out))}</div>`); }
    if (news.length) tile('#/ai-auto', tr('Есть изменения'), news.slice(0, 3).map(a => `<div>🔔 ${esc(a.title)}</div>`).join(''));
    box.append(today);
  }
  const drawFab = () => { const f = $('#fab'); if (!f) return; f.hidden = !window.AIAgent || /^#\/ai-(agent|chat)$/.test(location.hash); f.querySelector('b').textContent = tr('ИИ-агент'); };

  /* в верхнем блоке своя кнопка агента: плавающая прячется, пока блок виден, и не закрывает кнопки */
  let heroSeen = null;
  function watchHero(hero) {
    const f = $('#fab'); if (heroSeen) heroSeen.disconnect(); heroSeen = null; if (!f) return; f.classList.remove('away');
    if (!hero || !window.AIAgent || !window.IntersectionObserver) return;
    heroSeen = new IntersectionObserver(es => f.classList.toggle('away', es[es.length - 1].isIntersecting), { rootMargin: '-60px 0px 0px 0px' });
    heroSeen.observe(hero);
  }

  /* кнопки приложения: значок в начале подписи выносится в квадратик, удаление и очистка выделяются красным. Делается в одном месте для всех разделов */
  const BTNS = '.pcbtn,.estbtn,.orderbtn', LEAD = /^\s*((?:\p{Extended_Pictographic}|[＋✓✕▶⏵⏸⏹↩↶↻➤⬇⬆])(?:\uFE0F|\u200D\p{Extended_Pictographic})*)(?=\s*\S)/u;
  function dressButton(b) {
    const t = b.firstChild; if (!t || t.nodeType !== 3) return;
    const m = LEAD.exec(t.nodeValue); if (!m) return;
    const i = document.createElement('i'); i.className = 'bi'; i.textContent = m[1]; t.nodeValue = t.nodeValue.slice(m[0].length); b.insertBefore(i, t);
    b.classList.toggle('bad', !b.classList.contains('pr') && /^(🗑|🧹|✕|❌)/u.test(m[1]));
  }
  if (window.MutationObserver) new MutationObserver(list => list.forEach(m => {
    if (m.target.matches && m.target.matches(BTNS)) dressButton(m.target);
    m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; if (n.matches(BTNS)) dressButton(n); n.querySelectorAll(BTNS).forEach(dressButton); });
  })).observe(document.body, { childList: true, subtree: true });

  window.UZ['Смотреть раздел'] = window.UZ['Смотреть раздел'] || 'Bõlimni kõriş';

  /* раздел ещё не загружен: подключаем и открываем */
  function loadTool(c) {
    const p = el('p', 'empty', esc(tr('Загружаю раздел…'))); view.append(p);
    window.LAZY.load(c.lazy).then(() => { if (location.hash === '#/' + c.id) route(); }, () => {
      if (!p.isConnected) return;
      p.textContent = '⚠ ' + tr('Не удалось загрузить раздел. Проверьте интернет.') + ' ';
      const b = el('button', 'pcbtn pr', esc(tr('Повторить'))); b.type = 'button'; b.onclick = () => route(); p.append(el('br'), b);
    });
  }

  /* ───── страница калькулятора ───── */
  function openCalc(c) {
    document.title = tr(c.title) + ' — ' + tr('Калькулятор');
    view.innerHTML = '';
    const cat = CATS.find(x => x.id === c.cat);
    const back = el('a', 'back', '← ' + esc(tr(cat.name))); back.href = '#/c/' + c.cat;
    const head = el('div', 'head');
    head.innerHTML = `<span class="ico big" style="--c:${cat.color}" aria-hidden="true">${(window.CALC_ICONS || {})[c.id] || cat.icon}</span><div><h1>${esc(tr(c.title))}</h1><p class="sub">${esc(tr(c.desc))}</p></div>`;
    head.append(favButton(c.id));
    view.append(back, head);
    if (c.lazy) return loadTool(c);
    remember(c.id);
    const wrap = el('div', 'wrap'), box = el('div', 'panel');
    wrap.append(box); view.append(wrap);
    if (c.custom === 'pcbuild' && window.PCBuild) { wrap.remove(); return window.PCBuild.open(view); }
    if (c.custom === 'basic') return basic(box);
    if (c.custom === 'devtest' && window.DevTests) return window.DevTests.open(c.id, box);
    if (c.custom === 'tool' && window.Tools) return window.Tools.open(c.id, box);
    if (c.id === 'num2words' && window.Amount) { wrap.remove(); leaveKey = 'v2:' + c.id; return window.Amount.open(view, store.get('v2:' + c.id) || {}); }

    const vals = store.get('v2:' + c.id) || {};
    leaveKey = 'v2:' + c.id;
    const dgBox = el('div', 'dgbox'), form = el('div', 'form'), out = el('div', 'out');
    const outBox = el('div', 'panel outpanel'); outBox.append(out);
    box.append(dgBox, form); wrap.append(outBox);
    const exBox = el('section', 'explain');
    /* история расчётов этого калькулятора */
    const HK = 'hist2:' + c.id, histSec = el('section', 'histsec');
    let hist = store.get(HK) || [], histTimer = null;
    const inputsText = () => getFields().map(f => {
      const raw = vals[f.id]; if (raw == null || String(raw).trim() === '') return null;
      let txt = f.type === 'number' ? groupNum(raw) : String(raw);
      if (f.type === 'select') { const opts = typeof f.options === 'function' ? f.options(vals) : f.options; const o = opts.find(x => String(x[0]) === String(raw)); txt = o ? tr(o[1]) : txt; }
      return tr(f.label).replace(/,.*$/, '').replace(/\s*\(.*$/, '') + ': ' + txt.split(' — ')[0];
    }).filter(Boolean).slice(0, 5).join(' · ');
    function drawHist() {
      histSec.innerHTML = ''; if (!hist.length) { histSec.hidden = true; return; } histSec.hidden = false;
      const det = el('details'); det.open = store.get('histOpen') !== false; det.addEventListener('toggle', () => store.set('histOpen', det.open));
      det.append(el('summary', '', esc(tr('История расчётов')) + ' <em>' + hist.length + '</em>'));
      hist.forEach((h, i) => {
        const row = el('div', 'hrow');
        const d = new Date(h.t), when = d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'ru-RU', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString(lang === 'en' ? 'en-GB' : 'ru-RU', { hour: '2-digit', minute: '2-digit' });
        const b = el('button', 'hmain', `<span class="hw">${esc(when)}</span><span class="hi">${esc(h.i)}</span><b>${esc(h.r)}</b>`); b.type = 'button'; b.title = tr('Открыть эти значения');
        b.onclick = () => { Object.keys(vals).forEach(k => delete vals[k]); Object.assign(vals, h.v); build(); calc(true); window.scrollTo({ top: 0, behavior: 'smooth' }); };
        const x = el('button', 'hdel', '✕'); x.type = 'button'; x.title = tr('Удалить'); x.onclick = () => { hist.splice(i, 1); store.set(HK, hist); drawHist(); };
        row.append(b, x); det.append(row);
      });
      const clr = el('button', 'hclear', esc(tr('Очистить историю'))); clr.type = 'button'; clr.onclick = () => { hist = []; store.set(HK, hist); drawHist(); };
      det.append(clr); histSec.append(det);
    }
    function recordHist(res) {
      clearTimeout(histTimer);
      histTimer = setTimeout(() => {
        const main = res.find(r => r.main && !r.steps) || res.find(r => !r.steps); if (!main) return;
        const snap = JSON.parse(JSON.stringify(vals)), key = JSON.stringify(snap);
        if (hist.length && JSON.stringify(hist[0].v) === key) return;
        const r = (typeof main.v === 'number' ? fmt(main.v, main.d ?? 6) : String(main.v)) + (main.u ? ' ' + tr(main.u) : '');
        hist.unshift({ t: Date.now(), v: snap, i: inputsText(), r: tr(main.l) + ' = ' + r });
        hist.length = Math.min(hist.length, 20); store.set(HK, hist); drawHist();
      }, 2000);
    }
    view.append(exBox, histSec); drawHist();
    const visualKey = () => { try { return c.visual ? c.visual(vals) : c.id; } catch (e) { return c.id; } };
    let lastKey = null;
    function paintVisual() {
      const key = visualKey(); if (key === lastKey) return; lastKey = key;
      const svg = window.DIAGRAMS && window.DIAGRAMS[key];
      dgBox.innerHTML = svg ? svg.replace(/>([^<>]*[А-Яа-я][^<>]*)</g, (m, t) => '>' + tr(t) + '<') : '';
      exBox.innerHTML = '';
      const ex = window.EXPLAIN && window.EXPLAIN[key];
      if (!ex) return;
      const det = el('details'); det.open = store.get('explainOpen') !== false;
      det.addEventListener('toggle', () => store.set('explainOpen', det.open));
      det.append(el('summary', '', esc(tr('Подробное объяснение расчёта'))));
      const body = el('div', 'body');
      if (ex.legend && ex.legend.length) body.append(el('div', 'legend', ex.legend.map(([a, b]) => '<b>' + esc(a) + '</b><span>' + esc(tr(b)) + '</span>').join('')));
      (ex.sections || []).forEach((s, i) => body.append(el('div', '', '<h3><span class="n">' + (i + 1) + '</span>' + esc(tr(s.h)) + '</h3>' + (s.p ? '<p>' + esc(tr(s.p)) + '</p>' : '') + (s.f ? '<div class="fx">' + esc(tr(s.f)) + '</div>' : ''))));
      (ex.notes || []).forEach(n => body.append(el('div', 'note', esc(tr(n)))));
      det.append(body); exBox.append(det);
    }

    const getFields = () => typeof c.fields === 'function' ? c.fields(vals) : c.fields;

    function build() {
      form.innerHTML = '';
      getFields().forEach(f => {
        const wrapf = el('label', 'field'); wrapf.append(el('span', '', esc(tr(f.label))));
        let inp;
        if (f.type === 'select') {
          const opts = typeof f.options === 'function' ? f.options(vals) : f.options;
          if (!opts.some(o => String(o[0]) === String(vals[f.id]))) {
            const d = opts.find(o => String(o[0]) === String(f.def));
            vals[f.id] = String((d || opts[f.idx || 0])[0]);
          }
          inp = el('select');
          opts.forEach(([k, n]) => { const o = el('option', '', esc(tr(n))); o.value = k; inp.append(o); });
          inp.value = vals[f.id];
          inp.onchange = () => { vals[f.id] = inp.value; if (f.re) build(); calc(); };
        } else {
          if (vals[f.id] === undefined) vals[f.id] = f.type === 'date' ? (f.def || '') : '';
          inp = el('input');
          if (f.type === 'number' || f.group) { inp.type = 'text'; inp.inputMode = 'decimal'; inp.autocomplete = 'off'; }
          else inp.type = f.type === 'date' ? 'date' : 'text';
          if (f.ph) inp.placeholder = typeof f.ph === 'function' ? f.ph(vals) : f.ph;
          else if (f.type !== 'date' && f.def !== '' && f.def != null) inp.placeholder = tr('Например') + ': ' + (f.type === 'number' && isFinite(+f.def) ? fmt(+f.def) : f.group ? groupNum(String(f.def).replace('.', ',')) : f.def);
          inp.value = vals[f.id];
          if (f.type === 'number' || f.group) groupInput(inp, c0 => { vals[f.id] = c0; calc(); }); else inp.oninput = () => { vals[f.id] = inp.value; calc(); };
          inp.onfocus = () => { if (f.type === 'number') inp.select(); };
        }
        wrapf.append(inp); form.append(wrapf);
      });
    }

    function calc(fromHist) {
      store.set('v2:' + c.id, vals);
      paintVisual();
      out.innerHTML = '';
      const pv = {}; let missing = false;
      getFields().forEach(f => {
        const raw = String(vals[f.id] ?? '');
        if (f.type === 'number') {
          const s = raw.replace(/\s/g, '').replace(',', '.');
          if (s === '') { if (f.emptyAs !== undefined) pv[f.id] = f.emptyAs; else if (f.blank) pv[f.id] = NaN; else if (f.opt) pv[f.id] = 0; else missing = true; }
          else { const n = Number(s); if (isNaN(n)) missing = true; else pv[f.id] = n; }
        } else {
          if (raw === '' && !f.opt) missing = true;
          pv[f.id] = raw;
        }
      });
      if (missing) { out.append(el('p', 'hint', tr('Введите значения — результат появится здесь'))); return; }
      let res;
      try { res = c.compute(pv); } catch (e) { res = { error: 'Не удалось вычислить' }; }
      if (!Array.isArray(res)) { out.append(el('p', 'err', esc(tr(res.error)))); return; }
      res.forEach(r => {
        if (r.steps) return;
        const val = fmt(r.v, r.d ?? 6);
        const long = typeof r.v === 'string' && r.v.length > 24;
        const row = el('button', 'res' + (r.main ? ' main' : '') + (long ? ' long' : ''));
        row.title = tr('Нажмите, чтобы скопировать');
        row.innerHTML = `<span class="l">${esc(tr(r.l))}</span><span class="v">${esc(typeof r.v === 'string' ? tr(val) : val)}${r.u ? ' <i>' + esc(tr(r.u)) + '</i>' : ''}</span>`;
        row.onclick = () => {
          if (val === '') return;
          const txt = typeof r.v === 'string' ? val : val.replace(/\s/g, '').replace(',', '.');
          navigator.clipboard?.writeText(txt).then(() => toast(tr('Скопировано: ') + (txt.length > 40 ? txt.slice(0, 40) + '…' : txt))).catch(() => { });
        };
        out.append(row);
      });
      if (window.Estimate) window.Estimate.bar(out, c, vals);
      if (!fromHist) recordHist(res);
      const steps = res.find(r => r.steps);
      if (steps && steps.steps.length) {
        const box = el('details', 'steps'); box.open = store.get('stepsOpen') !== false;
        box.addEventListener('toggle', () => store.set('stepsOpen', box.open));
        box.append(el('summary', '', esc(tr('Как посчитано'))));
        steps.steps.forEach((s, i) => {
          const line = el('div', 'step');
          const parts = [s.f ? `<span class="f">${esc(tr(s.f))}</span>` : '', s.n ? `<span class="n">${esc(s.n)}</span>` : ''].filter(Boolean);
          line.innerHTML = `<div class="sl"><b>${i + 1}.</b> ${esc(tr(s.l))}</div>${parts.length ? `<div class="sf">= ${parts.join(' = ')}</div>` : ''}<div class="sv">${s.f || s.n ? '= ' : ''}<b>${esc(s.v)}</b>${s.u ? ' ' + esc(tr(s.u)) : ''}</div>`;
          box.append(line);
        });
        out.append(box);
      }
    }
    build(); calc();
  }

  /* ───── обычный / инженерный калькулятор ───── */
  function basic(box) {
    box.classList.add('calcpanel');
    const hist = store.get('hist') || [];
    const disp = el('input', 'disp'); disp.type = 'text'; disp.placeholder = '0'; disp.autocomplete = 'off'; disp.spellcheck = false; disp.inputMode = 'none';
    const live = el('div', 'live');
    const keys = [
      ['C', 'fn'], ['(', 'fn'], [')', 'fn'], ['⌫', 'fn'], ['÷', 'op'],
      ['sqrt(', 'fn', '√'], ['7'], ['8'], ['9'], ['×', 'op'],
      ['^', 'fn'], ['4'], ['5'], ['6'], ['−', 'op'],
      ['%', 'fn'], ['1'], ['2'], ['3'], ['+', 'op'],
      ['pi', 'fn', 'π'], ['0'], [',', ''], ['ans', 'fn', 'Ans'], ['=', 'eq'],
    ];
    const eng = ['sin(', 'cos(', 'tan(', 'ln(', 'log(', 'abs('];
    const pad = el('div', 'pad'), engBar = el('div', 'engbar');
    eng.forEach(k => { const b = el('button', 'key fn', k.replace('(', '')); b.onclick = () => ins(k); engBar.append(b); });
    let ans = '';
    keys.forEach(([k, cl, label]) => {
      const b = el('button', 'key ' + (cl || ''), label || k);
      b.onclick = () => {
        if (k === 'C') disp.value = ''; else if (k === '⌫') disp.value = disp.value.slice(0, -1);
        else if (k === '=') equals(); else if (k === 'ans') ins(ans); else ins(k);
        update();
      };
      pad.append(b);
    });
    const histBox = el('div', 'hist');
    const fmtExpr = str => str.replace(/(\d[\d\s  ]*)([.,]\d*)?/g, (m, i, f) => groupNum(i.replace(SP, '')) + (f || ''));
    function reformat() {
      const v0 = disp.value, caret = disp.selectionStart == null ? v0.length : disp.selectionStart, atEnd = caret >= v0.length;
      const before = v0.slice(0, caret).replace(SP, '').length, g = fmtExpr(v0);
      if (g === v0) return;
      disp.value = g;
      if (!atEnd) { let n = 0, pos = 0; while (pos < g.length && n < before) { if (!SP.test(g[pos])) n++; SP.lastIndex = 0; pos++; } try { disp.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } }
    }
    function ins(t) { disp.value += t; update(); }
    function update() {
      reformat();
      try { const r = evalExpr(disp.value); live.textContent = isFinite(r) ? '= ' + fmt(r, 10) : ''; } catch { live.textContent = ''; }
    }
    function equals() {
      try {
        const r = evalExpr(disp.value);
        if (!isFinite(r)) throw 0;
        hist.unshift(`${disp.value} = ${fmt(r, 10)}`); hist.length = Math.min(hist.length, 15); store.set('hist', hist);
        ans = String(+r.toPrecision(14)); disp.value = ans.replace('.', ','); reformat(); drawHist();
      } catch { live.textContent = tr('Ошибка'); }
    }
    function drawHist() {
      histBox.innerHTML = '';
      hist.forEach(h => { const d = el('div', 'h', esc(h)); d.onclick = () => { disp.value = h.split(' = ')[1].replace(/\s/g, ''); update(); }; histBox.append(d); });
    }
    disp.oninput = update;
    disp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); equals(); } };
    // на телефоне системную клавиатуру не показываем; на ПК печатать можно
    if (matchMedia('(hover:hover)').matches) { disp.inputMode = 'text'; disp.focus(); }
    box.append(disp, live, engBar, pad, histBox);
    drawHist();
  }

  function toast(t) {
    const d = el('div', 'toast', esc(t)); document.body.append(d); setTimeout(() => d.classList.add('show'), 10);
    setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 300); }, 1600);
  }

  /* ───── API для помощника: применить значения, предпросмотр результата, открыть калькулятор ───── */
  const fieldsOf = (c, vals) => typeof c.fields === 'function' ? c.fields(vals) : c.fields;
  function normalizeSelects(c, vals) {
    fieldsOf(c, vals).forEach(f => {
      if (f.type === 'select') {
        const opts = typeof f.options === 'function' ? f.options(vals) : f.options;
        if (!opts.some(o => String(o[0]) === String(vals[f.id]))) { const d = opts.find(o => String(o[0]) === String(f.def)); vals[f.id] = String((d || opts[f.idx || 0])[0]); }
      } else if (f.type === 'date' && vals[f.id] === undefined) vals[f.id] = f.def || '';
    });
  }
  const normLabel = s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[№\s]/g, '').replace(/[×х*]/g, 'x').replace(/,/g, '.');
  function matchOption(opts, raw) {
    const r = String(raw).trim();
    let o = opts.find(x => String(x[0]) === r); if (o) return String(o[0]);
    const q = normLabel(r); if (!q) return null;
    o = opts.find(x => normLabel(x[1]) === q) || opts.find(x => normLabel(x[1]).startsWith(q)) || opts.find(x => normLabel(tr(x[1])).startsWith(q)) || opts.find(x => normLabel(x[1]).includes(q));
    return o ? String(o[0]) : null;
  }
  function applyValues(c, input) {
    const vals = {}, pend = { ...input }, applied = [];
    for (let pass = 0; pass < 24 && Object.keys(pend).length; pass++) {
      normalizeSelects(c, vals);
      let progressed = false;
      for (const f of fieldsOf(c, vals)) {
        if (!(f.id in pend)) continue;
        const raw = pend[f.id]; delete pend[f.id]; progressed = true;
        if (f.type === 'select') {
          const opts = typeof f.options === 'function' ? f.options(vals) : f.options, m = matchOption(opts, raw);
          if (m != null) { vals[f.id] = m; applied.push({ id: f.id, label: f.label, text: opts.find(o => String(o[0]) === m)[1] }); }
          break;
        }
        vals[f.id] = String(raw).replace(',', '.'); applied.push({ id: f.id, label: f.label, text: vals[f.id] });
      }
      if (!progressed) break;
    }
    normalizeSelects(c, vals);
    return { vals, applied, ignored: Object.keys(pend) };
  }
  function preview(c, vals) {
    const pv = {}, missing = [];
    fieldsOf(c, vals).forEach(f => {
      const raw = String(vals[f.id] ?? '');
      if (f.type === 'number') {
        const s = raw.replace(/\s/g, '').replace(',', '.');
        if (s === '') { if (f.emptyAs !== undefined) pv[f.id] = f.emptyAs; else if (f.blank) pv[f.id] = NaN; else if (f.opt) pv[f.id] = 0; else missing.push(f.label); }
        else { const n = Number(s); if (isNaN(n)) missing.push(f.label); else pv[f.id] = n; }
      } else { if (raw === '' && !f.opt) missing.push(f.label); pv[f.id] = raw; }
    });
    if (missing.length) return { ok: false, missing };
    let res; try { res = c.compute(pv); } catch (e) { return { ok: false, error: 'Не удалось вычислить' }; }
    if (!Array.isArray(res)) return { ok: false, error: res.error };
    return { ok: true, items: res.filter(r => !r.steps).map(r => ({ l: r.l, v: typeof r.v === 'string' ? r.v : fmt(r.v, r.d ?? 6), n: typeof r.v === 'number' ? r.v : null, u: r.u || '', main: !!r.main })) };
  }
  function openWith(id, vals) { store.set('v2:' + id, vals || {}); if (location.hash === '#/' + id) route(); else location.hash = '#/' + id; }
  window.AppAPI = { hit: a => hit(a), toggleFav, isFav, groupInput, groupNum, cleanNum, evalExpr, calcs: CALCS, cats: CATS, tr, fmt, fieldsOf, normalizeSelects, matchOption, applyValues, preview, openWith, lang: () => lang };

  /* введённые значения не сохраняются между заходами: при уходе со страницы калькулятора поля очищаются */
  let leaveKey = null, lastPage = '';
  function route() {
    drawFab(); watchHero(null);
    const sum = /^#\/num2words\?(.*)$/.exec(location.hash);
    if (sum) { store.set('v2:num2words', Object.fromEntries(new URLSearchParams(sum[1]))); history.replaceState(null, '', '#/num2words'); }
    const id = location.hash.replace(/^#\//, '');
    const c = CALCS.find(x => x.id === id);
    if (leaveKey && leaveKey !== 'v2:' + id) { try { localStorage.removeItem(leaveKey); } catch (e) { /* ignore */ } leaveKey = null; }
    window.scrollTo(0, 0);
    document.body.classList.remove('taskmode');
    if (/^task(\?|$)/.test(id) && window.Task) return window.Task.open(view, id.slice(5));
    if (id === 'estimate' && window.Estimate) return window.Estimate.open(view);
    if (/^account/.test(id) && window.Account) return window.Account.open(view);
    if ((id === 'offline' || id === 'feedback') && window.Extras) return window.Extras.open(id, view, lastPage);
    lastPage = id;
    if (id === 'my' && window.My) return window.My.open(view);
    if (id === 'clients' && window.Journal) return window.Journal.openClients(view);
    const dm = /^documents(?:\/(\w+))?$/.exec(id);
    if (dm && window.Journal) return window.Journal.openDocs(view, dm[1]);
    const pm = /^profile(?:\/(\w+))?$/.exec(id);
    if (pm && window.Profile) return window.Profile.open(view, pm[1]);
    const cm = /^c\/(.+)$/.exec(id);
    if (cm && CATS.find(x => x.id === cm[1])) return home(cm[1]);
    c ? openCalc(c) : home();
  }
  window.addEventListener('hashchange', route);

  /* анонимная статистика посещений: только ключ и день, без cookie и идентификаторов (учитывает Do Not Track) */
  let lastHit = '';
  function track() {
    if (navigator.doNotTrack === '1' || navigator.onLine === false) return;
    const id = location.hash.replace(/^#\//, ''), keys = []; let k = '';
    const sec = /^(estimate|account|my|clients|documents|profile|offline|feedback|task)(\/|\?|$)/.exec(id), cat = /^c\/([a-z]{2,12})$/.exec(id);
    if (!id) k = 'page:home'; else if (cat) k = 'page:cat-' + cat[1]; else if (sec) k = 'page:' + sec[1]; else if (CALCS.some(c => c.id === id)) k = 'calc:' + id;
    if (k && k !== lastHit) { lastHit = k; keys.push(k); }
    try { if (!sessionStorage.getItem('hit1')) { sessionStorage.setItem('hit1', '1'); keys.push('visit', 'lang:' + lang, 'dev:' + (matchMedia('(max-width:820px)').matches ? 'mobile' : 'desktop'), 'pwa:' + (matchMedia('(display-mode:standalone)').matches ? 1 : 0)); } } catch { /* ignore */ }
    send(keys);
  }
  /* действия («поделился», «скачал Excel»): тоже только ключ и день */
  function hit(action) { if (navigator.doNotTrack !== '1' && navigator.onLine !== false) send(['act:' + action]); }
  window.addEventListener('beforeprint', () => hit('print'));
  window.addEventListener('appinstalled', () => hit('install'));
  function send(keys) {
    if (!keys.length) return;
    try { fetch('/api/hit', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-requested-with': 'app' }, body: JSON.stringify({ k: keys.slice(0, 6) }) }).catch(() => {}); } catch { /* ignore */ }
  }
  window.addEventListener('hashchange', track); setTimeout(track, 1200);
  /* данные пришли с другого устройства: обновляем настройки и экран */
  window.addEventListener('sync:applied', e => {
    const ks = e.detail || [];
    if (ks.includes('theme')) applyTheme(store.get('theme'));
    if (window.Estimate && ks.includes('estimate:v1')) window.Estimate.reload();
    if (window.PCBuild && ks.includes('pc:v1')) window.PCBuild.reload();
    if (ks.includes('lang')) { const l = store.get('lang'); if (l && l !== lang) { setLang(l); return; } }
    const ae = document.activeElement;
    if (!/^account/.test(location.hash.replace(/^#\//, '')) && !(ae && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName))) route();
  });

  /* ───── тема ───── */
  const applyTheme = t => { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; };
  applyTheme(store.get('theme'));
  $('#theme').onclick = () => {
    const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
    const next = cur === 'dark' ? 'light' : 'dark'; store.set('theme', next); applyTheme(next);
  };
  $('#lang').onclick = () => setLang(NEXT[lang]);

  /* ───── статус сети, курсы, установка ───── */
  const net = $('#net');
  /* реальная связь с интернетом: navigator.onLine верит только в наличие сети (Wi-Fi), а не в доступ к интернету */
  let reach = true, pinging = false;
  const isOnline = () => navigator.onLine && reach;
  function setNet() { const on = isOnline(); net.textContent = tr(on ? 'онлайн' : 'офлайн'); net.className = 'net ' + (on ? 'on' : 'off'); }
  async function ping() {
    if (pinging) return; pinging = true;
    const was = reach;
    if (!navigator.onLine) reach = false;
    else if (!location.protocol.startsWith('http')) reach = true;
    else {
      const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 5000);
      try { const r = await fetch('ping.txt?t=' + Date.now(), { cache: 'no-store', signal: ac.signal }); reach = r.ok; } catch (e) { reach = false; }
      clearTimeout(tm);
    }
    pinging = false; setNet();
    if (reach && !was) window.refreshRates();
  }
  window.addEventListener('online', ping); window.addEventListener('offline', () => { reach = false; setNet(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });
  setInterval(ping, 20000); ping();
  let deferred;
  const inst = $('#install');
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; inst.hidden = false; });
  inst.onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; inst.hidden = true; };
  window.addEventListener('appinstalled', () => { inst.hidden = true; });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
  inst.textContent = tr('Установить');
  window.refreshRates();
  setLang(lang);
})();
