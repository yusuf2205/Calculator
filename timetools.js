/* Секундомер и таймер. Время считается по часам устройства, поэтому не отстаёт, когда вкладка в фоне.
   Чистые функции — в window.TimeKit (их проверяют тесты). */
(function () {
  const K = window.ToolKit, { tr, esc, el, btn, row, field, input, select, grid, register, words } = K;
  const CAT = 'life';

  const pad = (n, l = 2) => String(Math.floor(n)).padStart(l, '0');
  /* 3723450 мс → «1:02:03.45»; без часов — «02:03.45» */
  function fmtTime(ms, hundredths = true) {
    ms = Math.max(0, Math.floor(ms)); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, c = Math.floor(ms % 1000 / 10);
    return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s) + (hundredths ? '.' + pad(c) : '');
  }
  /* «5», «90 с», «1:30», «1:02:03», «2 ч 5 мин» → миллисекунды (0, если не понятно) */
  function parseDuration(text) {
    const t = String(text || '').trim().toLowerCase().replace(',', '.'); if (!t) return 0;
    if (/^\d+(:\d+){1,2}$/.test(t)) { const p = t.split(':').map(Number); return (p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]) * 1000; }
    let total = 0, hit = false; const re = /(\d+(?:\.\d+)?)\s*(ч|час\w*|h|hr|soat|мин\w*|м|min\w*|m|daq\w*|с|сек\w*|s|sec\w*)?/g; let m;
    while ((m = re.exec(t))) { const v = parseFloat(m[1]), u = m[2] || 'м'; hit = true; total += /^(ч|h|soat)/.test(u) ? v * 3600 : /^(с|s)/.test(u) ? v : v * 60; }
    return hit ? Math.round(total * 1000) : 0;
  }
  /* круги: для каждого — время круга и общее время, лучший и худший */
  function lapStats(marks) {
    const laps = marks.map((t, i) => ({ n: i + 1, total: t, lap: t - (i ? marks[i - 1] : 0) }));
    if (laps.length < 2) return { laps, best: -1, worst: -1 };
    let best = 0, worst = 0; laps.forEach((l, i) => { if (l.lap < laps[best].lap) best = i; if (l.lap > laps[worst].lap) worst = i; });
    return { laps, best, worst };
  }
  window.TimeKit = { fmtTime, parseDuration, lapStats };

  let ctx = null;
  function beep(times = 3) {
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = ctx || new C(); if (ctx.state === 'suspended') ctx.resume();
      for (let i = 0; i < times; i++) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * .45; o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.4, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .3); o.start(t); o.stop(t + .32); }
    } catch { /* без звука */ }
    try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch { /* не страшно */ }
  }
  /* тикает, пока страница на экране; сам останавливается, когда инструмент закрыт */
  function ticker(box, fn) { const id = setInterval(() => { if (!box.isConnected) { clearInterval(id); return; } fn(); }, 50); return () => clearInterval(id); }

  /* ───── секундомер ───── */
  register('time-stopwatch', 'Секундомер', 'С кругами: время каждого круга, лучший и худший', 'секундомер хронометр круги засечь время stopwatch soat sekundomer', box => {
    let base = 0, start = 0, marks = [];
    const now = () => base + (start ? performance.now() - start : 0);
    const disp = el('div', 'swdisp', '00:00.00'); disp.setAttribute('aria-live', 'off');
    const list = el('div', 'tllist');
    const go = btn('▶ Старт', () => {
      if (start) { base += performance.now() - start; start = 0; } else start = performance.now();
      sync();
    }, 'pr');
    const lap = btn('⚑ Круг', () => { if (!start) return; marks.push(Math.round(now())); draw(); });
    const reset = btn('↺ Сброс', () => { base = 0; start = 0; marks = []; sync(); draw(); });
    const sync = () => { go.textContent = tr(start ? '⏸ Пауза' : base ? '▶ Дальше' : '▶ Старт'); lap.disabled = !start; reset.disabled = !start && !base; show(); };
    const show = () => { disp.textContent = fmtTime(now()); };
    function draw() {
      list.innerHTML = ''; const st = lapStats(marks);
      st.laps.slice().reverse().forEach(l => {
        const r = el('div', 'dtrow2' + (l.n - 1 === st.best ? ' swbest' : l.n - 1 === st.worst ? ' swworst' : ''));
        r.append(el('b', '', '#' + l.n), el('span', '', fmtTime(l.lap)), el('small', '', fmtTime(l.total))); list.append(r);
      });
    }
    ticker(box, () => { if (start) show(); });
    box.append(disp, row(go, lap, reset), list); sync();
    document.addEventListener('keydown', function h(e) { if (!box.isConnected) { document.removeEventListener('keydown', h); return; } if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test((e.target || {}).tagName || '')) { e.preventDefault(); go.click(); } });
  }, CAT);

  /* ───── таймер ───── */
  register('time-timer', 'Таймер', 'Обратный отсчёт со звуком: чай, яйца, тренировка, помодоро', 'таймер обратный отсчёт будильник помодоро timer taymer hisoblagich', box => {
    const PRESETS = [['1 мин', 60], ['3 мин', 180], ['5 мин', 300], ['10 мин', 600], ['15 мин', 900], ['25 мин (помодоро)', 1500], ['1 час', 3600]];
    const inp = input('5:00', 'ММ:СС', 10); inp.inputMode = 'text'; inp.setAttribute('aria-label', tr('Время: 5, 1:30 или 1:02:03'));
    const disp = el('div', 'swdisp', '05:00'), bar = el('div', 'tmbar'), fill = el('i'); bar.append(fill);
    let total = parseDuration(inp.value), end = 0, left = total, ringing = false; const origTitle = document.title;
    const show = () => { disp.textContent = fmtTime(left, false); fill.style.width = (total ? (1 - left / total) * 100 : 0) + '%'; document.title = end ? fmtTime(left, false) + ' · ' + origTitle : origTitle; };
    const set = ms => { total = left = ms; end = 0; ringing = false; box.classList.remove('tmdone'); inp.value = fmtTime(ms, false); sync(); };
    const go = btn('▶ Старт', () => {
      if (end) { left = end - Date.now(); end = 0; } else {
        if (!left || ringing) { const ms = parseDuration(inp.value); if (!ms) return; total = left = ms; ringing = false; box.classList.remove('tmdone'); }
        end = Date.now() + left; try { if (ctx && ctx.state === 'suspended') ctx.resume(); else if (!ctx) beep(0); } catch { /* ok */ }
      }
      sync();
    }, 'pr');
    const reset = btn('↺ Сброс', () => { const ms = parseDuration(inp.value) || total; set(ms); });
    const sync = () => { go.textContent = tr(end ? '⏸ Пауза' : left && left < total ? '▶ Дальше' : '▶ Старт'); inp.disabled = !!end; show(); };
    inp.onchange = () => { const ms = parseDuration(inp.value); if (ms) set(ms); };
    const chips = el('div', 'dtrow'); PRESETS.forEach(([label, s]) => chips.append(btn(label, () => set(s * 1000))));
    ticker(box, () => {
      if (!end) return; left = end - Date.now();
      if (left <= 0) { left = 0; end = 0; ringing = true; box.classList.add('tmdone'); disp.textContent = '00:00'; beep(5); sync(); disp.textContent = tr('Время вышло!'); document.title = origTitle; return; }
      show();
    });
    box.append(grid(field('Время', inp)), chips, disp, bar, row(go, reset),
      el('p', 'hint', esc(tr('Вводите так: 5, 1:30 или 1:02:03. Звук прозвучит, когда время выйдет. Держите вкладку открытой.')))); sync();
  }, CAT);

  words({
    'Секундомер': 'Sekundomer', 'С кругами: время каждого круга, лучший и худший': 'Doiralar bilan: har bir doira vaqti, eng yaxshi va eng yomon',
    'Таймер': 'Taymer', 'Обратный отсчёт со звуком: чай, яйца, тренировка, помодоро': 'Ovozli teskari sanash: choy, tuxum, mashq, pomodoro',
    '⏸ Пауза': '⏸ Pauza', '▶ Дальше': '▶ Davom', '⚑ Круг': '⚑ Doira', '↺ Сброс': '↺ Qayta',
    '1 мин': '1 daq', '3 мин': '3 daq', '5 мин': '5 daq', '10 мин': '10 daq', '15 мин': '15 daq', '25 мин (помодоро)': '25 daq (pomodoro)', '1 час': '1 soat',
    'Время': 'Vaqt', 'ММ:СС': 'DD:SS', 'Время: 5, 1:30 или 1:02:03': 'Vaqt: 5, 1:30 yoki 1:02:03', 'Время вышло!': 'Vaqt tugadi!',
    'Вводите так: 5, 1:30 или 1:02:03. Звук прозвучит, когда время выйдет. Держите вкладку открытой.': 'Bunday kiriting: 5, 1:30 yoki 1:02:03. Vaqt tugaganda ovoz chiqadi. Varaqni ochiq qoldiring.',
    'Конвертер изображений': 'Rasm konvertori', 'HEIC, WebP, PNG, JPG: перевести фото из одного формата в другой': 'HEIC, WebP, PNG, JPG: rasmni bir formatdan boshqasiga o‘tkazish',
    'Перевести в': 'Qaysi formatga', 'Высокое': 'Yuqori', 'Среднее': 'O‘rtacha', 'Лёгкий файл': 'Yengil fayl', 'Длинная сторона': 'Uzun tomon', 'Как есть': 'O‘zgarishsiz',
    'Не удалось открыть HEIC. Нужен интернет для загрузки библиотеки.': 'HEIC ochilmadi. Kutubxonani yuklash uchun internet kerak.',
    'Не удалось открыть фото. Подойдут JPG, PNG, WebP и HEIC.': 'Rasm ochilmadi. JPG, PNG, WebP va HEIC mos.',
    'Фото с iPhone (HEIC) открываются на любом устройстве. Файлы никуда не отправляются.': 'iPhone rasmlari (HEIC) istalgan qurilmada ochiladi. Fayllar hech qayoqqa yuborilmaydi.',
  });
})();
