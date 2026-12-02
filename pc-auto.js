/* Автоподбор сборки под бюджет. Берёт только модели с известной ценой, следит за совместимостью (сокет, память,
   форм-фактор, блок питания, кулер). Внутри одного типа более дорогая модель считается более производительной,
   а бюджет делится между деталями в пропорциях, зависящих от назначения. */
(function () {
  const PURPOSE = {
    office: { gpu: false, ramMin: 8, ssdMin: 250, w: { cpu: .30, mb: .20, ram: .16, ssd: .16, psu: .09, case: .07, cooler: .02 }, ex: { monitor: .30, keyboard: .04, mouse: .02 } },
    gaming: { gpu: true, ramMin: 16, ssdMin: 500, w: { cpu: .18, mb: .10, ram: .09, gpu: .42, ssd: .08, psu: .07, case: .04, cooler: .02 }, ex: { monitor: .22, keyboard: .03, mouse: .02 } },
    work: { gpu: true, ramMin: 32, ssdMin: 1000, w: { cpu: .30, mb: .12, ram: .17, gpu: .24, ssd: .09, psu: .05, case: .02, cooler: .01 }, ex: { monitor: .22, keyboard: .03, mouse: .02 } },
  };
  const gbOf = i => { if (i.gbn) return i.gbn; const m = /([\d.,]+)\s*(ТБ|TB|ГБ|GB)/i.exec(String(i.size || i.gb || '')); return m ? parseFloat(m[1].replace(',', '.')) * (/Т|T/i.test(m[2]) ? 1000 : 1) : 0; };
  const needW = (cpu, gpu) => Math.max(450, Math.ceil(((cpu.p || 95) + (gpu ? gpu.p || 200 : 0) + 80) * 1.3 / 50) * 50);

  /* o: { items, price(id) -> число, budget, purpose, extras, formRank } */
  function build(o) {
    const P = PURPOSE[o.purpose] || PURPOSE.gaming, rank = o.formRank;
    const all = o.items.map(i => ({ i, c: Number(o.price(i.id)) || 0 })).filter(x => x.c > 0);
    const of = (t, f) => all.filter(x => x.i.t === t && (!f || f(x.i)));
    const slots = {
      cpu: of('cpu', i => i.socket && (P.gpu || i.igpu)),
      mb: of('mb', i => i.socket && (i.mem || i.ddr)),
      ram: of('ram', i => i.ddr && (!gbOf(i) || gbOf(i) >= P.ramMin)),
      case: of('case'),
    };
    if (P.gpu) slots.gpu = of('gpu', i => !i.integrated);
    slots.psu = of('psu', i => i.w > 0);
    slots.cooler = of('cooler', i => !i.boxed && i.rating > 0);
    slots.ssd = of('ssd', i => !gbOf(i) || gbOf(i) >= P.ssdMin);
    if (o.extras) ['monitor', 'keyboard', 'mouse'].forEach(t => { slots[t] = of(t); });

    const missing = Object.keys(slots).filter(t => t !== 'cooler' && !slots[t].length);
    if (missing.length) return { ok: false, missing };

    const order = Object.keys(slots), weight = t => P.w[t] || P.ex[t] || .01;
    const cheapest = order.map(t => (t === 'cooler' ? 0 : Math.min(...slots[t].map(x => x.c))));
    const rest = order.map((_, k) => cheapest.slice(k + 1).reduce((a, b) => a + b, 0));
    const coolerBase = slots.cooler.length ? Math.log(Math.min(...slots.cooler.map(x => x.c)) * .4) : 0;

    function fits(t, i, p) {
      if (t === 'mb') return i.socket === p.cpu.socket && (!p.cpu.mem || String(p.cpu.mem).includes(i.mem || i.ddr));
      if (t === 'ram') return i.ddr === (p.mb.mem || p.mb.ddr);
      if (t === 'case') return (rank[i.form || 'ATX'] || 3) >= (rank[p.mb.form || 'ATX'] || 3);
      if (t === 'psu') return i.w >= needW(p.cpu, p.gpu);
      if (t === 'cooler') return i.rating >= (p.cpu.p || 95) * .87;
      return true;
    }
    /* что из уже выбранного ещё влияет на следующие детали */
    function sig(p, k) {
      const left = order.slice(k + 1), s = [];
      if (p.cpu && left.includes('mb')) s.push(p.cpu.socket, p.cpu.mem);
      if (p.mb && left.includes('ram')) s.push(p.mb.mem || p.mb.ddr);
      if (p.mb && left.includes('case')) s.push(p.mb.form);
      if (p.cpu && left.includes('psu')) s.push(p.gpu ? needW(p.cpu, p.gpu) : p.cpu.p);
      if (p.cpu && left.includes('cooler')) s.push(p.cpu.p, !!p.cpu.nocool);
      return s.join('|');
    }
    /* перебор слот за слотом: в каждой «корзине» стоимости остаётся только лучший вариант */
    function search(budget, cheap) {
      const step = cheap ? 0 : budget / 240;
      let states = [{ cost: 0, score: 0, pick: {}, ids: [] }];
      for (let k = 0; k < order.length; k++) {
        const t = order[k], best = new Map();
        for (const s of states) {
          let opts = slots[t].filter(x => fits(t, x.i, s.pick));
          if (t === 'cooler' && !s.pick.cpu.nocool) opts = [{ i: null, c: 0 }, ...opts];
          for (const x of opts) {
            const cost = s.cost + x.c; if (cost + rest[k] > budget + 1e-9) continue;
            const score = cheap ? -cost : s.score + weight(t) * (x.i ? Math.log(x.c) : coolerBase);
            const pick = x.i ? Object.assign({}, s.pick, { [t]: x.i }) : s.pick;
            const key = (cheap ? '' : Math.floor(cost / step)) + '#' + sig(pick, k), old = best.get(key);
            if (!old || score > old.score || (score === old.score && cost < old.cost)) best.set(key, { cost, score, pick, ids: x.i ? [...s.ids, x.i.id] : s.ids });
          }
        }
        states = [...best.values()];
        if (!states.length) return null;
      }
      return states.reduce((a, b) => (b.score > a.score ? b : a));
    }

    const r = o.budget > 0 ? search(o.budget, false) : null;
    if (r) {
      if (!P.gpu && o.items.some(i => i.id === 'gpu-integrated')) r.ids.push('gpu-integrated');
      return { ok: true, ids: r.ids, total: r.cost };
    }
    const m = search(Infinity, true);
    return m ? { ok: false, min: m.cost } : { ok: false, incompatible: true };
  }

  window.PCAuto = { build, PURPOSE };
})();
