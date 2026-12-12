/* Аккаунт и синхронизация. Без входа приложение работает как раньше (данные только на этом устройстве).
   После входа через Telegram настройки, сметы, сборки ПК, историю и порядок блоков можно синхронизировать между устройствами.
   Побеждает более новое изменение ключа. Перед заменой локальных данных сохраняется резервная копия. */
(function () {
  const KEEP = /^(estimate:v1|pc:v1|pc:prices|pc:costs|pc:saved|qr:saved|fav:v1|seller:v1|seller:img|cl:[\w-]{1,40}|jr:[\w-]{1,40}|pi:[\w-]{1,40}|msg:v1|tasks:v1|mn:\d{4}-\d{2}|v2:[\w-]{1,60}|hist2:[\w-]{1,60}|order:[\w:-]{1,70}|estPrice:[\w-]{1,60}|lang|theme|stepsOpen|explainOpen|histOpen|hist)$/;
  const ls = window.localStorage;
  const rawSet = Storage.prototype.setItem, rawRem = Storage.prototype.removeItem, rawGet = Storage.prototype.getItem;
  const cfg = window.APP_CONFIG || {};
  const A = () => window.AppAPI;
  const tr = s => (A() ? A().tr(s) : s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  Object.assign(window.UZ || (window.UZ = {}), {
    'Аккаунт': 'Akkaunt', 'Вход и синхронизация': 'Kiriş va sinxronlaş', 'Данные на всех устройствах': 'Barça qurilmalarda ma’lumotlar',
    'Без входа всё работает: данные хранятся только на этом устройстве. Войдите, чтобы настройки, сметы, сборки ПК, история и порядок блоков были и на телефоне, и на компьютере.': 'Kirmasdan ham hammasi işlaydi: ma’lumotlar faqat şu qurilmada saqlanadi. Sozlamalar, smetalar, PK yiğmalari, tarix va bloklar tartibi telefon va kompyuterda ham bõlişi uçun kiring.',
    'Войти через Telegram': 'Telegram orqali kiriş', 'Вход пока не настроен': 'Kiriş hali sozlanmagan', 'Для входа нужен интернет': 'Kiriş uçun internet kerak',
    'Вы вошли': 'Siz kirdingiz', 'Синхронизация включена': 'Sinxronlaş yoqilgan', 'Последняя синхронизация': 'Oxirgi sinxronlaş', 'Синхронизировать сейчас': 'Hozir sinxronlaş', 'Выйти': 'Çiqiş',
    'Удалить мои данные из облака': 'Ma’lumotlarimni bulutdan õçiriş', 'Удалить данные из облака и аккаунт? На устройствах данные останутся.': 'Bulutdagi ma’lumotlar va akkaunt õçirilsinmi? Qurilmalarda ma’lumotlar qoladi.',
    'Курсы валют не синхронизируются: они остаются только на устройстве.': 'Valyuta kurslari sinxronlanmaydi: ular faqat qurilmada qoladi.',
    'Ошибка входа. Попробуйте ещё раз.': 'Kirişda xatolik. Qayta urinib kõring.', 'Нет связи с сервером': 'Server bilan aloqa yõq', 'Резервные копии': 'Zaxira nusxalar',
    'Ждём подтверждения в Telegram…': 'Telegramda tasdiqlaş kutilmoqda…', 'Откройте Telegram, нажмите «Старт» и «Да, это я». Потом вернитесь сюда.': 'Telegramni oçing, «Start» va «Ha, bu men» tugmasini bosing. Sõng bu yerga qayting.', 'Открыть Telegram': 'Telegramni oçiş', 'Отмена': 'Bekor qiliş', 'Другой способ: по номеру телефона': 'Boşqa usul: telefon raqami bõyiça',
    'Вернуть': 'Qaytariş', 'Перед синхронизацией на этом устройстве были другие данные. Их копии сохранены.': 'Sinxronlaşdan oldin bu qurilmada boşqa ma’lumotlar bor edi. Ularning nusxalari saqlangan.', 'никогда': 'heç qaçon', 'Версия с другого устройства заменила эту — копия сохранена': 'Boşqa qurilmadagi versiya buni almaştirdi — nusxa saqlandi',
  });

  /* ───── метаданные: когда ключ менялся последний раз ───── */
  const J = (k, d) => { try { const v = JSON.parse(rawGet.call(ls, k)); return v == null ? d : v; } catch { return d; } };
  const W = (k, v) => { try { rawSet.call(ls, k, JSON.stringify(v)); } catch { /* ignore */ } };
  let meta = J('sync:meta', {}), dirty = new Set(J('sync:dirty', [])), user = J('sync:user', null), applying = false, timer = null, lastErr = '';
  const saveMeta = () => { W('sync:meta', meta); W('sync:dirty', [...dirty]); };
  const mark = k => { meta[k] = Date.now(); dirty.add(k); saveMeta(); if (user) schedule(); };

  Storage.prototype.setItem = function (k, v) { rawSet.call(this, k, v); if (this === ls && !applying && KEEP.test(k)) mark(k); };
  Storage.prototype.removeItem = function (k) { rawRem.call(this, k); if (this === ls && !applying && KEEP.test(k)) mark(k); };

  /* ───── сервер ───── */
  async function api(path, opt = {}) {
    const r = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...opt, headers: { 'x-requested-with': 'app', ...(opt.body ? { 'content-type': 'application/json' } : {}), ...(opt.headers || {}) } });
    let data = null; try { data = await r.json(); } catch { /* пусто */ }
    return { ok: r.ok, status: r.status, data };
  }
  const emit = keys => { if (keys.length) window.dispatchEvent(new CustomEvent('sync:applied', { detail: keys })); };

  async function pull() {
    const since = J('sync:since', 0);
    const r = await api('/api/sync?since=' + since); if (!r.ok) { if (r.status === 401) logoutLocal(); throw new Error('pull ' + r.status); }
    const changed = [];
    applying = true;
    try {
      for (const it of r.data.items || []) {
        if (!KEEP.test(it.k)) continue;
        const lt = meta[it.k];
        if (lt !== undefined && it.t <= lt) continue;           // локальная версия новее — оставляем и отправим на сервер
        const local = rawGet.call(ls, it.k);
        if (it.v === local) { meta[it.k] = it.t; dirty.delete(it.k); continue; }
        // на устройстве были данные, возраст которых неизвестен: сохраняем копию перед заменой
        if (lt === undefined && local != null && local !== '' && !/^(lang|theme|stepsOpen|explainOpen|histOpen)$/.test(it.k)) { try { rawSet.call(ls, 'sync:bak:' + it.k, local); } catch { /* ignore */ } }
        if (it.v == null) rawRem.call(ls, it.k); else rawSet.call(ls, it.k, it.v);
        meta[it.k] = it.t; dirty.delete(it.k); changed.push(it.k);
      }
    } finally { applying = false; }
    // локальные ключи без отметки времени (старше синхронизации) отправим на сервер
    Object.keys(ls).forEach(k => { if (KEEP.test(k) && !(k in meta)) { meta[k] = Date.now(); dirty.add(k); } });
    W('sync:since', Math.max(0, (r.data.now || Date.now()) - 5000)); saveMeta(); emit(changed);
    return changed;
  }

  /* отправляем порциями: сервер принимает не больше 300 ключей за раз, а документы лежат по ключу на каждый */
  async function push() {
    const queue = [...dirty];
    while (queue.length) {
      const keys = []; let size = 0;
      while (queue.length && keys.length < 100 && size < 600000) { const k = queue.shift(); keys.push(k); size += (rawGet.call(ls, k) || '').length; }
      const items = keys.map(k => ({ k, v: rawGet.call(ls, k), t: meta[k] || Date.now() }));
      const r = await api('/api/sync', { method: 'POST', body: JSON.stringify({ items }) });
      if (!r.ok) { if (r.status === 401) logoutLocal(); throw new Error('push ' + r.status); }
      keys.forEach((k, i) => { if ((meta[k] || 0) <= items[i].t) dirty.delete(k); });
      saveMeta();
    }
  }

  async function syncNow() {
    if (!user || !navigator.onLine) return false;
    try { await pull(); await push(); lastErr = ''; W('sync:last', Date.now()); paintStatus(); return true; }
    catch (e) { lastErr = String(e.message || e); paintStatus(); return false; }
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(() => { syncNow(); }, 2500); }

  const aiChanged = () => { if (window.AI) window.AI.refresh(); };
  function logoutLocal() { user = null; try { rawRem.call(ls, 'sync:user'); } catch { /* ignore */ } paintHeader(); paintStatus(); aiChanged(); }

  async function loadUser() {
    if (!navigator.onLine) return;
    try {
      const r = await api('/api/me'); if (!r.ok) return;
      configured = r.data.configured !== false;
      if (r.data.user) { const first = !user, wasAdmin = !!(user && user.admin); user = Object.assign({}, r.data.user, { admin: !!r.data.admin }); W('sync:user', user); paintHeader(); if (first) aiChanged(); if (/^#\/account/.test(location.hash) && (first || wasAdmin !== user.admin)) open(document.getElementById('view')); if (first) { await syncNow(); } else syncNow(); }
      else if (user) logoutLocal();
    } catch { /* офлайн */ }
  }
  let configured = true;

  /* ───── интерфейс ───── */
  function paintHeader() {
    const b = document.getElementById('accBtn'); if (!b) return;
    b.classList.toggle('on', !!user); b.title = user ? (user.name || 'Telegram') : tr('Аккаунт');
    if (user) b.textContent = (user.name || 'T').trim().charAt(0).toUpperCase() || 'T';
    else b.innerHTML = '<svg class="hi-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.2-4 4-6 7.5-6s6.3 2 7.5 6"/></svg>';
  }
  let statusEl = null;
  function paintStatus() {
    if (!statusEl || !statusEl.isConnected) return;
    const last = J('sync:last', 0);
    statusEl.innerHTML = `${esc(tr('Последняя синхронизация'))}: <b>${last ? new Date(last).toLocaleString('ru-RU') : esc(tr('никогда'))}</b>${lastErr ? ` <span class="syncerr">· ${esc(tr('Нет связи с сервером'))}</span>` : ''}`;
  }
  function backups() { return Object.keys(ls).filter(k => k.startsWith('sync:bak:')).map(k => k.slice(9)); }

  /* ───── вход через бота: ссылка t.me/<бот>?start=<токен>, подтверждение в Telegram, опрос сервера ───── */
  const loginUrl = token => 'https://t.me/' + cfg.tgBot + '?start=' + token;
  const pending = () => { const p = J('sync:login', null); return p && p.token && Date.now() - p.t < 10 * 60000 ? p : null; };
  const clearPending = () => { try { rawRem.call(ls, 'sync:login'); } catch { /* ignore */ } stopPoll(); };
  let pollTimer = null, pollBusy = false;
  const stopPoll = () => { clearInterval(pollTimer); pollTimer = null; };
  async function pollOnce(view) {
    const p = pending(); if (!p) { stopPoll(); return; }
    if (pollBusy || !navigator.onLine) return; pollBusy = true;
    try {
      const r = await api('/api/auth/poll', { method: 'POST', body: JSON.stringify({ token: p.token }) });
      const d = r.data || {};
      if (d.ok) { clearPending(); user = d.user; W('sync:user', user); paintHeader(); loadUser(); if (view && /^#\/account/.test(location.hash)) open(view); else toast(tr('Вы вошли')); }
      else if (d.denied || d.expired) { clearPending(); if (view && /^#\/account/.test(location.hash)) open(view); }
    } catch { /* офлайн — попробуем позже */ } finally { pollBusy = false; }
  }
  function resume(view) { if (pollTimer || !pending()) return; pollTimer = setInterval(() => pollOnce(view), 2000); pollOnce(view); }
  function toast(t) { const d = el('div', 'toast', esc(t)); document.body.append(d); setTimeout(() => d.classList.add('show'), 10); setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 300); }, 2000); }
  async function startLogin(btn, view) {
    btn.disabled = true;
    const win = window.open('', '_blank');   // открываем сразу, пока браузер считает это нажатием
    try {
      const r = await api('/api/auth/start', { method: 'POST', body: '{}' });
      if (!r.ok || !r.data || !r.data.token) throw new Error('start');
      W('sync:login', { token: r.data.token, t: Date.now() });
      const url = loginUrl(r.data.token);
      if (win) { win.location = url; } else { location.href = url; }
      open(view);
    } catch (e) { if (win) win.close(); btn.disabled = false; toast(tr('Нет связи с сервером')); }
  }

  function open(view) {
    document.title = tr('Аккаунт') + ' — ' + tr('Калькулятор');
    view.innerHTML = '';
    const back = el('a', 'back', tr('← Все категории')); back.href = '#/';
    const head = el('div', 'head'); head.innerHTML = `<span class="ico big" style="--c:#0ea5e9">👤</span><div><h1>${esc(tr('Вход и синхронизация'))}</h1><p class="sub">${esc(tr('Данные на всех устройствах'))}</p></div>`;
    view.append(back, head);
    const box = el('div', 'panel acc'); view.append(box);
    if (window.Profile) view.append(window.Profile.menu(user));
    const err = /err=/.test(location.hash) ? el('div', 'syncerr big', esc(tr('Ошибка входа. Попробуйте ещё раз.'))) : null;
    if (err) box.append(err);
    if (!user) {
      box.append(el('p', 'accinfo', esc(tr('Без входа всё работает: данные хранятся только на этом устройстве. Войдите, чтобы настройки, сметы, сборки ПК, история и порядок блоков были и на телефоне, и на компьютере.'))));
      const w = el('div', 'tgbox'); box.append(w);
      if (!navigator.onLine) w.append(el('p', 'hint', esc(tr('Для входа нужен интернет'))));
      else if (!cfg.tgBot || !configured) w.append(el('p', 'hint', esc(tr('Вход пока не настроен'))));
      else {
        const pend = pending();
        if (pend) {
          w.append(el('div', 'tgwait', `<span class="spin"></span><div><b>${esc(tr('Ждём подтверждения в Telegram…'))}</b><small>${esc(tr('Откройте Telegram, нажмите «Старт» и «Да, это я». Потом вернитесь сюда.'))}</small></div>`));
          const r = el('div', 'estexp');
          const a = el('a', 'estbtn pr', esc(tr('Открыть Telegram'))); a.href = loginUrl(pend.token); a.target = '_blank'; a.rel = 'noopener';
          const c = el('button', 'estbtn', esc(tr('Отмена'))); c.type = 'button'; c.onclick = () => { clearPending(); open(view); };
          r.append(a, c); w.append(r); resume(view);
        } else {
          const b = el('button', 'tgbtn', '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M9.04 15.3l-.38 5.32c.54 0 .77-.23 1.05-.5l2.52-2.4 5.22 3.82c.96.53 1.64.25 1.9-.88l3.44-16.1c.31-1.42-.51-1.98-1.45-1.63L1.1 10.7c-1.38.54-1.36 1.31-.25 1.66l5.18 1.62 12.03-7.58c.57-.35 1.08-.16.66.22z"/></svg> ' + esc(tr('Войти через Telegram'))); b.type = 'button';
          b.onclick = () => startLogin(b, view); w.append(b);
          const d = el('details', 'tgalt'); d.append(el('summary', '', esc(tr('Другой способ: по номеру телефона'))));
          const dw = el('div', 'tgbox'); d.append(dw);
          d.addEventListener('toggle', () => { if (d.open && !dw.firstChild) { const sc = document.createElement('script'); sc.async = true; sc.src = 'https://telegram.org/js/telegram-widget.js?22'; sc.setAttribute('data-telegram-login', cfg.tgBot); sc.setAttribute('data-size', 'large'); sc.setAttribute('data-radius', '12'); sc.setAttribute('data-auth-url', '/api/auth/telegram'); sc.setAttribute('data-request-access', 'write'); dw.append(sc); } });
          w.append(d);
        }
      }
    } else {
      box.append(el('div', 'accuser', `${user.photo ? `<img src="${esc(user.photo)}" alt="" referrerpolicy="no-referrer">` : '<span class="ico">T</span>'}<div><b>${esc(user.name || 'Telegram')}</b><small>${user.username ? '@' + esc(user.username) : 'Telegram ID ' + esc(user.id)}</small></div>`));
      box.append(el('p', 'accinfo ok', '✓ ' + esc(tr('Синхронизация включена'))));
      statusEl = el('p', 'accinfo'); box.append(statusEl); paintStatus();
      const row = el('div', 'estexp');
      const b1 = el('button', 'estbtn pr', '⟳ ' + esc(tr('Синхронизировать сейчас'))); b1.type = 'button'; b1.onclick = async () => { b1.disabled = true; await syncNow(); b1.disabled = false; };
      const b2 = el('button', 'estbtn', esc(tr('Выйти'))); b2.type = 'button'; b2.onclick = async () => { try { await api('/api/logout', { method: 'POST', body: '{}' }); } catch { /* ignore */ } logoutLocal(); open(view); };
      const b3 = el('button', 'estbtn danger', esc(tr('Удалить мои данные из облака'))); b3.type = 'button';
      b3.onclick = async () => { if (!confirm(tr('Удалить данные из облака и аккаунт? На устройствах данные останутся.'))) return; try { await api('/api/sync', { method: 'DELETE' }); } catch { /* ignore */ } logoutLocal(); open(view); };
      row.append(b1, b2, b3); box.append(row);
      box.append(el('p', 'accinfo small', esc(tr('Курсы валют не синхронизируются: они остаются только на устройстве.'))));
      const bk = backups();
      if (bk.length) {
        const d = el('details', 'accbak'); d.append(el('summary', '', esc(tr('Резервные копии')) + ` (${bk.length})`)); d.append(el('p', 'accinfo small', esc(tr('Перед синхронизацией на этом устройстве были другие данные. Их копии сохранены.'))));
        bk.forEach(k => { const r = el('div', 'bakrow', `<code>${esc(k)}</code>`); const b = el('button', 'estbtn', esc(tr('Вернуть'))); b.type = 'button'; b.onclick = () => { const v = rawGet.call(ls, 'sync:bak:' + k); if (v != null) { ls.setItem(k, v); } rawRem.call(ls, 'sync:bak:' + k); emit([k]); open(view); }; r.append(b); d.append(r); });
        box.append(d);
      }
    }
  }

  function start() {
    paintHeader();
    const b = document.getElementById('accBtn'); if (b) b.onclick = () => { location.hash = '#/account'; };
    loadUser();
    if (pending()) resume(document.getElementById('view'));
    setInterval(() => { if (user && document.visibilityState === 'visible') syncNow(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (user) syncNow(); else if (pending()) { resume(document.getElementById('view')); pollOnce(document.getElementById('view')); } });
    window.addEventListener('online', () => { if (user) syncNow(); else loadUser(); });
    if (/err=/.test(location.hash)) { /* остаётся на странице аккаунта */ }
  }
  window.Sync = { open, syncNow, touch: () => { }, user: () => user, _meta: () => meta, _dirty: () => dirty };
  window.Account = { open };
  if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', start); else start(); // скрипты с defer: ждём, пока выполнится app.js
})();
