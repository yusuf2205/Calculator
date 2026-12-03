// Общий ключ ИИ: хранение, лимиты и проверка запроса. Ключ живёт только на сервере и в браузер не отдаётся.
export const API = 'https://api.anthropic.com/v1/';
export const MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'];
export const DEFAULT_LIMITS = { perUser: 100, total: 1000, models: ['claude-sonnet-5-5', 'claude-haiku-5-5'] };   // запросов в день (0 — без ограничения) и модели, доступные участникам
export const MAX_BODY = 30 * 1048576;

const get = async (env, k) => { const r = await env.DB.prepare('SELECT v FROM meta WHERE k = ?1').bind(k).first(); return r ? r.v : null; };
export const setMeta = (env, k, v) => env.DB.prepare('INSERT INTO meta (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = ?2').bind(k, String(v)).run();
export const delMeta = (env, k) => env.DB.prepare('DELETE FROM meta WHERE k = ?1').bind(k).run();

/* ключ из админ-панели важнее секрета ANTHROPIC_API_KEY. Таблица meta в резервную копию не входит. */
export async function aiKey(env) { return (await get(env, 'ai_key')) || env.ANTHROPIC_API_KEY || ''; }
export const mask = key => (key ? key.slice(0, 7) + '…' + key.slice(-4) : '');

export async function limits(env) {
  let v = {}; try { v = JSON.parse(await get(env, 'ai_limits')) || {}; } catch { /* по умолчанию */ }
  return { ...DEFAULT_LIMITS, ...v, models: cleanModels(v.models) };
}
const cleanModels = list => { const m = MODELS.filter(x => Array.isArray(list) && list.includes(x)); return m.length ? m : DEFAULT_LIMITS.models; };
/* участник просит модель, которую администратор не разрешил: подставляем разрешённую, чтобы работа не прерывалась */
export function allowModel(body, allowed) {
  if (allowed.includes(body.model)) return body;
  body.model = allowed.includes('claude-sonnet-5-5') ? 'claude-sonnet-5-5' : allowed[0];
  if (/haiku/.test(body.model)) delete body.fallbacks;
  return body;
}
export const today = () => new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);   // день по Ташкенту
const useKey = id => 'ai_use:' + today() + (id ? ':' + id : '');
export const used = async (env, id) => Number(await get(env, useKey(id))) || 0;

async function bump(env, k, by) {
  await env.DB.prepare('INSERT INTO meta (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + ?2').bind(k, by).run();
  return Number(await get(env, k)) || 0;
}
/* занимает один запрос из дневного лимита; null — можно, иначе код отказа */
export async function take(env, userId, admin) {
  const l = await limits(env), mine = await bump(env, useKey(userId), 1);
  if (!admin && l.perUser > 0 && mine > l.perUser) return 'limit';
  const all = await bump(env, useKey(), 1);
  if (all === 1) await env.DB.prepare("DELETE FROM meta WHERE k LIKE 'ai_use:%' AND k < ?1").bind(useKey()).run();
  if (!admin && l.total > 0 && all > l.total) return 'limit_all';
  return null;
}
export async function refund(env, userId) { await bump(env, useKey(userId), -1); await bump(env, useKey(), -1); }

const int = (v, min, max, d) => (Number.isFinite(+v) && v !== '' && v != null ? Math.min(max, Math.max(min, Math.floor(+v))) : d);
export const cleanLimits = (b, prev = DEFAULT_LIMITS) => ({ perUser: int(b.perUser, 0, 100000, prev.perUser), total: int(b.total, 0, 1000000, prev.total), models: cleanModels(b.models === undefined ? prev.models : b.models) });

const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
function cleanTool(t) {
  if (!t || typeof t !== 'object') return null;
  if (!t.type || t.type === 'custom') return t.name && t.input_schema ? pick(t, ['name', 'description', 'input_schema', 'cache_control', 'eager_input_streaming', 'strict']) : null;
  if (t.type === 'web_search_20260209') return { type: t.type, name: 'web_search', max_uses: int(t.max_uses, 1, 15, 5) };
  if (t.type === 'web_fetch_20260209') return { type: t.type, name: 'web_fetch', max_uses: int(t.max_uses, 1, 8, 5), max_content_tokens: int(t.max_content_tokens, 1000, 30000, 30000), citations: { enabled: true } };
  return null;
}
/* от клиента берём только то, чем пользуется приложение: остальные возможности ключа ему недоступны */
export function cleanBody(b) {
  if (!b || typeof b !== 'object' || !MODELS.includes(b.model) || !Array.isArray(b.messages) || !b.messages.length) return null;
  const out = { model: b.model, max_tokens: int(b.max_tokens, 1, 64000, 16000), messages: b.messages, ...pick(b, ['system', 'cache_control']) };
  if (b.stream) out.stream = true;
  if (b.output_config && typeof b.output_config === 'object') out.output_config = pick(b.output_config, ['effort', 'format']);
  if (typeof b.container === 'string') out.container = b.container.slice(0, 200);
  if (b.fallbacks === 'default') out.fallbacks = 'default';
  if (b.tools !== undefined) {
    if (!Array.isArray(b.tools) || b.tools.length > 64) return null;
    out.tools = b.tools.map(cleanTool);
    if (out.tools.includes(null)) return null;
  }
  return out;
}
