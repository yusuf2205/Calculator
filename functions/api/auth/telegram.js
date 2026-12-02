// Вход через Telegram Login Widget (режим data-auth-url): Telegram перенаправляет сюда с подписанными параметрами
import { verifyTelegram, randomToken, sha256hex, SESSION_DAYS } from '../../_lib/util.js';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const fail = code => Response.redirect(url.origin + '/#/account?err=' + code, 302);
  if (!env.TELEGRAM_BOT_TOKEN) return fail('config');
  const u = await verifyTelegram(url.searchParams, env.TELEGRAM_BOT_TOKEN);
  if (!u) return fail('sign');
  const now = Date.now();
  await env.DB.prepare('INSERT INTO users (id, name, username, photo, created) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO UPDATE SET name = ?2, username = ?3, photo = ?4').bind(u.id, u.name, u.username, u.photo, now).run();
  const sid = randomToken();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?1').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?1, ?2, ?3)').bind(await sha256hex(sid), u.id, now + SESSION_DAYS * 86400000),
  ]);
  return new Response(null, { status: 302, headers: { Location: url.origin + '/#/account', 'Set-Cookie': `sid=${sid}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`, 'Cache-Control': 'no-store' } });
}
