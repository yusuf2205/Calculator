import { json, sha256hex, sameOriginWrite, sessionUser, tgNotify } from '../_lib/util.js';

const MAX_BYTES = 40000, PER_HOUR = 20;

/* оставляем только известные поля и ограничиваем длину — документ потом рендерится на сервере */
const s = (v, n) => String(v == null ? '' : v).slice(0, n);
const n = v => { const x = Number(v); return isFinite(x) ? x : 0; };
export function cleanDoc(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.items)) return null;
  const kind = d.kind === 'est' ? 'est' : 'pc';
  const items = d.items.slice(0, 80).map(it => ({ ic: s(it.ic, 8), lb: s(it.lb, 60), nm: s(it.nm, 200), sp: s(it.sp, 400), q: n(it.q), u: s(it.u, 12), p: n(it.p), sum: n(it.sum) }));
  const L = {}; if (d.L && typeof d.L === 'object') Object.keys(d.L).slice(0, 80).forEach(k => { L[s(k, 30)] = s(d.L[k], 120); });
  const sl = d.seller && typeof d.seller === 'object' ? { n: s(d.seller.n, 80), ph: s(d.seller.ph, 60) } : null;
  const i = d.inst && typeof d.inst === 'object' ? { down: n(d.inst.down), months: Math.max(0, Math.min(60, Math.round(n(d.inst.months)))), monthly: n(d.inst.monthly), total: n(d.inst.total) } : null;
  const o = d.offer && typeof d.offer === 'object' ? { until: s(d.offer.until, 20), warranty: s(d.offer.warranty, 80), note: s(d.offer.note, 200) } : null;
  return {
    inst: i && i.months && i.monthly > 0 ? i : null, offer: o && (o.until || o.warranty || o.note) ? o : null,
    v: 2, kind, lang: d.lang === 'uz' ? 'uz' : 'ru', title: s(d.title, 120), client: s(d.client, 120), date: s(d.date, 20), cur: s(d.cur, 8), rate: n(d.rate), vat: !!d.vat,
    sub: n(d.sub), vatSum: n(d.vatSum), total: n(d.total), uzs: n(d.uzs), kg: n(d.kg), words: s(d.words, 300), dec: d.dec === 2 ? 2 : 0,
    power: n(d.power), rec: n(d.rec), msgs: (Array.isArray(d.msgs) ? d.msgs : []).slice(0, 20).map(m => ({ l: ['ok', 'warn', 'err'].includes(m.l) ? m.l : 'ok', t: s(m.t, 300) })),
    seller: sl && (sl.n || sl.ph) ? sl : null, items, L,
  };
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ error: 'not_configured' }, 503);
  if (!sameOriginWrite(request)) return json({ error: 'forbidden' }, 403);
  const raw = await request.text();
  if (raw.length > MAX_BYTES) return json({ error: 'too_large' }, 413);
  let doc; try { doc = cleanDoc(JSON.parse(raw)); } catch { doc = null; }
  if (!doc || !doc.items.length) return json({ error: 'bad_request' }, 400);
  const ip = await sha256hex((request.headers.get('cf-connecting-ip') || 'x') + ':share');
  const now = Date.now();
  const cnt = await env.DB.prepare('SELECT COUNT(*) AS c FROM shares WHERE ip = ?1 AND created > ?2').bind(ip, now - 3600000).first();
  if (cnt && cnt.c >= PER_HOUR) return json({ error: 'rate_limited' }, 429);
  /* владелец ссылки (если вошёл): ему тоже придёт заявка клиента; поле задаёт только сервер и на странице оно не показывается */
  const user = await sessionUser(env, request);
  if (user) doc.owner = String(user.id);
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let id = ''; crypto.getRandomValues(new Uint8Array(8)).forEach(b => { id += alphabet[b % alphabet.length]; });
  await env.DB.prepare('INSERT INTO shares (id, doc, created, ip) VALUES (?1, ?2, ?3, ?4)').bind(id, JSON.stringify(doc), now, ip).run();
  const origin = new URL(request.url).origin;
  const p = tgNotify(env, `🔗 Новая ссылка «Поделиться» (${doc.kind === 'est' ? 'смета' : 'сборка ПК'})\n${doc.title || '—'} · ${Math.round(doc.total)} ${doc.cur}\n${origin}/s/${id}`);
  if (waitUntil) waitUntil(p);
  return json({ id, url: origin + '/s/' + id });
}
