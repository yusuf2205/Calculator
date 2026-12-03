// Общий ключ ИИ: задать, удалить и ограничить расход может только администратор. Сам ключ обратно не отдаётся.
import { json, sessionUser, sameOriginWrite, isAdmin } from '../_lib/util.js';
import { API, aiKey, mask, limits, used, setMeta, delMeta, cleanLimits } from '../_lib/ai.js';

async function guard(request, env, write) {
  if (!env.DB) return { err: json({ error: 'not_configured' }, 503) };
  if (write && !sameOriginWrite(request)) return { err: json({ error: 'forbidden' }, 403) };
  const user = await sessionUser(env, request);
  if (!user) return { err: json({ error: 'auth' }, 401) };
  if (!isAdmin(env, user)) return { err: json({ error: 'forbidden' }, 403) };
  return { user };
}
const state = async env => ({ key: mask(await aiKey(env)), ...(await limits(env)), usedToday: await used(env) });

export async function onRequestGet({ request, env }) {
  const g = await guard(request, env, false); if (g.err) return g.err;
  return json(await state(env));
}

export async function onRequestPost({ request, env }) {
  const g = await guard(request, env, true); if (g.err) return g.err;
  let b; try { b = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  if (b.a === 'delete') { await delMeta(env, 'ai_key'); return json(await state(env)); }
  if (b.a !== 'save') return json({ error: 'unknown' }, 400);
  const key = String(b.key || '').trim();
  if (key) {
    if (!/^sk-ant-[\w-]{20,300}$/.test(key)) return json({ error: 'bad_key' }, 400);
    let res = null; try { res = await fetch(API + 'models?limit=1', { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } }); } catch { return json({ error: 'no_check' }, 502); }
    if (res.status === 401 || res.status === 403) return json({ error: 'bad_key' }, 400);
    await setMeta(env, 'ai_key', key); await delMeta(env, 'ai_alarm');
  }
  await setMeta(env, 'ai_limits', JSON.stringify(cleanLimits(b, await limits(env))));
  return json(await state(env));
}
