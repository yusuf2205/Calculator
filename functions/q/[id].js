// Переход по динамическому QR: считаем сканирование и отправляем на текущий адрес. Про посетителя ничего не сохраняем.
import { isBot } from '../_lib/views.js';
import { day } from '../api/qr.js';

const gone = () => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QR</title><body style="font:18px system-ui;padding:40px 16px;text-align:center"><p>Эта ссылка не найдена или выключена владельцем.<br>Havola topilmadi yoki egasi tomonidan o‘chirilgan.</p><p><a href="/">toppro.uz</a></p>', { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

export async function onRequestGet({ request, env, params, waitUntil }) {
  const id = String(params.id || '');
  if (!env.DB || !/^[a-z0-9]{4,20}$/.test(id)) return gone();
  let row = null; try { row = await env.DB.prepare('SELECT url, off FROM qr_links WHERE id = ?1').bind(id).first(); } catch { return gone(); }
  if (!row || row.off) return gone();
  if (!isBot(request.headers.get('user-agent') || '')) {
    const now = Date.now();
    const job = env.DB.batch([
      env.DB.prepare('UPDATE qr_links SET n = n + 1, last = ?2 WHERE id = ?1').bind(id, now),
      env.DB.prepare('INSERT INTO qr_days (id, day, n) VALUES (?1, ?2, 1) ON CONFLICT(id, day) DO UPDATE SET n = n + 1').bind(id, day(now)),
    ]).catch(() => {});
    if (waitUntil) waitUntil(job); else await job;
  }
  return new Response(null, { status: 302, headers: { location: row.url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}
