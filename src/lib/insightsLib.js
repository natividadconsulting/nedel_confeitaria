// Nedel Insights: event checks and the numbers the dashboard shows.
// Pure functions (no file or network access) so the tests can run them directly.

const TYPES = ['visit', 'view', 'box', 'add', 'checkout', 'confirm', 'order'];
const SRC = ['instagram', 'facebook', 'whatsapp', 'google', 'direto', 'outro'];
const ID_RE = /^[a-z0-9-]{1,60}$/;
const SID_RE = /^[a-z0-9]{8,32}$/;
const TZ = 'America/Sao_Paulo';

const str = (v, n = 80) => (typeof v === 'string' ? v.slice(0, n) : undefined);
// One name per product in the dashboard: the cart adds "(sem pelotine)" / "(com pelotine)" to some names
const pname = v => (typeof v === 'string' ? v.replace(/\s*\((sem|com) pelotine\)/i, '').slice(0, 80) : undefined);
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 100) / 100 : undefined);
const id = v => (typeof v === 'string' && ID_RE.test(v) ? v : undefined);

// Keep only the fields we expect, of the type we expect. Anything else is dropped, so a stray
// name or phone number can never be stored. Returns null for an event we don't accept.
function clean(raw, now = new Date()) {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw.t;
  if (!TYPES.includes(t)) return null;
  if (typeof raw.s !== 'string' || !SID_RE.test(raw.s)) return null;
  const e = { t, s: raw.s, at: now.toISOString() };
  if (t === 'visit') {
    e.src = SRC.includes(raw.src) ? raw.src : 'outro';
    e.dev = raw.dev === 'desktop' ? 'desktop' : 'mobile';
  } else if (t === 'view' || t === 'box') {
    e.c = id(raw.c);
    if (t === 'view') { e.p = id(raw.p); e.n = pname(raw.n); if (!e.p) return null; }
    if (!e.c) return null;
  } else if (t === 'add') {
    e.p = id(raw.p); e.c = id(raw.c); e.n = pname(raw.n);
    e.q = num(raw.q, 1, 10000); e.v = num(raw.v, 0, 100000);
    e.loose = raw.loose === true;
    if (!e.p || !e.c || e.q === undefined || e.v === undefined) return null;
  } else if (t === 'confirm') {
    e.v = num(raw.v, 0, 100000);
    if (e.v === undefined) return null;
  } else if (t === 'order') {
    e.v = num(raw.v, 0, 100000);
    e.code = typeof raw.code === 'string' && /^N-[A-Z0-9]{4}$/.test(raw.code) ? raw.code : undefined;
    e.del = raw.del === 'entrega' ? 'entrega' : 'retirada';
    e.pay = ['pix', 'cartao-retirada', 'cartao-entrega'].includes(raw.pay) ? raw.pay : undefined;
    e.lead = num(raw.lead, 0, 365);
    e.dow = num(raw.dow, 0, 6);
    e.hr = num(raw.hr, 0, 23);
    if (!Array.isArray(raw.items) || raw.items.length === 0 || e.v === undefined) return null;
    e.items = raw.items.slice(0, 60).map(i => ({
      p: id(i && i.p), c: id(i && i.c), n: pname(i && i.n), q: num(i && i.q, 1, 10000), v: num(i && i.v, 0, 100000),
      loose: !!(i && i.loose),
    })).filter(i => i.p && i.c && i.q !== undefined && i.v !== undefined);
    if (!e.items.length) return null;
  }
  for (const k of Object.keys(e)) if (e[k] === undefined) delete e[k];
  return e;
}

// Local (Porto Alegre) date parts for an ISO timestamp
function local(iso) {
  const d = new Date(iso);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short',
  }).formatToParts(d).map(p => [p.type, p.value]));
  const dows = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), dow: dows[parts.weekday] };
}

function summarize(events, { days = 30, now = new Date() } = {}) {
  const since = new Date(now.getTime() - days * 86400000);
  const ev = events.filter(e => new Date(e.at) >= since);
  const sessions = t => new Set(ev.filter(e => e.t === t).map(e => e.s));
  const visitS = sessions('visit');
  const orders = ev.filter(e => e.t === 'order');
  const orderS = new Set(orders.map(e => e.s));
  const revenue = orders.reduce((n, o) => n + o.v, 0);

  const funnel = [
    ['Entraram no site', visitS.size],
    ['Abriram um produto', sessions('view').size],
    ['Colocaram no carrinho', sessions('add').size],
    ['Abriram o checkout', sessions('checkout').size],
    ['Confirmaram o pedido', sessions('confirm').size],
    ['Enviaram pelo WhatsApp', orderS.size],
  ].map(([label, n]) => ({ label, n }));

  // Where visitors came from, and how many of them sent an order
  const bySrc = {};
  const srcOf = {};
  for (const e of ev) if (e.t === 'visit') { srcOf[e.s] = e.src; (bySrc[e.src] ||= { visits: 0, orders: 0 }).visits++; }
  for (const s of orderS) if (srcOf[s]) bySrc[srcOf[s]].orders++;
  const dev = { mobile: 0, desktop: 0 };
  for (const e of ev) if (e.t === 'visit') dev[e.dev]++;

  // Products: opened, added, ordered
  const prod = {};
  const P = (p, c, n) => (prod[p] ||= { p, c, n: n || p, views: 0, adds: 0, orders: 0, qty: 0, revenue: 0 });
  for (const e of ev) {
    if (e.t === 'view') { const x = P(e.p, e.c, e.n); x.views++; if (e.n) x.n = e.n; }
    if (e.t === 'add') { const x = P(e.p, e.c, e.n); x.adds++; if (e.n) x.n = e.n; }
  }
  const cat = {};
  let boxQty = 0, looseQty = 0;
  for (const o of orders) for (const i of o.items) {
    const x = P(i.p, i.c, i.n); x.orders++; x.qty += i.q; x.revenue += i.v; if (i.n) x.n = i.n;
    const k = (cat[i.c] ||= { c: i.c, orders: 0, revenue: 0 }); k.orders++; k.revenue += i.v;
    if (i.p.startsWith('caixa-')) boxQty += i.q; else if (i.loose) looseQty += i.q;
  }
  const products = Object.values(prod).map(x => ({ ...x, revenue: Math.round(x.revenue * 100) / 100 }))
    .sort((a, b) => b.revenue - a.revenue || b.adds - a.adds || b.views - a.views);
  // Opened often but rarely added: the menu text or price may be putting people off
  const lookedNotBought = products.filter(x => x.views >= 5 && x.adds / x.views < 0.15).slice(0, 8);

  // When people order (local time) and how far ahead
  const orderDow = Array(7).fill(0), orderHour = Array(24).fill(0), visitHour = Array(24).fill(0), wantDow = Array(7).fill(0);
  const perDay = {};
  for (const e of ev) {
    const l = local(e.at);
    if (e.t === 'visit') { visitHour[l.hour]++; (perDay[l.day] ||= { visits: 0, orders: 0, revenue: 0 }).visits++; }
    if (e.t === 'order') {
      orderDow[l.dow]++; orderHour[l.hour]++;
      const d = (perDay[l.day] ||= { visits: 0, orders: 0, revenue: 0 }); d.orders++; d.revenue += e.v;
      if (e.dow !== undefined) wantDow[e.dow]++;
    }
  }
  const leads = orders.map(o => o.lead).filter(v => v !== undefined).sort((a, b) => a - b);
  const delivery = { retirada: 0, entrega: 0 };
  const pay = {};
  for (const o of orders) { delivery[o.del]++; if (o.pay) pay[o.pay] = (pay[o.pay] || 0) + 1; }

  const daysList = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = local(new Date(now.getTime() - i * 86400000).toISOString()).day;
    daysList.push({ day, ...(perDay[day] || { visits: 0, orders: 0, revenue: 0 }) });
  }

  return {
    days, since: since.toISOString(), firstEvent: events[0] ? events[0].at : null,
    kpi: {
      visits: visitS.size, orders: orders.length, revenue: Math.round(revenue * 100) / 100,
      avgOrder: orders.length ? Math.round((revenue / orders.length) * 100) / 100 : 0,
      conversion: visitS.size ? Math.round((orderS.size / visitS.size) * 1000) / 10 : 0,
      abandoned: sessions('add').size - orderS.size,
    },
    funnel, bySrc, dev, products, lookedNotBought,
    categories: Object.values(cat).sort((a, b) => b.revenue - a.revenue),
    box: { boxQty, looseQty, boxOpens: ev.filter(e => e.t === 'box').length },
    orderDow, orderHour, visitHour, wantDow, perDay: daysList,
    lead: { median: leads.length ? leads[Math.floor(leads.length / 2)] : null, sameOrNext: leads.filter(v => v <= 1).length, n: leads.length },
    delivery, pay,
    recent: [...orders].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 15).map(o => ({ at: o.at, v: o.v, del: o.del, code: o.code, items: o.items.map(i => `${i.q}× ${i.n || i.p}`) })),
  };
}

export { clean, summarize, local, TYPES };
