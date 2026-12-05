/* Админ-панель (страница admin.html). */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtN = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const dt = t => t ? new Date(t).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : '—';
  const kb = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' МБ' : b > 1024 ? (b / 1024).toFixed(1) + ' КБ' : (b || 0) + ' Б';
  const api = async (path, body) => {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'app' }, body: JSON.stringify(body) } : {});
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || r.status), { status: r.status }); return j;
  };
  const app = $('#app');
  const TABS = [['stats', '📊 Статистика'], ['analytics', '📈 Аналитика'], ['users', '👥 Пользователи'], ['ai', '🤖 ИИ и расходы'], ['feedback', '💬 Отзывы'], ['errors', '🐞 Ошибки'], ['leads', '🛒 Заявки'], ['shares', '🔗 Ссылки'], ['catalog', '🖥 Каталог ПК и цены'], ['import', '📥 Импорт прайса'], ['backup', '💾 Копии']];
  let tab = (location.hash || '').slice(1) || 'stats'; if (!TABS.some(t => t[0] === tab)) tab = 'stats';

  async function boot() {
    let me; try { me = await api('/api/me'); } catch { app.innerHTML = '<div class="msg err">Нет связи с сервером</div>'; return; }
    if (!me.user) { app.innerHTML = '<div class="msg">Сначала войдите через Telegram в приложении (👤), затем вернитесь сюда.<br><br><a href="/#/account">Открыть вход →</a></div>'; return; }
    if (!me.admin) { app.innerHTML = `<div class="msg">Нет доступа.<br>Ваш Telegram ID: <b>${esc(me.user.id)}</b><br><span class="mut">Чтобы стать админом, добавьте этот ID в секрет ADMIN_TG_IDS проекта Cloudflare Pages.</span></div>`; return; }
    app.innerHTML = '<nav id="nav"></nav><main id="main"></main>';
    const nav = $('#nav'); TABS.forEach(([id, t]) => { const b = document.createElement('button'); b.textContent = t; b.dataset.id = id; b.onclick = () => { tab = id; history.replaceState(null, '', '#' + id); show(); }; nav.append(b); });
    show();
  }
  function show() { document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.id === tab)); const m = $('#main'); m.onclick = null; m.innerHTML = '<div class="msg mut">Загрузка…</div>'; ({ stats, analytics, users, ai, feedback, errors, leads,shares, catalog, import: importer, backup }[tab])(m).catch(e => { m.innerHTML = `<div class="msg err">Ошибка: ${esc(e.message)}</div>`; }); }

  function bars(rows) {
    if (!rows.length) return '<p class="mut">Нет данных</p>';
    const max = Math.max(...rows.map(r => r.c));
    return `<div class="bars">${rows.map(r => `<i style="height:${Math.max(6, r.c / max * 100)}%" title="${esc(r.d)}: ${r.c}"><span>${r.c}</span></i>`).join('')}</div><div class="mut" style="display:flex;justify-content:space-between;font-size:11px"><span>${esc(rows[0].d)}</span><span>${esc(rows[rows.length - 1].d)}</span></div>`;
  }
  async function stats(m) {
    const s = await api('/api/admin?a=stats'), k = (l, v, sub) => `<div class="kpi"><small>${l}</small><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
    const names = {}; try { (window.AppCalcs || []).forEach(c => { names[c.id] = c.title; }); } catch { /* нет */ }
    m.innerHTML = `<div class="grid">${s.feedback ? k('Новых отзывов', fmtN(s.feedback.fresh), `всего: ${s.feedback.total || 0}`) : ''}${s.leads ?k('Новых заявок', fmtN(s.leads.fresh), `всего: ${s.leads.total || 0}`) : ''}${k('Пользователей', fmtN(s.users.total), `+${s.users.w || 0} за 7 дн · +${s.users.d || 0} за сутки`)}${k('Активных сессий', fmtN(s.sessions))}${k('Ссылок «Поделиться»', fmtN(s.shares.total), `+${s.shares.w || 0} за 7 дн · ${kb(s.shares.bytes)}`)}${k('Записей в облаке', fmtN(s.kv.c), `${kb(s.kv.bytes)} · ${s.kv.users || 0} польз.`)}${k('Правок каталога', fmtN(s.catalog.c), `цены: ${s.catalog.priced || 0} · скрыто: ${s.catalog.hidden || 0} · своих: ${s.catalog.custom || 0}`)}${k('Ожидают входа', fmtN(s.pendingLogins))}</div>
    <div class="grid"><div class="card"><h2>Новые пользователи (14 дней)</h2>${bars(s.usersDaily)}</div><div class="card"><h2>Новые ссылки (14 дней)</h2>${bars(s.sharesDaily)}</div></div>
    <div class="grid"><div class="card"><h2>Популярные калькуляторы (по истории)</h2>${s.topCalcs.length ? `<table>${s.topCalcs.map(r => `<tr><td>${esc(names[r.id] || r.id)}</td><td class="r"><b>${r.c}</b> польз.</td></tr>`).join('')}</table>` : '<p class="mut">Пока нет данных</p>'}</div>
    <div class="card"><h2>Что хранится в облаке</h2>${s.topKeys.length ? `<table>${s.topKeys.map(r => `<tr><td>${esc(r.p)}</td><td class="r">${r.c} · ${kb(r.bytes)}</td></tr>`).join('')}</table>` : '<p class="mut">Пусто</p>'}</div></div>
    <div class="card"><h2>Состояние системы</h2><div class="row"><span class="tag ${s.env.bot ? 'ok' : 'err'}">Telegram-бот: ${s.env.bot ? 'ключ задан' : 'НЕТ ключа'}</span><span class="tag ${s.env.webhook ? 'ok' : 'err'}">Webhook-секрет: ${s.env.webhook ? 'задан' : 'НЕТ'}</span><span class="tag">Админов: ${s.env.admins}</span><span class="mut">Данные на ${esc(dt(s.now))}</span></div></div>`;
  }

  async function users(m) {
    m.innerHTML = `<div class="card"><div class="row"><input id="q" type="search" placeholder="Поиск: имя, @username, ID" style="flex:1;min-width:200px"><button class="b p" id="go">Найти</button></div></div><div class="card" id="list"></div>`;
    const load = async () => {
      const d = await api('/api/admin?a=users&q=' + encodeURIComponent($('#q').value.trim())), box = $('#list');
      box.innerHTML = d.users.length ? `<table><thead><tr><th>Пользователь</th><th>Регистрация</th><th class="r">Сессий</th><th class="r">Данные</th><th>Посл. синхр.</th><th></th></tr></thead><tbody>${d.users.map(u => `<tr data-id="${esc(u.id)}"><td><b>${esc(u.name || '—')}</b><br><span class="mut">${u.username ? '@' + esc(u.username) + ' · ' : ''}ID ${esc(u.id)}</span></td><td>${esc(dt(u.created))}</td><td class="r">${u.sessions}</td><td class="r">${u.keys} · ${kb(u.bytes)}</td><td>${esc(dt(u.last))}</td><td><div class="row"><button class="b" data-a="data">Данные</button><button class="b" data-a="logout">Выйти везде</button><button class="b d" data-a="del">Удалить</button></div></td></tr>`).join('')}</tbody></table>` : '<p class="mut">Никого не найдено</p>';
      box.onclick = async e => {
        const b = e.target.closest('button[data-a]'); if (!b) return; const tr = b.closest('tr'), id = tr.dataset.id, a = b.dataset.a;
        if (a === 'logout') { if (confirm('Завершить все сессии пользователя?')) { await api('/api/admin', { a: 'user_logout', id }); load(); } }
        else if (a === 'del') { if (confirm('Удалить аккаунт и ВСЕ его данные в облаке? Это необратимо.')) { try { await api('/api/admin', { a: 'user_delete', id }); load(); } catch (er) { alert(er.message === 'self' ? 'Себя удалить нельзя' : er.message); } } }
        else if (a === 'data') {
          const nx = tr.nextElementSibling; if (nx && nx.classList.contains('dd')) { nx.remove(); return; }
          const d = await api('/api/admin?a=user_data&id=' + encodeURIComponent(id)), row = document.createElement('tr'); row.className = 'dd';
          row.innerHTML = `<td colspan="6">${d.keys.length ? d.keys.map(k => `<details><summary><b>${esc(k.k)}</b> <span class="mut">${kb(k.size)} · ${esc(dt(k.t))}</span></summary><pre>${esc(k.preview)}${k.size > 1500 ? '\n…' : ''}</pre></details>`).join('') : '<span class="mut">Данных в облаке нет</span>'}</td>`; tr.after(row);
        }
      };
    };
    $('#go').onclick = load; $('#q').onkeydown = e => { if (e.key === 'Enter') load(); }; await load();
  }

  const noTable = what => `<div class="card">${what} ещё не создана. Выполните один раз:<pre>npx wrangler d1 execute calculator-sync --remote --file=schema.sql</pre></div>`;
  const usd = v => '$' + (v > 0 && v < 0.01 ? '<0.01' : (v || 0).toFixed(2));
  const MODEL = { 'claude-opus-5-5': 'Opus 5.5', 'claude-sonnet-5-5': 'Sonnet 5.5', 'claude-haiku-5-5': 'Haiku 5.5' };

  /* ───── ИИ: ключ, модели для участников, расход ───── */
  async function ai(m) {
    const days = Number(sessionStorage.getItem('aidays')) || 7;
    const k = await api('/api/aikey');
    let r = null; try { r = await api('/api/admin?a=ai&days=' + days); } catch (e) { if (e.message !== 'no_table') throw e; }
    const settings = `<div class="card"><h2>⚙ Общий ключ и ограничения</h2><p>${k.key ? '<span class="ok">✓ Ключ задан: ' + esc(k.key) + '</span>' : '<span class="err">Ключ не задан: ИИ у участников не работает</span>'} · запросов сегодня: <b>${fmtN(k.usedToday)}</b></p>
      <div class="form"><label>Новый ключ (пусто — оставить)<input id="akey" type="password" autocomplete="off" placeholder="sk-ant-…"></label><label>Запросов в день на участника<input id="aper" type="number" min="0" value="${esc(k.perUser)}"></label><label>Запросов в день всего<input id="atot" type="number" min="0" value="${esc(k.total)}"></label></div>
      <p><b>Модели для участников</b> <span class="mut">(вам доступны все; запрещённая подменяется разрешённой)</span></p>
      <div class="row">${Object.entries(MODEL).map(([id, n]) => `<label class="row"><input type="checkbox" class="am" value="${id}"${(k.models || []).includes(id) ? ' checked' : ''}> ${n}</label>`).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="b p" id="asave">Сохранить</button><span id="amsg" class="mut">0 в лимитах — без ограничения</span></div></div>`;
    const usage = !r ? noTable('Таблица расходов') : `<div class="card"><div class="row"><b>Период:</b>${[1, 7, 30, 90].map(n => `<button class="b${n === days ? ' p' : ''}" data-d="${n}">${n === 1 ? 'сегодня' : n + ' дн.'}</button>`).join('')}</div></div>
      <div class="grid"><div class="kpi"><small>Расход за период (оценка)</small><b>${usd(r.total.usd)}</b></div><div class="kpi"><small>Запросов</small><b>${fmtN(r.total.n)}</b></div><div class="kpi"><small>Кто пользовался</small><b>${fmtN(r.users.length)}</b></div></div>
      <div class="card"><h2>По участникам</h2>${r.users.length ? `<table><thead><tr><th>Участник</th><th class="r">Запросов</th><th class="r">Токенов на вход</th><th class="r">на выход</th><th class="r">Расход</th></tr></thead><tbody>${r.users.map(u => `<tr><td><b>${esc(u.name || '—')}</b><br><span class="mut">${u.username ? '@' + esc(u.username) + ' · ' : ''}ID ${esc(u.user_id)}</span></td><td class="r">${fmtN(u.n)}</td><td class="r">${fmtN(u.tin)}</td><td class="r">${fmtN(u.tout)}</td><td class="r"><b>${usd(u.usd)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="mut">За этот период запросов не было</p>'}</div>
      <div class="grid"><div class="card"><h2>По моделям</h2>${r.models.length ? `<table>${r.models.map(x => `<tr><td>${esc(MODEL[x.model] || x.model)}</td><td class="r">${fmtN(x.n)} запр.</td><td class="r"><b>${usd(x.usd)}</b></td></tr>`).join('')}</table>` : '<p class="mut">Нет данных</p>'}</div>
      <div class="card"><h2>Расход по дням</h2>${r.daily.some(d => d.n) ? `<table>${r.daily.filter(d => d.n).reverse().map(d => `<tr><td>${esc(d.day)}</td><td class="r">${fmtN(d.n)} запр.</td><td class="r"><b>${usd(d.usd)}</b></td></tr>`).join('')}</table>` : '<p class="mut">Нет данных</p>'}</div></div>
      <p class="mut">Оценка по числу токенов и ценам Anthropic на декабрь 2026. Точная сумма — в консоли Anthropic. Тексты запросов и ответов не сохраняются.</p>`;
    m.innerHTML = settings + usage;
    $('#asave').onclick = async () => {
      const models = [...m.querySelectorAll('.am:checked')].map(c => c.value), msg = $('#amsg');
      if (!models.length) { msg.innerHTML = '<span class="err">Разрешите участникам хотя бы одну модель</span>'; return; }
      msg.textContent = 'Сохраняем…';
      try { await api('/api/aikey', { a: 'save', key: $('#akey').value.trim(), perUser: $('#aper').value, total: $('#atot').value, models }); await ai(m); $('#amsg').innerHTML = '<span class="ok">✓ Сохранено</span>'; }
      catch (e) { msg.innerHTML = '<span class="err">' + esc({ bad_key: 'Ключ не принят Anthropic', no_check: 'Нет связи с Anthropic, ключ не проверен' }[e.message] || e.message) + '</span>'; }
    };
    m.querySelectorAll('button[data-d]').forEach(b => { b.onclick = () => { sessionStorage.setItem('aidays', b.dataset.d); ai(m); }; });
  }

  /* ───── сообщения «Сообщить об ошибке» ───── */
  async function errors(m) {
    let d; try { d = await api('/api/admin?a=errors'); } catch (e) { if (e.message !== 'no_table') throw e; m.innerHTML = noTable('Таблица ошибок'); return; }
    m.innerHTML = `<div class="card"><div class="row"><b>Разных ошибок: ${d.items.length}</b><span class="mut" style="flex:1">Одинаковые складываются в одну строку. Хранятся 30 дней, без данных о людях.</span>${d.items.length ? '<button class="b d" data-a="clear">Очистить всё</button>' : ''}</div></div>
    <div class="card">${d.items.length ? `<table><tr><th>Ошибка</th><th>Где</th><th class="r">Раз</th><th>Последний раз</th><th></th></tr>${d.items.map(r => `<tr data-id="${esc(r.id)}"><td>${esc(r.msg)}</td><td>${esc(r.src || '—')}<div class="mut">#/${esc(r.route || '')} · ${esc(r.ver || '?')} · ${r.dev === 'mobile' ? '📱' : '🖥'}</div></td><td class="r"><b>${fmtN(r.n)}</b></td><td>${dt(r.last)}<div class="mut">впервые ${dt(r.first)}</div></td><td><button class="b d" data-a="del">✕</button></td></tr>`).join('')}</table>` : '<p class="ok">Ошибок нет.</p>'}</div>`;
    m.onclick = async e => { const b = e.target.closest('button[data-a]'); if (!b) return; if (b.dataset.a === 'clear') { if (!confirm('Очистить список ошибок?')) return; await api('/api/admin', { a: 'errors_clear' }); } else await api('/api/admin', { a: 'error_delete', id: b.closest('tr').dataset.id }); errors(m); };
  }
  async function feedback(m) {
    let d; try { d = await api('/api/admin?a=feedback'); } catch (e) { if (e.message !== 'no_table') throw e; m.innerHTML = noTable('Таблица отзывов'); return; }
    const KIND = { bug: '🐞 Ошибка', idea: '💡 Предложение', other: '✉️ Другое' };
    m.innerHTML = `<div class="card">${d.items.length ? `<table><thead><tr><th>Когда</th><th>От кого</th><th>Сообщение</th><th></th></tr></thead><tbody>${d.items.map(f => `<tr data-id="${f.id}" data-done="${f.done ? 1 : 0}"${f.done ? ' style="opacity:.55"' : ''}><td>${esc(dt(f.created))}${f.done ? '' : '<br><span class="tag">новое</span>'}</td><td><b>${esc(f.who)}</b>${f.contact ? '<br>' + esc(f.contact) : ''}<br><span class="mut">${esc(f.device)} · ${esc(f.lang)}</span></td><td><span class="tag">${esc(KIND[f.kind] || f.kind)}</span> <span class="mut">${f.page ? `<a href="/#/${esc(f.page)}" target="_blank" rel="noopener">${esc(f.page)}</a>` : 'главная'}</span><br><span style="white-space:pre-wrap">${esc(f.text)}</span></td><td><div class="row"><button class="b" data-a="done">${f.done ? 'Вернуть' : '✓ Разобрано'}</button><button class="b d" data-a="del">Удалить</button></div></td></tr>`).join('')}</tbody></table>` : '<p class="mut">Сообщений пока нет</p>'}</div>`;
    m.onclick = async e => { const b = e.target.closest('button[data-a]'); if (!b) return; const row = b.closest('tr'), id = Number(row.dataset.id); if (b.dataset.a === 'done') await api('/api/admin', { a: 'feedback_done', id, done: row.dataset.done !== '1' }); else { if (!confirm('Удалить сообщение?')) return; await api('/api/admin', { a: 'feedback_delete', id }); } feedback(m); };
  }

  async function leads(m) {
    let d; try { d = await api('/api/admin?a=leads'); } catch (e) { if (e.message !== 'no_table') throw e; m.innerHTML = '<div class="card">Таблица заявок ещё не создана. Выполните один раз:<pre>npx wrangler d1 execute calculator-sync --remote --file=schema.sql</pre></div>'; return; }
    const contact = p => /^@\w{4,}$/.test(p) ? `<a href="https://t.me/${esc(p.slice(1))}" target="_blank" rel="noopener">${esc(p)}</a>` : `<a href="tel:${esc(p.replace(/[^\d+]/g, ''))}">${esc(p)}</a>`;
    m.innerHTML = `<div class="card"><b>Заявок: ${d.leads.length}</b> <span class="mut">· новые сверху. Клиенты оставляют их кнопкой на странице по ссылке.</span></div>
    <div class="card">${d.leads.length ? `<table><thead><tr><th>Когда</th><th>Клиент</th><th>Комментарий</th><th>Сборка / смета</th><th></th></tr></thead><tbody>${d.leads.map(l => `<tr data-id="${l.id}" data-done="${l.done ? 1 : 0}"${l.done ? ' style="opacity:.55"' : ''}><td>${esc(dt(l.created))}${l.done ? '' : '<br><span class="tag">новая</span>'}</td><td><b>${esc(l.name)}</b><br>${contact(String(l.phone))}</td><td>${esc(l.msg || '—')}</td><td>${l.gone ? '<span class="mut">ссылка удалена</span>' : `<a href="/s/${esc(l.share)}" target="_blank" rel="noopener">${esc(l.title || '/s/' + l.share)}</a><br><span class="mut">${fmtN(l.total)} ${esc(l.cur)}</span>`}</td><td><div class="row"><button class="b" data-a="done">${l.done ? 'Вернуть' : '✓ Обработана'}</button><button class="b d" data-a="del">Удалить</button></div></td></tr>`).join('')}</tbody></table>` : '<p class="mut">Заявок пока нет</p>'}</div>`;
    m.onclick = async e => { const b = e.target.closest('button[data-a]'); if (!b) return; const row = b.closest('tr'), id = Number(row.dataset.id); if (b.dataset.a === 'done') await api('/api/admin', { a: 'lead_done', id, done: row.dataset.done !== '1' }); else { if (!confirm('Удалить заявку?')) return; await api('/api/admin', { a: 'lead_delete', id }); } leads(m); };
  }

  async function shares(m) {
    const d = await api('/api/admin?a=shares');
    m.innerHTML = `<div class="card"><div class="row"><b>Всего показано: ${d.shares.length}</b><span style="flex:1"></span><span class="mut">Удалить ссылки старше</span><input id="days" class="sm" type="number" value="90" min="1"><span class="mut">дней</span><button class="b d" id="purge">Очистить старые</button></div></div>
    <div class="card">${d.shares.length ? `<table><thead><tr><th>Ссылка</th><th>Название</th><th class="r">Сумма</th><th class="r">Позиций</th><th>Создана</th><th class="r">Открытий</th><th>Ответ</th><th class="r">Размер</th><th></th></tr></thead><tbody>${d.shares.map(s => `<tr data-id="${esc(s.id)}"><td><a href="/s/${esc(s.id)}" target="_blank" rel="noopener">/s/${esc(s.id)}</a></td><td>${esc(s.title || '—')}</td><td class="r">${fmtN(s.total)} ${esc(s.cur)}</td><td class="r">${s.parts}</td><td>${esc(dt(s.created))}</td><td class="r">${s.views}</td><td>${{ yes: '✅ согласен', ask: '❓ вопрос', no: '✖ не подходит' }[s.answer] || '—'}</td><td class="r">${kb(s.size)}</td><td><button class="b d">Удалить</button></td></tr>`).join('')}</tbody></table>` : '<p class="mut">Ссылок пока нет</p>'}</div>`;
    m.onclick = async e => { const b = e.target.closest('button.d'); if (!b || b.id === 'purge') return; if (confirm('Удалить ссылку? Страница перестанет открываться.')) { await api('/api/admin', { a: 'share_delete', id: b.closest('tr').dataset.id }); shares(m); } };
    $('#purge').onclick = async () => { const n = Number($('#days').value) || 90; if (confirm(`Удалить все ссылки старше ${n} дн.?`)) { const r = await api('/api/admin', { a: 'shares_purge', days: n }); alert('Удалено: ' + (r.deleted || 0)); shares(m); } };
  }

  async function catalog(m) {
    const d = await api('/api/admin?a=catalog'), ov = {}, customs = [], st = {};
    (d.stock || []).forEach(r => { st[r.id] = r.s; });
    d.items.forEach(r => { if (r.custom) { try { customs.push({ row: r, it: JSON.parse(r.custom) }); } catch { /* битая */ } } ov[r.id] = r; });
    const C = window.PCCAT, types = C.types;
    m.innerHTML = `<div class="card"><h2>➕ Добавить свою модель</h2><div class="form"><select id="nt">${types.map(t => `<option value="${t.id}">${t.icon} ${esc(t.name)}</option>`).join('')}</select><input id="nn" placeholder="Название *"><input id="ns" placeholder="Характеристики"><input id="nb" placeholder="Бренд"><input id="nso" placeholder="Сокет (CPU/плата)"><input id="nd" placeholder="Тип памяти DDR4/DDR5"><input id="np" type="number" placeholder="Потребление / мощность, Вт"><input id="npr" type="number" placeholder="Цена, $"></div><div class="row" style="margin-top:10px"><button class="b p" id="add">Добавить в каталог</button><span class="mut">Модель появится у всех пользователей в списке выбора.</span></div></div>
    <div class="card"><div class="row"><select id="ft"><option value="">Все типы</option>${types.map(t => `<option value="${t.id}">${t.icon} ${esc(t.name)}</option>`).join('')}</select><input id="fq" type="search" placeholder="Поиск по названию" style="flex:1;min-width:180px"><span class="mut">Справочная цена в $ подставляется пользователю, пока он не ввёл свою.</span></div></div>
    <div class="card"><table id="tb"></table></div>`;
    const rows = () => [...customs.map(c => Object.assign({ _c: 1 }, c.it)), ...C.items];
    const draw = () => {
      const t = $('#ft').value, q = $('#fq').value.trim().toLowerCase();
      const list = rows().filter(i => (!t || i.t === t) && (!q || (i.n + ' ' + (i.sp || '')).toLowerCase().includes(q))).slice(0, 300);
      $('#tb').innerHTML = `<thead><tr><th>Модель</th><th class="r">Цена, $</th><th>Наличие</th><th>Скрыть</th><th></th></tr></thead><tbody>${list.map(i => { const o = ov[i.id] || {}; return `<tr data-id="${esc(i.id)}"><td><b>${esc(i.n)}</b>${i._c ? ' <span class="tag">своя</span>' : ''}<br><span class="mut">${esc(i.sp || '')}</span></td><td class="r"><input class="sm pr" type="number" min="0" step="any" value="${o.price == null ? '' : esc(o.price)}"></td><td><select class="st">${['—', 'в наличии', 'под заказ', 'нет'].map((n, k) => `<option value="${k}"${(st[i.id] || 0) === k ? ' selected' : ''}>${n}</option>`).join('')}</select></td><td><input type="checkbox" class="hd"${o.hidden ? ' checked' : ''}></td><td>${i._c ? '<button class="b d dl">Удалить</button>' : ''}</td></tr>`; }).join('') || '<tr><td class="mut">Ничего не найдено</td></tr>'}</tbody>`;
    };
    const save = async tr => { const id = tr.dataset.id, price = $('.pr', tr).value, hidden = $('.hd', tr).checked; await api('/api/admin', { a: 'catalog_set', id, price, hidden }); ov[id] = Object.assign(ov[id] || { id }, { price: price === '' ? null : Number(price), hidden: hidden ? 1 : 0 }); tr.style.outline = '2px solid var(--ok)'; setTimeout(() => { tr.style.outline = ''; }, 700); };
    const saveStock = async tr => { const id = tr.dataset.id, v = Number($('.st', tr).value); await api('/api/admin', { a: 'stock_set', id, s: v }); st[id] = v; tr.style.outline = '2px solid var(--ok)'; setTimeout(() => { tr.style.outline = ''; }, 700); };
    $('#tb').onchange = e => { const tr = e.target.closest('tr'); if (tr && e.target.classList.contains('st')) saveStock(tr).catch(er => alert(er.message === 'no_table' ? 'Сначала выполните schema.sql на сервере' : er.message)); if (tr && (e.target.classList.contains('pr') || e.target.classList.contains('hd'))) save(tr).catch(er => alert(er.message)); };
    $('#tb').onclick = async e => { const b = e.target.closest('.dl'); if (b && confirm('Удалить эту модель из каталога?')) { const id = b.closest('tr').dataset.id; await api('/api/admin', { a: 'catalog_delete', id }); catalog(m); } };
    $('#ft').onchange = draw; $('#fq').oninput = draw;
    $('#add').onclick = async () => {
      const g = id => $('#' + id).value.trim(), p = g('np');
      if (!g('nn')) { alert('Укажите название'); return; }
      const item = { t: g('nt'), n: g('nn'), sp: g('ns'), brand: g('nb'), socket: g('nso'), ddr: g('nd'), p: p, w: g('nt') === 'psu' ? p : '', price: g('npr') };
      try { await api('/api/admin', { a: 'catalog_add', item }); catalog(m); } catch (er) { alert('Ошибка: ' + er.message); }
    };
    draw();
  }
  /* ───── аналитика по времени ───── */
  let namesP = null;
  function calcNames() {
    if (namesP) return namesP;
    const load = src => new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = s.onerror = () => res(); document.head.append(s); });
    namesP = (async () => { for (const f of ['gost-data.js', 'fasteners-data.js', 'flanges-data.js', 'aluminum-data.js', 'stainless-data.js', 'diagrams.js', 'explain.js', 'calculators.js', 'it-calcs.js', 'build-calcs.js', 'lazy.js']) await load('/' + f); const m = {}; try { (window.CALCS || []).forEach(c => { m[c.id] = c.title; }); } catch { /* нет */ } return m; })();
    return namesP;
  }
  const hbars = (rows, label) => {
    if (!rows.length) return '<p class="mut">Нет данных</p>';
    const max = Math.max(...rows.map(r => r.c)) || 1;
    return `<table>${rows.map(r => `<tr><td style="width:46%">${esc(label ? label(r) : r.k)}</td><td><div style="background:linear-gradient(90deg,var(--pr),var(--pr2));height:12px;border-radius:6px;width:${Math.max(3, r.c / max * 100)}%"></div></td><td class="r"><b>${fmtN(r.c)}</b></td></tr>`).join('')}</table>`;
  };
  const ACTS = { 'bot:contract': '📄 Проверка договора в боте', 'act:share': '🔗 Создали ссылку «Поделиться»', 'act:xlsx': '📗 Скачали смету в Excel', 'act:print': '🖨 Печать / PDF', 'act:pdf': '📄 Обработали PDF', 'act:estimate': '🧾 Добавили в смету', 'act:fav': '★ Добавили в избранное', 'act:search_miss': '🔍 Поиск ничего не нашёл', 'act:install': '📲 Установили приложение', 'reply:yes': '✅ Клиент согласен', 'reply:ask': '❓ Вопрос клиента', 'reply:no': '✖ Клиенту не подходит', 'bot:metal': '🔩 Металл', 'bot:build': '🏗 Стройка', 'bot:money': '💰 Деньги', 'bot:rate': '💱 Курс', 'bot:text': '✍️ Прописью', 'bot:math': '🟰 Пример', 'bot:miss': '🤷 Не понял запрос' };
  function usageCards(d, names) {
    const was = new Map((d.before || []).map(r => [r.id, r.c])), now = new Map((d.usage || []).map(r => [r.id, r.c]));
    const moves = [...new Set([...now.keys(), ...was.keys()])].map(id => ({ id, c: now.get(id) || 0, d: (now.get(id) || 0) - (was.get(id) || 0) })).filter(r => r.d);
    const list = rows => rows.length ? `<table>${rows.map(r => `<tr><td>${esc(names[r.id] || r.id)}</td><td class="r">${fmtN(r.c)}</td><td class="r"><b>${r.d > 0 ? '▲ +' : '▼ '}${fmtN(r.d)}</b></td></tr>`).join('')}</table>` : '<p class="mut">Пока не с чем сравнивать</p>';
    const unused = Object.keys(names).filter(id => !now.has(id)).map(id => names[id]).sort((a, b) => a.localeCompare(b, 'ru'));
    const acts = pre => (d.acts || []).filter(r => r.k.startsWith(pre));
    const card = (t, body) => `<div class="card"><h2>${t}</h2>${body}</div>`;
    return '<div class="grid">' + card('📈 Растут', list(moves.filter(r => r.d > 0).sort((a, b) => b.d - a.d).slice(0, 10))) + card('📉 Падают', list(moves.filter(r => r.d < 0).sort((a, b) => a.d - b.d).slice(0, 10))) + '</div><div class="grid">'
      + card('⚡ Действия в приложении', hbars(acts('act:'), r => ACTS[r.k] || r.k)) + card('🤖 Расчёты в Telegram-боте', hbars(acts('bot:'), r => ACTS[r.k] || r.k)) + card('🤝 Ответы клиентов', hbars(acts('reply:'), r => ACTS[r.k] || r.k)) + '</div>'
      + card(`💤 Не открывали за период: ${unused.length} из ${Object.keys(names).length}`, unused.length ? `<details><summary>Показать список</summary><p>${unused.map(esc).join(' · ')}</p></details>` : '<p class="mut">Открывали всё</p>');
  }
  async function analytics(m) {
    const days = Number(sessionStorage.getItem('adays')) || 30;
    const d = await api('/api/admin?a=analytics&days=' + days), names = await calcNames();
    const dp = d.prevTotal ? Math.round((d.total - d.prevTotal) / d.prevTotal * 100) : null;
    const grp = pre => d.split.filter(r => r.k.startsWith(pre)).map(r => ({ k: r.k.slice(pre.length), c: r.c }));
    const lang = grp('lang:'), dev = grp('dev:'), pwa = grp('pwa:'), pages = grp('page:');
    const cats = Object.fromEntries((window.CATS || []).map(c => ['cat-' + c.id, 'Категория: ' + c.title]));
    const L = { ...cats, my: 'Мои ссылки', task: 'Задача из Telegram', clients: 'Клиенты', documents: 'Документы', profile: 'Профиль', offline: 'Работа без интернета', feedback: 'Обратная связь', ru: 'Русский', uz: 'O‘zbekcha', mobile: '📱 Телефон / планшет', desktop: '🖥 Компьютер', 1: 'Установлено (PWA)', 0: 'В браузере', home: 'Главная', estimate: 'Смета', account: 'Аккаунт' };
    m.innerHTML = `<div class="card"><div class="row"><b>Период:</b>${[7, 30, 90, 180].map(n => `<button class="b${n === d.days ? ' p' : ''}" data-d="${n}">${n} дн.</button>`).join('')}<span class="mut">Счётчики анонимные: без cookie и IP, только «что открыли» и «когда». Считаются с момента публикации этой версии.</span></div></div>
    <div class="grid"><div class="kpi"><small>Визитов за период</small><b>${fmtN(d.total)}</b><small>${dp == null ? 'нет данных за прошлый период' : (dp >= 0 ? '▲ +' : '▼ ') + dp + '% к прошлому периоду'}</small></div><div class="kpi"><small>Открытий калькуляторов</small><b>${fmtN(d.views.reduce((a, r) => a + r.c, 0))}</b></div><div class="kpi"><small>Новых пользователей</small><b>${fmtN(d.newUsers.reduce((a, r) => a + r.c, 0))}</b></div><div class="kpi"><small>Ссылок «Поделиться»</small><b>${fmtN(d.shares.reduce((a, r) => a + r.c, 0))}</b></div></div>
    <div class="grid"><div class="card"><h2>Визиты по дням</h2>${bars(d.visits)}</div><div class="card"><h2>Открытия калькуляторов по дням</h2>${bars(d.views)}</div></div>
    <div class="grid"><div class="card"><h2>Активные пользователи (с синхронизацией)</h2>${bars(d.active)}</div><div class="card"><h2>Новые пользователи</h2>${bars(d.newUsers)}</div></div>
    <div class="card"><h2>🔥 Самые открываемые калькуляторы</h2>${hbars(d.topCalcs, r => names[r.id] || r.id)}</div>
    <div class="grid"><div class="card"><h2>Язык</h2>${hbars(lang, r => L[r.k] || r.k)}</div><div class="card"><h2>Устройство</h2>${hbars(dev, r => L[r.k] || r.k)}</div><div class="card"><h2>Как открывают</h2>${hbars(pwa, r => L[r.k] || r.k)}</div><div class="card"><h2>Разделы</h2>${hbars(pages, r => L[r.k] || r.k)}</div></div>`;
    m.insertAdjacentHTML('beforeend', usageCards(d, names));
    m.querySelectorAll('button[data-d]').forEach(b => { b.onclick = () => { sessionStorage.setItem('adays', b.dataset.d); analytics(m); }; });
  }

  /* ───── резервные копии ───── */
  async function backup(m) {
    const s = await api('/api/admin?a=stats');
    m.innerHTML = `<div class="card"><h2>💾 Резервная копия базы</h2><p>В копию входят пользователи, их синхронизированные данные, ссылки «Поделиться», правки каталога и счётчики посещений. Сессии и коды входа не сохраняются.</p>
    <p class="mut">Последняя копия: <b>${s.lastBackup ? esc(dt(s.lastBackup)) : 'ещё не делалась'}</b>. Раз в 7 дней при заходе в админку копия отправляется в Telegram автоматически (отключить: переменная BACKUP_OFF=1).</p>
    <div class="row"><a class="b p" style="text-decoration:none" href="/api/admin?a=backup">⬇ Скачать копию (JSON)</a><button class="b" id="tgb">✈ Отправить мне в Telegram</button><span id="bm" class="mut"></span></div></div>
    <div class="card"><h2>🛟 Откат базы на любой момент</h2><p>Cloudflare D1 сам хранит историю изменений 30 дней (Time Travel). Если что-то сломалось, базу можно вернуть на нужное время командой:</p><pre>npx wrangler d1 time-travel restore calculator-sync --timestamp=2026-11-20T10:00:00Z</pre><p class="mut">Посмотреть доступные точки: <code>npx wrangler d1 time-travel info calculator-sync</code></p></div>`;
    $('#tgb').onclick = async () => { const b = $('#tgb'); b.disabled = true; $('#bm').textContent = 'Отправляем…'; try { await api('/api/admin', { a: 'backup_tg' }); $('#bm').textContent = '✅ Отправлено в ваш Telegram'; } catch (e) { $('#bm').innerHTML = '<span class="err">Не удалось: ' + esc(e.message === 'telegram_failed' ? 'Telegram не принял файл (нажмите «Старт» в боте)' : e.message) + '</span>'; } b.disabled = false; };
  }

  /* ───── импорт прайс-листа ───── */
  async function inflate(u8) { const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(ds.readable).arrayBuffer()); }
  async function readXlsx(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf); let e = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('Это не файл .xlsx');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = {};
    for (let k = 0; k < n; k++) { if (dv.getUint32(p, true) !== 0x02014b50) break; const method = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true); files[new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl))] = { method, csz, off }; p += 46 + nl + xl + cl; }
    const get = async name => { const f = files[name]; if (!f) return null; const nl = dv.getUint16(f.off + 26, true), xl = dv.getUint16(f.off + 28, true), data = u8.subarray(f.off + 30 + nl + xl, f.off + 30 + nl + xl + f.csz); return new TextDecoder().decode(f.method === 0 ? data : await inflate(data)); };
    const xml = s => new DOMParser().parseFromString(s, 'text/xml');
    const ss = await get('xl/sharedStrings.xml'), shared = ss ? [...xml(ss).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
    const sheetName = Object.keys(files).filter(f => /^xl\/worksheets\/sheet\d+\.xml$/.test(f)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]))[0];
    if (!sheetName) throw new Error('В файле нет листов');
    const rows = []; [...xml(await get(sheetName)).getElementsByTagName('row')].forEach(r => {
      const row = []; [...r.getElementsByTagName('c')].forEach(c => {
        const ref = c.getAttribute('r') || '', letters = ref.replace(/\d+/g, ''); let col = 0; for (const ch of letters) col = col * 26 + ch.charCodeAt(0) - 64; col--;
        const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]; let val = '';
        if (t === 's' && v) val = shared[Number(v.textContent)] || ''; else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join(''); else if (v) val = v.textContent;
        if (col >= 0) row[col] = val;
      }); rows.push(row);
    });
    return rows;
  }
  function parseText(text) {
    const first = text.split(/\r?\n/).slice(0, 5).join('\n'), tab = (first.match(/\t/g) || []).length, semi = (first.match(/;/g) || []).length, comma = (first.match(/,/g) || []).length;
    const del = tab ? '\t' : semi >= comma && semi ? ';' : comma ? ',' : '\t', rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === del) { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; } else cur += ch;
    }
    if (cur || row.length) { row.push(cur.replace(/\r$/, '')); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim()));
  }
  const toNum = s => { const t = String(s == null ? '' : s).replace(/[\s $€₽]|сум|usd|uzs|so'm/gi, '').replace(',', '.'); const n = Number(t); return t !== '' && isFinite(n) ? n : NaN; };
  const STOP = new Set(['intel', 'core', 'amd', 'ryzen', 'nvidia', 'geforce', 'radeon', 'процессор', 'видеокарта', 'cpu', 'gpu', 'материнская', 'плата', 'oem', 'box', 'tray', 'и', 'для', 'с', 'the', 'series', 'ddr', 'гб', 'gb', 'мгц', 'mhz', 'вт', 'w']);
  const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е')
    .replace(/(\d+)\s*(gb|гб)(?![a-zа-я])/g, '$1gb').replace(/(\d+)\s*(tb|тб)(?![a-zа-я])/g, '$1tb').replace(/(\d+)\s*(mhz|мгц)(?![a-zа-я])/g, '$1mhz').replace(/(\d+)\s*(w|вт)(?![a-zа-я])/g, '$1w')
    .replace(/(ddr\d)/g, ' $1 ').replace(/[^a-z0-9а-я]+/g, ' ').trim();
  const toks = s => norm(s).split(' ').filter(t => t && !STOP.has(t));
  function score(rowT, catT) {
    if (!rowT.length || !catT.length) return 0;
    const set = new Set(rowT); let inter = 0; catT.forEach(t => { if (set.has(t)) inter++; });
    const digits = catT.filter(t => /\d/.test(t)); if (!digits.some(t => set.has(t))) return 0;
    const dice = 2 * inter / (rowT.length + catT.length);
    return digits.every(t => set.has(t)) ? dice : dice * 0.6;   // все числа модели должны совпасть (650 Вт ≠ 550 Вт)
  }

  async function importer(m) {
    const C = window.PCCAT, cat = C.items.map(i => ({ id: i.id, n: i.n, t: toks(i.n) }));
    m.innerHTML = `<div class="card"><h2>📥 Импорт прайс-листа</h2><p class="mut">Загрузите Excel (.xlsx), CSV или вставьте таблицу (скопируйте ячейки из Excel). Программа сама найдёт столбцы «название» и «цена», сопоставит с каталогом, а вы проверите и подтвердите.</p>
    <div class="row"><input type="file" id="pf" accept=".xlsx,.csv,.tsv,.txt"><span class="mut">или вставьте таблицу ниже</span></div><textarea id="pt" rows="5" style="width:100%;margin-top:8px;font:inherit;padding:8px;border:1.5px solid var(--bd);border-radius:10px;background:var(--bg);color:var(--tx)" placeholder="Intel Core i5-12400F[Tab]145"></textarea><div class="row" style="margin-top:8px"><button class="b p" id="pp">Разобрать</button><span id="pm" class="mut"></span></div></div><div id="pres"></div>`;
    let table = [];
    const go = rows => { table = rows; render(); };
    $('#pf').onchange = async e => { const f = e.target.files[0]; if (!f) return; $('#pm').textContent = 'Читаем файл…'; try { go(/\.xlsx$/i.test(f.name) ? await readXlsx(await f.arrayBuffer()) : parseText(await f.text())); $('#pm').textContent = ''; } catch (er) { $('#pm').innerHTML = '<span class="err">' + esc(er.message) + '</span>'; } };
    $('#pp').onclick = () => { const t = $('#pt').value; if (t.trim()) go(parseText(t)); };
    function render() {
      const box = $('#pres'); if (!table.length) { box.innerHTML = '<div class="card mut">Таблица пуста</div>'; return; }
      const cols = Math.max(...table.map(r => r.length)), head = table[0] || [];
      const textCnt = c => table.filter(r => /[a-zа-я]{3,}/i.test(String(r[c] || '')) && isNaN(toNum(r[c]))).length, numCnt = c => table.filter(r => toNum(r[c]) > 0).length;
      let nc = 0, pc = 0, bt = -1, bn = -1; for (let c = 0; c < cols; c++) { if (textCnt(c) > bt) { bt = textCnt(c); nc = c; } } for (let c = 0; c < cols; c++) { if (c !== nc && numCnt(c) >= bn) { bn = numCnt(c); pc = c; } }
      const opt = c => `<option value="${c}">${esc(String(head[c] || '').slice(0, 30) || 'Столбец ' + (c + 1))}</option>`, opts = Array.from({ length: cols }, (_, c) => opt(c)).join('');
      box.innerHTML = `<div class="card"><div class="form"><label>Название<select id="cn">${opts}</select></label><label>Цена<select id="cp">${opts}</select></label><label>Валюта цен в файле<select id="cc"><option value="usd">Доллары ($)</option><option value="uzs">Сумы</option></select></label><label>Курс, сум за $<input id="cr" type="number" value="12500"></label></div><div class="row" style="margin-top:8px"><button class="b p" id="cm">Сопоставить</button><span class="mut">Строк в таблице: ${table.length}</span></div></div><div id="pmatch"></div>`;
      $('#cn').value = nc; $('#cp').value = pc;
      $('#cm').onclick = match;
      match();
    }
    function match() {
      const nc = Number($('#cn').value), pc = Number($('#cp').value), usd = $('#cc').value === 'usd', rate = Number($('#cr').value) || 12500, out = [];
      table.forEach(r => { const price = toNum(r[pc]), name = String(r[nc] || '').trim(); if (!name || !(price > 0)) return; const rt = toks(name), sc = cat.map(c => ({ c, s: score(rt, c.t) })).filter(x => x.s > 0.45).sort((a, b) => b.s - a.s).slice(0, 5); out.push({ name, price: usd ? price : price / rate, sc }); });
      const box = $('#pmatch'); if (!out.length) { box.innerHTML = '<div class="card mut">Не нашли строки с названием и ценой. Проверьте выбор столбцов.</div>'; return; }
      const good = out.filter(o => o.sc[0] && o.sc[0].s >= 0.8).length;
      box.innerHTML = `<div class="card"><div class="row"><b>Найдено строк: ${out.length}</b><span class="ok">уверенных совпадений: ${good}</span><span style="flex:1"></span><button class="b p" id="ap">Применить выбранные</button></div><p class="mut">Цены записываются в $ как справочные. Отметьте галочками, что загрузить; для сомнительных можно выбрать другую модель из списка.</p><table><thead><tr><th></th><th>Строка прайса</th><th>Модель в каталоге</th><th class="r">Цена, $</th></tr></thead><tbody>${out.map((o, i) => `<tr data-i="${i}"><td><input type="checkbox" class="ck"${o.sc[0] && o.sc[0].s >= 0.8 ? ' checked' : ''}></td><td>${esc(o.name)}</td><td><select class="ms"${o.sc.length ? '' : ' disabled'}>${o.sc.length ? o.sc.map(x => `<option value="${esc(x.c.id)}">${esc(x.c.n)} (${Math.round(x.s * 100)}%)</option>`).join('') : '<option>— нет совпадений —</option>'}</select></td><td class="r">${o.price.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>`;
      $('#ap').onclick = async () => {
        const items = []; box.querySelectorAll('tbody tr').forEach(tr => { if (!$('.ck', tr).checked) return; const s = $('.ms', tr); if (s.disabled) return; items.push({ id: s.value, price: Math.round(out[Number(tr.dataset.i)].price * 100) / 100 }); });
        const seen = new Map(); items.forEach(x => seen.set(x.id, x)); const list = [...seen.values()];
        if (!list.length) { alert('Ничего не выбрано'); return; } if (!confirm(`Обновить справочные цены у ${list.length} моделей?`)) return;
        try { for (let i = 0; i < list.length; i += 600) await api('/api/admin', { a: 'catalog_bulk', items: list.slice(i, i + 600) }); box.insertAdjacentHTML('afterbegin', `<div class="card ok"><b>✅ Обновлено моделей: ${list.length}.</b> Новые цены уже видны в конфигуратору пользователей.</div>`); } catch (e) { alert('Ошибка: ' + e.message); }
      };
    }
  }
  boot();
})();
