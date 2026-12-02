// Тест скорости интернета: отдаёт и принимает случайные данные, ничего не сохраняет.
const CHUNK = 65536, MAX_DOWN_MB = 5, MAX_UP = 3 * 1048576;
const HEAD = { 'content-type': 'application/octet-stream', 'cache-control': 'no-store, no-transform' };
const fromApp = req => req.headers.get('x-requested-with') === 'app';

export function onRequestGet({ request }) {
  if (!fromApp(request)) return new Response(null, { status: 403 });
  const mb = Math.min(MAX_DOWN_MB, Math.max(0, parseInt(new URL(request.url).searchParams.get('mb'), 10) || 0));
  const data = crypto.getRandomValues(new Uint8Array(CHUNK));
  let left = mb * 1048576 / CHUNK;
  if (!left) return new Response(null, { status: 200, headers: HEAD });
  const body = new ReadableStream({ pull(c) { c.enqueue(data.slice()); if (--left <= 0) c.close(); } });
  return new Response(body, { headers: HEAD });
}

export async function onRequestPost({ request }) {
  if (!fromApp(request)) return new Response(null, { status: 403 });
  if (Number(request.headers.get('content-length') || 0) > MAX_UP) return new Response(null, { status: 413 });
  let n = 0;
  if (request.body) { const r = request.body.getReader(); for (;;) { const c = await r.read(); if (c.done) break; n += c.value.length; if (n > MAX_UP) { await r.cancel(); return new Response(null, { status: 413 }); } } }
  return new Response(String(n), { headers: HEAD });
}
