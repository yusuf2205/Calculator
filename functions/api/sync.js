// Синхронизация данных пользователя: набор пар ключ → значение с отметкой времени (побеждает более новая запись)
import { json, sessionUser, sameOriginWrite, KEY_OK, MAX_VALUE } from '../_lib/util.js';

const MAX_ITEMS = 300;

/* таблиц QR может ещё не быть: это не должно мешать удалению аккаунта */
async function dropLinks(env, id) {
  try { await env.DB.batch([env.DB.prepare('DELETE FROM qr_days WHERE id IN (SELECT id FROM qr_links WHERE user_id = ?1)').bind(id), env.DB.prepare('DELETE FROM qr_links WHERE user_id = ?1').bind(id)]); } catch { /* нет таблиц */ }
}

export async function onRequestGet({ request, env }) {
  const user = await sessionUser(env, request);
  if (!user) return json({ error: 'auth' }, 401);
  const since = Math.max(0, Number(new URL(request.url).searchParams.get('since')) || 0);
  const { results } = await env.DB.prepare('SELECT k, v, t FROM kv WHERE user_id = ?1 AND u > ?2 ORDER BY u').bind(user.id, since).all();
  return json({ items: results || [], now: Date.now() });
}

export async function onRequestPost({ request, env }) {
  if (!sameOriginWrite(request)) return json({ error: 'forbidden' }, 403);
  const user = await sessionUser(env, request);
  if (!user) return json({ error: 'auth' }, 401);
  let body; try { body = await request.json(); } catch { return json({ error: 'json' }, 400); }
  const items = Array.isArray(body && body.items) ? body.items.slice(0, MAX_ITEMS) : [];
  const stmts = [], nowS = Date.now(); let accepted = 0;
  for (const it of items) {
    if (!it || typeof it.k !== 'string' || !KEY_OK.test(it.k)) continue;
    const t = Number(it.t); if (!Number.isFinite(t) || t <= 0) continue;
    const v = it.v == null ? null : String(it.v);
    if (v !== null && v.length > MAX_VALUE) continue;
    // запись применяется, только если она новее хранимой
    stmts.push(env.DB.prepare('INSERT INTO kv (user_id, k, v, t, u) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(user_id, k) DO UPDATE SET v = ?3, t = ?4, u = ?5 WHERE excluded.t > kv.t').bind(user.id, it.k, v, Math.round(t), nowS));
    accepted++;
  }
  // ограничение числа ключей на пользователя
  if (stmts.length) await env.DB.batch(stmts);
  return json({ ok: true, accepted, now: Date.now() });
}

export async function onRequestDelete({ request, env }) {
  if (!sameOriginWrite(request)) return json({ error: 'forbidden' }, 403);
  const user = await sessionUser(env, request);
  if (!user) return json({ error: 'auth' }, 401);
  await dropLinks(env, user.id);
  for (const t of ['ai_usage', 'feedback']) await env.DB.prepare('DELETE FROM ' + t + ' WHERE user_id = ?1').bind(user.id).run().catch(() => {});
  await env.DB.batch([
    env.DB.prepare('DELETE FROM kv WHERE user_id = ?1').bind(user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(user.id),
    env.DB.prepare('DELETE FROM users WHERE id = ?1').bind(user.id),
  ]);
  return json({ ok: true }, 200, { 'Set-Cookie': 'sid=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' });
}
