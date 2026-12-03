// Динамические QR: короткие ссылки /q/<id>, адрес которых владелец может менять. Только для вошедших.
import { json, sessionUser, sameOriginWrite, isAdmin } from '../_lib/util.js';

const MAX_LINKS = 200, PER_HOUR = 60, DAY = 86400000;
const ABC = 'abcdefghijkmnpqrstuvwxyz23456789';
const newId = () => [...crypto.getRandomValues(new Uint8Array(7))].map(b => ABC[b % ABC.length]).join('');
const all = async (env, sql, ...b) => (await env.DB.prepare(sql).bind(...b).all()).results || [];
export const day = t => new Date(t + 5 * 3600000).toISOString().slice(0, 10);   // по Ташкенту

/* только обычные веб-адреса; ссылка на другую короткую ссылку запрещена, чтобы не было петель */
export function cleanUrl(value, origin) {
  const s = String(value || '').trim();
  if (!s || s.length > 2000 || /\s/.test(s)) return null;
  let u; try { u = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || !u.hostname.includes('.')) return null;
  if (u.origin === origin && u.pathname.startsWith('/q/')) return null;
  return u.href;
}

async function guard(request, env, write) {
  if (!env.DB) return { err: json({ error: 'not_configured' }, 503) };
  if (write && !sameOriginWrite(request)) return { err: json({ error: 'forbidden' }, 403) };
  const user = await sessionUser(env, request);
  if (!user) return { err: json({ error: 'auth' }, 401) };
  return { user, admin: isAdmin(env, user) };
}

export async function onRequestGet({ request, env }) {
  const g = await guard(request, env, false); if (g.err) return g.err;
  const every = g.admin && new URL(request.url).searchParams.get('all') === '1', now = Date.now();
  try {
    const rows = every
      ? await all(env, 'SELECT l.id, l.title, l.url, l.off, l.n, l.last, u.name AS owner FROM qr_links l LEFT JOIN users u ON u.id = l.user_id ORDER BY l.created DESC LIMIT 300')
      : await all(env, 'SELECT id, title, url, off, n, last FROM qr_links WHERE user_id = ?1 ORDER BY created DESC LIMIT ?2', g.user.id, MAX_LINKS);
    const stats = every
      ? await all(env, 'SELECT id, day, n FROM qr_days WHERE day >= ?1', day(now - 13 * DAY))
      : await all(env, 'SELECT d.id, d.day, d.n FROM qr_days d JOIN qr_links l ON l.id = d.id WHERE l.user_id = ?1 AND d.day >= ?2', g.user.id, day(now - 13 * DAY));
    const map = new Map(stats.map(s => [s.id + s.day, s.n])), days = Array.from({ length: 14 }, (_, i) => day(now - (13 - i) * DAY));
    return json({ admin: g.admin, links: rows.map(r => ({ ...r, off: !!r.off, days: days.map(d => map.get(r.id + d) || 0) })) });
  } catch { return json({ error: 'no_table' }, 503); }
}

export async function onRequestPost({ request, env }) {
  const g = await guard(request, env, true); if (g.err) return g.err;
  let b; try { b = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const origin = new URL(request.url).origin, now = Date.now(), id = String(b.id || '').slice(0, 20), title = String(b.title || '').trim().slice(0, 80);
  try {
    if (b.a === 'create') {
      const url = cleanUrl(b.url, origin); if (!url) return json({ error: 'bad_url' }, 400);
      const c = (await env.DB.prepare('SELECT COUNT(*) AS total, SUM(created > ?2) AS recent FROM qr_links WHERE user_id = ?1').bind(g.user.id, now - 3600000).first()) || {};
      if (!g.admin && c.total >= MAX_LINKS) return json({ error: 'limit' }, 429);
      if (!g.admin && c.recent >= PER_HOUR) return json({ error: 'rate' }, 429);
      const nid = newId();
      await env.DB.prepare('INSERT INTO qr_links (id, user_id, title, url, off, n, created, last) VALUES (?1, ?2, ?3, ?4, 0, 0, ?5, 0)').bind(nid, g.user.id, title, url, now).run();
      return json({ ok: true, id: nid });
    }
    if (b.a !== 'update' && b.a !== 'delete') return json({ error: 'unknown' }, 400);
    const row = await env.DB.prepare('SELECT user_id, title, url, off FROM qr_links WHERE id = ?1').bind(id).first();
    if (!row || (!g.admin && String(row.user_id) !== String(g.user.id))) return json({ error: 'not_found' }, 404);
    if (b.a === 'delete') {
      await env.DB.prepare('DELETE FROM qr_days WHERE id = ?1').bind(id).run();
      await env.DB.prepare('DELETE FROM qr_links WHERE id = ?1').bind(id).run();
      return json({ ok: true });
    }
    const url = b.url === undefined ? row.url : cleanUrl(b.url, origin); if (!url) return json({ error: 'bad_url' }, 400);
    await env.DB.prepare('UPDATE qr_links SET title = ?2, url = ?3, off = ?4 WHERE id = ?1').bind(id, b.title === undefined ? row.title : title, url, b.off === undefined ? row.off : b.off ? 1 : 0).run();
    return json({ ok: true });
  } catch { return json({ error: 'no_table' }, 503); }
}
