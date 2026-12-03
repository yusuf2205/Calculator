// Ответ клиента со страницы «Поделиться»: «Согласен», «Есть вопрос» или «Не подходит».
// Согласие и вопрос попадают в заявки; все ответы сохраняются как статус предложения и уходят в Telegram админу и владельцу ссылки.
import { json, sha256hex, sameOriginWrite, tgApi, tgNotify, bump } from '../_lib/util.js';

const PER_HOUR = 5, PER_SHARE_DAY = 30;
const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);
const HEAD = { yes: '✅ Клиент согласен', ask: '❓ Вопрос от клиента', no: '✖ Клиенту не подходит' };
const PREFIX = { yes: '✅ Согласен', ask: '❓ Вопрос', no: '✖ Не подходит' };

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ error: 'not_configured' }, 503);
  if (!sameOriginWrite(request)) return json({ error: 'forbidden' }, 403);
  const raw = await request.text();
  if (raw.length > 4000) return json({ error: 'too_large' }, 413);
  let b; try { b = JSON.parse(raw) || {}; } catch { return json({ error: 'bad_request' }, 400); }
  const id = String(b.id || ''), name = s(b.name, 80), phone = s(b.phone, 40), msg = s(b.msg, 500);
  const answer = b.answer === undefined ? 'yes' : String(b.answer); // старые страницы присылают только заявку
  if (!/^[a-z0-9]{6,16}$/.test(id) || !Object.hasOwn(HEAD, answer)) return json({ error: 'bad_request' }, 400);
  const okPhone = (/^[+\d\s()-]+$/.test(phone) && phone.replace(/\D/g, '').length >= 7) || /^@\w{4,}$/.test(phone);
  if (answer !== 'no' && (!name || !okPhone || (answer === 'ask' && !msg))) return json({ error: 'bad_request' }, 400);
  const share = await env.DB.prepare('SELECT doc FROM shares WHERE id = ?1').bind(id).first();
  if (!share) return json({ error: 'not_found' }, 404);
  const ip = await sha256hex((request.headers.get('cf-connecting-ip') || 'x') + ':lead'), now = Date.now();
  const table = answer === 'no' ? 'replies' : 'leads';
  try {
    const mine = await env.DB.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE ip = ?1 AND created > ?2`).bind(ip, now - 3600000).first();
    const all = await env.DB.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE share = ?1 AND created > ?2`).bind(id, now - 86400000).first();
    if ((mine && mine.c >= PER_HOUR) || (all && all.c >= PER_SHARE_DAY)) return json({ error: 'rate_limited' }, 429);
    if (answer !== 'no') await env.DB.prepare('INSERT INTO leads (share, name, phone, msg, created, done, ip) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)').bind(id, name, phone, (PREFIX[answer] + (msg ? '. ' + msg : '')).slice(0, 500), now, ip).run();
  } catch { return json({ error: 'not_configured' }, 503); }
  // статус предложения: если таблица ещё не создана, заявка всё равно принята
  try { await env.DB.prepare('INSERT INTO replies (share, answer, name, msg, created, ip) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(id, answer, name, msg, now, ip).run(); }
  catch { if (answer === 'no') return json({ error: 'not_configured' }, 503); }
  let doc = {}; try { doc = JSON.parse(share.doc); } catch { /* пусто */ }
  const url = `${new URL(request.url).origin}/s/${id}`;
  const who = [name && '👤 ' + name, phone && '📞 ' + phone, msg && '💬 ' + msg].filter(Boolean).join('\n');
  const text = `${HEAD[answer]}${who ? '\n' + who : ''}\n\n${doc.title || (doc.kind === 'est' ? 'Смета' : 'Сборка ПК')} · ${Math.round(Number(doc.total) || 0)} ${doc.cur || ''}\n${url}`;
  const admins = String(env.ADMIN_TG_IDS || '').split(/[\s,;]+/).filter(Boolean);
  const jobs = [tgNotify(env, text), bump(env, ['reply:' + answer])];
  if (doc.owner && /^\d{1,20}$/.test(doc.owner) && env.TELEGRAM_BOT_TOKEN && !admins.includes(doc.owner)) jobs.push(tgApi(env, 'sendMessage', { chat_id: doc.owner, text, disable_web_page_preview: true }));
  const p = Promise.all(jobs); if (waitUntil) waitUntil(p);
  return json({ ok: true });
}
