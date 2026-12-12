// «Мой IP-адрес»: возвращает адрес, с которого пришёл запрос, и страну/провайдера по данным Cloudflare.
// Ничего не сохраняется и не пишется в базу; город не определяется.
import { json } from '../_lib/util.js';

export function onRequestGet({ request }) {
  const cf = request.cf || {};
  const ip = request.headers.get('cf-connecting-ip') || '';
  return json({ ip, v6: ip.includes(':'), country: cf.country || '', asn: cf.asn || null, org: cf.asOrganization || '' });
}
