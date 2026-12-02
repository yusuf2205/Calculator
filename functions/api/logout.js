import { json, cookieOf, sha256hex, sameOriginWrite } from '../_lib/util.js';

export async function onRequestPost({ request, env }) {
  if (!sameOriginWrite(request)) return json({ error: 'forbidden' }, 403);
  const sid = cookieOf(request, 'sid');
  if (sid && /^[0-9a-f]{64}$/.test(sid)) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await sha256hex(sid)).run();
  return json({ ok: true }, 200, { 'Set-Cookie': 'sid=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax' });
}
