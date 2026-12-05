// Проверка после публикации (tools/check-live.cjs): подключена ли база и все ли таблицы на месте. Только чтение, без данных.
import { json } from '../_lib/util.js';

export const TABLES = ['users', 'sessions', 'kv', 'logins', 'shares', 'catalog', 'hits', 'meta', 'leads', 'views', 'stock', 'qr_links', 'qr_days', 'ai_usage', 'feedback', 'replies', 'errors'];

export async function onRequestGet({ env }) {
  const bot = !!(env.TELEGRAM_BOT_TOKEN && env.WEBHOOK_SECRET);
  if (!env.DB) return json({ ok: false, db: false, missing: TABLES, bot }, 503);
  let have;
  try { have = new Set(((await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()).results || []).map(r => r.name)); }
  catch { return json({ ok: false, db: false, missing: TABLES, bot }, 503); }
  const missing = TABLES.filter(t => !have.has(t));
  return json({ ok: !missing.length, db: true, missing, bot });
}
