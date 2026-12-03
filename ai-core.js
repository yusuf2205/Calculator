/* Общий движок ИИ для Text Assistant и чата: запрос к Claude с потоковым ответом, безопасная разметка Markdown,
   сравнение текстов, чтение вложений, хранилище на устройстве (IndexedDB) и работа в фоне.
   Ключ тот же, что у помощника: хранится только в этом браузере и уходит только на api.anthropic.com. */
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
  const defModel = () => S.get('model', MODELS[0][0]);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* ───── блок «ключ ИИ» ───── */
  function keyBox(onChange) {
    const d = el('details', 'aikey'); d.open = !key();
    const sum = el('summary'), i = K.input(key(), 'sk-ant-…', 300); i.type = 'password';
    const draw = () => { sum.textContent = key() ? '✓ ' + tr('ИИ Claude подключён') : '⚙ ' + tr('Подключить ИИ Claude'); };
    d.append(sum, K.note('Нужен ваш API-ключ Anthropic (console.anthropic.com), запросы оплачиваются по тарифам Anthropic. Ключ хранится только в этом браузере. Текст и файлы отправляются на api.anthropic.com, только когда вы запускаете ИИ.'),
      K.field('API-ключ Anthropic', i),
      K.row(K.btn('Сохранить', () => { const v = i.value.trim(); if (v) { S.set('key', v); d.open = false; K.toast('Сохранено'); } else S.del('key'); draw(); if (onChange) onChange(); }, 'pr'),
        K.btn('Удалить ключ', () => { S.del('key'); i.value = ''; draw(); if (onChange) onChange(); })));
    draw(); return d;
  }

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
  function errorText(status, msg) {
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
    if (!key()) throw new Error(tr('Сначала подключите ключ Claude'));
    const body = requestBody(o), all = []; let usage = {}, stop = null, container = o.container;
    let fallback = /opus|sonnet/.test(o.model);
    for (let round = 0; round < 6; round++) {
      const send = () => {
        const headers = { 'content-type': 'application/json', 'x-api-key': key(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
        const b = { ...body, messages: all.length ? [...body.messages, { role: 'assistant', content: replay(all) }] : body.messages };
        if (container) b.container = container;
        if (fallback) { b.fallbacks = 'default'; headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; }
        return fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(b), signal });
      };
      let res;
      try { res = await send(); if (res.status === 400 && fallback && /fallback|beta/i.test(await res.clone().text())) { fallback = false; res = await send(); } }
      catch (e) { if (e.name === 'AbortError') throw e; throw new Error(tr('Нет связи с сервером ИИ. Проверьте интернет.')); }
      if (!res.ok) { let m = ''; try { m = (await res.json()).error.message; } catch { /* нет тела */ } throw new Error(errorText(res.status, m)); }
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
      rec = new SR(); rec.lang = (lang || window.AppAPI.lang()) === 'uz' ? 'uz-UZ' : 'ru-RU'; rec.continuous = true; rec.interimResults = true;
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

  window.AI = { MODELS, EFFORTS, S, key, defModel, uid, keyBox, collector, textOf, sourcesOf, requestBody, stream, markdown, show, diff, diffHtml, readFile, blockOf, FILE_ACCEPT, mic, store, jobs, job, notifyToggle };

  K.words({
    'ИИ Claude подключён': 'Claude AI ulangan', 'Подключить ИИ Claude': 'Claude AI ni ulash', 'Удалить ключ': 'Kalitni o‘chirish', 'API-ключ Anthropic': 'Anthropic API kaliti', 'Сохранить': 'Saqlash', 'Сохранено': 'Saqlandi',
    'Нужен ваш API-ключ Anthropic (console.anthropic.com), запросы оплачиваются по тарифам Anthropic. Ключ хранится только в этом браузере. Текст и файлы отправляются на api.anthropic.com, только когда вы запускаете ИИ.': 'O‘zingizning Anthropic API kalitingiz kerak (console.anthropic.com), so‘rovlar Anthropic tarifi bo‘yicha to‘lanadi. Kalit faqat shu brauzerda saqlanadi. Matn va fayllar faqat AI ni ishga tushirganingizda api.anthropic.com ga yuboriladi.',
    'Быстро': 'Tez', 'Обычно': 'Oddiy', 'Тщательно': 'Puxta',
    'Claude Opus 5.5 — точнее (рекомендуется)': 'Claude Opus 5.5 — aniqroq (tavsiya etiladi)', 'Claude Sonnet 5.5 — быстрее и дешевле': 'Claude Sonnet 5.5 — tezroq va arzonroq', 'Claude Haiku 5.5 — самый дешёвый': 'Claude Haiku 5.5 — eng arzon',
    'Неверный API-ключ': 'API kaliti noto‘g‘ri', 'Слишком много запросов, попробуйте позже': 'So‘rovlar juda ko‘p, keyinroq urinib ko‘ring', 'Запрос слишком большой: уберите часть файлов или начните новый диалог': 'So‘rov juda katta: fayllarning bir qismini olib tashlang yoki yangi suhbat boshlang', 'Сервис ИИ перегружен, попробуйте через минуту': 'AI xizmati band, bir daqiqadan so‘ng urinib ko‘ring',
    'Сначала подключите ключ Claude': 'Avval Claude kalitini ulang', 'Нет связи с сервером ИИ. Проверьте интернет.': 'AI serveri bilan aloqa yo‘q. Internetni tekshiring.', 'Claude отклонил запрос': 'Claude so‘rovni rad etdi', 'Ответ оборвался. Повторите запрос.': 'Javob uzilib qoldi. So‘rovni takrorlang.',
    'Файл слишком большой': 'Fayl juda katta', 'Этот формат пока не читается': 'Bu format hozircha o‘qilmaydi', 'В файле не найден текст': 'Faylda matn topilmadi', '🎤 Диктовать': '🎤 Aytib yozdirish', 'Нет доступа к микрофону': 'Mikrofonga ruxsat yo‘q',
    'Не удалось сохранить: мало места на устройстве': 'Saqlab bo‘lmadi: qurilmada joy kam', 'Уведомить, когда ответ готов, если приложение свёрнуто': 'Ilova yig‘ilgan bo‘lsa, javob tayyor bo‘lganda xabar berish', 'Браузер не разрешил уведомления': 'Brauzer bildirishnomaga ruxsat bermadi',
  });
})();
