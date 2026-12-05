// Ошибки приложения: одинаковые складываются в одну строку со счётчиком. Без IP, cookie и идентификаторов.
import { json, sameOriginWrite, sha256hex } from '../_lib/util.js';

export const MAX_ROWS = 300, KEEP_DAYS = 30;
const clip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);

export async function onRequestPost({ request, env }) {
  if (!env.DB || !sameOriginWrite(request)) return json({ ok: false }, 403);
  if (Number(request.headers.get('content-length') || 0) > 2000) return json({ ok: false }, 413);
  let b; try { b = await request.json(); } catch { return json({ ok: false }, 400); }
  const m = clip(b && b.m, 200); if (!m) return json({ ok: false }, 400);
  const pick = (v, re) => (typeof v === 'string' && re.test(v) ? v : '');
  const src = clip(b.src, 80), route = pick(b.route, /^[\w/-]{1,40}$/), ver = pick(b.v, /^calc-v\d{1,5}$/), dev = b.dev === 'mobile' ? 'mobile' : 'desktop';
  const id = (await sha256hex(m + '|' + src)).slice(0, 16), now = Date.now();
  try {
    const bumped = await env.DB.prepare('UPDATE errors SET n = n + 1, last = ?2, route = ?3, ver = ?4, dev = ?5 WHERE id = ?1').bind(id, now, route, ver, dev).run();
    if (bumped.meta && bumped.meta.changes) return json({ ok: true });
    await env.DB.prepare('DELETE FROM errors WHERE last < ?1').bind(now - KEEP_DAYS * 86400000).run();
    // потолок на число разных ошибок: мусорными запросами базу не переполнить
    await env.DB.prepare('INSERT OR IGNORE INTO errors (id, msg, src, route, ver, dev, n, first, last) SELECT ?1, ?2, ?3, ?4, ?5, ?6, 1, ?7, ?7 WHERE (SELECT COUNT(*) FROM errors) < ?8').bind(id, m, src, route, ver, dev, now, MAX_ROWS).run();
  } catch { return json({ ok: false }, 503); }
  return json({ ok: true });
}
