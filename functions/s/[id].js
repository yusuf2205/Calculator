import { countView } from '../_lib/views.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (x, d) => { const v = Number(x) || 0; const p = v.toFixed(d).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (p[1] && Number(p[1]) ? ',' + p[1] : ''); };

const DEF = {
  ru: { title: 'Сборка ПК', est: 'Смета', subtotal: 'Итого', vat: 'НДС', grand: 'Всего', grandVat: 'Всего с НДС', uzs: 'Итого в сумах', sum_cur: 'сум', power: 'Потребление системы', rec: 'Рекомендуемый блок питания', from: 'от', w: 'Вт', hintW: 'ориентир', compat: 'Совместимость', print: 'Печать / PDF', copy: 'Копировать ссылку', copied: 'Ссылка скопирована', open: 'Открыть в приложении', made: 'Составлено в приложении «Калькулятор»', parts: 'Комплектующие', positions: 'Позиции', empty: 'не выбрано', client: 'Заказчик', mass: 'Общая масса', kg: 'кг', words: 'Прописью', prepared: 'Подготовил(а)', doc: 'Документ', theme: 'Сменить тему', verify: 'Подлинность: ссылка выдана приложением «Калькулятор»', qr: 'QR-код этой страницы', inst: 'Рассрочка', first: 'Первый взнос', monthly: 'Платёж в месяц', instTotal: 'Всего в рассрочку', mo: 'мес.', terms: 'Условия', until: 'Цены действительны до', warranty: 'Гарантия', note: 'Примечание', reply: 'Ваш ответ', yes: 'Согласен', ask: 'Есть вопрос', no: 'Не подходит', yesTitle: 'Согласен с предложением', askTitle: 'Задать вопрос', noTitle: 'Предложение не подходит', question: 'Ваш вопрос', reason: 'Почему не подходит (необязательно)', sentAsk: 'Вопрос отправлен. С вами свяжутся.', sentNo: 'Ответ отправлен. Спасибо!', fillAsk: 'Укажите имя, телефон и вопрос', accepted: 'Предложение принято', yourName: 'Ваше имя', yourPhone: 'Телефон или @telegram', comment: 'Комментарий (необязательно)', send: 'Отправить заявку', sending: 'Отправляем…', sent: 'Заявка отправлена. С вами свяжутся.', fill: 'Укажите имя и телефон', many: 'Слишком много заявок. Попробуйте позже.', failed: 'Не удалось отправить. Попробуйте позже.', privacy: 'Контакт увидят тот, кто прислал ссылку, и администратор сайта.' },
  uz: { title: 'PK yig‘ma', est: 'Smeta', subtotal: 'Jami', vat: 'QQS', grand: 'Jami', grandVat: 'QQS bilan jami', uzs: 'So‘mda jami', sum_cur: 'so‘m', power: 'Tizim iste’moli', rec: 'Tavsiya etilgan quvvat bloki', from: 'dan', w: 'Vt', hintW: 'taxminiy', compat: 'Moslik', print: 'Chop etish / PDF', copy: 'Havolani nusxalash', copied: 'Havola nusxalandi', open: 'Ilovada ochish', made: 'Kalkulyator ilovasida tuzilgan', parts: 'Komplektlar', positions: 'Pozitsiyalar', empty: 'tanlanmagan', client: 'Buyurtmachi', mass: 'Umumiy massa', kg: 'kg', words: 'So‘z bilan', prepared: 'Tayyorladi', doc: 'Hujjat', theme: 'Mavzuni almashtirish', verify: 'Haqiqiylik: havola «Kalkulyator» ilovasi tomonidan berilgan', qr: 'Ushbu sahifa QR-kodi', inst: 'Bo‘lib to‘lash', first: 'Boshlang‘ich to‘lov', monthly: 'Oylik to‘lov', instTotal: 'Bo‘lib to‘lashda jami', mo: 'oy', terms: 'Shartlar', until: 'Narxlar amal qilish muddati', warranty: 'Kafolat', note: 'Izoh', reply: 'Javobingiz', yes: 'Roziman', ask: 'Savolim bor', no: 'To‘g‘ri kelmaydi', yesTitle: 'Taklifga roziman', askTitle: 'Savol berish', noTitle: 'Taklif to‘g‘ri kelmaydi', question: 'Savolingiz', reason: 'Nega to‘g‘ri kelmaydi (ixtiyoriy)', sentAsk: 'Savol yuborildi. Siz bilan bog‘lanishadi.', sentNo: 'Javob yuborildi. Rahmat!', fillAsk: 'Ism, telefon va savolni kiriting', accepted: 'Taklif qabul qilingan', yourName: 'Ismingiz', yourPhone: 'Telefon yoki @telegram', comment: 'Izoh (ixtiyoriy)', send: 'Ariza yuborish', sending: 'Yuborilmoqda…', sent: 'Ariza yuborildi. Siz bilan bog‘lanishadi.', fill: 'Ism va telefonni kiriting', many: 'Arizalar juda ko‘p. Keyinroq urinib ko‘ring.', failed: 'Yuborib bo‘lmadi. Keyinroq urinib ko‘ring.', privacy: 'Kontaktingizni havolani yuborgan kishi va sayt administratori ko‘radi.' },
};

const MARK = encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="220"><text x="180" y="110" text-anchor="middle" transform="rotate(-24 180 110)" font-family="Arial,sans-serif" font-size="22" font-weight="700" fill="#6366f1" fill-opacity="0.075">Калькулятор · toppro.uz</text></svg>');

const CSS = `
:root{--bg:#f1f5f9;--card:#fff;--tx:#0f172a;--mut:#64748b;--bd:#e2e8f0;--pr:#4f46e5;--pr2:#7c3aed;--ok:#059669;--warn:#b45309;--err:#dc2626;--chip:#eef2ff}
:root[data-theme=dark]{--bg:#0b1220;--card:#131c2e;--tx:#e5e7eb;--mut:#94a3b8;--bd:#24304a;--ok:#34d399;--warn:#fbbf24;--err:#f87171;--chip:#1e2a4a}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#0b1220;--card:#131c2e;--tx:#e5e7eb;--mut:#94a3b8;--bd:#24304a;--ok:#34d399;--warn:#fbbf24;--err:#f87171;--chip:#1e2a4a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;position:relative}
body::before{content:"";position:fixed;inset:0;background:url("data:image/svg+xml,${MARK}");pointer-events:none;z-index:50}
.hero,main,footer{position:relative;z-index:1}
.hero{background:linear-gradient(135deg,var(--pr),var(--pr2));color:#fff;padding:24px 16px 64px}
.wrap{max-width:860px;margin:0 auto;padding:0 16px}.hero .wrap{padding:0}
.top{display:flex;justify-content:space-between;align-items:center;gap:10px}
.brand{display:flex;gap:8px;align-items:center;font-weight:800;font-size:15px}.brand img{width:28px;height:28px;border-radius:8px;background:#fff}
.tg{border:1px solid rgba(255,255,255,.4);background:rgba(255,255,255,.15);color:#fff;border-radius:10px;padding:6px 10px;font:inherit;cursor:pointer}
.hero small{opacity:.85;display:block;margin-top:14px;font-weight:600}
.hero h1{margin:6px 0 4px;font-size:clamp(24px,5vw,34px);line-height:1.15;overflow-wrap:anywhere}
.hero p{margin:0;opacity:.9}
main{margin-top:-44px;padding-bottom:30px;display:grid;gap:14px}
.card{background:var(--card);border:1px solid var(--bd);border-radius:18px;padding:16px;box-shadow:0 4px 16px rgba(15,23,42,.06)}
.card h2{margin:0 0 12px;font-size:17px;display:flex;gap:8px;align-items:center}
.part{display:grid;grid-template-columns:48px 1fr auto;gap:12px;align-items:center;padding:12px 0;border-top:1px solid var(--bd)}
.part:first-of-type{border-top:0;padding-top:0}
.ic{width:48px;height:48px;border-radius:14px;background:var(--chip);display:grid;place-items:center;font-size:26px;font-weight:800;color:var(--pr)}
.lb{font-size:12px;color:var(--mut);font-weight:700;text-transform:uppercase;letter-spacing:.03em}
.nm{font-weight:700;overflow-wrap:anywhere}.nm.none{color:var(--mut);font-weight:500}
.sp{font-size:13px;color:var(--mut);margin-top:2px;overflow-wrap:anywhere}
.pr{text-align:right;white-space:nowrap}.pr b{font-size:17px;display:block}.pr span{font-size:12px;color:var(--mut)}
.tl{display:flex;justify-content:space-between;gap:12px;padding:6px 0}.tl.g{border-top:2px solid var(--bd);margin-top:6px;padding-top:12px;font-size:22px;font-weight:800}
.tl.g b{background:linear-gradient(135deg,var(--pr),var(--pr2));-webkit-background-clip:text;background-clip:text;color:transparent}
.words{color:var(--mut);font-size:13px;margin-top:6px}
.pow{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px}
.pow div{background:var(--chip);border-radius:14px;padding:12px}.pow small{display:block;color:var(--mut);font-size:12px;font-weight:600}.pow b{font-size:20px}
.msg{display:grid;grid-template-columns:24px 1fr;gap:8px;padding:9px 12px;border-radius:12px;margin-top:6px;font-size:14px}
.msg.ok{background:color-mix(in srgb,var(--ok) 11%,transparent);color:var(--ok)}.msg.warn{background:color-mix(in srgb,#f59e0b 15%,transparent);color:var(--warn)}.msg.err{background:color-mix(in srgb,var(--err) 12%,transparent);color:var(--err);font-weight:600}
.lead[hidden]{display:none}.lead label{display:grid;gap:4px;margin-bottom:10px;font-size:13px;font-weight:600;color:var(--mut)}
.lead input,.lead textarea{font:inherit;padding:11px 12px;border:1.5px solid var(--bd);border-radius:12px;background:var(--bg);color:var(--tx);width:100%}
.lead .btn{width:100%}.lead small{display:block;color:var(--mut);margin-top:8px}.lead #lm{margin-top:10px;font-weight:700}.lead #lm.err{color:var(--err)}.lead #lm.ok{color:var(--ok)}
.answers{display:flex;flex-wrap:wrap;gap:10px}.btn.yes{background:linear-gradient(135deg,#059669,#10b981);color:#fff;border-color:transparent;flex:2 1 220px;font-size:18px}.btn.on{outline:3px solid var(--pr);outline-offset:1px}
.accepted{border-color:var(--ok);color:var(--ok);font-weight:800;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}.lead{margin-top:14px}.lead label[hidden],.answers[hidden]{display:none}.reply #lm{margin-top:10px;font-weight:700}.reply #lm.err{color:var(--err)}.reply #lm.ok{color:var(--ok)}
.bar{display:flex;flex-wrap:wrap;gap:10px}
.btn{flex:1 1 180px;text-align:center;border:1px solid var(--bd);background:var(--card);color:var(--tx);border-radius:14px;padding:13px 16px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none}
.btn.p{background:linear-gradient(135deg,var(--pr),var(--pr2));color:#fff;border-color:transparent}
.sig{display:grid;grid-template-columns:auto 1fr;gap:14px;align-items:center;border:2px dashed color-mix(in srgb,var(--pr) 45%,var(--bd));background:color-mix(in srgb,var(--pr) 5%,var(--card))}
.sig small a,footer a{color:var(--pr);font-weight:700}a.brand{color:inherit;text-decoration:none}
.sig img{width:54px;height:54px;border-radius:14px}.sig b{display:block}.sig small{color:var(--mut);display:block}
.sig .by{margin-top:6px;font-weight:700}
.stamp{justify-self:end;grid-column:1/-1;font-size:12px;color:var(--mut);border-top:1px solid var(--bd);padding-top:8px;width:100%;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}
footer{text-align:center;color:var(--mut);font-size:13px;padding:0 16px 28px}
@media(max-width:520px){.part{grid-template-columns:40px 1fr}.ic{width:40px;height:40px;font-size:22px}.pr{grid-column:2;text-align:left}.pr b{display:inline;margin-right:8px}.pow{grid-template-columns:1fr}}
@media print{:root{--bg:#fff;--card:#fff;--tx:#000;--mut:#444;--bd:#ccc}body{background:#fff;color:#000}.hero{background:#fff;color:#000;padding:0 0 10px;border-bottom:2px solid #4f46e5}.hero small,.hero p,.tg{color:#000}.tg{display:none}.bar,.reply,footer a,.sig small a{color:#4338ca;text-decoration:underline}main{margin-top:0}.card{box-shadow:none;break-inside:avoid}.tl.g b{color:#000;background:none}}
`;

const initial = nm => esc(String(nm || '?').trim().charAt(0).toUpperCase());

function page(doc, id, origin, last) {
  const L = Object.assign({}, DEF[doc.lang] || DEF.ru, doc.L || {}), cur = esc(doc.cur || '');
  const isEst = doc.kind === 'est';
  const money = v => esc(fmt(v, doc.dec)) + ' ' + cur;
  const filled = doc.items.filter(i => i.nm).length;
  const parts = doc.items.map((it, k) => `<div class="part"><div class="ic" aria-hidden="true">${isEst ? k + 1 : (esc(it.ic) || '📦')}</div><div>${it.lb ? `<div class="lb">${esc(it.lb)}</div>` : ''}<div class="nm${it.nm ? '' : ' none'}">${it.nm ? esc(it.nm) : esc(L.empty)}</div>${it.sp ? `<div class="sp">${esc(it.sp)}</div>` : ''}</div>${it.sum ? `<div class="pr"><b>${money(it.sum)}</b><span>${esc(fmt(it.q, 3))}${it.u ? ' ' + esc(it.u) : ''} × ${esc(fmt(it.p, doc.dec))}</span></div>` : (isEst && it.q ? `<div class="pr"><span>${esc(fmt(it.q, 3))}${it.u ? ' ' + esc(it.u) : ''}</span></div>` : '')}</div>`).join('');
  const msgs = (doc.msgs || []).map(m => `<div class="msg ${m.l}"><span>${m.l === 'ok' ? '✅' : m.l === 'err' ? '❌' : '⚠️'}</span><span>${esc(m.t)}</span></div>`).join('');
  const power = doc.power ? `<div class="pow"><div><small>⚡ ${esc(L.power)} (${esc(L.hintW)})</small><b>≈ ${esc(doc.power)} ${esc(L.w)}</b></div><div><small>🔌 ${esc(L.rec)}</small><b>${esc(L.from)} ${esc(doc.rec)} ${esc(L.w)}</b></div></div>` : '';
  const row = (l, v) => `<div class="tl"><span>${esc(l)}</span><b>${v}</b></div>`;
  const inst = doc.inst ? `<section class="card"><h2>💳 ${esc(L.inst)}</h2>${row(L.first, money(doc.inst.down))}<div class="tl g"><span>${esc(L.monthly)}</span><b>${money(doc.inst.monthly)}</b></div>${row(`${L.instTotal} (${doc.inst.months} ${L.mo})`, money(doc.inst.total))}</section>` : '';
  const o = doc.offer, terms = o ? `<section class="card"><h2>📌 ${esc(L.terms)}</h2>${o.until ? row(L.until, esc(o.until)) : ''}${o.warranty ? row(L.warranty, esc(o.warranty)) : ''}${o.note ? row(L.note, esc(o.note)) : ''}</section>` : '';
  const choice = (a, ico, cls) => `<button class="btn ${cls}" type="button" data-a="${a}">${ico} ${esc(L[a])}</button>`;
  const accepted = last && last.answer === 'yes' ? `<section class="card accepted"><span>✅ ${esc(L.accepted)}</span><span>${esc(new Date(last.created + 5 * 3600000).toISOString().slice(0, 10).split('-').reverse().join('.'))}</span></section>` : '';
  const lead = `<section class="card reply"><h2>🤝 ${esc(L.reply)}</h2><div class="answers" id="answers">${choice('yes', '✅', 'yes')}${choice('ask', '❓', '')}${choice('no', '✖', '')}</div>
<div class="lead" id="lead" hidden><h2 id="lt"></h2><label id="fn">${esc(L.yourName)}<input id="ln" maxlength="80" autocomplete="name"></label><label id="fp">${esc(L.yourPhone)}<input id="lp" maxlength="40" autocomplete="tel"></label><label><span id="cl"></span><textarea id="lc" rows="3" maxlength="480"></textarea></label><button class="btn p" id="ls" type="button">${esc(L.send)}</button><small>🔒 ${esc(L.privacy)}</small></div><div id="lm" role="status"></div></section>`;
  const js = v => JSON.stringify(v).replace(/</g, '\\u003c');
  const kind = isEst ? L.est : L.title;
  const title = doc.title || kind;
  const desc = `${title}: ${money(doc.total).replace(/ /g, ' ')}`;
  const seller = doc.seller ? `<div class="by">${esc(L.prepared)}: ${esc(doc.seller.n)}${doc.seller.ph ? ` · <a href="${/^[+\d][\d\s()+-]{5,}$/.test(doc.seller.ph) ? 'tel:' + esc(doc.seller.ph.replace(/[^\d+]/g, '')) : (/^@\w{3,}$/.test(doc.seller.ph) ? 'https://t.me/' + esc(doc.seller.ph.slice(1)) : '#')}" style="color:inherit">${esc(doc.seller.ph)}</a>` : ''}</div>` : '';
  const totals = `<section class="card"><h2>💰 ${esc(L.grand)}</h2>${isEst && doc.kg ? `<div class="tl"><span>${esc(L.mass)}</span><b>${esc(fmt(doc.kg, 3))} ${esc(L.kg)}</b></div>` : ''}<div class="tl"><span>${esc(L.subtotal)}</span><b>${money(doc.sub)}</b></div>${doc.vat ? `<div class="tl"><span>${esc(L.vat)} 12%</span><b>${money(doc.vatSum)}</b></div>` : ''}<div class="tl g"><span>${esc(doc.vat ? L.grandVat : L.grand)}</span><b>${money(doc.total)}</b></div>${doc.cur === '$' && doc.uzs ? `<div class="tl"><span>${esc(L.uzs)}${doc.rate ? ' (' + esc(fmt(doc.rate, 0)) + ')' : ''}</span><b>≈ ${esc(fmt(doc.uzs, 0))} ${esc(L.sum_cur)}</b></div>` : ''}${doc.words ? `<div class="words">${esc(L.words)}: ${esc(doc.words)}</div>` : ''}</section>`;
  return `<!doctype html><html lang="${doc.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} — ${esc(kind)}</title><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${esc(origin)}/s/${esc(id)}"><meta name="theme-color" content="#4f46e5">
<link rel="icon" href="/icon.svg"><style>${CSS}</style><script>try{var t=localStorage.getItem('shtheme');if(t)document.documentElement.dataset.theme=t}catch(e){}</script></head><body>
<header class="hero"><div class="wrap"><div class="top"><a class="brand" href="/"><img src="/icon.svg" alt="">Калькулятор · toppro.uz</a><button class="tg" id="th" title="${esc(L.theme)}" aria-label="${esc(L.theme)}">🌗</button></div><small>${isEst ? '🧾' : '🖥️'} ${esc(kind)}${doc.date ? ' · ' + esc(doc.date) : ''}</small><h1>${esc(title)}</h1><p>${doc.client ? esc(L.client) + ': ' + esc(doc.client) + ' · ' : ''}${esc(isEst ? L.positions : L.parts)}: ${isEst ? doc.items.length : filled}</p></div></header>
<main class="wrap">
${accepted}
<section class="card"><h2>${isEst ? '📋' : '🧩'} ${esc(isEst ? L.positions : L.parts)}</h2>${parts}</section>
${totals}
${inst}
${terms}
${lead}
${power || msgs ? `<section class="card"><h2>🛡️ ${esc(L.compat)}</h2>${power}${msgs}</section>` : ''}
<section class="card sig"><img src="/icon.svg" alt=""><div><b>${esc(L.made)}</b><small><a href="/">toppro.uz</a></small>${seller}</div><div class="stamp"><span>${esc(L.doc)} № ${esc(id.toUpperCase())}</span><span>${esc(doc.date)}</span><span>✓ ${esc(L.verify)}</span></div></section>
<div class="bar"><button class="btn p" onclick="window.print()">🖨️ ${esc(L.print)}</button><button class="btn" id="cp">🔗 ${esc(L.copy)}</button><a class="btn" href="${isEst ? '/#/estimate' : '/#/pc-build'}">🧮 ${esc(L.open)}</a></div>
</main><footer>${esc(L.made)} · <a href="/">toppro.uz</a></footer>
<script>(function(){var d=document.documentElement;document.getElementById('th').onclick=function(){var dark=d.dataset.theme?d.dataset.theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches,n=dark?'light':'dark';d.dataset.theme=n;try{localStorage.setItem('shtheme',n)}catch(e){}};
var $=function(i){return document.getElementById(i)};
var mode='yes',T=${js({ yes: [L.yesTitle, L.comment, L.sent], ask: [L.askTitle, L.question, L.sentAsk], no: [L.noTitle, L.reason, L.sentNo] })};
function say(t,c){var m=$('lm');m.textContent=t;m.className=c}
var A=document.querySelectorAll('[data-a]');[].forEach.call(A,function(x){x.onclick=function(){mode=x.getAttribute('data-a');[].forEach.call(A,function(y){y.classList.toggle('on',y===x)});$('lt').textContent=T[mode][0];$('cl').textContent=T[mode][1];$('fn').hidden=$('fp').hidden=mode==='no';$('lead').hidden=false;say('','');$('lead').scrollIntoView({behavior:'smooth',block:'nearest'});$(mode==='no'?'lc':'ln').focus({preventScroll:true})}});
$('ls').onclick=function(){var n=$('ln').value.trim(),p=$('lp').value.trim(),q=$('lc').value.trim(),b=this;
if(mode!=='no'&&(!n||p.replace(/[^0-9]/g,'').length<7&&!/^@[A-Za-z0-9_]{4,}$/.test(p)||mode==='ask'&&!q)){say(mode==='ask'?${js(L.fillAsk)}:${js(L.fill)},'err');return}
b.disabled=true;say(${js(L.sending)},'');fetch('/api/lead',{method:'POST',headers:{'content-type':'application/json','x-requested-with':'app'},body:JSON.stringify({id:${js(id)},answer:mode,name:mode==='no'?'':n,phone:mode==='no'?'':p,msg:q})}).then(function(r){b.disabled=false;if(r.ok){say(T[mode][2],'ok');$('lead').hidden=true;$('answers').hidden=true}else say(r.status===429?${js(L.many)}:${js(L.failed)},'err')},function(){b.disabled=false;say(${js(L.failed)},'err')})};
document.getElementById('cp').onclick=function(){var b=this,u=location.href,t=b.textContent;function ok(){b.textContent='✅ '+${JSON.stringify(L.copied).replace(/</g, '\\u003c')};setTimeout(function(){b.textContent=t},1800)}if(navigator.clipboard)navigator.clipboard.writeText(u).then(ok,function(){});else{var i=document.createElement('input');i.value=u;document.body.append(i);i.select();document.execCommand('copy');i.remove();ok()}}})()</script></body></html>`;
}

export async function onRequestGet({ params, request, env, waitUntil }) {
  const id = String(params.id || '');
  const h = { 'content-type': 'text/html; charset=utf-8' };
  const nf = msg => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404</title><p style="font:16px system-ui;padding:40px">${msg}</p>`, { status: 404, headers: h });
  if (!env.DB || !/^[a-z0-9]{6,16}$/.test(id)) return nf('404');
  const row = await env.DB.prepare('SELECT doc FROM shares WHERE id = ?1').bind(id).first();
  if (!row) return nf('Ссылка не найдена / Havola topilmadi');
  let doc; try { doc = JSON.parse(row.doc); } catch { return new Response('error', { status: 500 }); }
  const seen = countView(env, request, id, doc); if (waitUntil) waitUntil(seen);
  const last = await env.DB.prepare('SELECT answer, created FROM replies WHERE share = ?1 ORDER BY created DESC LIMIT 1').bind(id).first().catch(() => null);
  return new Response(page(doc, id, new URL(request.url).origin, last), { headers: { ...h, 'cache-control': 'private, no-cache', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'" } });
}
