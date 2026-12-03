// Общие функции серверной части (Cloudflare Pages Functions + D1)
const enc = new TextEncoder();

export const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const sha256hex = async str => hex(await crypto.subtle.digest('SHA-256', enc.encode(str)));

async function hmacHex(keyBytes, msg) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}

// сравнение за постоянное время
export function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

export function cookieOf(req, name) {
  const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : null;
}

export const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer);

// Проверка подписи Telegram Login Widget: https://core.telegram.org/widgets/login#checking-authorization
export async function verifyTelegram(params, botToken) {
  const hash = params.get('hash'); if (!hash || !botToken) return null;
  const pairs = []; for (const [k, v] of params) if (k !== 'hash') pairs.push(k + '=' + v);
  pairs.sort();
  const secret = await crypto.subtle.digest('SHA-256', enc.encode(botToken));
  const calc = await hmacHex(secret, pairs.join('\n'));
  if (!safeEqual(calc, hash.toLowerCase())) return null;
  const age = Date.now() / 1000 - Number(params.get('auth_date'));
  if (!(age >= -60 && age < 86400)) return null;
  const id = params.get('id'); if (!/^\d{1,20}$/.test(id || '')) return null;
  return { id, name: [params.get('first_name'), params.get('last_name')].filter(Boolean).join(' ').slice(0, 120), username: (params.get('username') || '').slice(0, 64), photo: (params.get('photo_url') || '').slice(0, 300) };
}

export async function sessionUser(env, req) {
  const sid = cookieOf(req, 'sid'); if (!sid || !/^[0-9a-f]{64}$/.test(sid)) return null;
  const row = await env.DB.prepare('SELECT u.id AS id, u.name AS name, u.username AS username, u.photo AS photo FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?1 AND s.expires > ?2').bind(await sha256hex(sid), Date.now()).first();
  return row || null;
}

// защита от CSRF: запись только с того же origin и с нашим заголовком
export function sameOriginWrite(req) {
  const o = req.headers.get('origin'); if (!o) return false;
  try { if (new URL(o).origin !== new URL(req.url).origin) return false; } catch { return false; }
  return req.headers.get('x-requested-with') === 'app';
}

// какие ключи localStorage синхронизируются (ключ Claude и курсы валют — никогда)
export const KEY_OK = /^(estimate:v1|pc:v1|pc:prices|pc:costs|pc:saved|qr:saved|fav:v1|seller:v1|seller:img|cl:[\w-]{1,40}|jr:[\w-]{1,40}|pi:[\w-]{1,40}|msg:v1|tasks:v1|mn:\d{4}-\d{2}|v2:[\w-]{1,60}|hist2:[\w-]{1,60}|order:[\w:-]{1,70}|estPrice:[\w-]{1,60}|lang|theme|stepsOpen|explainOpen|histOpen|hist)$/;
export const MAX_VALUE = 200000;
export const SESSION_DAYS = 90;

// вызов Telegram Bot API (ошибки не прерывают обработку)
export async function tgApi(env, method, body) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return await r.json();
  } catch { return null; }
}

export async function createSession(env, userId) {
  const sid = randomToken(), now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?1').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?1, ?2, ?3)').bind(await sha256hex(sid), userId, now + SESSION_DAYS * 86400000),
  ]);
  return sid;
}
export const sessionCookie = sid => `sid=${sid}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;

// «iPhone · Safari» из user-agent
export function describeDevice(ua) {
  ua = ua || '';
  const os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'устройство';
  const br = /YaBrowser/.test(ua) ? 'Яндекс Браузер' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'браузер';
  return os + ' · ' + br;
}

export const isAdmin = (env, user) => !!(user && env.ADMIN_TG_IDS && String(env.ADMIN_TG_IDS).split(/[\s,;]+/).filter(Boolean).includes(String(user.id)));

// уведомление всем админам в Telegram (отключается переменной NOTIFY_OFF=1; ошибки не мешают основной работе)
export async function tgNotify(env, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.ADMIN_TG_IDS || env.NOTIFY_OFF) return;
  const ids = String(env.ADMIN_TG_IDS).split(/[\s,;]+/).filter(Boolean);
  await Promise.all(ids.map(id => tgApi(env, 'sendMessage', { chat_id: id, text: String(text).slice(0, 3500), disable_web_page_preview: true })));
}

// отправка файла в Telegram (резервные копии, документы)
export async function tgSendDoc(env, chatId, filename, content, caption, type = 'application/json') {
  try {
    const f = new FormData(); f.append('chat_id', String(chatId)); if (caption) f.append('caption', String(caption).slice(0, 900));
    f.append('document', new Blob([content], { type }), filename);
    const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendDocument`, { method: 'POST', body: f });
    return await r.json();
  } catch { return null; }
}

// анонимный счётчик действий (бот, ответы клиентов): ошибки не мешают основной работе
export async function bump(env, keys) {
  try {
    const day = new Date().toISOString().slice(0, 10);
    for (const k of keys) await env.DB.prepare('INSERT INTO hits (day, k, n) VALUES (?1, ?2, 1) ON CONFLICT(day, k) DO UPDATE SET n = n + 1').bind(day, k).run();
  } catch { /* счётчик не обязателен */ }
}
