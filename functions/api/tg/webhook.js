// Webhook бота: /start <токен> → вопрос «это вы?» → кнопка подтверждения → вход подтверждён
import { tgApi, safeEqual, tgNotify, bump, isAdmin } from '../../_lib/util.js';
import { MAX_FILE, fileBlock, readContract, analyze, report, buttons, looksLikeContract } from '../../_lib/contract.js';
import { aiKey } from '../../_lib/ai.js';
import { reply, needsRates, fetchRates, HELP, HELP_UZ } from '../../_lib/botcalc.js';

const SITE = 'https://toppro.uz';
// ссылка ведёт на страницу «Ваша задача»: там только этот расчёт
const openButton = (q, uz) => ({ inline_keyboard: [[{ text: uz ? '📌 Masalamni ochish' : '📌 Открыть мою задачу', url: `${SITE}/#/task?q=${encodeURIComponent(q.slice(0, 200))}` }]] });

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
  return r ? say(r.text, openButton(q, lang === 'uz')) : say((lang === 'uz' ? 'So‘rov tushunarsiz.\n\n' : 'Не понял запрос.\n\n') + help);
}

/* ───── договор: PDF, фото, Word или вставленный текст ───── */
const WHY = {
  no_key: `ИИ ещё не настроен: администратор должен сохранить ключ на странице ${SITE}/admin.html, вкладка «🤖 ИИ и расходы».`,limit: 'Ваш дневной лимит ИИ исчерпан. Попробуйте завтра.', limit_all: 'Общий дневной лимит ИИ исчерпан. Попробуйте завтра.',
  long: 'Документ слишком большой. Отправьте только страницы со спецификацией.', big: 'Документ слишком большой. Отправьте только страницы со спецификацией.', refusal: 'ИИ отказался читать этот документ.', upstream: 'Не получилось прочитать документ. Попробуйте ещё раз или пришлите более чёткое фото.',
};
async function download(env, fileId) {
  const info = await tgApi(env, 'getFile', { file_id: fileId });
  if (!info || !info.ok || !info.result.file_path) return null;
  const r = await fetch(`https://api.telegram.org/file/bot${env.TELEGRAM_BOT_TOKEN}/${info.result.file_path}`);
  return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
}
/* Telegram повторяет обновление, если ответ задержался: один документ не читаем дважды */
async function firstTime(env, id) {
  if (id === undefined) return true;
  const now = Date.now();
  await env.DB.prepare("DELETE FROM meta WHERE k LIKE 'tgup:%' AND CAST(v AS INTEGER) < ?1").bind(now - 86400000).run().catch(() => {});
  const r = await env.DB.prepare('INSERT OR IGNORE INTO meta (k, v) VALUES (?1, ?2)').bind('tgup:' + id, String(now)).run();
  return !r.meta || r.meta.changes !== 0;
}
export async function contract(env, msg, updateId) {
  const say = (t, markup) => tgApi(env, 'sendMessage', { chat_id: msg.chat.id, text: t.slice(0, 4000), disable_web_page_preview: true, ...(markup ? { reply_markup: markup } : {}) });
  const id = String(msg.from.id), admin = isAdmin(env, { id });
  /* ИИ стоит денег владельца ключа: только вошедшие в приложение через Telegram, как и на сайте */
  if (!admin && !(await env.DB.prepare('SELECT 1 AS x FROM users WHERE id = ?1').bind(id).first())) return say('Чтобы я проверял договоры, один раз войдите на toppro.uz через Telegram (значок 👤) и пришлите документ снова.');
  const doc = msg.document, photo = msg.photo && msg.photo[msg.photo.length - 1], file = doc || photo;
  if (file && file.file_size > MAX_FILE) return say('Файл больше 10 МБ. Отправьте только страницы со спецификацией или фото.');
  if (!(await firstTime(env, updateId))) return null;
  if (!(await aiKey(env))) return say(WHY.no_key);
  await say('📄 Читаю договор, это займёт до минуты…\nДокумент передаётся в Anthropic для чтения и у нас не сохраняется.');
  let block;
  try {
    if (file) {
      const bytes = await download(env, file.file_id); if (!bytes) return say('Не удалось скачать файл из Telegram. Отправьте его ещё раз.');
      block = await fileBlock(bytes, doc ? doc.mime_type : 'image/jpeg', doc ? doc.file_name : '');
    } else block = { type: 'text', text: 'Документ:\n' + msg.text };
  } catch (e) { return say(e.message === 'long' ? WHY.long : 'Не получилось открыть файл. Пришлите PDF или фото.'); }
  if (!block) return say('Такой формат я не читаю. Пришлите PDF, Word (.docx), фото или вставьте текст договора.');
  const r = await readContract(env, id, admin, block);
  await bump(env, [r.doc ? 'bot:contract' : 'bot:miss']);
  if (r.error) return say(WHY[r.error] || WHY.upstream);
  if (!r.doc.items.length) return say('Не нашёл в документе строк с товаром и ценой. Пришлите страницу со спецификацией.');
  const a = analyze(r.doc), rows = buttons(a, SITE);
  return say(report(a), rows.length ? { inline_keyboard: rows } : null);
}

/* «@бот труба 57х3,5 12 м» в любом чате: результат можно сразу отправить собеседнику */
async function inline(env, q) {
  const text = String(q.query || '').trim(), lang = q.from && q.from.language_code === 'uz' ? 'uz' : 'ru';
  const r = text ? reply(text, needsRates(text) ? await fetchRates() : null, lang) : null;
  const results = r ? [{ type: 'article', id: '1', title: r.text.split('\n')[0].slice(0, 100), description: r.text.split('\n').slice(1, 3).join(' · ').slice(0, 200), input_message_content: { message_text: r.text + '\n\ntoppro.uz', disable_web_page_preview: true }, reply_markup: openButton(text, lang === 'uz') }] : [];
  await tgApi(env, 'answerInlineQuery', { inline_query_id: q.id, results, cache_time: 60, is_personal: true });
}

export async function onRequestPost({ request, env }) {
  if (!env.WEBHOOK_SECRET || !safeEqual(request.headers.get('x-telegram-bot-api-secret-token') || '', env.WEBHOOK_SECRET)) return new Response('forbidden', { status: 403 });
  let up; try { up = await request.json(); } catch { return ok(); }

  if (up.inline_query) { await inline(env, up.inline_query); return ok(); }

  const msg = up.message;
  const direct = msg && msg.from && msg.chat && msg.chat.type === 'private' && !msg.via_bot;
  if (direct && (msg.document || msg.photo || (msg.text && looksLikeContract(msg.text) && !msg.text.startsWith('/')))) { await contract(env, msg, up.update_id); return ok(); }
  if (direct && msg.text) {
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
