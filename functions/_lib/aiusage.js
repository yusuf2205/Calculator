// Учёт расхода общего ключа: кто, какой моделью и сколько токенов потратил. Тексты запросов и ответов не сохраняются.
import { today } from './ai.js';

/* доллары за миллион токенов: [ввод, вывод, запись в кэш, чтение из кэша]; цены с platform.claude.com, декабрь 2026 */
const PRICES = { 'claude-opus-5-5': [4, 20, 5, 0.2], 'claude-sonnet-5-5': [2, 10, 2.5, 0.1], 'claude-haiku-5-5': [0.1, 0.5, 0.125, 0.01] };
const HAIKU_BIG = [0.5, 2.5, 0.625, 0.05], BIG = 100000, SEARCH = 0.01;
export function cost(r) {
  const p = r.big && /haiku/.test(r.model) ? HAIKU_BIG : PRICES[r.model] || PRICES['claude-opus-5-5'];
  return ((r.tin || 0) * p[0] + (r.tout || 0) * p[1] + (r.cw || 0) * p[2] + (r.cr || 0) * p[3]) / 1e6 + (r.ws || 0) * SEARCH;
}

/* читает копию ответа (поток SSE или обычный JSON) и собирает счётчики токенов */
export async function readUsage(stream, model) {
  const u = { model, tin: 0, tout: 0, cw: 0, cr: 0, ws: 0 };
  const apply = x => {
    if (!x) return;
    if (x.input_tokens != null) u.tin = x.input_tokens;
    if (x.output_tokens != null) u.tout = x.output_tokens;
    if (x.cache_creation_input_tokens != null) u.cw = x.cache_creation_input_tokens;
    if (x.cache_read_input_tokens != null) u.cr = x.cache_read_input_tokens;
    if (x.server_tool_use && x.server_tool_use.web_search_requests != null) u.ws = x.server_tool_use.web_search_requests;
  };
  const line = l => {
    if (!l.includes('"usage"')) return;   // разбираем только строки со счётчиками: так дешевле по процессору
    let j; try { j = JSON.parse(l.startsWith('data:') ? l.slice(5) : l); } catch { return; }
    if (j.message) { if (PRICES[j.message.model]) u.model = j.message.model; apply(j.message.usage); }
    else { if (PRICES[j.model]) u.model = j.model; apply(j.usage); }
  };
  const reader = stream.getReader(), dec = new TextDecoder(); let buf = '';
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); }
    }
  } catch { /* ответ прервали: сохраняем то, что успели посчитать */ }
  line(buf);
  u.big = /haiku/.test(u.model) && u.tin + u.cw + u.cr > BIG ? 1 : 0;
  return u;
}

export async function record(env, userId, u) {
  try {
    await env.DB.prepare('INSERT INTO ai_usage (day, user_id, model, big, n, tin, tout, cw, cr, ws) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?6, ?7, ?8, ?9) ON CONFLICT(day, user_id, model, big) DO UPDATE SET n = n + 1, tin = tin + ?5, tout = tout + ?6, cw = cw + ?7, cr = cr + ?8, ws = ws + ?9')
      .bind(today(), String(userId), u.model, u.big, u.tin, u.tout, u.cw, u.cr, u.ws).run();
  } catch { /* таблицы ещё нет: ИИ работает и без учёта */ }
}

/* сводка для админ-панели: по участникам, моделям и дням */
export async function report(env, days) {
  const from = new Date(Date.now() + 5 * 3600000 - (days - 1) * 86400000).toISOString().slice(0, 10);
  const rows = (await env.DB.prepare('SELECT a.day, a.user_id, a.model, a.big, a.n, a.tin, a.tout, a.cw, a.cr, a.ws, u.name, u.username FROM ai_usage a LEFT JOIN users u ON u.id = a.user_id WHERE a.day >= ?1').bind(from).all()).results || [];
  const sum = (key, extra) => {
    const m = new Map();
    for (const r of rows) {
      const k = r[key], x = m.get(k) || { [key]: k, ...(extra ? extra(r) : {}), n: 0, tin: 0, tout: 0, usd: 0 };
      x.n += r.n; x.tin += r.tin + r.cw + r.cr; x.tout += r.tout; x.usd += cost(r); m.set(k, x);
    }
    return [...m.values()];
  };
  const users = sum('user_id', r => ({ name: r.name || '', username: r.username || '' })).sort((a, b) => b.usd - a.usd);
  const byDay = new Map(sum('day').map(x => [x.day, x]));
  const dayList = Array.from({ length: days }, (_, i) => new Date(Date.now() + 5 * 3600000 - (days - 1 - i) * 86400000).toISOString().slice(0, 10));
  return { days, users, models: sum('model').sort((a, b) => b.usd - a.usd), daily: dayList.map(d => byDay.get(d) || { day: d, n: 0, tin: 0, tout: 0, usd: 0 }), total: { n: rows.reduce((a, r) => a + r.n, 0), usd: rows.reduce((a, r) => a + cost(r), 0) } };
}
