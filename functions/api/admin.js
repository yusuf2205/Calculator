// API админ-панели. Доступ: вошедший пользователь, чей Telegram ID есть в секрете ADMIN_TG_IDS (через запятую).
import { json, sessionUser, sameOriginWrite, isAdmin, tgSendDoc } from '../_lib/util.js';
import { report } from '../_lib/aiusage.js';

async function guard(request, env, write) {
  if (!env.DB) return { err: json({ error: 'not_configured' }, 503) };
  if (write && !sameOriginWrite(request)) return { err: json({ error: 'forbidden' }, 403) };
  const user = await sessionUser(env, request);
  if (!user) return { err: json({ error: 'auth' }, 401) };
  if (!isAdmin(env, user)) return { err: json({ error: 'forbidden' }, 403) };
  return { user };
}

const DAY = 86400000;
const one = async (env, sql, ...b) => (await env.DB.prepare(sql).bind(...b).first()) || {};
const all = async (env, sql, ...b) => (await env.DB.prepare(sql).bind(...b).all()).results || [];
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);

async function buildBackup(env) {
  const q = async s => (await env.DB.prepare(s).all()).results || [];
  return JSON.stringify({ app: 'calculator', version: 1, ts: Date.now(), users: await q('SELECT * FROM users'), kv: await q('SELECT * FROM kv'), shares: await q('SELECT id, doc, created FROM shares'), catalog: await q('SELECT * FROM catalog'), hits: await q('SELECT * FROM hits'), leads: await q('SELECT id, share, name, phone, msg, created, done FROM leads').catch(() => []), views: await q('SELECT * FROM views').catch(() => []), stock: await q('SELECT * FROM stock').catch(() => []), qr: await q('SELECT * FROM qr_links').catch(() => []), qrDays: await q('SELECT * FROM qr_days').catch(() => []), aiUsage: await q('SELECT * FROM ai_usage').catch(() => []), feedback: await q('SELECT id, user_id, who, kind, text, contact, page, lang, device, created, done FROM feedback').catch(() => []), replies: await q('SELECT id, share, answer, name, msg, created FROM replies').catch(() => []) });
}
async function sendBackup(env, ids, why) {
  const body = await buildBackup(env), day = new Date().toISOString().slice(0, 10);
  let okAny = false;
  for (const id of ids) { const r = await tgSendDoc(env, id, `calculator-backup-${day}.json`, body, `💾 Резервная копия базы (${why}) · ${Math.round(body.length / 1024)} КБ`); if (r && r.ok) okAny = true; }
  if (okAny) await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('last_backup', ?1) ON CONFLICT(k) DO UPDATE SET v = ?1").bind(String(Date.now())).run();
  return okAny;
}
const adminIds = env => String(env.ADMIN_TG_IDS || '').split(/[\s,;]+/).filter(Boolean);

export async function onRequestGet({ request, env, waitUntil }) {
  const g = await guard(request, env, false); if (g.err) return g.err;
  const url = new URL(request.url), a = url.searchParams.get('a') || 'stats', now = Date.now();
  if (a === 'stats') {
    const [u, s, sh, kv, ca, lg] = await Promise.all([
      one(env, 'SELECT COUNT(*) AS total, SUM(created > ?1) AS w, SUM(created > ?2) AS d FROM users', now - 7 * DAY, now - DAY),
      one(env, 'SELECT COUNT(*) AS c FROM sessions WHERE expires > ?1', now),
      one(env, 'SELECT COUNT(*) AS total, SUM(created > ?1) AS w, SUM(created > ?2) AS d, SUM(LENGTH(doc)) AS bytes FROM shares', now - 7 * DAY, now - DAY),
      one(env, 'SELECT COUNT(*) AS c, SUM(LENGTH(v)) AS bytes, COUNT(DISTINCT user_id) AS users FROM kv'),
      one(env, 'SELECT COUNT(*) AS c, SUM(hidden) AS hidden, SUM(custom IS NOT NULL) AS custom, SUM(price IS NOT NULL) AS priced FROM catalog'),
      one(env, 'SELECT COUNT(*) AS c FROM logins WHERE status = \'pending\''),
    ]);
    const usersDaily = await all(env, "SELECT date(created/1000,'unixepoch') AS d, COUNT(*) AS c FROM users WHERE created > ?1 GROUP BY d ORDER BY d", now - 14 * DAY);
    const sharesDaily = await all(env, "SELECT date(created/1000,'unixepoch') AS d, COUNT(*) AS c FROM shares WHERE created > ?1 GROUP BY d ORDER BY d", now - 14 * DAY);
    const topCalcs = await all(env, "SELECT substr(k, 7) AS id, COUNT(DISTINCT user_id) AS c FROM kv WHERE k LIKE 'hist2:%' GROUP BY id ORDER BY c DESC LIMIT 12");
    const topKeys = await all(env, "SELECT CASE WHEN instr(k,':')>0 THEN substr(k,1,instr(k,':')-1) ELSE k END AS p, COUNT(*) AS c, SUM(LENGTH(v)) AS bytes FROM kv GROUP BY p ORDER BY c DESC LIMIT 12");
    const lastB = Number((await one(env, "SELECT v FROM meta WHERE k = 'last_backup'")).v) || 0, tried = Number((await one(env, "SELECT v FROM meta WHERE k = 'backup_try'")).v) || 0;
    if (now - lastB > 7 * DAY && now - tried > 3600000 && env.TELEGRAM_BOT_TOKEN && !env.BACKUP_OFF) {   // при неудаче повтор не чаще раза в час
      await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('backup_try', ?1) ON CONFLICT(k) DO UPDATE SET v = ?1").bind(String(now)).run();
      const job = sendBackup(env, adminIds(env), 'автоматически, раз в 7 дней'); if (waitUntil) waitUntil(job);
    }
    const leads = await one(env, 'SELECT COUNT(*) AS total, SUM(done = 0) AS fresh FROM leads').catch(() => null);
    const feedback = await one(env, 'SELECT COUNT(*) AS total, SUM(done = 0) AS fresh FROM feedback').catch(() => null);
    return json({ feedback, leads, lastBackup: lastB, users: u, sessions: s.c || 0, shares: sh, kv, catalog: ca, pendingLogins: lg.c || 0, usersDaily, sharesDaily, topCalcs, topKeys, env: { bot: !!env.TELEGRAM_BOT_TOKEN, webhook: !!env.WEBHOOK_SECRET, admins: String(env.ADMIN_TG_IDS || '').split(/[\s,;]+/).filter(Boolean).length }, now });
  }
  if (a === 'users') {
    const q0 = clip(url.searchParams.get('q'), 40).trim(), qs = [...new Set([q0, q0.toLowerCase(), q0.charAt(0).toUpperCase() + q0.slice(1).toLowerCase(), q0.toUpperCase()])].map(x => '%' + x.replace(/[%_]/g, '') + '%');
    const rows = await all(env, `SELECT u.id, u.name, u.username, u.created,
      (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires > ?2) AS sessions,
      (SELECT COUNT(*) FROM kv WHERE user_id = u.id) AS keys,
      (SELECT COALESCE(SUM(LENGTH(v)),0) FROM kv WHERE user_id = u.id) AS bytes,
      (SELECT MAX(u2.u) FROM kv u2 WHERE u2.user_id = u.id) AS last
      FROM users u WHERE (COALESCE(u.name,'') || ' ' || COALESCE(u.username,'') || ' ' || u.id) LIKE ?1 OR (COALESCE(u.name,'') || ' ' || COALESCE(u.username,'') || ' ' || u.id) LIKE ?3 OR (COALESCE(u.name,'') || ' ' || COALESCE(u.username,'') || ' ' || u.id) LIKE ?4 OR (COALESCE(u.name,'') || ' ' || COALESCE(u.username,'') || ' ' || u.id) LIKE ?5 ORDER BY u.created DESC LIMIT 200`, qs[0], now, qs[1] || qs[0], qs[2] || qs[0], qs[3] || qs[0]);
    return json({ users: rows });
  }
  if (a === 'user_data') {
    const id = clip(url.searchParams.get('id'), 40);
    return json({ keys: await all(env, 'SELECT k, LENGTH(v) AS size, t, substr(v,1,1500) AS preview FROM kv WHERE user_id = ?1 ORDER BY k', id) });
  }
  if (a === 'shares') {
    const rows = await all(env, 'SELECT id, created, LENGTH(doc) AS size, doc FROM shares ORDER BY created DESC LIMIT 200');
    const vm = new Map((await all(env, 'SELECT share, n FROM views').catch(() => [])).map(v => [v.share, v.n]));
    const rm = new Map((await all(env, 'SELECT share, answer FROM replies ORDER BY created').catch(() => [])).map(v => [v.share, v.answer]));
    return json({ shares: rows.map(r => { let d = {}; try { d = JSON.parse(r.doc); } catch { /* пусто */ } return { id: r.id, answer: rm.get(r.id) || '', views: vm.get(r.id) || 0, created: r.created, size: r.size, title: d.title || '', total: d.total || 0, cur: d.cur || '', parts: (d.items || []).filter(i => i.nm).length, lang: d.lang || '' }; }) });
  }
  if (a === 'leads') {
    try { return json({ leads: await all(env, 'SELECT l.id, l.share, l.name, l.phone, l.msg, l.created, l.done, s.doc FROM leads l LEFT JOIN shares s ON s.id = l.share ORDER BY l.done, l.created DESC LIMIT 300').then(rows => rows.map(r => { let d = null; try { d = JSON.parse(r.doc); } catch { /* ссылка удалена */ } return { id: r.id, share: r.share, name: r.name, phone: r.phone, msg: r.msg, created: r.created, done: r.done, title: d ? d.title || '' : '', total: d ? d.total || 0 : 0, cur: d ? d.cur || '' : '', gone: !d }; })) }); }
    catch { return json({ error: 'no_table' }, 503); }
  }
  if (a === 'ai') {
    try { return json(await report(env, Math.max(1, Math.min(90, Number(url.searchParams.get('days')) || 7)))); }
    catch { return json({ error: 'no_table' }, 503); }
  }
  if (a === 'feedback') {
    try { return json({ items: await all(env, 'SELECT id, who, kind, text, contact, page, lang, device, created, done FROM feedback ORDER BY done, created DESC LIMIT 300') }); }
    catch { return json({ error: 'no_table' }, 503); }
  }
  if (a === 'errors') {
    try { return json({ items: await all(env, 'SELECT id, msg, src, route, ver, dev, n, first, last FROM errors ORDER BY last DESC LIMIT 300') }); }
    catch { return json({ error: 'no_table' }, 503); }
  }
  if (a === 'analytics') {
    const days = Math.max(7, Math.min(180, Number(url.searchParams.get('days')) || 30)), from = new Date(now - days * DAY).toISOString().slice(0, 10), prev = new Date(now - 2 * days * DAY).toISOString().slice(0, 10);
    const [visits, views, topCalcs, split, active, newUsers, shares, cur, old] = await Promise.all([
      all(env, "SELECT day AS d, n AS c FROM hits WHERE k = 'visit' AND day >= ?1 ORDER BY day", from),
      all(env, "SELECT day AS d, SUM(n) AS c FROM hits WHERE k LIKE 'calc:%' AND day >= ?1 GROUP BY day ORDER BY day", from),
      all(env, "SELECT substr(k, 6) AS id, SUM(n) AS c FROM hits WHERE k LIKE 'calc:%' AND day >= ?1 GROUP BY k ORDER BY c DESC LIMIT 20", from),
      all(env, "SELECT k, SUM(n) AS c FROM hits WHERE (k LIKE 'lang:%' OR k LIKE 'dev:%' OR k LIKE 'pwa:%' OR k LIKE 'page:%') AND day >= ?1 GROUP BY k", from),
      all(env, "SELECT date(u/1000,'unixepoch') AS d, COUNT(DISTINCT user_id) AS c FROM kv WHERE u > ?1 GROUP BY d ORDER BY d", now - days * DAY),
      all(env, "SELECT date(created/1000,'unixepoch') AS d, COUNT(*) AS c FROM users WHERE created > ?1 GROUP BY d ORDER BY d", now - days * DAY),
      all(env, "SELECT date(created/1000,'unixepoch') AS d, COUNT(*) AS c FROM shares WHERE created > ?1 GROUP BY d ORDER BY d", now - days * DAY),
      one(env, "SELECT COALESCE(SUM(n),0) AS v FROM hits WHERE k = 'visit' AND day >= ?1", from),
      one(env, "SELECT COALESCE(SUM(n),0) AS v FROM hits WHERE k = 'visit' AND day >= ?1 AND day < ?2", prev, from),
    ]);
    /* все открытия за этот и прошлый период (что растёт, чем не пользуются) и действия */
    const [usage, before, acts] = await Promise.all([
      all(env, "SELECT substr(k, 6) AS id, SUM(n) AS c FROM hits WHERE k LIKE 'calc:%' AND day >= ?1 GROUP BY k", from),
      all(env, "SELECT substr(k, 6) AS id, SUM(n) AS c FROM hits WHERE k LIKE 'calc:%' AND day >= ?1 AND day < ?2 GROUP BY k", prev, from),
      all(env, "SELECT k, SUM(n) AS c FROM hits WHERE (k LIKE 'act:%' OR k LIKE 'bot:%' OR k LIKE 'reply:%') AND day >= ?1 GROUP BY k ORDER BY c DESC", from),
    ]);
    return json({ days, visits, views, topCalcs, split, active, newUsers, shares, total: cur.v || 0, prevTotal: old.v || 0, usage, before, acts });
  }
  if (a === 'backup') {
    const body = await buildBackup(env);
    return new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="calculator-backup-${new Date().toISOString().slice(0, 10)}.json"`, 'cache-control': 'no-store' } });
  }
  if (a === 'catalog') return json({ items: await all(env, 'SELECT id, price, hidden, custom, updated FROM catalog'), stock: await all(env, 'SELECT id, s FROM stock').catch(() => null) });
  return json({ error: 'unknown' }, 400);
}

export async function onRequestPost({ request, env }) {
  const g = await guard(request, env, true); if (g.err) return g.err;
  let b; try { b = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const now = Date.now(), id = clip(b.id, 60);
  switch (b.a) {
    case 'user_logout': await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(id).run(); return json({ ok: true });
    case 'user_delete': {
      if (id === String(g.user.id)) return json({ error: 'self' }, 400);
      await env.DB.batch([env.DB.prepare('DELETE FROM qr_days WHERE id IN (SELECT id FROM qr_links WHERE user_id = ?1)').bind(id), env.DB.prepare('DELETE FROM qr_links WHERE user_id = ?1').bind(id)]).catch(() => {});
      await env.DB.prepare('DELETE FROM ai_usage WHERE user_id = ?1').bind(id).run().catch(() => {});
      await env.DB.prepare('DELETE FROM feedback WHERE user_id = ?1').bind(id).run().catch(() => {});
      await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(id), env.DB.prepare('DELETE FROM kv WHERE user_id = ?1').bind(id), env.DB.prepare('DELETE FROM users WHERE id = ?1').bind(id)]);
      return json({ ok: true });
    }
    case 'stock_set': {
      const st = Number(b.s) || 0;
      if (!/^[\w.-]{1,80}$/.test(id) || ![0, 1, 2, 3].includes(st)) return json({ error: 'bad_id' }, 400);
      try { if (st) await env.DB.prepare('INSERT INTO stock (id, s) VALUES (?1, ?2) ON CONFLICT(id) DO UPDATE SET s = ?2').bind(id, st).run(); else await env.DB.prepare('DELETE FROM stock WHERE id = ?1').bind(id).run(); } catch { return json({ error: 'no_table' }, 503); }
      return json({ ok: true });
    }
    case 'lead_done': await env.DB.prepare('UPDATE leads SET done = ?2 WHERE id = ?1').bind(Number(b.id) || 0, b.done ? 1 : 0).run(); return json({ ok: true });
    case 'lead_delete': await env.DB.prepare('DELETE FROM leads WHERE id = ?1').bind(Number(b.id) || 0).run(); return json({ ok: true });
    case 'feedback_done': await env.DB.prepare('UPDATE feedback SET done = ?2 WHERE id = ?1').bind(Number(b.id) || 0, b.done ? 1 : 0).run(); return json({ ok: true });
    case 'errors_clear': await env.DB.prepare('DELETE FROM errors').run(); return json({ ok: true });
    case 'error_delete': await env.DB.prepare('DELETE FROM errors WHERE id = ?1').bind(id).run(); return json({ ok: true });
    case 'feedback_delete': await env.DB.prepare('DELETE FROM feedback WHERE id = ?1').bind(Number(b.id) || 0).run(); return json({ ok: true });
    case 'share_delete': await env.DB.prepare('DELETE FROM shares WHERE id = ?1').bind(id).run(); return json({ ok: true });
    case 'shares_purge': { const days = Math.max(1, Math.min(3650, Number(b.days) || 90)); const r = await env.DB.prepare('DELETE FROM shares WHERE created < ?1').bind(now - days * DAY).run(); return json({ ok: true, deleted: r.meta && r.meta.changes }); }
    case 'catalog_set': {
      if (!/^[\w.-]{1,80}$/.test(id)) return json({ error: 'bad_id' }, 400);
      const price = b.price === '' || b.price == null ? null : Math.max(0, Number(b.price)), hidden = b.hidden ? 1 : 0;
      if (price != null && !isFinite(price)) return json({ error: 'bad_price' }, 400);
      if (price == null && !hidden) { await env.DB.prepare('DELETE FROM catalog WHERE id = ?1 AND custom IS NULL').bind(id).run(); await env.DB.prepare('UPDATE catalog SET price = NULL, hidden = 0, updated = ?2 WHERE id = ?1').bind(id, now).run(); }
      else await env.DB.prepare('INSERT INTO catalog (id, price, hidden, updated) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET price = ?2, hidden = ?3, updated = ?4').bind(id, price, hidden, now).run();
      return json({ ok: true });
    }
    case 'catalog_add': {
      const c = b.item || {}, t = clip(c.t, 20), n = clip(c.n, 120).trim();
      if (!/^[a-z]{2,12}$/.test(t) || !n) return json({ error: 'bad_item' }, 400);
      const item = { t, n, sp: clip(c.sp, 250) };
      ['brand', 'socket', 'ddr', 'mem', 'form', 'vram', 'iface', 'size', 'cert', 'kind', 'diag', 'res', 'gb'].forEach(k => { if (c[k]) item[k] = clip(c[k], 40); });
      ['p', 'w', 'gbn', 'speed'].forEach(k => { if (c[k] !== '' && c[k] != null && isFinite(Number(c[k]))) item[k] = Number(c[k]); });
      const cid = 'c-' + now.toString(36) + Math.random().toString(36).slice(2, 5); item.id = cid;
      const price = c.price === '' || c.price == null ? null : Math.max(0, Number(c.price)) || null;
      await env.DB.prepare('INSERT INTO catalog (id, price, hidden, custom, updated) VALUES (?1, ?2, 0, ?3, ?4)').bind(cid, price, JSON.stringify(item), now).run();
      return json({ ok: true, id: cid });
    }
    case 'backup_tg': {
      if (!env.TELEGRAM_BOT_TOKEN) return json({ error: 'no_bot' }, 400);
      const okSend = await sendBackup(env, [String(g.user.id)], 'по запросу');
      return okSend ? json({ ok: true }) : json({ error: 'telegram_failed' }, 502);
    }
    case 'catalog_bulk': {
      const list = (Array.isArray(b.items) ? b.items : []).slice(0, 700).filter(x => x && /^[\w.-]{1,80}$/.test(String(x.id)) && isFinite(Number(x.price)) && Number(x.price) >= 0);
      if (!list.length) return json({ error: 'empty' }, 400);
      await env.DB.batch(list.map(x => env.DB.prepare('INSERT INTO catalog (id, price, hidden, updated) VALUES (?1, ?2, 0, ?3) ON CONFLICT(id) DO UPDATE SET price = ?2, updated = ?3').bind(String(x.id), Number(x.price) || null, now)));
      return json({ ok: true, updated: list.length });
    }
    case 'catalog_delete': await env.DB.prepare('DELETE FROM catalog WHERE id = ?1 AND custom IS NOT NULL').bind(id).run(); return json({ ok: true });
    default: return json({ error: 'unknown' }, 400);
  }
}
