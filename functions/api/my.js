// «Мои ссылки и заявки»: вошедший пользователь видит только то, что относится к его ссылкам.
import { json, sessionUser, sameOriginWrite } from '../_lib/util.js';

const all = async (env, sql, ...b) => (await env.DB.prepare(sql).bind(...b).all()).results || [];
const MINE = "json_extract(doc, '$.owner') = ?1";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'not_configured' }, 503);
  const user = await sessionUser(env, request); if (!user) return json({ error: 'auth' }, 401);
  const uid = String(user.id);
  const rows = await all(env, `SELECT id, doc, created FROM shares WHERE ${MINE} ORDER BY created DESC LIMIT 100`, uid);
  const views = await all(env, `SELECT v.share, v.n, v.last FROM views v JOIN shares s ON s.id = v.share WHERE ${MINE}`, uid).catch(() => []);
  const leads = await all(env, `SELECT l.id, l.share, l.name, l.phone, l.msg, l.created, l.done, s.doc FROM leads l JOIN shares s ON s.id = l.share WHERE ${MINE} ORDER BY l.done, l.created DESC LIMIT 200`, uid).catch(() => []);
  const replies = await all(env, `SELECT r.share, r.answer, r.name, r.msg, r.created FROM replies r JOIN shares s ON s.id = r.share WHERE ${MINE} ORDER BY r.created DESC LIMIT 300`, uid).catch(() => []);
  const last = new Map(); replies.forEach(r => { if (!last.has(r.share)) last.set(r.share, { answer: r.answer, name: r.name || '', msg: r.msg || '', created: r.created }); });
  const vm = new Map(views.map(v => [v.share, v]));
  const parse = s => { try { return JSON.parse(s) || {}; } catch { return {}; } };
  return json({
    shares: rows.map(r => { const d = parse(r.doc), v = vm.get(r.id); return { id: r.id, created: r.created, kind: d.kind || 'pc', title: d.title || '', total: d.total || 0, cur: d.cur || '', views: v ? v.n : 0, seen: v ? v.last : 0, reply: last.get(r.id) || null }; }),
    leads: leads.map(l => ({ id: l.id, share: l.share, name: l.name, phone: l.phone, msg: l.msg, created: l.created, done: l.done, title: parse(l.doc).title || '' })),
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'not_configured' }, 503);
  if (!sameOriginWrite(request)) return json({ error: 'forbidden' }, 403);
  const user = await sessionUser(env, request); if (!user) return json({ error: 'auth' }, 401);
  let b; try { b = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const uid = String(user.id);
  if (b.a === 'share_delete') {
    const id = String(b.id || '');
    const own = await env.DB.prepare(`SELECT id FROM shares WHERE id = ?2 AND ${MINE}`).bind(uid, id).first();
    if (!own) return json({ error: 'not_found' }, 404);
    await env.DB.prepare('DELETE FROM shares WHERE id = ?1').bind(id).run();
    await env.DB.prepare('DELETE FROM replies WHERE share = ?1').bind(id).run().catch(() => {});
    return json({ ok: true });
  }
  if (b.a === 'lead_done' || b.a === 'lead_delete') {
    const id = Number(b.id) || 0;
    const own = await env.DB.prepare(`SELECT l.id FROM leads l JOIN shares s ON s.id = l.share WHERE l.id = ?2 AND ${MINE}`).bind(uid, id).first();
    if (!own) return json({ error: 'not_found' }, 404);
    if (b.a === 'lead_done') await env.DB.prepare('UPDATE leads SET done = ?2 WHERE id = ?1').bind(id, b.done ? 1 : 0).run();
    else await env.DB.prepare('DELETE FROM leads WHERE id = ?1').bind(id).run();
    return json({ ok: true });
  }
  return json({ error: 'unknown' }, 400);
}
