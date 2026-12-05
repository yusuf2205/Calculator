// Тот же разбор фразы, что и в боте: страница «Ваша задача» получает по ссылке из Telegram ровно тот расчёт. Ничего не сохраняет.
import { json } from '../_lib/util.js';
import { reply, needsRates, fetchRates } from '../_lib/botcalc.js';

export async function onRequestGet({ request }) {
  const u = new URL(request.url), q = String(u.searchParams.get('q') || '').trim().slice(0, 200);
  if (!q) return json({ error: 'empty' }, 400);
  const r = reply(q, needsRates(q) ? await fetchRates() : null, u.searchParams.get('l') === 'uz' ? 'uz' : 'ru');
  return r ? json({ text: r.text, route: r.route, kind: r.kind, task: r.task || null, vals: r.vals || null }) : json({ error: 'unknown' }, 404);
}
