// Счётчик открытий страницы «Поделиться». Первое открытие чужим человеком — уведомление владельцу ссылки.
import { sessionUser, tgApi } from './util.js';

// предпросмотр ссылок в мессенджерах и поисковые роботы не считаются
export const isBot = ua => !ua || /bot\b|bot\/|crawl|spider|preview|facebookexternalhit|WhatsApp|TelegramBot|Slack|Discord|curl|wget|python-requests/i.test(ua);

export async function countView(env, request, id, doc) {
  try {
    if (request.method !== 'GET' || isBot(request.headers.get('user-agent') || '')) return;
    const user = await sessionUser(env, request);
    if (user && doc.owner && String(user.id) === String(doc.owner)) return; // сам себя не считаем
    const now = Date.now();
    const row = await env.DB.prepare('INSERT INTO views (share, n, first, last) VALUES (?1, 1, ?2, ?2) ON CONFLICT(share) DO UPDATE SET n = n + 1, last = ?2 RETURNING n').bind(id, now).first();
    if (row && row.n === 1 && doc.owner && /^\d{1,20}$/.test(doc.owner) && env.TELEGRAM_BOT_TOKEN && !env.NOTIFY_OFF) {
      const url = `${new URL(request.url).origin}/s/${id}`;
      await tgApi(env, 'sendMessage', { chat_id: doc.owner, text: `👁 Вашу ссылку открыли\n${doc.title || (doc.kind === 'est' ? 'Смета' : 'Сборка ПК')} · ${Math.round(Number(doc.total) || 0)} ${doc.cur || ''}\n${url}`, disable_web_page_preview: true });
    }
  } catch { /* счётчик не должен мешать странице */ }
}
