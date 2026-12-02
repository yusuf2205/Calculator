/* Проверка устройств: тесты для ноутбуков, компьютеров и телефонов прямо в браузере.
   Всё выполняется на устройстве; камера и микрофон никуда не отправляются. Сеть нужна только тесту интернета. */
(function () {
  const tr = s => (window.AppAPI ? window.AppAPI.tr(s) : s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const btn = (label, fn, cls) => { const b = el('button', 'pcbtn' + (cls ? ' ' + cls : ''), esc(tr(label))); b.type = 'button'; b.onclick = () => fn(b); return b; };
  const row = (...x) => { const r = el('div', 'dtrow'); r.append(...x); return r; };
  const note = s => el('p', 'hint', esc(tr(s)));
  const table = () => { const t = el('table', 'dttbl'); t.set = (k, v) => { let r = [...t.rows].find(x => x.dataset.k === k); if (!r) { r = t.insertRow(); r.dataset.k = k; r.insertCell().textContent = tr(k); r.insertCell(); } r.cells[1].textContent = v; }; return t; };
  const yes = v => tr(v ? 'есть' : 'нет');

  /* id, название, описание, слова для поиска */
  const TESTS = [
    ['dt-report', 'Проверка устройства: отчёт', 'Чек-лист всех тестов и печать отчёта — для покупки или продажи б/у техники', 'тест ноутбук телефон компьютер б/у проверка перед покупкой'],
    ['dt-screen', 'Экран: битые пиксели и цвета', 'Сплошные цвета на весь экран, градиент, сетка и частота обновления', 'тест экрана монитор дисплей пиксель засветы герцовка'],
    ['dt-touch', 'Сенсорный экран и тачскрин', 'Закрасьте весь экран пальцем: найдёт мёртвые зоны и посчитает касания', 'тест сенсора телефон планшет тач мультитач'],
    ['dt-keyboard', 'Клавиатура: все клавиши', 'Нажимайте клавиши — рабочие подсветятся', 'тест клавиатуры ноутбук залипание кнопки'],
    ['dt-mouse', 'Мышь и тачпад', 'Кнопки, колесо, двойные срабатывания и частота опроса', 'тест мыши дребезг двойной клик тачпад'],
    ['dt-sound', 'Динамики и наушники', 'Левый и правый канал, перебор частот', 'тест звука колонки стерео хрип'],
    ['dt-mic', 'Микрофон', 'Уровень сигнала и пробная запись', 'тест микрофона запись голоса'],
    ['dt-camera', 'Камера', 'Изображение с веб-камеры или камеры телефона, разрешение и снимок', 'тест камеры вебкамера фронтальная'],
    ['dt-battery', 'Батарея и её износ', 'Заряд, расчёт износа и где посмотреть состояние аккумулятора', 'аккумулятор ноутбук телефон износ ёмкость powercfg'],
    ['dt-phone', 'Телефон: вибрация и датчики', 'Вибромотор, гироскоп, акселерометр и GPS', 'тест телефона вибрация гироскоп геолокация'],
    ['dt-net', 'Скорость интернета', 'Задержка, скорость загрузки и отдачи', 'speedtest пинг wifi мобильный интернет'],
    ['dt-speed', 'Производительность процессора', 'Быстрый тест одного и всех ядер, чтобы сравнить устройства', 'бенчмарк скорость процессор тест компьютера'],
    ['dt-info', 'Об этом устройстве', 'Экран, процессор, память, видеокарта, система и браузер', 'характеристики узнать видеокарту разрешение'],
  ];
  TESTS.forEach(([id, title, desc, keys]) => window.CALCS.push({ id, cat: 'test', title, desc, custom: 'devtest', keys }));

  /* ───── сохранённые отметки ───── */
  const KEY = 'dt:v1';
  const load = () => { try { return Object.assign({ res: {} }, JSON.parse(localStorage.getItem(KEY))); } catch { return { res: {} }; } };
  const save = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* переполнено */ } };

  /* всё, что надо выключить при уходе со страницы теста */
  let stops = [];
  const onStop = fn => stops.push(fn);
  function cleanup() { const s = stops; stops = []; s.forEach(f => { try { f(); } catch { /* уже выключено */ } }); }
  window.addEventListener('hashchange', cleanup);
  const listen = (target, type, fn, opt) => { target.addEventListener(type, fn, opt); onStop(() => target.removeEventListener(type, fn, opt)); };
  const every = (ms, fn) => { const t = setInterval(fn, ms); onStop(() => clearInterval(t)); };
  const frames = fn => { let on = true; const step = t => { if (!on) return; fn(t); requestAnimationFrame(step); }; requestAnimationFrame(step); const stop = () => { on = false; }; onStop(stop); return stop; };

  /* ───── анимации во время тестов ───── */
  const stage = (kind, html) => { const a = el('div', 'dtanim ' + kind, html); a.hidden = true; a.setAttribute('aria-hidden', 'true'); a.q = s => a.querySelector(s); return a; };
  const busy = (b, on) => { if (!b.dataset.label) b.dataset.label = b.textContent; b.disabled = on; b.classList.toggle('dtbusy', on); b.textContent = on ? tr('Идёт тест…') : b.dataset.label; };
  /* шкала спидометра логарифмическая: 1, 10, 100 и 1000 Мбит/с через равные промежутки */
  const gaugePos = v => Math.max(0, Math.min(1, Math.log10(1 + Math.max(0, v || 0)) / 3));
  function gauge() {
    const a = stage('dtgauge', '<svg viewBox="0 0 200 116"><path class="bg" d="M20 100A80 80 0 0 1 180 100" pathLength="100"/><path class="fg" d="M20 100A80 80 0 0 1 180 100" pathLength="100"/><line x1="100" y1="100" x2="38" y2="100"/><circle cx="100" cy="100" r="6"/></svg><div class="dtflow"><i></i><i></i><i></i><i></i><i></i></div><b></b><small></small><div class="dtprog"><i></i></div>');
    a.phase = (kind, label) => { a.dataset.phase = kind; a.q('small').textContent = tr(label); };
    a.value = (v, text) => { const x = gaugePos(v); a.q('.fg').style.strokeDasharray = x * 100 + ' 100'; a.q('line').style.transform = `rotate(${x * 180}deg)`; a.q('b').textContent = text; };
    a.progress = x => { a.q('.dtprog i').style.width = Math.round(x * 100) + '%'; };
    return a;
  }

  /* слой на весь экран */
  function overlay(cls) {
    const o = el('div', 'dtfull ' + (cls || '')); document.body.append(o);
    let closed = false;
    const close = () => { if (closed) return; closed = true; o.remove(); document.removeEventListener('keydown', key); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key); onStop(close);
    if (o.requestFullscreen) o.requestFullscreen().catch(() => {});
    return { o, close };
  }
  function refreshRate(done) {
    const d = []; let prev = 0;
    const stop = frames(t => { if (prev) d.push(t - prev); prev = t; if (d.length >= 90) { stop(); d.sort((a, b) => a - b); done(Math.round(1000 / d[45])); } });
  }

  /* ───── экран ───── */
  const FILLS = ['#000', '#fff', '#f00', '#0f0', '#00f', '#ff0', '#0ff', '#f0f', '#808080',
    'linear-gradient(90deg,#000,#fff)', 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)',
    'repeating-linear-gradient(0deg,#fff 0 1px,transparent 1px 40px),repeating-linear-gradient(90deg,#fff 0 1px,#000 1px 40px)'];
  function screenTest(box) {
    box.append(note('Нажимайте на экран, чтобы менять цвета. Ищите точки другого цвета, пятна и засветы. Выход: Esc или кнопка «Назад» после последнего цвета.'));
    box.append(row(btn('▶ Начать на весь экран', () => {
      const f = overlay(); let i = 0;
      const hint = el('span', 'dthint', esc(tr('Нажмите: следующий цвет · Esc: выход')));
      const paint = () => { f.o.style.background = FILLS[i]; };
      f.o.append(hint); paint(); setTimeout(() => hint.remove(), 2500);
      f.o.onclick = () => { if (++i >= FILLS.length) return f.close(); paint(); };
    }, 'pr')));
    const t = table(); box.append(t);
    t.set('Разрешение экрана', `${Math.round(screen.width * devicePixelRatio)} × ${Math.round(screen.height * devicePixelRatio)}`);
    t.set('Масштаб', Math.round(devicePixelRatio * 100) + ' %');
    t.set('Глубина цвета', screen.colorDepth + ' bit');
    t.set('Частота обновления', '…'); refreshRate(hz => t.set('Частота обновления', '≈ ' + hz + ' ' + tr('Гц')));
  }

  /* ───── сенсор ───── */
  function touchTest(box) {
    box.append(note('Проведите пальцем по всем клеткам. Незакрашенное место — возможная мёртвая зона. Для проверки мультитача коснитесь несколькими пальцами сразу.'));
    const t = table(); t.set('Поддерживает касаний', String(navigator.maxTouchPoints || 0)); t.set('Максимум касаний сразу', '0'); t.set('Закрашено', '0 %');
    box.append(row(btn('▶ Начать на весь экран', () => {
      const f = overlay('dttouch'), W = innerWidth, H = innerHeight, cols = Math.max(4, Math.round(W / 56)), rows = Math.max(6, Math.round(H / 56));
      const grid = el('div', 'dtgrid'); grid.style.gridTemplate = `repeat(${rows},1fr)/repeat(${cols},1fr)`;
      const cells = Array.from({ length: cols * rows }, () => el('i')); grid.append(...cells);
      const info = el('div', 'dtinfo'), pct = el('b', null, '0 %'); info.append(pct, btn('Закрыть', f.close));
      const hand = el('span', 'dthand', '👆');
      f.o.append(grid, info, hand);
      grid.addEventListener('pointerdown', () => hand.remove(), { once: true });
      let done = 0, max = 0;
      const mark = (x, y) => { const r = grid.getBoundingClientRect(), c = Math.floor((x - r.left) / r.width * cols), n = Math.floor((y - r.top) / r.height * rows), cell = c >= 0 && c < cols && n >= 0 && n < rows && cells[n * cols + c]; if (cell && !cell.className) { cell.className = 'on'; const p = Math.round(++done / cells.length * 100) + ' %'; pct.textContent = done === cells.length ? '✅ 100 %' : p; t.set('Закрашено', p); } };
      grid.addEventListener('pointerdown', e => { try { grid.releasePointerCapture(e.pointerId); } catch { /* не захвачен */ } mark(e.clientX, e.clientY); });
      grid.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons) (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).concat(e).forEach(p => mark(p.clientX, p.clientY)); });
      const fingers = e => { e.preventDefault(); if (e.touches.length > max) { max = e.touches.length; t.set('Максимум касаний сразу', String(max)); } };
      grid.addEventListener('touchstart', fingers, { passive: false }); grid.addEventListener('touchmove', fingers, { passive: false });
    }, 'pr')), t);
  }

  /* ───── клавиатура: [код, подпись, ширина в клетках] ───── */
  const k = (code, label, w) => [code, label || code.replace(/^(Key|Digit)/, ''), w || 1];
  const letters = s => s.split('').map(c => k('Key' + c));
  const KB = [
    [k('Escape', 'Esc'), ...Array.from({ length: 12 }, (_, i) => k('F' + (i + 1))), k('PrintScreen', 'PrtSc'), k('ScrollLock', 'ScrLk'), k('Pause')],
    [k('Backquote', '`'), ...'1234567890'.split('').map(c => k('Digit' + c)), k('Minus', '-'), k('Equal', '='), k('Backspace', '⌫', 2)],
    [k('Tab', 'Tab', 1.5), ...letters('QWERTYUIOP'), k('BracketLeft', '['), k('BracketRight', ']'), k('Backslash', '\\', 1.5)],
    [k('CapsLock', 'Caps', 1.8), ...letters('ASDFGHJKL'), k('Semicolon', ';'), k('Quote', "'"), k('Enter', 'Enter', 2.2)],
    [k('ShiftLeft', 'Shift', 2.3), ...letters('ZXCVBNM'), k('Comma', ','), k('Period', '.'), k('Slash', '/'), k('ShiftRight', 'Shift', 2.7)],
    [k('ControlLeft', 'Ctrl', 1.4), k('MetaLeft', 'Win', 1.2), k('AltLeft', 'Alt', 1.2), k('Space', ' ', 6.2), k('AltRight', 'Alt', 1.2), k('MetaRight', 'Win', 1.2), k('ContextMenu', '☰', 1.2), k('ControlRight', 'Ctrl', 1.4)],
  ];
  const nums = s => s.split('').map(c => k('Numpad' + c, c));
  const NAV = [[k('Insert', 'Ins'), k('Home'), k('PageUp', 'PgUp')], [k('Delete', 'Del'), k('End'), k('PageDown', 'PgDn')], [k('ArrowUp', '↑')], [k('ArrowLeft', '←'), k('ArrowDown', '↓'), k('ArrowRight', '→')]];
  const NUM = [[k('NumLock', 'Num'), k('NumpadDivide', '/'), k('NumpadMultiply', '*'), k('NumpadSubtract', '−')], [...nums('789'), k('NumpadAdd', '+')], [...nums('456'), k('NumpadEnter', 'Enter')], [...nums('123')], [k('Numpad0', '0', 2), k('NumpadDecimal', '.')]];
  function keyboardTest(box) {
    box.append(note('Нажимайте клавиши по очереди: нажатая горит ярко, проверенная остаётся зелёной. Нужна физическая клавиатура. Клавишу Fn браузер не видит.'));
    const keys = {}, done = new Set(), t = table();
    const draw = (rows, cls) => { const w = el('div', cls); rows.forEach(r => { const line = el('div', 'dtkr'); r.forEach(([code, label, width]) => { const b = el('span', 'dtk', esc(label)); b.style.flex = width + ' 1 0'; keys[code] = b; line.append(b); }); w.append(line); }); return w; };
    const kb = el('div', 'dtkb'); const side = el('div', 'dtkblocks'); side.append(draw(NAV, 'dtkside'), draw(NUM, 'dtkside dtknum')); kb.append(draw(KB, 'dtkmain'), side);
    const count = () => t.set('Проверено клавиш', String(done.size));
    box.append(kb, t, row(btn('Сбросить', () => { done.clear(); Object.values(keys).forEach(x => x.classList.remove('on', 'ok')); count(); })));
    count(); t.set('Последняя клавиша', '—');
    const hit = down => e => {
      if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (!(e.ctrlKey || e.metaKey) || /^(Control|Meta)/.test(e.code)) e.preventDefault();
      const b = keys[e.code]; done.add(e.code); count(); t.set('Последняя клавиша', `${e.key === ' ' ? 'Space' : e.key} (${e.code || '?'})`);
      if (b) { b.classList.add('ok'); b.classList.toggle('on', down && e.code !== 'PrintScreen'); }
    };
    listen(window, 'keydown', hit(true)); listen(window, 'keyup', hit(false));
    listen(window, 'blur', () => Object.values(keys).forEach(x => x.classList.remove('on')));
  }

  /* ───── мышь ───── */
  function mouseTest(box) {
    box.append(note('Щёлкайте всеми кнопками и крутите колесо внутри поля. «Двойные срабатывания» — признак износа кнопки: один щелчок считается за два.'));
    const area = el('div', 'dtarea'), cv = el('canvas'); area.append(cv);
    const names = ['Левая', 'Средняя (колесо)', 'Правая', 'Назад', 'Вперёд'], chips = names.map(n => el('span', 'dtchip', esc(tr(n)))), up = el('span', 'dtchip', '▲ ' + esc(tr('Колесо вверх'))), down = el('span', 'dtchip', '▼ ' + esc(tr('Колесо вниз')));
    const t = table(); box.append(row(...chips, up, down), area, t);
    let clicks = 0, bounce = 0, moves = 0, best = 0, last = null; const at = {};
    const show = () => { t.set('Щелчков', String(clicks)); t.set('Двойные срабатывания', String(bounce)); };
    show(); t.set('Частота опроса (ориентир)', '—');
    const size = () => { cv.width = area.clientWidth; cv.height = area.clientHeight; }; size(); listen(window, 'resize', size);
    area.addEventListener('pointerdown', e => { e.preventDefault(); const now = performance.now(); clicks++; if (at[e.button] && now - at[e.button] < 80) bounce++; at[e.button] = now; if (chips[e.button]) chips[e.button].classList.add('ok'); show(); });
    ['contextmenu', 'auxclick', 'mousedown'].forEach(n => area.addEventListener(n, e => e.preventDefault()));
    listen(window, 'mouseup', e => { if (e.button > 2) e.preventDefault(); });
    area.addEventListener('wheel', e => { e.preventDefault(); (e.deltaY < 0 ? up : down).classList.add('ok'); }, { passive: false });
    area.addEventListener('pointermove', e => { moves += e.getCoalescedEvents ? e.getCoalescedEvents().length || 1 : 1; const g = cv.getContext('2d'), r = cv.getBoundingClientRect(), p = [e.clientX - r.left, e.clientY - r.top]; if (last) { g.strokeStyle = '#6366f1'; g.lineWidth = 2; g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); } last = p; });
    area.addEventListener('pointerleave', () => { last = null; });
    every(1000, () => { if (moves > best) { best = moves; t.set('Частота опроса (ориентир)', '≈ ' + best + ' ' + tr('Гц')); } moves = 0; });
    box.append(row(btn('Очистить поле', size)));
  }

  /* ───── звук ───── */
  function soundTest(box) {
    box.append(note('Сначала поставьте небольшую громкость. Левая кнопка должна звучать только слева, правая — только справа. При переборе частот не должно быть хрипа и дребезга.'));
    let ac = null, cur = null;
    const a = stage('dtsound', '<span class="spk l">🔈<small>L</small></span><div class="dteq">' + '<i></i>'.repeat(14) + '</div><span class="spk r">🔈<small>R</small></span>');
    [...a.q('.dteq').children].forEach((x, i) => { x.style.animationDelay = -(i * 7 % 14) / 20 + 's'; });
    const quiet = () => { a.classList.remove('run', 'left', 'right'); };
    const stop = () => { if (cur) { try { cur.stop(); } catch { /* уже */ } cur = null; } quiet(); };
    onStop(() => { stop(); if (ac) ac.close(); });
    const t = table();
    const play = (pan, from, to, sec) => {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return t.set('Звук', tr('не поддерживается'));
      if (!ac) ac = new C(); ac.resume(); stop();
      const o = ac.createOscillator(), g = ac.createGain(), m = ac.createChannelMerger(2), l = ac.createGain(), r = ac.createGain(), now = ac.currentTime;
      o.frequency.setValueAtTime(from, now); if (to !== from) o.frequency.exponentialRampToValueAtTime(to, now + sec);
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.2, now + .05); g.gain.setValueAtTime(0.2, now + sec - .1); g.gain.linearRampToValueAtTime(0, now + sec);
      l.gain.value = pan > 0 ? 0 : 1; r.gain.value = pan < 0 ? 0 : 1;
      o.connect(g); g.connect(l); g.connect(r); l.connect(m, 0, 0); r.connect(m, 0, 1); m.connect(ac.destination);
      o.start(); o.stop(now + sec); cur = o;
      a.hidden = false; a.classList.add('run'); a.classList.toggle('left', pan <= 0); a.classList.toggle('right', pan >= 0);
      o.onended = () => { if (cur === o) { cur = null; quiet(); } };
      const tick = () => { if (cur !== o) return; const hz = from * Math.pow(to / from, Math.min(1, (ac.currentTime - now) / sec)); t.set('Частота сейчас', Math.round(hz) + ' ' + tr('Гц')); a.style.setProperty('--beat', Math.max(.25, 1.1 - Math.log10(hz / 20) / 3).toFixed(2) + 's'); if (ac.currentTime < now + sec) setTimeout(tick, 100); }; tick();
    };
    box.append(row(btn('◀ Левый', () => play(-1, 440, 440, 1.5)), btn('Оба', () => play(0, 440, 440, 1.5), 'pr'), btn('Правый ▶', () => play(1, 440, 440, 1.5))),
      row(btn('Перебор 20 → 20 000 Гц', () => play(0, 20, 20000, 15)), btn('Низкие 60 Гц', () => play(0, 60, 60, 2)), btn('Высокие 12 000 Гц', () => play(0, 12000, 12000, 2)), btn('■ Стоп', stop)), a, t);
  }

  /* ───── микрофон и камера ───── */
  const mediaError = e => tr(e && e.name === 'NotAllowedError' ? 'Доступ запрещён. Разрешите его в настройках браузера и попробуйте снова.' : e && e.name === 'NotFoundError' ? 'Устройство не найдено.' : 'Не удалось включить. Возможно, устройство занято другой программой или браузер его не поддерживает.');
  async function media(constraints) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('unsupported');
    const page = location.hash, s = await navigator.mediaDevices.getUserMedia(constraints), off = () => s.getTracks().forEach(x => x.stop());
    if (location.hash !== page) { off(); throw new Error('left'); }
    onStop(off); return s;
  }
  function micTest(box) {
    box.append(note('Нажмите «Включить» и говорите: полоса должна двигаться. Звук никуда не отправляется.'));
    const meter = el('div', 'dtmeter', '<i></i>'), t = table(), err = el('p', 'err'), au = el('audio'); au.controls = true; au.hidden = true;
    const a = stage('dtmicbox', '<span class="dtmic"><i></i>🎤</span><b></b>');
    let stream = null; const rec = btn('● Записать 5 секунд', b => {
      if (!window.MediaRecorder) return; const r = new MediaRecorder(stream), parts = []; b.disabled = true;
      let left = 5; a.classList.add('rec'); a.q('b').textContent = 'REC ' + left;
      const count = setInterval(() => { a.q('b').textContent = --left > 0 ? 'REC ' + left : ''; if (left <= 0) { clearInterval(count); a.classList.remove('rec'); } }, 1000);
      onStop(() => clearInterval(count));
      r.ondataavailable = e => parts.push(e.data);
      r.onstop = () => { b.disabled = false; if (!b.isConnected) return; if (au.src) URL.revokeObjectURL(au.src); au.src = URL.createObjectURL(new Blob(parts, { type: r.mimeType })); au.hidden = false; au.play().catch(() => {}); };
      r.start(); setTimeout(() => { if (r.state !== 'inactive') r.stop(); }, 5000);
    }); rec.disabled = true;
    box.append(row(btn('🎤 Включить', async b => {
      err.textContent = '';
      try {
        stream = await media({ audio: true }); b.disabled = true; rec.disabled = false; a.hidden = false;
        const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(); ac.createMediaStreamSource(stream).connect(an); onStop(() => ac.close());
        const buf = new Uint8Array(an.fftSize); let peak = 0;
        t.set('Микрофон', stream.getAudioTracks()[0].label || '—');
        frames(() => { an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) ** 2; const lv = Math.min(100, Math.round(Math.sqrt(s / buf.length) / 128 * 300)); meter.firstChild.style.width = lv + '%'; a.q('.dtmic i').style.transform = `scale(${1 + lv / 100})`; if (lv > peak) { peak = lv; t.set('Пиковый уровень', peak + ' %'); } });
      } catch (e) { err.textContent = mediaError(e); }
    }, 'pr'), rec), a, meter, au, t, err);
  }
  function cameraTest(box) {
    box.append(note('Проверьте резкость, пятна и цвета. Видео никуда не отправляется.'));
    const v = el('video', 'dtvideo'); v.autoplay = true; v.muted = true; v.playsInline = true;
    const sel = el('select', 'dtsel'); sel.hidden = true;
    const t = table(), err = el('p', 'err'), shots = el('div');
    const wait = stage('dtwait', '<span>📷</span>'), view = el('div', 'dtview'); view.append(v, wait);
    let stream = null;
    const start = async id => {
      err.textContent = ''; if (stream) stream.getTracks().forEach(x => x.stop());
      wait.hidden = false;
      try {
        stream = await media({ video: Object.assign({ width: { ideal: 4096 }, height: { ideal: 2160 } }, id ? { deviceId: { exact: id } } : {}) });
        v.srcObject = stream; const tk = stream.getVideoTracks()[0], s = tk.getSettings();
        t.set('Камера', tk.label || '—'); t.set('Разрешение', `${s.width} × ${s.height} (${(s.width * s.height / 1e6).toFixed(1)} ${tr('Мп')})`); if (s.frameRate) t.set('Кадров в секунду', String(Math.round(s.frameRate)));
        const list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
        sel.innerHTML = list.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || tr('Камера') + ' ' + (i + 1))}</option>`).join(''); sel.value = s.deviceId || ''; sel.hidden = list.length < 2;
        shot.disabled = false;
      } catch (e) { err.textContent = mediaError(e); }
      wait.hidden = true;
    };
    sel.onchange = () => start(sel.value);
    const shot = btn('📸 Снимок', () => { const c = el('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); const url = c.toDataURL('image/jpeg', .92), img = el('img', 'dtvideo'); img.src = url; const a = el('a', 'pcbtn', '⬇ ' + esc(tr('Сохранить снимок'))); a.href = url; a.download = 'camera-test.jpg'; shots.innerHTML = ''; shots.append(img, row(a)); view.classList.remove('flash'); void view.offsetWidth; view.classList.add('flash'); });
    shot.disabled = true;
    box.append(row(btn('📷 Включить камеру', () => start(), 'pr'), shot, sel), view, t, shots, err);
  }

  /* ───── батарея ───── */
  const wear = (design, full) => (design > 0 && full > 0 ? { health: Math.min(100, full / design * 100), wear: Math.max(0, 100 - full / design * 100) } : null);
  function batteryTest(box) {
    const t = table(); box.append(t);
    if (navigator.getBattery) navigator.getBattery().then(b => {
      const show = () => { t.set('Заряд', Math.round(b.level * 100) + ' %'); t.set('Питание', tr(b.charging ? 'заряжается / от сети' : 'от батареи')); const s = b.charging ? b.chargingTime : b.dischargingTime; t.set(b.charging ? 'До полной зарядки' : 'Хватит примерно на', isFinite(s) && s > 0 ? `${Math.floor(s / 3600)} ${tr('ч')} ${Math.round(s % 3600 / 60)} ${tr('мин')}` : '—'); };
      show(); ['levelchange', 'chargingchange', 'chargingtimechange', 'dischargingtimechange'].forEach(n => listen(b, n, show));
    }).catch(() => t.set('Заряд', tr('браузер не сообщает')));
    else t.set('Заряд', tr('браузер не сообщает'));
    box.append(el('h3', null, esc(tr('Износ батареи'))));
    const inp = label => { const l = el('label', 'field', `<span>${esc(tr(label))}</span>`), i = el('input'); i.inputMode = 'numeric'; l.append(i); l.i = i; return l; };
    const a = inp('Проектная ёмкость (Design capacity)'), b = inp('Ёмкость сейчас (Full charge capacity)'), r = table();
    const calc = () => { const num = x => +x.i.value.replace(/[^\d.,]/g, '').replace(/[.,](?=\d{3})/g, '').replace(',', '.'), w = wear(num(a), num(b)); r.set('Здоровье батареи', w ? w.health.toFixed(1) + ' %' : '—'); r.set('Износ', w ? w.wear.toFixed(1) + ' %' : '—'); r.set('Оценка', w ? tr(w.health >= 80 ? 'хорошая' : w.health >= 60 ? 'заметный износ' : 'пора менять') : '—'); };
    a.i.oninput = b.i.oninput = calc; box.append(a, b, r); calc();
    const how = (title, text, cmd) => { const d = el('details', 'dthow'); d.append(el('summary', null, esc(tr(title))), el('p', null, esc(tr(text)))); if (cmd) d.append(el('code', null, esc(cmd))); return d; };
    box.append(el('h3', null, esc(tr('Где взять цифры'))),
      how('Ноутбук с Windows', 'Откройте командную строку, выполните команду и откройте созданный файл: там есть обе ёмкости.', 'powercfg /batteryreport /output "%USERPROFILE%\\battery.html"'),
      how('MacBook', 'Меню Apple → Системные настройки → Аккумулятор → состояние аккумулятора. Число циклов: «Об этом Mac» → Отчёт о системе → Электропитание.'),
      how('iPhone', 'Настройки → Аккумулятор → Состояние аккумулятора: там показана максимальная ёмкость в процентах.'),
      how('Android', 'Зависит от производителя: поищите «Аккумулятор» или «Уход за устройством» в настройках. Не все телефоны показывают износ.'));
  }

  /* ───── вибрация и датчики ───── */
  function phoneTest(box) {
    box.append(note('Эти проверки рассчитаны на телефон или планшет.'));
    const t = table(), f = x => (x == null ? '—' : x.toFixed(1));
    const a = stage('dtphone', '<span class="ph">📱</span><span class="radar"></span>');
    let timer = 0; onStop(() => clearTimeout(timer));
    const show = (mode, ms) => { clearTimeout(timer); a.hidden = false; a.classList.remove('shake', 'tilt', 'gps'); a.q('.ph').style.transform = ''; void a.offsetWidth; a.classList.add(mode); if (ms) timer = setTimeout(() => { a.hidden = true; }, ms); };
    box.append(row(btn('📳 Вибрация', () => { const ok = navigator.vibrate && navigator.vibrate([200, 100, 200, 100, 500]); t.set('Вибрация', tr(ok ? 'сигнал отправлен' : 'браузер не поддерживает (iPhone вибрацию из браузера не даёт)')); if (ok) show('shake', 1200); }),
      btn('🧭 Гироскоп и акселерометр', async () => {
        try { for (const E of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) if (E && E.requestPermission && await E.requestPermission() !== 'granted') return t.set('Датчики', tr('доступ запрещён')); } catch { return t.set('Датчики', tr('доступ запрещён')); }
        t.set('Датчики', tr('поворачивайте телефон…')); show('tilt');
        listen(window, 'deviceorientation', e => { if (e.beta == null) return; t.set('Датчики', tr('работают')); if (a.classList.contains('tilt')) a.q('.ph').style.transform = `perspective(400px) rotateX(${Math.max(-60, Math.min(60, e.beta || 0))}deg) rotateY(${Math.max(-60, Math.min(60, e.gamma || 0))}deg)`; t.set('Наклон (альфа / бета / гамма)', `${f(e.alpha)}° / ${f(e.beta)}° / ${f(e.gamma)}°`); });
        listen(window, 'devicemotion', e => { const a = e.accelerationIncludingGravity; if (a && a.x != null) t.set('Ускорение (x / y / z)', `${f(a.x)} / ${f(a.y)} / ${f(a.z)}`); });
      }),
      btn('📍 GPS', () => { if (!navigator.geolocation) return t.set('GPS', tr('не поддерживается')); t.set('GPS', tr('определяю…')); show('gps'); const done = text => { if (a.classList.contains('gps')) a.hidden = true; t.set('GPS', text); }; navigator.geolocation.getCurrentPosition(p => done(`${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)} (±${Math.round(p.coords.accuracy)} ${tr('м')})`), () => done(tr('не удалось определить')), { enableHighAccuracy: true, timeout: 20000 }); })), a, t);
  }

  /* ───── интернет ───── */
  function netTest(box) {
    box.append(note('Тест скачивает и отправляет до 30 МБ случайных данных на сервер сайта. На мобильном интернете это расходует трафик.'));
    const t = table(), ctl = new AbortController(); onStop(() => ctl.abort());
    const speed = (bytes, ms) => bytes * 8 / Math.max(ms, 1) / 1000;
    const g = gauge(), show = (name, v) => { const text = v.toFixed(1) + ' ' + tr('Мбит/с'); t.set(name, text); g.value(v, text); };
    const req = async (q, opt) => { const r = await fetch('/api/speed' + q, Object.assign({ cache: 'no-store', signal: ctl.signal, headers: { 'x-requested-with': 'app' } }, opt)); if (!r.ok) throw new Error(r.status); return r; };
    /* отправка через XMLHttpRequest: fetch не сообщает, сколько уже ушло */
    const send = (body, progress) => new Promise((ok, no) => {
      const x = new XMLHttpRequest(), stop = () => x.abort(); x.open('POST', '/api/speed'); x.setRequestHeader('x-requested-with', 'app');
      x.upload.onprogress = ev => progress(ev.loaded);
      x.onload = () => (x.status >= 200 && x.status < 300 ? ok() : no(new Error(x.status))); x.onerror = () => no(new Error('net'));
      x.onabort = () => no(Object.assign(new Error('abort'), { name: 'AbortError' }));
      ctl.signal.addEventListener('abort', stop, { once: true }); x.onloadend = () => ctl.signal.removeEventListener('abort', stop); x.send(body);
    });
    box.append(row(btn('▶ Начать тест', async b => {
      busy(b, true); ['Задержка (пинг)', 'Загрузка', 'Отдача'].forEach(x => t.set(x, '…'));
      g.hidden = false; g.progress(0);
      try {
        g.phase('ping', 'Задержка (пинг)'); g.value(0, '…');
        const pings = []; for (let i = 0; i < 6; i++) { const s = performance.now(); await (await req('?mb=0&n=' + i)).arrayBuffer(); pings.push(performance.now() - s); g.progress((i + 1) / 60); }
        pings.sort((a, c) => a - c); const ping = Math.round(pings[2]) + ' ' + tr('мс'); t.set('Задержка (пинг)', ping); g.value(0, ping);
        g.phase('down', 'Загрузка');
        let got = 0, s = performance.now();
        for (let i = 0; i < 4 && performance.now() - s < 8000; i++) { const reader = (await req('?mb=5&n=' + i)).body.getReader(); for (;;) { const c = await reader.read(); if (c.done) break; got += c.value.length; const ms = performance.now() - s; show('Загрузка', speed(got, ms)); g.progress(.1 + .5 * Math.min(1, Math.max(ms / 8000, got / 20971520))); } }
        const chunk = new Uint8Array(2 * 1048576); for (let i = 0; i < chunk.length; i += 65536) crypto.getRandomValues(chunk.subarray(i, i + 65536));
        g.phase('up', 'Отдача'); g.value(0, '…'); g.progress(.6);
        let sent = 0; s = performance.now();
        for (let i = 0; i < 5 && performance.now() - s < 6000; i++) {
          await send(chunk, n => { const ms = performance.now() - s; if (ms > 200) show('Отдача', speed(sent + n, ms)); g.progress(.6 + .4 * Math.min(1, Math.max(ms / 6000, (sent + n) / 10485760))); });
          sent += chunk.length; show('Отдача', speed(sent, performance.now() - s));
        }
        g.phase('done', 'Готово'); g.progress(1);
      } catch (e) { g.hidden = true; if (e.name !== 'AbortError') t.set('Ошибка', tr('Нет связи с сервером')); }
      busy(b, false);
    }, 'pr')), g, t);
    const c = navigator.connection; if (c && c.effectiveType) t.set('Тип соединения', c.effectiveType + (c.type ? ' · ' + c.type : ''));
  }

  /* ───── процессор ───── */
  const WORK = 'onmessage=e=>{const end=Date.now()+e.data;let n=0,x=1.5;while(Date.now()<end){for(let i=1;i<20000;i++){x=Math.sqrt(x*i+n%7)+Math.sin(i);n^=(x*1000)|0}n++}postMessage(n)}';
  function speedTest(box) {
    box.append(note('Результат — условные баллы: чем больше, тем быстрее. Сравнивайте устройства в одном и том же браузере, подключив их к розетке и закрыв тяжёлые программы.'));
    const t = table(), url = URL.createObjectURL(new Blob([WORK], { type: 'text/javascript' })); onStop(() => URL.revokeObjectURL(url));
    const run = (n, ms) => new Promise((ok, no) => { let left = n, sum = 0; for (let i = 0; i < n; i++) { const w = new Worker(url); onStop(() => w.terminate()); w.onmessage = e => { sum += e.data; w.terminate(); if (!--left) ok(Math.round(sum / ms * 1000)); }; w.onerror = no; w.postMessage(ms); } });
    const cores = navigator.hardwareConcurrency || 4;
    const a = stage('dtcpu', '<div class="dtcores">' + '<i></i>'.repeat(Math.min(cores, 64)) + '</div><small></small><div class="dtprog"><i></i></div>');
    const cells = [...a.q('.dtcores').children]; cells.forEach((x, i) => { x.style.animationDelay = -(i * 5 % 11) / 14 + 's'; });
    const phase = (label, hot, ms) => { a.q('small').textContent = tr(label); cells.forEach((x, i) => x.classList.toggle('hot', i < hot)); const bar = a.q('.dtprog i'); bar.style.transition = 'none'; bar.style.width = '0'; void bar.offsetWidth; bar.style.transition = `width ${ms}ms linear`; bar.style.width = '100%'; };
    box.append(row(btn('▶ Начать тест', async b => {
      busy(b, true); t.set('Одно ядро', '…'); t.set('Все ядра', '…'); t.set('Прирост от всех ядер', '…'); a.hidden = false;
      try { phase('Одно ядро', 1, 3000); const one = await run(1, 3000); t.set('Одно ядро', one.toLocaleString('ru-RU')); phase('Все ядра', cells.length, 4000); const all = await run(cores, 4000); t.set('Все ядра', all.toLocaleString('ru-RU')); t.set('Прирост от всех ядер', '× ' + (all / one).toFixed(1)); phase('Готово', 0, 0); } catch { a.hidden = true; t.set('Ошибка', tr('не поддерживается')); }
      busy(b, false);
    }, 'pr')), a, t);
    t.set('Потоков процессора', String(cores));
  }

  /* ───── сведения об устройстве ───── */
  function gpu() { try { const g = document.createElement('canvas').getContext('webgl'); if (!g) return '—'; const x = g.getExtension('WEBGL_debug_renderer_info'); return cleanGpu(String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER))); } catch { return '—'; } }
  const cleanGpu = s => { const m = /^ANGLE \([^,]+, (.+?)(?: \(0x[0-9A-Fa-f]+\))?(?: Direct3D.*| OpenGL.*|, .*)?\)$/.exec(s); return m ? m[1].replace(/^ANGLE Metal Renderer: /, '') : s; };
  function system(ua) {
    const os = /Android ([\d.]+)/.exec(ua) ? 'Android ' + /Android ([\d.]+)/.exec(ua)[1] : /iPhone|iPad/.test(ua) ? 'iOS / iPadOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '—';
    const m = /(Edg|OPR|YaBrowser|SamsungBrowser|Firefox|Chrome)\/(\d+)/.exec(ua) || /Version\/(\d+).*(Safari)/.exec(ua);
    return { os, browser: !m ? '—' : m[2] === 'Safari' ? 'Safari ' + m[1] : ({ Edg: 'Edge', OPR: 'Opera' }[m[1]] || m[1]) + ' ' + m[2] };
  }
  function facts() {
    const s = system(navigator.userAgent);
    return [
      ['Система', s.os], ['Браузер', s.browser],
      ['Разрешение экрана', `${Math.round(screen.width * devicePixelRatio)} × ${Math.round(screen.height * devicePixelRatio)} (${Math.round(devicePixelRatio * 100)} %)`],
      ['Потоков процессора', String(navigator.hardwareConcurrency || '—')],
      ['Оперативная память', navigator.deviceMemory ? (navigator.deviceMemory >= 8 ? tr('8 ГБ или больше') : '≈ ' + navigator.deviceMemory + ' ' + tr('ГБ')) : tr('браузер не сообщает')],
      ['Видеокарта', gpu()],
      ['Сенсорный экран', yes(navigator.maxTouchPoints > 0)],
      ['Язык системы', navigator.language || '—'],
    ];
  }
  /* ───── полные характеристики: браузер их не отдаёт, поэтому пользователь вставляет вывод команды ───── */
  const WIN_CMD = String.raw`$f=Join-Path $env:TEMP 'toppro-bat.xml';powercfg /batteryreport /xml /output $f|Out-Null;$b=@();if(Test-Path $f){$b=@(([xml](Get-Content $f -Raw)).BatteryReport.Batteries.Battery|Where-Object{$_}|Select-Object DesignCapacity,FullChargeCapacity,CycleCount);Remove-Item $f};$c=Get-CimInstance Win32_ComputerSystem;$r=[ordered]@{toppro=1;sys=$c|Select-Object Manufacturer,Model,TotalPhysicalMemory;os=Get-CimInstance Win32_OperatingSystem|Select-Object Caption,BuildNumber,OSArchitecture;cpu=@(Get-CimInstance Win32_Processor|Select-Object Name,Manufacturer,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed,L2CacheSize,L3CacheSize,SocketDesignation);ram=@(Get-CimInstance Win32_PhysicalMemory|Select-Object DeviceLocator,Manufacturer,PartNumber,Capacity,Speed,ConfiguredClockSpeed,SMBIOSMemoryType,FormFactor);slots=@(Get-CimInstance Win32_PhysicalMemoryArray|Select-Object MemoryDevices,MaxCapacityEx);board=Get-CimInstance Win32_BaseBoard|Select-Object Manufacturer,Product;bios=Get-CimInstance Win32_BIOS|Select-Object SerialNumber,SMBIOSBIOSVersion;gpu=@(Get-CimInstance Win32_VideoController|Select-Object Name,AdapterRAM,DriverVersion);disk=@(Get-PhysicalDisk|Select-Object FriendlyName,@{n='Media';e={[string]$_.MediaType}},@{n='Bus';e={[string]$_.BusType}},Size,@{n='Health';e={[string]$_.HealthStatus}});bat=$b};$r|ConvertTo-Json -Depth 4 -Compress|Set-Clipboard;Write-Host 'OK'`;
  const MAC_CMD = 'system_profiler SPHardwareDataType SPMemoryDataType SPDisplaysDataType SPStorageDataType SPPowerDataType | pbcopy';
  const HWKEY = 'dt:hw';
  const DDR = { 20: 'DDR', 21: 'DDR2', 24: 'DDR3', 26: 'DDR4', 27: 'LPDDR', 28: 'LPDDR2', 29: 'LPDDR3', 30: 'LPDDR4', 34: 'DDR5', 35: 'LPDDR5' };
  const arr = x => (Array.isArray(x) ? x : x ? [x] : []).filter(Boolean);
  const str = x => String(x == null ? '' : x).trim().slice(0, 200);
  const join = (...x) => x.map(str).filter(Boolean).join(' ');
  const JEDEC = { '80CE': 'Samsung', '80AD': 'SK Hynix', '802C': 'Micron', '859B': 'Crucial', '0198': 'Kingston', '04CB': 'A-Data', '029E': 'Corsair', '04CD': 'G.Skill', '830B': 'Nanya' };
  const maker = s => { s = str(s); return /^[0-9A-F]{4,}$/i.test(s) ? JEDEC[s.slice(0, 4).toUpperCase()] || s : s; };
  const gib = b => Math.round(b / 1073741824 * 10) / 10 + ' ' + tr('ГБ');
  /* текст из буфера → { groups: [[заголовок, [[название, значение]]]], model, serial } или null */
  function parseHw(text) {
    text = String(text || '').trim(); if (!text || text.length > 200000) return null;
    const groups = [], add = (title, rows) => { const r = rows.filter(x => x[1] !== '' && x[1] != null); if (r.length) groups.push([title, r]); };
    if (text[0] === '{') {
      let d; try { d = JSON.parse(text); } catch { return null; }
      if (!d || d.toppro !== 1) return null;
      const s = d.sys || {}, os = d.os || {}, board = d.board || {}, bios = d.bios || {}, ram = arr(d.ram), slots = arr(d.slots)[0] || {};
      const total = ram.reduce((a, m) => a + (+m.Capacity || 0), 0) || +s.TotalPhysicalMemory || 0;
      add('Компьютер', [['Бренд', str(s.Manufacturer)], ['Модель', str(s.Model)], ['Серийный номер', str(bios.SerialNumber)], ['Материнская плата', join(board.Manufacturer, board.Product)], ['Версия BIOS', str(bios.SMBIOSBIOSVersion)], ['Система', join(os.Caption, os.OSArchitecture, os.BuildNumber ? '(' + os.BuildNumber + ')' : '')]]);
      arr(d.cpu).forEach(c => add('Процессор', [['Модель', str(c.Name)], ['Производитель', str(c.Manufacturer).replace('GenuineIntel', 'Intel').replace('AuthenticAMD', 'AMD')], ['Ядер / потоков', c.NumberOfCores ? `${+c.NumberOfCores} / ${+c.NumberOfLogicalProcessors}` : ''], ['Базовая частота', c.MaxClockSpeed ? (c.MaxClockSpeed / 1000).toFixed(2) + ' ' + tr('ГГц') : ''], ['Кэш L2 / L3', c.L3CacheSize ? `${Math.round(c.L2CacheSize / 102.4) / 10} / ${Math.round(c.L3CacheSize / 102.4) / 10} ${tr('МБ')}` : ''], ['Разъём', str(c.SocketDesignation)]]));
      add('Оперативная память', [['Всего', total ? gib(total) : ''], ['Занято слотов', slots.MemoryDevices ? `${ram.length} ${tr('из')} ${+slots.MemoryDevices}` : String(ram.length || '')], ['Максимум по данным платы', +slots.MaxCapacityEx ? gib(slots.MaxCapacityEx * 1024) : ''],
        ...ram.map((m, i) => [tr('Планка') + ' ' + (i + 1), [gib(+m.Capacity || 0), DDR[m.SMBIOSMemoryType], (m.ConfiguredClockSpeed || m.Speed) ? (+m.ConfiguredClockSpeed || +m.Speed) + ' ' + tr('МГц') : '', ({ 8: 'DIMM', 12: 'SO-DIMM' })[m.FormFactor], join(maker(m.Manufacturer), m.PartNumber), str(m.DeviceLocator)].filter(Boolean).join(' · ')])]);
      arr(d.gpu).forEach(g => add('Видеокарта', [['Модель', str(g.Name)], ['Видеопамять', g.AdapterRAM > 0 ? (g.AdapterRAM >= 4e9 ? '≥ 4 ' + tr('ГБ') : gib(g.AdapterRAM)) : ''], ['Версия драйвера', str(g.DriverVersion)]]));
      add('Диски', arr(d.disk).map((x, i) => [tr('Диск') + ' ' + (i + 1), [str(x.FriendlyName), x.Size ? Math.round(x.Size / 1e9) + ' ' + tr('ГБ') : '', x.Media === 'Unspecified' ? '' : str(x.Media), str(x.Bus), x.Health ? tr(x.Health === 'Healthy' ? 'исправен' : 'требует внимания') : ''].filter(Boolean).join(' · ')]));
      arr(d.bat).forEach(x => { const design = +x.DesignCapacity, full = +x.FullChargeCapacity, w = wear(design, full); if (w) add('Батарея', [['Проектная ёмкость', design + ' mWh'], ['Ёмкость сейчас', full + ' mWh'], ['Износ', w.wear.toFixed(1) + ' %'], ['Циклов заряда', +x.CycleCount ? String(+x.CycleCount) : '']]); });
      return groups.length ? { groups, model: join(s.Manufacturer, s.Model), serial: str(bios.SerialNumber) } : null;
    }
    /* вывод system_profiler на Mac: строки «название: значение» */
    const rows = text.split(/\r?\n/).map(l => /^\s+([^:]{2,60}): (.+)$/.exec(l)).filter(Boolean).slice(0, 120).map(m => [m[1].trim(), str(m[2])]);
    const get = n => (rows.find(r => r[0] === n) || [])[1] || '';
    if (!/Hardware:/.test(text) || !rows.length) return null;
    add('Mac', rows);
    return { groups, model: join(get('Model Name'), get('Model Identifier')), serial: get('Serial Number (system)') };
  }
  const hwHtml = hw => hw.groups.map(([title, rows]) => `<h3>${esc(tr(title))}</h3><table class="dttbl">${rows.map(([a, b]) => `<tr><td>${esc(tr(a))}</td><td>${esc(b)}</td></tr>`).join('')}</table>`).join('');
  const loadHw = () => { try { return parseHw(localStorage.getItem(HWKEY)); } catch { return null; } };

  const copy = async (b, text) => { try { await navigator.clipboard.writeText(text); b.textContent = '✅ ' + tr('Скопировано'); } catch { prompt('', text); } };
  function fullInfo(box) {
    const wrap = el('div', 'dtbody'), out = el('div', 'dtbody'), err = el('p', 'err');
    const area = el('textarea', 'dtpaste'); area.rows = 3; area.placeholder = tr('Вставьте сюда результат команды (Ctrl+V)');
    const show = () => { const hw = loadHw(); out.innerHTML = ''; if (!hw) return; out.innerHTML = hwHtml(hw);
      out.append(row(btn('Копировать', b => copy(b, hw.groups.map(([t, r]) => tr(t) + '\n' + r.map(([a, v]) => '  ' + tr(a) + ': ' + v).join('\n')).join('\n'))),
        btn('В отчёт о проверке', b => { const d = load(); if (hw.model) d.model = hw.model; if (hw.serial) d.serial = hw.serial; save(d); location.hash = '#/dt-report'; }),
        btn('Удалить', () => { try { localStorage.removeItem(HWKEY); } catch { /* нет */ } show(); }))); };
    area.oninput = () => { err.textContent = ''; if (!area.value.trim()) return; if (!parseHw(area.value)) { err.textContent = tr('Не похоже на результат команды. Выполните команду и вставьте ещё раз.'); return; } try { localStorage.setItem(HWKEY, area.value.trim()); } catch { /* переполнено */ } area.value = ''; show(); };
    const how = (title, open, steps, cmd) => { const d = el('details', 'dthow'); d.open = open; d.append(el('summary', null, esc(tr(title))), ...steps.map(s => el('p', null, esc(tr(s))))); if (cmd) d.append(el('code', null, esc(cmd)), row(btn('📋 Скопировать команду', b => copy(b, cmd), 'pr'))); return d; };
    const ua = navigator.userAgent;
    wrap.append(el('h3', null, esc(tr('Полные характеристики: модель, бренд, память, диски'))), note('Сайту браузер их не отдаёт. Выполните команду на компьютере и вставьте результат: он разбирается здесь же и никуда не отправляется. Команда только читает сведения.'),
      how('Компьютер или ноутбук с Windows', /Windows/.test(ua), ['1. Нажмите «Скопировать команду».', '2. Нажмите клавишу Windows, напишите powershell и нажмите Enter.', '3. Вставьте команду (правая кнопка мыши), нажмите Enter и дождитесь OK.', '4. Вернитесь сюда и нажмите Ctrl+V в поле ниже.'], WIN_CMD),
      how('Mac', /Macintosh/.test(ua), ['Откройте «Терминал», выполните команду и вставьте результат в поле ниже.'], MAC_CMD),
      how('Телефон', /Android|iPhone/.test(ua), ['Android: Настройки → О телефоне. iPhone: Настройки → Основные → Об этом устройстве. Запустить такую команду на телефоне нельзя.']),
      area, err, out);
    box.append(wrap); show();
  }

  function infoTest(box) {
    box.append(note('Это то, что сообщает браузер. Он округляет объём памяти и не показывает модель процессора и дисков.'));
    const t = table(); facts().forEach(([a, b]) => t.set(a, b)); box.append(t);
    if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion', 'architecture', 'bitness']).then(h => {
      if (h.model) t.set('Модель устройства', h.model);
      if (navigator.userAgentData.platform === 'Windows' && h.platformVersion) t.set('Система', parseInt(h.platformVersion, 10) >= 13 ? 'Windows 11' : 'Windows 10');
      else if (h.platformVersion && navigator.userAgentData.platform) t.set('Система', navigator.userAgentData.platform + ' ' + h.platformVersion.replace(/(\.0)+$/, ''));
      if (h.architecture) t.set('Архитектура', h.architecture + (h.bitness ? ', ' + h.bitness + ' bit' : ''));
    }).catch(() => {});
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { if (e.quota) t.set('Место, доступное сайту', (e.quota / 1073741824).toFixed(1) + ' ' + tr('ГБ')); });
    box.append(row(btn('Копировать', async b => { const text = [...t.rows].map(r => r.cells[0].textContent + ': ' + r.cells[1].textContent).join('\n'); copy(b, text); })));
    fullInfo(box);
  }

  /* ───── отчёт ───── */
  const CHECKS = TESTS.filter(x => !/^dt-(report|info)$/.test(x[0]));
  const mark = r => (!r ? '—' : r.ok ? '✅ ' + tr('работает') : '❌ ' + tr('есть проблема'));
  function printReport(d) {
    const old = document.getElementById('printSheet'); if (old) old.remove();
    const sh = el('div'); sh.id = 'printSheet';
    sh.innerHTML = `<h1>${esc(tr('Отчёт о проверке устройства'))}</h1><div class="meta"><span>${esc(tr('Дата'))}: <b>${new Date().toLocaleDateString('ru-RU')}</b></span>${d.model ? `<span>${esc(tr('Модель'))}: <b>${esc(d.model)}</b></span>` : ''}${d.serial ? `<span>${esc(tr('Серийный номер'))}: <b>${esc(d.serial)}</b></span>` : ''}</div>
      <table><tr><th>${esc(tr('Проверка'))}</th><th>${esc(tr('Итог'))}</th></tr>${CHECKS.map(([id, title]) => `<tr><td>${esc(tr(title))}</td><td>${esc(d.res[id] ? mark(d.res[id]) : tr('не проверялось'))}</td></tr>`).join('')}</table>
      ${d.note ? `<p><b>${esc(tr('Замечания'))}:</b> ${esc(d.note)}</p>` : ''}
      <h3>${esc(tr('Сведения от браузера (того устройства, где открыт отчёт)'))}</h3><table>${facts().map(([a, b]) => `<tr><td>${esc(tr(a))}</td><td>${esc(b)}</td></tr>`).join('')}</table>
      ${loadHw() ? `<h2>${esc(tr('Полные характеристики (вставлены вручную)'))}</h2>${hwHtml(loadHw())}` : ''}
      <p class="ft"><a href="https://toppro.uz">toppro.uz</a> · ${esc(tr('Отметки поставлены вручную тем, кто проверял.'))}</p>`;
    document.body.append(sh); document.body.classList.add('print-est');
    const done = () => { document.body.classList.remove('print-est'); sh.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); setTimeout(() => window.print(), 200);
  }
  function report(box) {
    const d = load();
    box.append(note('Пройдите тесты по очереди и в каждом отметьте итог. Здесь соберётся отчёт — его можно напечатать или сохранить в PDF.'));
    const field = (key, label) => { const l = el('label', 'field', `<span>${esc(tr(label))}</span>`), i = el('input'); i.value = d[key] || ''; i.maxLength = 120; i.oninput = () => { const n = load(); n[key] = d[key] = i.value; save(n); }; l.append(i); return l; };
    box.append(field('model', 'Модель'), field('serial', 'Серийный номер'));
    const list = el('div', 'dtlist');
    CHECKS.forEach(([id, title]) => { const a = el('a', 'dtline' + (d.res[id] ? (d.res[id].ok ? ' ok' : ' bad') : ''), `<span aria-hidden="true">${(window.CALC_ICONS || {})[id] || ''}</span><b>${esc(tr(title))}</b><em>${esc(mark(d.res[id]))}</em>`); a.href = '#/' + id; list.append(a); });
    box.append(list, field('note', 'Замечания'), row(btn('🖨 Печать / PDF', () => printReport(load()), 'pr'), btn('Очистить отчёт', () => { if (!confirm(tr('Очистить отметки и поля отчёта?'))) return; save({ res: {} }); open('dt-report', box); })));
  }

  const PAGES = { 'dt-report': report, 'dt-screen': screenTest, 'dt-touch': touchTest, 'dt-keyboard': keyboardTest, 'dt-mouse': mouseTest, 'dt-sound': soundTest, 'dt-mic': micTest, 'dt-camera': cameraTest, 'dt-battery': batteryTest, 'dt-phone': phoneTest, 'dt-net': netTest, 'dt-speed': speedTest, 'dt-info': infoTest };

  function verdict(id) {
    const v = el('div', 'dtverdict'), now = el('span', 'hint');
    const set = ok => { const d = load(); d.res[id] = { ok, t: Date.now() }; save(d); paint(); };
    const paint = () => { now.textContent = tr('Отметка') + ': ' + mark(load().res[id]); };
    const a = el('a', 'pcbtn', '📋 ' + esc(tr('Отчёт'))); a.href = '#/dt-report';
    v.append(now, row(btn('✅ Всё работает', () => set(true)), btn('❌ Есть проблема', () => set(false)), a)); paint(); return v;
  }

  function open(id, box) {
    cleanup(); box.innerHTML = ''; box.classList.add('dtbox'); if (box.parentElement) box.parentElement.classList.add('dtwrap');
    const body = el('div', 'dtbody'); box.append(body); PAGES[id](body);
    if (CHECKS.some(x => x[0] === id)) box.append(verdict(id));
  }

  window.DevTests = { gaugePos, open, wear, system, parseHw, cleanGpu, WIN_CMD, TESTS };

  Object.assign(window.UZ || (window.UZ = {}), {
    'Проверка устройств': 'Qurilmalarni tekshirish', 'Тесты для ноутбука, компьютера и телефона': 'Noutbuk, kompyuter va telefon uchun testlar',
    'Проверка устройства: отчёт': 'Qurilma tekshiruvi: hisobot', 'Чек-лист всех тестов и печать отчёта — для покупки или продажи б/у техники': 'Barcha testlar ro‘yxati va hisobotni chop etish — ishlatilgan texnika oldi-sotdisi uchun',
    'Экран: битые пиксели и цвета': 'Ekran: o‘lik piksellar va ranglar', 'Сплошные цвета на весь экран, градиент, сетка и частота обновления': 'Butun ekranga ranglar, gradient, to‘r va yangilanish chastotasi',
    'Сенсорный экран и тачскрин': 'Sensorli ekran', 'Закрасьте весь экран пальцем: найдёт мёртвые зоны и посчитает касания': 'Ekranni barmoq bilan bo‘yang: o‘lik joylarni topadi va teginishlarni sanaydi',
    'Клавиатура: все клавиши': 'Klaviatura: barcha tugmalar', 'Нажимайте клавиши — рабочие подсветятся': 'Tugmalarni bosing — ishlaydiganlari yonadi',
    'Мышь и тачпад': 'Sichqoncha va tachpad', 'Кнопки, колесо, двойные срабатывания и частота опроса': 'Tugmalar, g‘ildirak, qo‘sh bosilish va so‘rov chastotasi',
    'Динамики и наушники': 'Karnaylar va quloqchinlar', 'Левый и правый канал, перебор частот': 'Chap va o‘ng kanal, chastotalar bo‘ylab',
    'Микрофон': 'Mikrofon', 'Уровень сигнала и пробная запись': 'Signal darajasi va sinov yozuvi',
    'Камера': 'Kamera', 'Изображение с веб-камеры или камеры телефона, разрешение и снимок': 'Veb-kamera yoki telefon kamerasi tasviri, aniqlik va surat',
    'Батарея и её износ': 'Batareya va uning eskirishi', 'Заряд, расчёт износа и где посмотреть состояние аккумулятора': 'Quvvat, eskirishni hisoblash va akkumulyator holatini qayerdan ko‘rish',
    'Телефон: вибрация и датчики': 'Telefon: tebranish va datchiklar', 'Вибромотор, гироскоп, акселерометр и GPS': 'Vibromotor, giroskop, akselerometr va GPS',
    'Скорость интернета': 'Internet tezligi', 'Задержка, скорость загрузки и отдачи': 'Kechikish, yuklab olish va yuborish tezligi',
    'Производительность процессора': 'Protsessor unumdorligi', 'Быстрый тест одного и всех ядер, чтобы сравнить устройства': 'Qurilmalarni solishtirish uchun bitta va barcha yadrolar testi',
    'Об этом устройстве': 'Ushbu qurilma haqida', 'Экран, процессор, память, видеокарта, система и браузер': 'Ekran, protsessor, xotira, videokarta, tizim va brauzer',
    'есть': 'bor', 'нет': 'yo‘q',
    'Нажимайте на экран, чтобы менять цвета. Ищите точки другого цвета, пятна и засветы. Выход: Esc или кнопка «Назад» после последнего цвета.': 'Ranglarni almashtirish uchun ekranga bosing. Boshqa rangdagi nuqta, dog‘ va yorug‘ joylarni qidiring. Chiqish: Esc yoki oxirgi rangdan keyin yana bosing.',
    '▶ Начать на весь экран': '▶ Butun ekranda boshlash', 'Нажмите: следующий цвет · Esc: выход': 'Bosing: keyingi rang · Esc: chiqish', 'Разрешение экрана': 'Ekran aniqligi', 'Масштаб': 'Masshtab', 'Глубина цвета': 'Rang chuqurligi', 'Частота обновления': 'Yangilanish chastotasi', 'Гц': 'Gs',
    'Проведите пальцем по всем клеткам. Незакрашенное место — возможная мёртвая зона. Для проверки мультитача коснитесь несколькими пальцами сразу.': 'Barmoqni barcha kataklardan yurgizing. Bo‘yalmagan joy — o‘lik zona bo‘lishi mumkin. Multitach uchun bir necha barmoq bilan tegining.',
    'Поддерживает касаний': 'Teginishlar soni (imkoniyat)', 'Максимум касаний сразу': 'Bir vaqtda eng ko‘p teginish', 'Закрашено': 'Bo‘yaldi', 'Закрыть': 'Yopish',
    'Нажимайте клавиши по очереди: нажатая горит ярко, проверенная остаётся зелёной. Нужна физическая клавиатура. Клавишу Fn браузер не видит.': 'Tugmalarni navbat bilan bosing: bosilgani yorqin yonadi, tekshirilgani yashil qoladi. Jismoniy klaviatura kerak. Fn tugmasini brauzer ko‘rmaydi.',
    'Проверено клавиш': 'Tekshirilgan tugmalar', 'Последняя клавиша': 'Oxirgi tugma', 'Сбросить': 'Tozalash',
    'Щёлкайте всеми кнопками и крутите колесо внутри поля. «Двойные срабатывания» — признак износа кнопки: один щелчок считается за два.': 'Maydon ichida barcha tugmalarni bosing va g‘ildirakni aylantiring. «Qo‘sh bosilish» — tugma eskirgani belgisi.',
    'Левая': 'Chap', 'Средняя (колесо)': 'O‘rta (g‘ildirak)', 'Правая': 'O‘ng', 'Назад': 'Orqaga', 'Вперёд': 'Oldinga', 'Колесо вверх': 'G‘ildirak yuqoriga', 'Колесо вниз': 'G‘ildirak pastga', 'Щелчков': 'Bosishlar', 'Двойные срабатывания': 'Qo‘sh bosilishlar', 'Частота опроса (ориентир)': 'So‘rov chastotasi (taxminan)', 'Очистить поле': 'Maydonni tozalash',
    'Сначала поставьте небольшую громкость. Левая кнопка должна звучать только слева, правая — только справа. При переборе частот не должно быть хрипа и дребезга.': 'Avval ovozni past qiling. Chap tugma faqat chapda, o‘ng tugma faqat o‘ngda eshitilishi kerak. Chastotalar o‘tganda xirillash bo‘lmasin.',
    'Звук': 'Ovoz', 'не поддерживается': 'qo‘llab-quvvatlanmaydi', 'Частота сейчас': 'Hozirgi chastota', '◀ Левый': '◀ Chap', 'Оба': 'Ikkalasi', 'Правый ▶': 'O‘ng ▶', 'Перебор 20 → 20 000 Гц': '20 → 20 000 Gs', 'Низкие 60 Гц': 'Past 60 Gs', 'Высокие 12 000 Гц': 'Yuqori 12 000 Gs', '■ Стоп': '■ To‘xtatish',
    'Доступ запрещён. Разрешите его в настройках браузера и попробуйте снова.': 'Ruxsat berilmagan. Brauzer sozlamalarida ruxsat bering va qayta urinib ko‘ring.', 'Устройство не найдено.': 'Qurilma topilmadi.', 'Не удалось включить. Возможно, устройство занято другой программой или браузер его не поддерживает.': 'Yoqib bo‘lmadi. Qurilma boshqa dastur bilan band bo‘lishi yoki brauzer qo‘llamasligi mumkin.',
    'Нажмите «Включить» и говорите: полоса должна двигаться. Звук никуда не отправляется.': '«Yoqish» ni bosing va gapiring: chiziq qimirlashi kerak. Ovoz hech qayerga yuborilmaydi.', '● Записать 5 секунд': '● 5 soniya yozish', '🎤 Включить': '🎤 Yoqish', 'Пиковый уровень': 'Eng yuqori daraja',
    'Проверьте резкость, пятна и цвета. Видео никуда не отправляется.': 'Aniqlik, dog‘lar va ranglarni tekshiring. Video hech qayerga yuborilmaydi.', '📷 Включить камеру': '📷 Kamerani yoqish', '📸 Снимок': '📸 Surat', 'Сохранить снимок': 'Suratni saqlash', 'Разрешение': 'Aniqlik', 'Мп': 'Mp', 'Кадров в секунду': 'Soniyada kadr',
    'Заряд': 'Quvvat', 'Питание': 'Ta’minot', 'заряжается / от сети': 'zaryadlanmoqda / tarmoqdan', 'от батареи': 'batareyadan', 'До полной зарядки': 'To‘liq zaryadgacha', 'Хватит примерно на': 'Taxminan yetadi', 'ч': 'soat', 'мин': 'daqiqa', 'браузер не сообщает': 'brauzer bildirmaydi',
    'Износ батареи': 'Batareya eskirishi', 'Проектная ёмкость (Design capacity)': 'Loyiha sig‘imi (Design capacity)', 'Ёмкость сейчас (Full charge capacity)': 'Hozirgi sig‘im (Full charge capacity)', 'Здоровье батареи': 'Batareya holati', 'Износ': 'Eskirish', 'Оценка': 'Baho', 'хорошая': 'yaxshi', 'заметный износ': 'sezilarli eskirgan', 'пора менять': 'almashtirish vaqti', 'Где взять цифры': 'Raqamlarni qayerdan olish',
    'Ноутбук с Windows': 'Windows noutbuki', 'Откройте командную строку, выполните команду и откройте созданный файл: там есть обе ёмкости.': 'Buyruqlar satrini oching, buyruqni bajaring va yaratilgan faylni oching: ikkala sig‘im ham shu yerda.',
    'Меню Apple → Системные настройки → Аккумулятор → состояние аккумулятора. Число циклов: «Об этом Mac» → Отчёт о системе → Электропитание.': 'Apple menyusi → Tizim sozlamalari → Akkumulyator → holati. Sikllar soni: «Mac haqida» → Tizim hisoboti → Quvvat.',
    'Настройки → Аккумулятор → Состояние аккумулятора: там показана максимальная ёмкость в процентах.': 'Sozlamalar → Akkumulyator → Akkumulyator holati: maksimal sig‘im foizda.', 'Зависит от производителя: поищите «Аккумулятор» или «Уход за устройством» в настройках. Не все телефоны показывают износ.': 'Ishlab chiqaruvchiga bog‘liq: sozlamalardan «Batareya» yoki «Qurilma parvarishi» ni qidiring. Hamma telefon ham eskirishni ko‘rsatmaydi.',
    'Эти проверки рассчитаны на телефон или планшет.': 'Bu tekshiruvlar telefon yoki planshet uchun.', '📳 Вибрация': '📳 Tebranish', 'Вибрация': 'Tebranish', 'сигнал отправлен': 'signal yuborildi', 'браузер не поддерживает (iPhone вибрацию из браузера не даёт)': 'brauzer qo‘llamaydi (iPhone brauzerdan tebranishga ruxsat bermaydi)', '🧭 Гироскоп и акселерометр': '🧭 Giroskop va akselerometr', 'Датчики': 'Datchiklar', 'доступ запрещён': 'ruxsat yo‘q', 'поворачивайте телефон…': 'telefonni aylantiring…', 'работают': 'ishlayapti', 'Наклон (альфа / бета / гамма)': 'Qiyalik (alfa / beta / gamma)', 'Ускорение (x / y / z)': 'Tezlanish (x / y / z)', 'определяю…': 'aniqlanmoqda…', 'не удалось определить': 'aniqlab bo‘lmadi', 'м': 'm',
    'Тест скачивает и отправляет до 30 МБ случайных данных на сервер сайта. На мобильном интернете это расходует трафик.': 'Test sayt serveridan 30 MB gacha ma’lumot yuklaydi va yuboradi. Mobil internetda trafik sarflanadi.', '▶ Начать тест': '▶ Testni boshlash', 'Идёт тест…': 'Test ketmoqda…', 'Готово': 'Tayyor', 'Задержка (пинг)': 'Kechikish (ping)', 'Загрузка': 'Yuklab olish', 'Отдача': 'Yuborish', 'Мбит/с': 'Mbit/s', 'мс': 'ms', 'Ошибка': 'Xato', 'Нет связи с сервером': 'Server bilan aloqa yo‘q', 'Тип соединения': 'Ulanish turi',
    'Результат — условные баллы: чем больше, тем быстрее. Сравнивайте устройства в одном и том же браузере, подключив их к розетке и закрыв тяжёлые программы.': 'Natija — shartli ball: qancha ko‘p bo‘lsa, shuncha tez. Qurilmalarni bir xil brauzerda, tokka ulab va og‘ir dasturlarni yopib solishtiring.', 'Одно ядро': 'Bitta yadro', 'Все ядра': 'Barcha yadrolar', 'Прирост от всех ядер': 'Barcha yadrolardan o‘sish', 'Потоков процессора': 'Protsessor oqimlari',
    'Это то, что сообщает браузер. Он округляет объём памяти и не показывает модель процессора и дисков.': 'Bu brauzer bildirgan ma’lumot. U xotirani yaxlitlaydi, protsessor va disk modelini ko‘rsatmaydi.', 'Система': 'Tizim', 'Браузер': 'Brauzer', 'Оперативная память': 'Tezkor xotira', '8 ГБ или больше': '8 GB yoki ko‘proq', 'ГБ': 'GB', 'Видеокарта': 'Videokarta', 'Сенсорный экран': 'Sensorli ekran', 'Язык системы': 'Tizim tili', 'Место, доступное сайту': 'Sayt uchun joy', 'Копировать': 'Nusxalash', 'Скопировано': 'Nusxalandi',
    'работает': 'ishlaydi', 'есть проблема': 'muammo bor', 'не проверялось': 'tekshirilmagan', 'Отчёт о проверке устройства': 'Qurilma tekshiruvi hisoboti', 'Модель': 'Model', 'Серийный номер': 'Seriya raqami', 'Проверка': 'Tekshiruv', 'Итог': 'Natija', 'Замечания': 'Izohlar', 'Дата': 'Sana',
    'Сведения от браузера (того устройства, где открыт отчёт)': 'Brauzer ma’lumotlari (hisobot ochilgan qurilma)', 'Отметки поставлены вручную тем, кто проверял.': 'Belgilar tekshirgan odam tomonidan qo‘lda qo‘yilgan.',
    'Пройдите тесты по очереди и в каждом отметьте итог. Здесь соберётся отчёт — его можно напечатать или сохранить в PDF.': 'Testlarni navbat bilan o‘ting va har birida natijani belgilang. Bu yerda hisobot yig‘iladi — chop etish yoki PDF saqlash mumkin.', '🖨 Печать / PDF': '🖨 Chop etish / PDF', 'Очистить отчёт': 'Hisobotni tozalash', 'Очистить отметки и поля отчёта?': 'Belgilar va maydonlar tozalansinmi?',
    'Полные характеристики: модель, бренд, память, диски': 'To‘liq xususiyatlar: model, brend, xotira, disklar', 'Сайту браузер их не отдаёт. Выполните команду на компьютере и вставьте результат: он разбирается здесь же и никуда не отправляется. Команда только читает сведения.': 'Brauzer ularni saytga bermaydi. Kompyuterda buyruqni bajaring va natijani qo‘ying: u shu yerda o‘qiladi va hech qayerga yuborilmaydi. Buyruq faqat ma’lumot o‘qiydi.',
    'Компьютер или ноутбук с Windows': 'Windows kompyuter yoki noutbuk', '1. Нажмите «Скопировать команду».': '1. «Buyruqni nusxalash» ni bosing.', '2. Нажмите клавишу Windows, напишите powershell и нажмите Enter.': '2. Windows tugmasini bosing, powershell deb yozing va Enter ni bosing.', '3. Вставьте команду (правая кнопка мыши), нажмите Enter и дождитесь OK.': '3. Buyruqni qo‘ying (sichqonchaning o‘ng tugmasi), Enter ni bosing va OK ni kuting.', '4. Вернитесь сюда и нажмите Ctrl+V в поле ниже.': '4. Shu yerga qaytib, pastdagi maydonda Ctrl+V ni bosing.',
    'Откройте «Терминал», выполните команду и вставьте результат в поле ниже.': '«Terminal» ni oching, buyruqni bajaring va natijani pastdagi maydonga qo‘ying.', 'Телефон': 'Telefon', 'Android: Настройки → О телефоне. iPhone: Настройки → Основные → Об этом устройстве. Запустить такую команду на телефоне нельзя.': 'Android: Sozlamalar → Telefon haqida. iPhone: Sozlamalar → Asosiy → Qurilma haqida. Telefonda bunday buyruqni bajarib bo‘lmaydi.',
    '📋 Скопировать команду': '📋 Buyruqni nusxalash', 'Вставьте сюда результат команды (Ctrl+V)': 'Buyruq natijasini shu yerga qo‘ying (Ctrl+V)', 'Не похоже на результат команды. Выполните команду и вставьте ещё раз.': 'Bu buyruq natijasiga o‘xshamaydi. Buyruqni bajarib, qayta qo‘ying.', 'В отчёт о проверке': 'Tekshiruv hisobotiga', 'Удалить': 'O‘chirish', 'Полные характеристики (вставлены вручную)': 'To‘liq xususiyatlar (qo‘lda qo‘yilgan)',
    'Компьютер': 'Kompyuter', 'Бренд': 'Brend', 'Материнская плата': 'Ona plata', 'Версия BIOS': 'BIOS versiyasi', 'Процессор': 'Protsessor', 'Производитель': 'Ishlab chiqaruvchi', 'Ядер / потоков': 'Yadro / oqim', 'Базовая частота': 'Asosiy chastota', 'ГГц': 'GGs', 'МГц': 'MGs', 'МБ': 'MB', 'Кэш L2 / L3': 'L2 / L3 kesh', 'Разъём': 'Soket', 'Всего': 'Jami', 'Занято слотов': 'Band slotlar', 'из': '/', 'Максимум по данным платы': 'Plata bo‘yicha maksimum', 'Планка': 'Plata (RAM)', 'Видеопамять': 'Videoxotira', 'Версия драйвера': 'Drayver versiyasi', 'Диски': 'Disklar', 'Диск': 'Disk', 'исправен': 'soz', 'требует внимания': 'e’tibor talab qiladi', 'Батарея': 'Batareya', 'Проектная ёмкость': 'Loyiha sig‘imi', 'Ёмкость сейчас': 'Hozirgi sig‘im', 'Циклов заряда': 'Zaryad sikllari', 'Модель устройства': 'Qurilma modeli', 'Архитектура': 'Arxitektura',
    'Отметка': 'Belgi', 'Отчёт': 'Hisobot', '✅ Всё работает': '✅ Hammasi ishlaydi', '❌ Есть проблема': '❌ Muammo bor',
  });
})();
