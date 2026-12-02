// Заявка клиента со страницы «Поделиться»: сохраняется в базе и уходит в Telegram админу и владельцу ссылки.
import { json, sha256hex, sameOriginWrite, tgApi, tgNotify } from '../_lib/util.js';

const PER_HOUR = 5, PER_SHARE_DAY = 30;
const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ error: 'not_configured' }, 503);
  if (!sameOriginWrite(request)) return json({ error: 'forbidden' }, 403);
  const raw = await request.text();
  if (raw.length > 4000) return json({ error: 'too_large' }, 413);
  let b; try { b = JSON.parse(raw) || {}; } catch { return json({ error: 'bad_request' }, 400); }
  const id = String(b.id || ''), name = s(b.name, 80), phone = s(b.phone, 40), msg = s(b.msg, 500);
  const okPhone = (/^[+\d\s()-]+$/.test(phone) && phone.replace(/\D/g, '').length >= 7) || /^@\w{4,}$/.test(phone);
  if (!/^[a-z0-9]{6,16}$/.test(id) || !name || !okPhone) return json({ error: 'bad_request' }, 400);
  const share = await env.DB.prepare('SELECT doc FROM shares WHERE id = ?1').bind(id).first();
  if (!share) return json({ error: 'not_found' }, 404);
  const ip = await sha256hex((request.headers.get('cf-connecting-ip') || 'x') + ':lead'), now = Date.now();
  try {
    const mine = await env.DB.prepare('SELECT COUNT(*) AS c FROM leads WHERE ip = ?1 AND created > ?2').bind(ip, now - 3600000).first();
    const all = await env.DB.prepare('SELECT COUNT(*) AS c FROM leads WHERE share = ?1 AND created > ?2').bind(id, now - 86400000).first();
    if ((mine && mine.c >= PER_HOUR) || (all && all.c >= PER_SHARE_DAY)) return json({ error: 'rate_limited' }, 429);
    await env.DB.prepare('INSERT INTO leads (share, name, phone, msg, created, done, ip) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)').bind(id, name, phone, msg, now, ip).run();
  } catch { return json({ error: 'not_configured' }, 503); }
  let doc = {}; try { doc = JSON.parse(share.doc); } catch { /* пусто */ }
  const url = `${new URL(request.url).origin}/s/${id}`;
  const text = `🛒 Новая заявка\n👤 ${name}\n📞 ${phone}${msg ? '\n💬 ' + msg : ''}\n\n${doc.title || (doc.kind === 'est' ? 'Смета' : 'Сборка ПК')} · ${Math.round(Number(doc.total) || 0)} ${doc.cur || ''}\n${url}`;
  const admins = String(env.ADMIN_TG_IDS || '').split(/[\s,;]+/).filter(Boolean);
  const jobs = [tgNotify(env, text)];
  if (doc.owner && /^\d{1,20}$/.test(doc.owner) && env.TELEGRAM_BOT_TOKEN && !admins.includes(doc.owner)) jobs.push(tgApi(env, 'sendMessage', { chat_id: doc.owner, text, disable_web_page_preview: true }));
  const p = Promise.all(jobs); if (waitUntil) waitUntil(p);
  return json({ ok: true });
}
