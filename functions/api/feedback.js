// «Сообщить об ошибке»: сообщение сохраняется для админ-панели и приходит администратору в Telegram. Вход не обязателен.
import { json, sha256hex, sessionUser, sameOriginWrite, tgNotify, describeDevice } from '../_lib/util.js';
import { today } from '../_lib/ai.js';

const PER_HOUR = 5, PER_DAY = 100;
const line = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);
const text = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').trim().slice(0, n);
export const KINDS = { bug: '🐞 Ошибка', idea: '💡 Предложение', other: '✉️ Сообщение' };

/* общий дневной предел держим в meta: он действует, даже если таблица отзывов ещё не создана */
async function overDay(env) {
  const k = 'fb_day:' + today();
  await env.DB.prepare('INSERT INTO meta (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + ?2').bind(k, 1).run();
  const r = await env.DB.prepare('SELECT v FROM meta WHERE k = ?1').bind(k).first();
  return Number(r && r.v) > PER_DAY;
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ error: 'not_configured' }, 503);
  if (!sameOriginWrite(request)) return json({ error: 'forbidden' }, 403);
  const raw = await request.text();
  if (raw.length > 8000) return json({ error: 'too_large' }, 413);
  let b; try { b = JSON.parse(raw) || {}; } catch { return json({ error: 'bad_request' }, 400); }
  const msg = text(b.text, 2000), kind = KINDS[b.kind] ? b.kind : 'other', contact = line(b.contact, 80), page = line(b.page, 80), lang = b.lang === 'uz' ? 'uz' : 'ru';
  if (msg.length < 5) return json({ error: 'empty' }, 400);
  const user = await sessionUser(env, request), now = Date.now();
  const ip = await sha256hex((request.headers.get('cf-connecting-ip') || 'x') + ':feedback'), device = describeDevice(request.headers.get('user-agent'));
  const who = user ? (user.name || 'Telegram') + (user.username ? ' (@' + user.username + ')' : '') : 'гость';
  try {
    const mine = await env.DB.prepare('SELECT COUNT(*) AS c FROM feedback WHERE ip = ?1 AND created > ?2').bind(ip, now - 3600000).first();
    if (mine && mine.c >= PER_HOUR) return json({ error: 'rate_limited' }, 429);
  } catch { /* таблицы ещё нет */ }
  if (await overDay(env)) return json({ error: 'rate_limited' }, 429);
  let saved = true;
  try { await env.DB.prepare('INSERT INTO feedback (user_id, who, kind, text, contact, page, lang, device, created, done, ip) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0, ?10)').bind(user ? String(user.id) : null, who, kind, msg, contact, page, lang, device, now, ip).run(); }
  catch { saved = false; }
  if (!saved && (!env.TELEGRAM_BOT_TOKEN || !env.ADMIN_TG_IDS || env.NOTIFY_OFF)) return json({ error: 'not_configured' }, 503);
  const job = tgNotify(env, `${KINDS[kind]}\n👤 ${who}${contact ? '\n📞 ' + contact : ''}\n📄 ${page || 'главная'} · ${lang} · ${device}\n\n${msg}`);
  if (waitUntil) waitUntil(job); else await job;
  return json({ ok: true });
}
