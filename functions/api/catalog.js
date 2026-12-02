// Публичный список правок каталога ПК: справочные цены (в $), скрытые позиции и добавленные админом модели
import { json } from '../_lib/util.js';

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ items: [] });
  const { results } = await env.DB.prepare('SELECT id, price, hidden, custom FROM catalog').all();
  const items = (results || []).map(r => { let custom = null; try { custom = r.custom ? JSON.parse(r.custom) : null; } catch { /* битая запись */ } return { id: r.id, price: r.price, hidden: r.hidden ? 1 : 0, custom }; });
  const st = await env.DB.prepare('SELECT id, s FROM stock').all().catch(() => ({ results: [] }));
  const stock = Object.fromEntries((st.results || []).map(r => [r.id, r.s]));
  return json({ items, stock }, 200, { 'cache-control': 'public, max-age=60' });
}
