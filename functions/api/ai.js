// ИИ для всех участников с одним ключом. GET — состояние, POST — запрос к Claude с потоковым ответом.
// Пользоваться могут только вошедшие через Telegram: иначе любой посетитель сайта тратил бы деньги владельца.
import { json, sessionUser, sameOriginWrite, isAdmin, tgNotify } from '../_lib/util.js';
import { API, MODELS, MAX_BODY, aiKey, limits, used, take, refund, cleanBody, allowModel, setMeta } from '../_lib/ai.js';
import { readUsage, record } from '../_lib/aiusage.js';

const fail = (code, status, message) => json({ error: { code, message: message || code } }, status);

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ server: true, ready: false, user: false, admin: false });
  const user = await sessionUser(env, request), admin = isAdmin(env, user), ready = !!(await aiKey(env));
  if (!user) return json({ server: true, ready, user: false, admin: false });
  const l = await limits(env);
  return json({ server: true, ready, user: true, admin, used: await used(env, user.id), limit: admin ? 0 : l.perUser, models: admin ? MODELS : l.models });
}

/* ключ перестал работать — сообщаем администратору, не чаще раза в час */
async function alarm(env, text) {
  const row = await env.DB.prepare("SELECT v FROM meta WHERE k = 'ai_alarm'").first();
  if (row && Date.now() - Number(row.v) < 3600000) return;
  await setMeta(env, 'ai_alarm', Date.now());
  await tgNotify(env, '⚠️ ИИ не работает у участников: ' + text);
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return fail('not_configured', 503);
  if (!sameOriginWrite(request)) return fail('forbidden', 403);
  const user = await sessionUser(env, request);
  if (!user) return fail('auth', 401);
  const key = await aiKey(env);
  if (!key) return fail('not_configured', 503);
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return fail('too_large', 413);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail('too_large', 413);
  let body; try { body = cleanBody(JSON.parse(raw)); } catch { body = null; }
  if (!body) return fail('bad_request', 400);
  const admin = isAdmin(env, user);
  if (!admin) allowModel(body, (await limits(env)).models);
  const denied = await take(env, user.id, admin);
  if (denied) return fail(denied, 429);

  const headers = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' };
  if (body.fallbacks) headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
  let res;
  try { res = await fetch(API + 'messages', { method: 'POST', headers, body: JSON.stringify(body), signal: request.signal }); }
  catch { await refund(env, user.id); return fail('upstream', 502); }
  if (res.ok) {
    let out = res.body;
    if (out) { const [mine, count] = out.tee(); out = mine; const job = readUsage(count, body.model).then(u => record(env, user.id, u)); if (waitUntil) waitUntil(job); }
    return new Response(out, { status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' } });
  }

  await refund(env, user.id);
  let message = ''; try { message = String((await res.json()).error.message || ''); } catch { /* нет тела */ }
  if (res.status === 401 || res.status === 403 || /credit balance|billing/i.test(message)) {
    const job = alarm(env, res.status === 401 || res.status === 403 ? 'ключ Claude не принят.' : 'на счёте Anthropic закончились средства.');
    if (waitUntil) waitUntil(job); else await job;
    return fail('bad_key', 503);
  }
  return fail('upstream', res.status, message.slice(0, 500));
}
