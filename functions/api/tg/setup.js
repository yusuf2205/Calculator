// Одноразовая настройка webhook: GET /api/tg/setup?s=<WEBHOOK_SECRET>
import { json, safeEqual, tgApi } from '../../_lib/util.js';

export async function onRequestGet({ request, env }) {
  const s = new URL(request.url).searchParams.get('s') || '';
  if (!env.WEBHOOK_SECRET || !env.TELEGRAM_BOT_TOKEN || !safeEqual(s, env.WEBHOOK_SECRET)) return json({ error: 'forbidden' }, 403);
  const origin = new URL(request.url).origin;
  const r = await tgApi(env, 'setWebhook', { url: origin + '/api/tg/webhook', secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
  const info = await tgApi(env, 'getWebhookInfo', {});
  return json({ setWebhook: r, webhook: info && info.result ? { url: info.result.url, pending: info.result.pending_update_count, lastError: info.result.last_error_message || null } : null });
}
