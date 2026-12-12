/* Общий движок ИИ для Text Assistant и чата: запрос к Claude с потоковым ответом, безопасная разметка Markdown,
   сравнение текстов, чтение вложений, хранилище на устройстве (IndexedDB) и работа в фоне.
   Ключ один на всех: его задаёт администратор, он хранится на сервере, запросы идут через /api/ai.
   Если сервера нет (копия приложения на обычном хостинге), работает свой ключ, сохранённый в браузере. */
(function () {
  const K = window.ToolKit, tr = K.tr, el = K.el, esc = K.esc;

  const MODELS = [['claude-opus-5-5', 'Claude Opus 5.5 — точнее (рекомендуется)'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5 — быстрее и дешевле'], ['claude-haiku-5-5', 'Claude Haiku 5.5 — самый дешёвый']];
  const EFFORTS = [['low', 'Быстро'], ['medium', 'Обычно'], ['high', 'Тщательно']];
  const S = {
    get(k, d) { try { const v = localStorage.getItem('agent:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('agent:' + k, JSON.stringify(v)); } catch { /* переполнено */ } },
    del(k) { try { localStorage.removeItem('agent:' + k); } catch { /* нельзя */ } },
  };
  const key = () => S.get('key', '');
  /* модели, доступные этому человеку: участникам их разрешает администратор; со своим ключом доступны все */
  const models = () => { const a = shared && shared.server && Array.isArray(shared.models) ? MODELS.filter(m => shared.models.includes(m[0])) : []; return a.length ? a : MODELS; };
  const defModel = () => { const list = models(), want = S.get('model', list[0][0]); return list.some(m => m[0] === want) ? want : list[0][0]; };
  const pickModel = id => (models().some(m => m[0] === id) ? id : defModel());
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* ───── доступ к ИИ ───── */
  /* shared: null — ещё не знаем; {server: false} — сервера нет; иначе ответ GET /api/ai */
  let shared = S.get('shared', null);
  const watchers = new Set();
  const local = () => !!(shared && shared.server === false);
  const ready = () => (local() ? !!key() : !!(shared && shared.ready && shared.user));
  function why() {
    if (local()) return tr('Сначала подключите ключ Claude');
    if (!shared) return tr('Нет связи с сервером ИИ. Проверьте интернет.');
    if (!shared.user) return tr('Войдите через Telegram, чтобы пользоваться ИИ');
    return tr('ИИ пока не подключён администратором');
  }
  let asking = null;
  function refresh() {
    if (typeof window.fetch !== 'function') return Promise.resolve(shared);
    return (asking = asking || window.fetch('/api/ai', { credentials: 'same-origin', cache: 'no-store' }).then(async r => {
      let j = null; try { j = await r.json(); } catch { /* не наш сервер */ }
      if (j && j.server) shared = j; else if (r.status === 404 || (r.ok && !j)) shared = { server: false }; else return shared;
      S.set('shared', shared); if (!local()) S.del('key');
      watchers.forEach(f => f());
      return shared;
    }).catch(() => shared).finally(() => { asking = null; }));
  }
  /* один запрос к Claude: через наш сервер или, если его нет, напрямую со своим ключом */
  async function send(body, signal) {
    if (!shared || !ready()) await refresh();
    if (!ready()) throw new Error(why());
    const headers = { 'content-type': 'application/json' };
    if (!local()) return fetch('/api/ai', { method: 'POST', credentials: 'same-origin', headers: { ...headers, 'x-requested-with': 'app' }, body: JSON.stringify(body), signal });
    Object.assign(headers, { 'x-api-key': key(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' });
    if (body.fallbacks) headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
    return fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(body), signal });
  }

  /* свой ключ в браузере: только когда у приложения нет сервера */
  function ownKeyForm(d, done) {
    const i = K.input(key(), 'sk-ant-…', 300); i.type = 'password';
    d.append(K.note('Нужен ваш API-ключ Anthropic (console.anthropic.com), запросы оплачиваются по тарифам Anthropic. Ключ хранится только в этом браузере. Текст и файлы отправляются на api.anthropic.com, только когда вы запускаете ИИ.'),
      K.field('API-ключ Anthropic', i),
      K.row(K.btn('Сохранить', () => { const v = i.value.trim(); if (v) { S.set('key', v); d.open = false; K.toast('Сохранено'); } else S.del('key'); done(); }, 'pr'),
        K.btn('Удалить ключ', () => { S.del('key'); i.value = ''; done(); })));
  }
  /* общий ключ: виден и редактируется только администратором */
  function adminForm(d) {
    const keyIn = K.input('', 'sk-ant-…', 300), per = K.input('', '100', 8), all = K.input('', '1000', 8), info = el('p', 'hint');
    const allow = MODELS.map(([id, name]) => { const c = K.check(name.split(' (')[0], false); c.model = id; return c; });
    const picked = () => allow.filter(c => c.box.checked).map(c => c.model);
    keyIn.type = 'password'; keyIn.autocomplete = 'off'; per.inputMode = all.inputMode = 'numeric';
    const errors = { bad_key: 'Ключ не принят Anthropic. Проверьте, что скопировали его целиком', no_check: 'Не удалось проверить ключ: нет связи с Anthropic', auth: 'Войдите через Telegram, чтобы пользоваться ИИ', forbidden: 'Доступно только администратору' };
    const call = async body => {
      try {
        const r = await fetch('/api/aikey', body ? { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-requested-with': 'app' }, body: JSON.stringify(body) } : { credentials: 'same-origin', cache: 'no-store' });
        const j = await r.json(); if (!r.ok) throw new Error(tr(errors[j.error] || 'Не удалось сохранить'));
        per.value = j.perUser; all.value = j.total; allow.forEach(c => { c.box.checked = (j.models || []).includes(c.model); });
        info.textContent = (j.key ? '✓ ' + tr('Общий ключ задан') + ': ' + j.key : '⚠ ' + tr('Общий ключ не задан')) + ' · ' + tr('запросов сегодня') + ': ' + j.usedToday;
        if (body) { keyIn.value = ''; K.toast('Сохранено'); refresh(); }
      } catch (e) { info.textContent = '⚠ ' + e.message; }
    };
    d.append(K.note('Один ключ на всех участников. Он хранится на сервере и никому не показывается; участникам достаточно войти через Telegram. Расходы идут с вашего счёта Anthropic, поэтому задайте дневные лимиты (0 — без ограничения).'),
      info, K.field('Новый API-ключ (пусто — оставить прежний)', keyIn), K.grid(K.field('Запросов в день на участника', per), K.field('Запросов в день всего', all)),
      K.note('Модели для участников (вам доступны все). Если участник выберет запрещённую, ответит разрешённая.'), ...allow,
      K.row(K.btn('Сохранить', () => { if (!picked().length) { K.toast('Разрешите участникам хотя бы одну модель'); return; } call({ a: 'save', key: keyIn.value.trim(), perUser: per.value, total: all.value, models: picked() }); }, 'pr'),
        (() => { const a = el('a', 'pcbtn', '📊 ' + esc(tr('Расход по участникам'))); a.href = '/admin.html#ai'; return a; })(),
        K.btn('Удалить ключ', () => { if (confirm(tr('Удалить общий ключ? ИИ перестанет работать у всех участников.'))) call({ a: 'delete' }); })));
    call();
  }
  /* блок под ИИ-инструментами: участнику виден, только если от него что-то нужно */
  function keyBox(onChange) {
    const d = el('details', 'aikey'), sum = el('summary'), body = el('div');
    let kind = '', alive = false;
    const changed = () => { draw(); if (onChange) onChange(); };
    function draw() {
      if (d.isConnected) alive = true; else if (alive) { watchers.delete(draw); return; }
      const next = local() ? 'own' : !shared ? 'none' : shared.admin ? 'admin' : !shared.user ? 'login' : shared.ready ? 'ok' : 'wait';
      d.hidden = next === 'ok' || next === 'none' || (next === 'admin' && !!shared.ready);
      if (next === 'own') sum.textContent = key() ? '✓ ' + tr('ИИ Claude подключён') : '⚙ ' + tr('Подключить ИИ Claude');
      if (next === 'admin') sum.textContent = (shared.ready ? '✓ ' : '⚙ ') + tr('ИИ: общий ключ (только администратор)');
      if (next === 'login') sum.textContent = '👤 ' + tr('Войдите, чтобы пользоваться ИИ');
      if (next === 'wait') sum.textContent = '⏳ ' + tr('ИИ пока не подключён администратором');
      if (next === kind) return;
      kind = next; body.innerHTML = ''; d.open = next === 'login' || (next === 'admin' && !shared.ready) || (next === 'own' && !key());
      if (next === 'own') { const inner = el('div'); Object.defineProperty(inner, 'open', { set: v => { d.open = v; } }); ownKeyForm(inner, changed); body.append(inner); }
      if (next === 'admin') adminForm(body);
      if (next === 'login') { const a = el('a', 'pcbtn pr', esc(tr('Войти через Telegram'))); a.href = '#/account'; body.append(K.note('Свой ключ не нужен: достаточно войти в приложение.'), K.row(a)); }
    }
    d.append(sum, body); watchers.add(draw); draw(); refresh().then(draw);
    return d;
  }
  if (typeof window.fetch === 'function') refresh();

  /* ───── разбор потока ответа ───── */
  /* собирает блоки ответа из событий SSE; возвращает функцию, принимающую очередной кусок текста потока */
  function collector(on) {
    const blocks = [], partial = {}, st = { blocks, stop: null, usage: {} };
    let buf = '';
    const event = ev => {
      if (ev.type === 'message_start') { Object.assign(st.usage, ev.message && ev.message.usage); if (ev.message && ev.message.container) st.container = ev.message.container.id; }
      else if (ev.type === 'content_block_start') { blocks[ev.index] = { ...ev.content_block }; if (ev.content_block.type === 'server_tool_use' && on.search) on.search(); }
      else if (ev.type === 'content_block_delta') {
        const b = blocks[ev.index], d = ev.delta; if (!b) return;
        if (d.type === 'text_delta') { b.text = (b.text || '') + d.text; if (on.text) on.text(d.text); }
        else if (d.type === 'input_json_delta') partial[ev.index] = (partial[ev.index] || '') + d.partial_json;
        else if (d.type === 'thinking_delta') b.thinking = (b.thinking || '') + d.thinking;
        else if (d.type === 'signature_delta') b.signature = d.signature;
        else if (d.type === 'citations_delta') b.citations = [...(b.citations || []), d.citation];
      } else if (ev.type === 'content_block_stop') { if (partial[ev.index]) try { blocks[ev.index].input = JSON.parse(partial[ev.index]); } catch { /* неполный ввод */ } }
      else if (ev.type === 'message_delta') { if (ev.delta && ev.delta.container) st.container = ev.delta.container.id; if (ev.delta && ev.delta.stop_reason) st.stop = ev.delta.stop_reason; Object.assign(st.usage, ev.usage); }
      else if (ev.type === 'error') throw new Error((ev.error && ev.error.message) || 'stream error');
    };
    st.push = chunk => {
      buf += chunk.replace(/\r/g, '');
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const data = buf.slice(0, i).split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('');
        buf = buf.slice(i + 2);
        if (data) { let ev = null; try { ev = JSON.parse(data); } catch { continue; } event(ev); }
      }
    };
    return st;
  }
  const textOf = blocks => blocks.filter(b => b && b.type === 'text').map(b => b.text || '').join('');
  function sourcesOf(blocks) {
    const seen = new Map();
    blocks.forEach(b => (b && b.citations || []).forEach(c => { if (c && /^https?:\/\//i.test(c.url || '') && !seen.has(c.url)) seen.set(c.url, { url: c.url, title: c.title || c.url, quote: c.cited_text || '' }); }));
    return [...seen.values()];
  }
  function requestBody(o) {
    const body = { model: o.model, max_tokens: o.maxTokens || 16000, stream: true, messages: o.messages, output_config: { effort: o.effort || 'medium' } };
    if (o.system) body.system = o.system;
    const tools = [];
    if (o.web) tools.push({ type: 'web_search_20260209', name: 'web_search', max_uses: typeof o.web === 'number' ? o.web : 5 });
    if (o.fetch) tools.push({ type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 8, max_content_tokens: 30000, citations: { enabled: true } });
    if (o.tools) tools.push(...o.tools);
    if (tools.length) body.tools = tools;
    if (o.cache) body.cache_control = { type: 'ephemeral' };
    if (o.container) body.container = o.container;
    return body;
  }
  function errorText(status, msg, code) {
    if (code === 'auth') return tr('Войдите через Telegram, чтобы пользоваться ИИ');
    if (code === 'limit') return tr('Ваш дневной лимит запросов к ИИ исчерпан. Попробуйте завтра');
    if (code === 'limit_all') return tr('Общий дневной лимит запросов к ИИ исчерпан. Попробуйте завтра');
    if (code === 'not_configured') return tr('ИИ пока не подключён администратором');
    if (code === 'bad_key') return tr('ИИ временно не работает: администратору отправлено уведомление');
    if (status === 401) return tr('Неверный API-ключ');
    if (status === 429) return tr('Слишком много запросов, попробуйте позже');
    if (status === 413) return tr('Запрос слишком большой: уберите часть файлов или начните новый диалог');
    if (status === 529) return tr('Сервис ИИ перегружен, попробуйте через минуту');
    return msg || 'HTTP ' + status;
  }
  /* блоки ответа в виде, пригодном для отправки обратно: без пустого текста и пустых ссылок */
  const replay = blocks => blocks.filter(b => b.type !== 'text' || b.text).map(b => { if (b.type !== 'text' || b.citations) return b; const x = { ...b }; delete x.citations; return x; });
  /* один запрос с потоковым ответом; on = {text(delta), search()}; прерывается через signal */
  async function stream(o, on, signal) {
    const body = requestBody(o), all = []; let usage = {}, stop = null, container = o.container;
    let fallback = /opus|sonnet/.test(o.model);
    for (let round = 0; round < 6; round++) {
      const once = () => {
        const b = { ...body, messages: all.length ? [...body.messages, { role: 'assistant', content: replay(all) }] : body.messages };
        if (container) b.container = container;
        if (fallback) b.fallbacks = 'default';
        return send(b, signal);
      };
      let res;
      try { res = await once(); if (res.status === 400 && fallback && /fallback|beta/i.test(await res.clone().text())) { fallback = false; res = await once(); } }
      catch (e) { if (e.name === 'AbortError' || !ready()) throw e; throw new Error(tr('Нет связи с сервером ИИ. Проверьте интернет.')); }
      if (!res.ok) { let m = '', code = ''; try { const j = (await res.json()).error; m = j.message; code = j.code; } catch { /* нет тела */ } if (code) refresh(); throw new Error(errorText(res.status, m, code)); }
      const col = collector(on || {}), reader = res.body.getReader(), dec = new TextDecoder();
      for (;;) { const { done, value } = await reader.read(); if (done) break; col.push(dec.decode(value, { stream: true })); }
      col.push('\n\n');
      all.push(...col.blocks.filter(Boolean)); usage = col.usage; stop = col.stop; container = col.container || container;
      if (stop !== 'pause_turn') break;
    }
    if (stop === 'refusal') throw new Error(tr('Claude отклонил запрос'));
    if (!stop) throw new Error(tr('Ответ оборвался. Повторите запрос.'));
    return { text: textOf(all), sources: sourcesOf(all), stop, usage, blocks: replay(all), container };
  }

  /* ───── Markdown → безопасный HTML (весь входной текст экранируется) ───── */
  function inline(s) {
    const keep = [], hold = h => `\u0001${keep.push(h) - 1}\u0001`;
    s = s.replace(/`([^`\n]+)`/g, (m, c) => hold(`<code>${esc(c)}</code>`))
      .replace(/\$\$([^$\n]+?)\$\$/g, (m, t) => hold(`<span class="math" data-tex="${esc(t)}">${esc(t)}</span>`))
      .replace(/\\\((.+?)\\\)/g, (m, t) => hold(`<span class="math" data-tex="${esc(t)}">${esc(t)}</span>`))
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, (m, t, u) => hold(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`))
      .replace(/https?:\/\/[^\s<>"'()\u0001]+[^\s<>"'().,;:!?\u0001]/g, u => hold(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a>`));
    s = esc(s).replace(/\*\*(?=\S)(.+?\S)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*(?=\S)([^*\n]*?\S)\*(?!\w)/g, '$1<i>$2</i>').replace(/~~(.+?)~~/g, '<s>$1</s>');
    for (let n = 0; n < 3; n++) s = s.replace(/\u0001(\d+)\u0001/g, (m, i) => keep[+i]);
    return s;
  }
  const cells = l => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
  function markdown(src) {
    const L = String(src == null ? '' : src).replace(/\r\n?/g, '\n').replace(/\u0001/g, '').split('\n'), out = [];
    const isRule = l => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l);
    const special = (l, next) => /^\s*(```|#{1,6}\s|>|[-*+]\s|\d+[.)]\s|\$\$|\\\[)/.test(l) || (l.includes('|') && next !== undefined && isRule(next) && next.includes('-'));
    let i = 0;
    while (i < L.length) {
      const l = L[i];
      let m;
      if ((m = /^\s*```\s*([\w+#.-]*)/.exec(l))) {
        const code = []; i++; while (i < L.length && !/^\s*```\s*$/.test(L[i])) code.push(L[i++]); i++;
        out.push(`<div class="mdcode"><div><span>${esc(m[1] || 'text')}</span><button type="button" data-copy>${esc(tr('Копировать'))}</button></div><pre><code>${esc(code.join('\n'))}</code></pre></div>`);
      } else if (/^\s*(\$\$|\\\[)/.test(l)) {
        const close = l.trim().startsWith('$$') ? '$$' : '\\]'; let t = l.trim().slice(2); const part = [];
        while (!t.includes(close) && i + 1 < L.length) { part.push(t); t = L[++i]; }
        const at = t.indexOf(close); part.push(at >= 0 ? t.slice(0, at) : t); i++;
        const tex = part.join('\n').trim(); out.push(`<div class="math block" data-tex="${esc(tex)}">${esc(tex)}</div>`);
      } else if (!l.trim()) i++;
      else if ((m = /^\s*(#{1,6})\s+(.*)$/.exec(l))) { const n = Math.min(m[1].length + 2, 6); out.push(`<h${n}>${inline(m[2])}</h${n}>`); i++; }
      else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push('<hr>'); i++; }
      else if (/^\s*>/.test(l)) { const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*>\s?/, '')); out.push(`<blockquote>${markdown(q.join('\n'))}</blockquote>`); }
      else if (l.includes('|') && L[i + 1] !== undefined && L[i + 1].includes('-') && isRule(L[i + 1])) {
        const head = cells(l); i += 2; const rows = []; while (i < L.length && L[i].includes('|') && L[i].trim()) rows.push(cells(L[i++]));
        out.push(`<div class="mdtable"><table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${head.map((h, k) => `<td>${inline(r[k] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      } else if ((m = /^(\s*)([-*+]|\d+[.)])\s+/.exec(l))) {
        const ordered = /\d/.test(m[2]), items = [];
        while (i < L.length) {
          const x = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(L[i]);
          if (x) { if (x[1].length < 2 && /\d/.test(x[2]) !== ordered) break; items.push({ deep: x[1].length >= 2, text: x[3] }); i++; }
          else if (/^\s{2,}\S/.test(L[i]) && items.length) items[items.length - 1].text += ' ' + L[i++].trim();
          else break;
        }
        const tag = ordered ? 'ol' : 'ul', start = ordered ? parseInt(m[2], 10) : 1;
        out.push(`<${tag}${start > 1 ? ` start="${start}"` : ''}>${items.map(x => `<li${x.deep ? ' class="deep"' : ''}>${inline(x.text)}</li>`).join('')}</${tag}>`);
      } else {
        const p = [l]; i++; while (i < L.length && L[i].trim() && !special(L[i], L[i + 1])) p.push(L[i++]);
        out.push(`<p>${p.map(inline).join('<br>')}</p>`);
      }
    }
    return out.join('');
  }
  const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/';
  let katexLoad = null;
  function katex() {
    return katexLoad || (katexLoad = new Promise((ok, no) => {
      const c = el('link'); c.rel = 'stylesheet'; c.href = KATEX + 'katex.min.css';
      const s = el('script'); s.src = KATEX + 'katex.min.js'; s.onload = ok; s.onerror = () => { katexLoad = null; no(new Error('net')); };
      document.head.append(c, s);
    }));
  }
  /* вставить Markdown в элемент: кнопки копирования кода и формулы (KaTeX, нужен интернет; без него виден исходник) */
  function show(node, src, final) {
    node.innerHTML = markdown(src);
    node.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => K.copy(b.closest('.mdcode').querySelector('code').textContent); });
    const f = node.querySelectorAll('.math');
    if (final && f.length) katex().then(() => f.forEach(x => window.katex.render(x.dataset.tex, x, { displayMode: x.classList.contains('block'), throwOnError: false }))).catch(() => {});
  }

  /* ───── сравнение текстов ───── */
  function lcs(a, b) {
    let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
    let e = 0; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
    const x = a.slice(s, a.length - e), y = b.slice(s, b.length - e), mid = [];
    if (x.length && y.length && x.length * y.length <= 4e6) {
      const w = y.length + 1, t = new Uint32Array((x.length + 1) * w);
      for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i * w + j] = x[i] === y[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
      let i = 0, j = 0;
      while (i < x.length || j < y.length) {
        if (i < x.length && j < y.length && x[i] === y[j]) { mid.push([0, x[i]]); i++; j++; }
        else if (j >= y.length || (i < x.length && t[(i + 1) * w + j] >= t[i * w + j + 1])) mid.push([-1, x[i++]]);
        else mid.push([1, y[j++]]);
      }
    } else mid.push(...x.map(v => [-1, v]), ...y.map(v => [1, v]));
    return [...a.slice(0, s).map(v => [0, v]), ...mid, ...a.slice(a.length - e).map(v => [0, v])];
  }
  const tokens = s => String(s).match(/[\p{L}\p{N}]+|\s+|[^\s\p{L}\p{N}]/gu) || [];
  /* список [тип, текст]: 0 — без изменений, -1 — удалено, 1 — добавлено */
  function diff(a, b) {
    let x = tokens(a), y = tokens(b);
    if (x.length * y.length > 4e6) { x = String(a).split(/(?<=\n)/); y = String(b).split(/(?<=\n)/); }
    const out = [];
    let del = '', add = '';
    const flush = () => { if (del) out.push([-1, del]); if (add) out.push([1, add]); del = add = ''; };
    const ops = lcs(x, y);
    ops.forEach(([k, v], n) => {
      if (k === -1) del += v; else if (k === 1) add += v;
      else if ((del || add) && /^[ \t]+$/.test(v) && ops[n + 1] && ops[n + 1][0] !== 0) { del += v; add += v; }
      else { flush(); const last = out[out.length - 1]; if (last && last[0] === 0) last[1] += v; else out.push([0, v]); }
    });
    flush(); return out;
  }
  const diffHtml = (a, b) => diff(a, b).map(([k, v]) => (k === 0 ? esc(v) : k < 0 ? `<del>${esc(v)}</del>` : `<ins>${esc(v)}</ins>`)).join('');

  /* ───── вложения ───── */
  /* файл → {kind:'image'|'pdf'|'text', name, data|text}; Word и Excel превращаются в текст */
  async function readFile(f) {
    const F = window.AgentFiles, name = f.name || 'file', low = name.toLowerCase();
    if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif)$/.test(low)) return { kind: 'image', name, data: await F.imageToJpegBase64(f) };
    if (f.type === 'application/pdf' || low.endsWith('.pdf')) { if (f.size > 20e6) throw new Error(tr('Файл слишком большой')); return { kind: 'pdf', name, data: await F.fileToBase64(f) }; }
    if (/^(audio|video)\//.test(f.type) || /\.(mp3|wav|m4a|mp4|mov|zip|doc|ppt|pptx|rtf)$/.test(low)) throw new Error(tr('Этот формат пока не читается'));
    if (f.size > 15e6) throw new Error(tr('Файл слишком большой'));
    const text = (await F.fileToText(f)).trim();
    if (!text) throw new Error(tr('В файле не найден текст'));
    return { kind: 'text', name, text: text.slice(0, 200000) };
  }
  const blockOf = a => a.kind === 'image' ? { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: a.data } }
    : a.kind === 'pdf' ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: a.data }, title: a.name }
      : { type: 'text', text: `<file name="${String(a.name).replace(/["<>]/g, '')}">\n${a.text}\n</file>` };
  const FILE_ACCEPT = 'image/*,.pdf,.txt,.csv,.tsv,.md,.json,.xml,.html,.htm,.xlsx,.xls,.ods,.docx';

  /* ───── голосовой ввод ───── */
  function mic(target, lang) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return null;
    let rec = null;
    const b = K.btn('🎤 Диктовать', () => {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = ({ uz: 'uz-UZ', en: 'en-US' }[lang || window.AppAPI.lang()] || 'ru-RU'); rec.continuous = true; rec.interimResults = true;
      const base = target.value ? target.value.replace(/\s+$/, '') + ' ' : '';
      rec.onresult = e => { if (!target.isConnected) { rec.stop(); return; } let t = ''; for (const r of e.results) t += r[0].transcript; target.value = base + t; target.dispatchEvent(new Event('input')); };
      rec.onerror = e => { if (e.error === 'not-allowed') K.toast('Нет доступа к микрофону'); };
      rec.onend = () => { rec = null; b.classList.remove('on'); };
      b.classList.add('on'); try { rec.start(); } catch { rec = null; b.classList.remove('on'); }
    });
    return b;
  }

  /* ───── хранилище на устройстве ───── */
  const memory = { chats: new Map(), runs: new Map(), agent: new Map() };
  let opening = null;
  function db() {
    if (!window.indexedDB) return Promise.resolve(null);
    return opening || (opening = new Promise(ok => {
      const r = window.indexedDB.open('toppro-ai', 2);
      r.onupgradeneeded = () => Object.keys(memory).forEach(n => { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); });
      /* другая вкладка с новой версией: освобождаем базу, чтобы она могла обновиться */
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; ok(r.result); }; r.onerror = () => ok(null); r.onblocked = () => ok(null);
    }));
  }
  async function tx(store, mode, fn) {
    const d = await db(); if (!d) return fn(null);
    return new Promise((ok, no) => { const t = d.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); });
  }
  const store = {
    all: s => tx(s, 'readonly', o => (o ? o.getAll() : [...memory[s].values()])),
    put: (s, v) => tx(s, 'readwrite', o => { if (o) o.put(v); else memory[s].set(v.id, v); }).catch(() => K.toast('Не удалось сохранить: мало места на устройстве')),
    del: (s, id) => tx(s, 'readwrite', o => { if (o) o.delete(id); else memory[s].delete(id); }),
  };

  /* ───── задачи, которые продолжаются при переходе по разделам ───── */
  const jobs = new Map();
  const NKEY = 'ai:notify';
  const canNotify = () => typeof window.Notification === 'function';
  const notifyOn = () => canNotify() && window.Notification.permission === 'granted' && S.get(NKEY, false);
  function notify(title, hash) {
    if (location.hash === hash && !document.hidden) return;
    K.toast(title);
    if (!document.hidden || !notifyOn()) return;
    const opt = { body: 'TopPro', icon: 'icons/icon-192.png', tag: hash };
    const plain = () => { try { const n = new window.Notification(title, opt); n.onclick = () => { window.focus(); location.hash = hash; n.close(); }; } catch { /* только через service worker */ } };
    if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => (r ? r.showNotification(title, opt) : plain())).catch(plain); else plain();
  }
  function notifyToggle() {
    if (!canNotify()) return null;
    const c = K.check('Уведомить, когда ответ готов, если приложение свёрнуто', notifyOn());
    c.box.onchange = async () => {
      if (!c.box.checked) { S.set(NKEY, false); return; }
      const p = await window.Notification.requestPermission();
      S.set(NKEY, p === 'granted'); c.box.checked = p === 'granted';
      if (p !== 'granted') K.toast('Браузер не разрешил уведомления');
    };
    return c;
  }
  /* run(signal, update) → Promise; job.subscribe(node, fn) вызывает fn, пока node на экране */
  function job(id, run, doneTitle, hash) {
    const ctl = new AbortController(), subs = new Set();
    const j = { id, running: true, error: '', stopped: false, stop: () => ctl.abort(),
      subscribe(node, fn) { const s = { node, fn, seen: false }; subs.add(s); fn(j); },
      update() { subs.forEach(s => { if (s.node.isConnected) { s.seen = true; s.fn(j); } else if (s.seen) subs.delete(s); }); } };
    jobs.set(id, j);
    j.done = Promise.resolve().then(() => run(ctl.signal, () => j.update(), j)).then(() => { j.running = false; notify(tr(doneTitle), hash); },
      e => { j.running = false; if (e && e.name === 'AbortError') j.stopped = true; else { j.error = (e && e.message) || String(e); notify('⚠ ' + j.error, hash); } })
      .then(() => { if (j.finish) return j.finish(j); }).then(() => j.update());
    return j;
  }
  if (window.addEventListener) window.addEventListener('beforeunload', e => { if ([...jobs.values()].some(j => j.running)) { e.preventDefault(); e.returnValue = ''; } });

  /* ───── вид окна чата: шапка, «Популярное», строка ввода с микрофоном и круглой кнопкой ───── */
  const ICONS = {
    menu: '<path d="M5 9h14M5 15h9"/>', more: '<path d="M12 5.5v.01M12 12v.01M12 18.5v.01" stroke-width="3.2"/>',
    clip: '<path d="M19 11.5l-6.8 6.8a4.2 4.2 0 0 1-6-6l7.4-7.3a2.8 2.8 0 0 1 4 4l-7.4 7.3a1.4 1.4 0 0 1-2-2l6.5-6.4"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>',
  };
  const svg = n => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + '</svg>';
  function dress(b, icon, label, cls) { b.type = 'button'; b.className = cls || 'sc-i'; b.innerHTML = svg(icon); b.title = tr(label); b.setAttribute('aria-label', b.title); return b; }
  const iconBtn = (icon, label, fn, cls) => { const b = dress(el('button'), icon, label, cls); b.onclick = fn; return b; };
  function grow(ta) { ta.style.height = 'auto'; if (ta.scrollHeight) ta.style.height = Math.min(ta.scrollHeight, 160) + 'px'; }
  function composer(ta, send, stop, attach) {
    const row = el('div', 'sc-compose'), field = el('div', 'sc-field'), voice = mic(ta);
    ta.rows = 1; ta.title = tr('Ctrl+Enter — отправить'); ta.addEventListener('input', () => grow(ta));
    field.append(iconBtn('clip', 'Прикрепить файл', attach), ta);
    if (voice) field.append(dress(voice, 'mic', 'Диктовать', 'sc-i sc-mic'));
    row.append(field, send, stop); return row;
  }
  /* готовые вопросы, пока переписка пуста */
  function trending(list, pick) {
    const box = el('div', 'sc-trend'); box.append(el('p', '', esc(tr('Популярное'))));
    list.forEach(x => { const b = el('button', '', esc(tr(x))); b.type = 'button'; b.onclick = () => pick(tr(x)); box.append(b); });
    return box;
  }
  K.words({"Чем помочь?":"Qanday yordam beray?","Ctrl+Enter — отправить":"Ctrl+Enter — yuboriş","Прикрепить файл":"Fayl biriktiriş","Диктовать":"Aytib yoziş","Меню":"Menyu","Действия":"Amallar","Диалоги":"Suhbatlar","Запустить":"Boşlaş","Остановить":"Tõxtatiş","Объясни простыми словами, что такое НДС":"QQS nima ekanini sodda tilda tuşuntir","Напиши вежливое письмо поставщику о задержке":"Yetkazib beruvçiga keçikiş haqida xuşmuomala xat yoz","Как посчитать вес металлической трубы?":"Metall quvur oğirligi qanday hisoblanadi?","Составь план на неделю":"Bir haftalik reja tuz"});
  const chatUi = { iconBtn, composer, trending, grow };

  window.AI = { chatUi, MODELS, models, pickModel, EFFORTS, S, ready, why, refresh, send, errorText, defModel, uid, keyBox, collector, textOf, sourcesOf, requestBody, stream, markdown, show, diff, diffHtml, readFile, blockOf, FILE_ACCEPT, mic, store, jobs, job, notifyToggle };

  K.words({
    'Модели для участников (вам доступны все). Если участник выберет запрещённую, ответит разрешённая.': 'Iştirokçilar uçun modellar (sizga hammasi oçiq). Ruxsat berilmagani tanlansa, ruxsat berilgani javob beradi.', 'Разрешите участникам хотя бы одну модель': 'Iştirokçilarga kamida bitta modelga ruxsat bering', 'Расход по участникам': 'Iştirokçilar bõyiça sarf',
    'Войдите через Telegram, чтобы пользоваться ИИ': 'AI dan foydalaniş uçun Telegram orqali kiring', 'ИИ пока не подключён администратором': 'AI hali administrator tomonidan ulanmagan', 'Ваш дневной лимит запросов к ИИ исчерпан. Попробуйте завтра': 'AI ga kunlik sõrovlar limitingiz tugadi. Ertaga urinib kõring', 'Общий дневной лимит запросов к ИИ исчерпан. Попробуйте завтра': 'AI ga umumiy kunlik limit tugadi. Ertaga urinib kõring', 'ИИ временно не работает: администратору отправлено уведомление': 'AI vaqtinça işlamayapti: administratorga xabar yuborildi', 'ИИ: общий ключ (только администратор)': 'AI: umumiy kalit (faqat administrator)', 'Войдите, чтобы пользоваться ИИ': 'AI dan foydalaniş uçun kiring', 'Войти через Telegram': 'Telegram orqali kiriş', 'Свой ключ не нужен: достаточно войти в приложение.': 'Õz kalitingiz kerak emas: ilovaga kiriş kifoya.', 'Один ключ на всех участников. Он хранится на сервере и никому не показывается; участникам достаточно войти через Telegram. Расходы идут с вашего счёта Anthropic, поэтому задайте дневные лимиты (0 — без ограничения).': 'Hamma iştirokçiga bitta kalit. U serverda saqlanadi va heç kimga kõrsatilmaydi; iştirokçilarga Telegram orqali kiriş kifoya. Xarajat sizning Anthropic hisobingizdan, şuning uçun kunlik limit belgilang (0 — çeklovsiz).', 'Новый API-ключ (пусто — оставить прежний)': 'Yangi API kaliti (bõş — avvalgisi qoladi)', 'Запросов в день на участника': 'Bir iştirokçiga kunlik sõrovlar', 'Запросов в день всего': 'Jami kunlik sõrovlar', 'Удалить общий ключ? ИИ перестанет работать у всех участников.': 'Umumiy kalit õçirilsinmi? AI hamma uçun işlamay qoladi.', 'Общий ключ задан': 'Umumiy kalit õrnatilgan', 'Общий ключ не задан': 'Umumiy kalit õrnatilmagan', 'запросов сегодня': 'bugungi sõrovlar', 'Ключ не принят Anthropic. Проверьте, что скопировали его целиком': 'Anthropic kalitni qabul qilmadi. Tõliq nusxalaganingizni tekşiring', 'Не удалось проверить ключ: нет связи с Anthropic': 'Kalitni tekşirib bõlmadi: Anthropic bilan aloqa yõq', 'Доступно только администратору': 'Faqat administrator uçun', 'Не удалось сохранить': 'Saqlab bõlmadi', 'Подключён': 'Ulangan', 'ИИ Claude (по желанию)': 'Claude AI (ixtiyoriy)', 'Без ИИ всё работает офлайн: помощник разбирает текст на устройстве, скриншот читается распознаванием текста (OCR). С ИИ Claude он понимает скриншоты, таблицы и сложные формулировки.': 'AI siz ham hammasi oflayn işlaydi: yordamçi matnni qurilmada tahlil qiladi, skrinşot matnni taniş (OCR) orqali õqiladi. Claude AI bilan u skrinşot, jadval va murakkab iboralarni tuşunadi.', 'В PDF нет текста (скан): нужен ИИ Claude или скриншот': 'PDF da matn yõq (skan): Claude AI yoki skrinşot kerak', 'Не удалось прочитать вложения офлайн. Нужен ИИ Claude (⚙ ниже) или введите текст.': 'Ilovalarni oflayn õqib bõlmadi. Claude AI kerak (⚙ pastda) yoki matn kiriting.',
    'ИИ Claude подключён': 'Claude AI ulangan', 'Подключить ИИ Claude': 'Claude AI ni ulaş', 'Удалить ключ': 'Kalitni õçiriş', 'API-ключ Anthropic': 'Anthropic API kaliti', 'Сохранить': 'Saqlaş', 'Сохранено': 'Saqlandi',
    'Нужен ваш API-ключ Anthropic (console.anthropic.com), запросы оплачиваются по тарифам Anthropic. Ключ хранится только в этом браузере. Текст и файлы отправляются на api.anthropic.com, только когда вы запускаете ИИ.': 'Õzingizning Anthropic API kalitingiz kerak (console.anthropic.com), sõrovlar Anthropic tarifi bõyiça tõlanadi. Kalit faqat şu brauzerda saqlanadi. Matn va fayllar faqat AI ni işga tuşirganingizda api.anthropic.com ga yuboriladi.',
    'Быстро': 'Tez', 'Обычно': 'Oddiy', 'Тщательно': 'Puxta',
    'Claude Opus 5.5 — точнее (рекомендуется)': 'Claude Opus 5.5 — aniqroq (tavsiya etiladi)', 'Claude Sonnet 5.5 — быстрее и дешевле': 'Claude Sonnet 5.5 — tezroq va arzonroq', 'Claude Haiku 5.5 — самый дешёвый': 'Claude Haiku 5.5 — eng arzon',
    'Неверный API-ключ': 'API kaliti notõğri', 'Слишком много запросов, попробуйте позже': 'Sõrovlar juda kõp, keyinroq urinib kõring', 'Запрос слишком большой: уберите часть файлов или начните новый диалог': 'Sõrov juda katta: fayllarning bir qismini olib taşlang yoki yangi suhbat boşlang', 'Сервис ИИ перегружен, попробуйте через минуту': 'AI xizmati band, bir daqiqadan sõng urinib kõring',
    'Сначала подключите ключ Claude': 'Avval Claude kalitini ulang', 'Нет связи с сервером ИИ. Проверьте интернет.': 'AI serveri bilan aloqa yõq. Internetni tekşiring.', 'Claude отклонил запрос': 'Claude sõrovni rad etdi', 'Ответ оборвался. Повторите запрос.': 'Javob uzilib qoldi. Sõrovni takrorlang.',
    'Файл слишком большой': 'Fayl juda katta', 'Этот формат пока не читается': 'Bu format hozirça õqilmaydi', 'В файле не найден текст': 'Faylda matn topilmadi', '🎤 Диктовать': '🎤 Aytib yozdiriş', 'Нет доступа к микрофону': 'Mikrofonga ruxsat yõq',
    'Не удалось сохранить: мало места на устройстве': 'Saqlab bõlmadi: qurilmada joy kam', 'Уведомить, когда ответ готов, если приложение свёрнуто': 'Ilova yiğilgan bõlsa, javob tayyor bõlganda xabar beriş', 'Браузер не разрешил уведомления': 'Brauzer bildirişnomaga ruxsat bermadi',
  });
})();
