// Опрос: пользователь подтвердил вход в Telegram? Тогда выдаём сессию именно тому браузеру, который начал вход
import { json, sameOriginWrite, createSession, sessionCookie } from '../../_lib/util.js';

export async function onRequestPost({ request, env }) {
  if (!sameOriginWrite(request)) return json({ error: 'forbidden' }, 403);
  let body; try { body = await request.json(); } catch { return json({ error: 'json' }, 400); }
  const token = String((body && body.token) || ''); if (!/^[0-9a-f]{32}$/.test(token)) return json({ error: 'token' }, 400);
  const row = await env.DB.prepare('SELECT status, user_id, created FROM logins WHERE token = ?1').bind(token).first();
  if (!row || Date.now() - row.created > 15 * 60000) return json({ expired: true });
  if (row.status === 'denied') { await env.DB.prepare('DELETE FROM logins WHERE token = ?1').bind(token).run(); return json({ denied: true }); }
  if (row.status !== 'confirmed' || !row.user_id) return json({ pending: true });
  // токен одноразовый: удаляем и выдаём сессию
  const del = await env.DB.prepare('DELETE FROM logins WHERE token = ?1 AND status = ?2').bind(token, 'confirmed').run();
  if (!del.meta || !del.meta.changes) return json({ pending: true });
  const user = await env.DB.prepare('SELECT id, name, username, photo FROM users WHERE id = ?1').bind(row.user_id).first();
  const sid = await createSession(env, row.user_id);
  return json({ ok: true, user }, 200, { 'Set-Cookie': sessionCookie(sid) });
}
