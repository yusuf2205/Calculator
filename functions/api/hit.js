// Анонимные счётчики посещений: только «ключ + день + число». Без cookie, IP и идентификаторов.
import { json, sameOriginWrite } from '../_lib/util.js';

const OK = /^(visit|calc:[\w-]{1,60}|page:(home|estimate|account|pcbuild|assistant|my|clients|documents|profile|offline|feedback|task|cat-[a-z]{2,12})|act:(share|xlsx|print|pdf|estimate|fav|search_miss|install)|lang:(ru|uz)|dev:(mobile|desktop)|pwa:(1|0))$/;

export async function onRequestPost({ request, env }) {
  if (!env.DB || !sameOriginWrite(request)) return json({ ok: false }, 403);
  let b; try { b = await request.json(); } catch { return json({ ok: false }, 400); }
  const keys = [...new Set((Array.isArray(b.k) ? b.k : [b.k]).map(String))].filter(k => OK.test(k)).slice(0, 6);
  if (!keys.length) return json({ ok: false }, 400);
  const day = new Date().toISOString().slice(0, 10);
  await env.DB.batch(keys.map(k => env.DB.prepare('INSERT INTO hits (day, k, n) VALUES (?1, ?2, 1) ON CONFLICT(day, k) DO UPDATE SET n = n + 1').bind(day, k)));
  return json({ ok: true });
}
