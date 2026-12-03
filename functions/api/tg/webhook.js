// Webhook бота: /start <токен> → вопрос «это вы?» → кнопка подтверждения → вход подтверждён
import { tgApi, safeEqual, tgNotify, bump } from '../../_lib/util.js';
import { reply, needsRates, fetchRates, HELP, HELP_UZ } from '../../_lib/botcalc.js';

const SITE = 'https://toppro.uz';
const openButton = (r, uz) => ({ inline_keyboard: [[{ text: uz ? '🧮 Ilovada ochish' : '🧮 Открыть в приложении', url: `${SITE}/#/${r.route}` }]] });

const TOKEN_RE = /^[0-9a-f]{32}$/;
const esc = s => String(s || '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const ok = () => new Response('ok');

async function upsertUser(env, from) {
  const id = String(from.id), name = [from.first_name, from.last_name].filter(Boolean).join(' ').slice(0, 120), username = (from.username || '').slice(0, 64);
  const known = await env.DB.prepare('SELECT 1 AS x FROM users WHERE id = ?1').bind(id).first();
  await env.DB.prepare("INSERT INTO users (id, name, username, photo, created) VALUES (?1, ?2, ?3, '', ?4) ON CONFLICT(id) DO UPDATE SET name = ?2, username = ?3").bind(id, name, username, Date.now()).run();
  if (!known) await tgNotify(env, `👤 Новый пользователь: ${name || '—'}${username ? ' @' + username : ''} (ID ${id})`);
  return id;
}

/* обычное сообщение боту: расчёт, справка или обращение в поддержку */
async function chat(env, msg) {
  const text = msg.text.trim().slice(0, 900), lang = msg.from.language_code === 'uz' ? 'uz' : 'ru';
  const say = (t, markup) => tgApi(env, 'sendMessage', { chat_id: msg.chat.id, text: t, disable_web_page_preview: true, ...(markup ? { reply_markup: markup } : {}) });
  const sup = /^\/support(?:@\w+)?(?:\s+([\s\S]+))?$/.exec(text);
  if (sup) {
    if (!sup[1]) return say('Напишите сообщение после команды, например: /support прошу удалить мою ссылку');
    const key = 'sup:' + msg.from.id, now = Date.now();
    const last = await env.DB.prepare('SELECT v FROM meta WHERE k = ?1').bind(key).first().catch(() => null);
    if (last && now - Number(last.v) < 60000) return say('Сообщение уже отправлено. Следующее можно через минуту.');
    await env.DB.prepare('INSERT INTO meta (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = ?2').bind(key, String(now)).run().catch(() => {});
    const f = msg.from;
    await tgNotify(env, `🆘 Обращение: ${[f.first_name, f.last_name].filter(Boolean).join(' ') || '—'}${f.username ? ' @' + f.username : ''} (ID ${f.id})\n\n${sup[1]}`);
    return say('Спасибо, сообщение передано администратору.');
  }
  const help = lang === 'uz' ? HELP_UZ : HELP;
  if (/^\/(help|calc)(@\w+)?$/.test(text)) return say(help);
  if (/^\/uz(@\w+)?$/.test(text)) return say(HELP_UZ);
  const q = text.replace(/^\/calc(@\w+)?\s+/, '');
  const r = reply(q, needsRates(q) ? await fetchRates() : null, lang);
  await bump(env, [r ? 'bot:' + r.kind : 'bot:miss']);
  return r ? say(r.text, openButton(r, lang === 'uz')) : say((lang === 'uz' ? 'So‘rov tushunarsiz.\n\n' : 'Не понял запрос.\n\n') + help);
}

/* «@бот труба 57х3,5 12 м» в любом чате: результат можно сразу отправить собеседнику */
async function inline(env, q) {
  const text = String(q.query || '').trim(), lang = q.from && q.from.language_code === 'uz' ? 'uz' : 'ru';
  const r = text ? reply(text, needsRates(text) ? await fetchRates() : null, lang) : null;
  const results = r ? [{ type: 'article', id: '1', title: r.text.split('\n')[0].slice(0, 100), description: r.text.split('\n').slice(1, 3).join(' · ').slice(0, 200), input_message_content: { message_text: r.text + '\n\ntoppro.uz', disable_web_page_preview: true }, reply_markup: openButton(r, lang === 'uz') }] : [];
  await tgApi(env, 'answerInlineQuery', { inline_query_id: q.id, results, cache_time: 60, is_personal: true });
}

export async function onRequestPost({ request, env }) {
  if (!env.WEBHOOK_SECRET || !safeEqual(request.headers.get('x-telegram-bot-api-secret-token') || '', env.WEBHOOK_SECRET)) return new Response('forbidden', { status: 403 });
  let up; try { up = await request.json(); } catch { return ok(); }

  if (up.inline_query) { await inline(env, up.inline_query); return ok(); }

  const msg = up.message;
  if (msg && msg.text && msg.from && msg.chat && msg.chat.type === 'private' && !msg.via_bot) {
    const m = /^\/start(?:@\w+)?(?:\s+(\S+))?$/.exec(msg.text.trim());
    if (!m) { await chat(env, msg); return ok(); }
    const token = m[1];
    if (!token || !TOKEN_RE.test(token)) {
      await tgApi(env, 'sendMessage', { chat_id: msg.chat.id, text: 'Это бот приложения «Калькулятор». Для входа откройте toppro.uz и нажмите «Войти через Telegram».\n\n' + HELP });
      return ok();
    }
    const row = await env.DB.prepare('SELECT status, created, device, country FROM logins WHERE token = ?1').bind(token).first();
    if (!row || row.status !== 'pending' || Date.now() - row.created > 10 * 60000) {
      await tgApi(env, 'sendMessage', { chat_id: msg.chat.id, text: 'Ссылка для входа устарела. Вернитесь в приложение и нажмите «Войти через Telegram» ещё раз.' });
      return ok();
    }
    await tgApi(env, 'sendMessage', {
      chat_id: msg.chat.id, parse_mode: 'HTML',
      text: `🔐 <b>Вход в «Калькулятор»</b> (toppro.uz)\n\nУстройство: <b>${esc(row.device)}</b>${row.country ? '\nМесто: <b>' + esc(row.country) + '</b>' : ''}\n\nЭто вы? Подтвердите вход, только если сами нажали «Войти через Telegram».`,
      reply_markup: { inline_keyboard: [[{ text: '✅ Да, это я', callback_data: 'ok:' + token }, { text: '✖ Нет', callback_data: 'no:' + token }]] },
    });
    return ok();
  }

  const cb = up.callback_query;
  if (cb && cb.data && cb.from) {
    const m = /^(ok|no):([0-9a-f]{32})$/.exec(cb.data), chat = cb.message && cb.message.chat && cb.message.chat.id, mid = cb.message && cb.message.message_id;
    if (!m) { await tgApi(env, 'answerCallbackQuery', { callback_query_id: cb.id }); return ok(); }
    const act = m[1], token = m[2];
    const row = await env.DB.prepare('SELECT status, created FROM logins WHERE token = ?1').bind(token).first();
    const fresh = row && row.status === 'pending' && Date.now() - row.created < 10 * 60000;
    const edit = text => (chat ? tgApi(env, 'editMessageText', { chat_id: chat, message_id: mid, text }) : null);
    if (!fresh) { await tgApi(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'Ссылка устарела' }); await edit('Ссылка для входа устарела. Начните вход заново в приложении.'); return ok(); }
    if (act === 'no') {
      await env.DB.prepare("UPDATE logins SET status = 'denied' WHERE token = ?1 AND status = 'pending'").bind(token).run();
      await tgApi(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'Вход отменён' }); await edit('Вход отменён.'); return ok();
    }
    const uid = await upsertUser(env, cb.from);
    await env.DB.prepare("UPDATE logins SET status = 'confirmed', user_id = ?2 WHERE token = ?1 AND status = 'pending'").bind(token, uid).run();
    await tgApi(env, 'answerCallbackQuery', { callback_query_id: cb.id, text: 'Готово' });
    await edit('✅ Вход подтверждён. Вернитесь в приложение «Калькулятор».');
  }
  return ok();
}
