// PDF-документ вошедшему пользователю в его же чат с ботом, чтобы переслать клиенту. Файл на сервере не сохраняется.
import { json, sessionUser, sameOriginWrite, tgSendDoc } from '../_lib/util.js';

const MAX_BYTES = 4 * 1048576, PER_HOUR = 30;
export const fileName = s => (String(s || '').replace(/[^\wа-яё.-]+/gi, '-').replace(/\.pdf$/i, '').slice(0, 60) || 'document') + '.pdf';

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.TELEGRAM_BOT_TOKEN) return json({ error: 'not_configured' }, 503);
  if (!sameOriginWrite(request)) return json({ error: 'forbidden' }, 403);
  const user = await sessionUser(env, request);
  if (!user) return json({ error: 'auth' }, 401);
  if (Number(request.headers.get('content-length') || 0) > MAX_BYTES) return json({ error: 'too_large' }, 413);
  const body = new Uint8Array(await request.arrayBuffer());
  if (body.length > MAX_BYTES) return json({ error: 'too_large' }, 413);
  if (String.fromCharCode(...body.subarray(0, 5)) !== '%PDF-') return json({ error: 'bad_request' }, 400);
  const key = 'send:' + user.id, now = Date.now();
  const row = await env.DB.prepare('SELECT v FROM meta WHERE k = ?1').bind(key).first();
  let times = []; try { times = JSON.parse(row.v).filter(t => t > now - 3600000); } catch { /* первая отправка */ }
  if (times.length >= PER_HOUR) return json({ error: 'rate_limited' }, 429);
  times.push(now);
  await env.DB.prepare('INSERT INTO meta (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = ?2').bind(key, JSON.stringify(times)).run();
  const q = new URL(request.url).searchParams;
  const r = await tgSendDoc(env, user.id, fileName(q.get('name')), body, (q.get('title') || '').slice(0, 200), 'application/pdf');
  return r && r.ok ? json({ ok: true }) : json({ error: 'telegram' }, 502);
}
