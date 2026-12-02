// Начало входа через бота: создаёт одноразовый токен; ссылка t.me/<бот>?start=<токен> открывает Telegram
import { json, sameOriginWrite, hex, describeDevice } from '../../_lib/util.js';

export async function onRequestPost({ request, env }) {
  if (!sameOriginWrite(request)) return json({ error: 'forbidden' }, 403);
  if (!env.TELEGRAM_BOT_TOKEN || !env.WEBHOOK_SECRET) return json({ error: 'config' }, 503);
  const token = hex(crypto.getRandomValues(new Uint8Array(16)).buffer), now = Date.now();
  const cf = request.cf || {};
  await env.DB.batch([
    env.DB.prepare('DELETE FROM logins WHERE created < ?1').bind(now - 30 * 60000),
    env.DB.prepare('INSERT INTO logins (token, created, status, device, country) VALUES (?1, ?2, ?3, ?4, ?5)').bind(token, now, 'pending', describeDevice(request.headers.get('user-agent')), [cf.country, cf.city].filter(Boolean).join(', ')),
  ]);
  return json({ token });
}
