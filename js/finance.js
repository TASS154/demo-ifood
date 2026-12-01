// Cálculos financeiros (F06/F07/F09 do contrato). Funções puras.
//
// Definições usadas em todo o sistema:
//   Faturamento  = itens vendidos − desconto bancado pela loja
//                  (taxa de entrega fica de fora: repassa ao motoboy/plataforma)
//   CMV          = Σ custo unitário × quantidade (custo gravado na hora da venda)
//   Taxas        = comissão da plataforma + taxa de pagamento online
//   Lucro bruto  = Faturamento − CMV − Taxas
//   Gastos fixos = gastos mensais rateados pelos dias do período
//   Lucro líquido= Lucro bruto − Gastos fixos
// Pedidos cancelados não entram em nada.

export const DAY = 86400e3;

export function startOfDay(t) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
export function addDays(t, n) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
}
export function startOfWeek(t) {
  const d = new Date(startOfDay(t));
  const offset = (d.getDay() + 6) % 7; // semana começa na segunda
  return addDays(d.getTime(), -offset);
}
export function startOfMonth(t) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
export function addMonths(t, n) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime();
}
export function monthKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export function daysInMonth(t) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

/** Intervalo [start, end) do período que contém `anchor`. */
export function periodRange(kind, anchor) {
  if (kind === "dia") { const s = startOfDay(anchor); return { start: s, end: addDays(s, 1) }; }
  if (kind === "semana") { const s = startOfWeek(anchor); return { start: s, end: addDays(s, 7) }; }
  const s = startOfMonth(anchor);
  return { start: s, end: addMonths(s, 1) };
}

export function shiftPeriod(kind, anchor, dir) {
  if (kind === "dia") return addDays(anchor, dir);
  if (kind === "semana") return addDays(anchor, 7 * dir);
  return addMonths(anchor, dir);
}

export function feesFor(order, cfg) {
  if (order.fees) return order.fees;
  const c = cfg[order.platform] || { commission: 0, paymentFee: 0 };
  const base = order.itemsTotal - order.discount;
  const commission = base * (c.commission || 0);
  const payment = order.payment.online ? (base + order.deliveryFee) * (c.paymentFee || 0) : 0;
  return { commission, payment, other: 0 };
}

export function orderMetrics(order, cfg) {
  const revenue = order.itemsTotal - order.discount;
  let cogs = 0;
  let missing = 0;
  for (const it of order.items) {
    if (it.unitCost == null) missing += it.qty;
    else cogs += it.unitCost * it.qty;
  }
  const f = feesFor(order, cfg);
  const fees = f.commission + f.payment + (f.other || 0);
  return { revenue, cogs, fees, feeParts: f, profit: revenue - cogs - fees, missing };
}

function blank() {
  return { orders: 0, revenue: 0, cogs: 0, fees: 0, commission: 0, paymentFees: 0, profit: 0, delivery: 0, missingItems: 0, cancelled: 0, cancelledValue: 0 };
}

function add(acc, m, order) {
  acc.orders += 1;
  acc.revenue += m.revenue;
  acc.cogs += m.cogs;
  acc.fees += m.fees;
  acc.commission += m.feeParts.commission;
  acc.paymentFees += m.feeParts.payment;
  acc.profit += m.profit;
  acc.delivery += order.deliveryFee;
  acc.missingItems += m.missing;
}

export function summarize(orders, cfg) {
  const total = blank();
  const byPlatform = { ifood: blank(), anota: blank() };
  const byPayment = {};
  const byProduct = new Map();
  for (const o of orders) {
    if (o.status === "cancelado") {
      total.cancelled += 1;
      total.cancelledValue += o.itemsTotal;
      byPlatform[o.platform].cancelled += 1;
      continue;
    }
    const m = orderMetrics(o, cfg);
    add(total, m, o);
    add(byPlatform[o.platform], m, o);
    const pk = o.payment.method;
    byPayment[pk] = byPayment[pk] || { method: pk, orders: 0, value: 0, online: 0 };
    byPayment[pk].orders += 1;
    byPayment[pk].value += o.itemsTotal - o.discount + o.deliveryFee;
    if (o.payment.online) byPayment[pk].online += 1;

    // rateia o desconto do pedido entre os itens, proporcional ao valor
    const share = o.itemsTotal > 0 ? (o.itemsTotal - o.discount) / o.itemsTotal : 1;
    for (const it of o.items) {
      const key = it.productId || `?${it.name}`;
      if (!byProduct.has(key)) byProduct.set(key, { key, productId: it.productId, name: it.name, qty: 0, revenue: 0, cogs: 0, missing: 0, ifood: 0, anota: 0 });
      const row = byProduct.get(key);
      row.qty += it.qty;
      row[o.platform] += it.qty;
      row.revenue += it.unitPrice * it.qty * share;
      if (it.unitCost == null) row.missing += it.qty;
      else row.cogs += it.unitCost * it.qty;
    }
  }
  total.ticket = total.orders ? total.revenue / total.orders : 0;
  for (const p of Object.values(byPlatform)) p.ticket = p.orders ? p.revenue / p.orders : 0;
  return {
    total,
    byPlatform,
    byPayment: Object.values(byPayment).sort((a, b) => b.value - a.value),
    byProduct: [...byProduct.values()].sort((a, b) => b.revenue - a.revenue)
  };
}

/** Gastos mensais rateados pelos dias de [start, end). */
export function expensesInRange(expenses, start, end) {
  let total = 0;
  const byCategory = {};
  let t = start;
  while (t < end) {
    const mStart = startOfMonth(t);
    const mEnd = addMonths(mStart, 1);
    const segEnd = Math.min(end, mEnd);
    const days = Math.round((segEnd - t) / DAY);
    const frac = days / daysInMonth(mStart);
    const key = monthKey(mStart);
    for (const e of expenses) {
      if (e.month !== key) continue;
      const v = e.amount * frac;
      total += v;
      byCategory[e.category] = (byCategory[e.category] || 0) + v;
    }
    t = segEnd;
  }
  return { total, byCategory };
}

/** Quebra o período em barras: horas (dia) ou dias (semana/mês). */
export function buckets(kind, range, orders, cfg) {
  const list = [];
  if (kind === "dia") {
    for (let h = 10; h < 24; h++) {
      list.push({ start: range.start + h * 3600e3, end: range.start + (h + 1) * 3600e3, label: `${h}h` });
    }
  } else {
    for (let t = range.start; t < range.end; t = addDays(t, 1)) {
      const d = new Date(t);
      list.push({
        start: t,
        end: addDays(t, 1),
        label: kind === "semana"
          ? d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")
          : String(d.getDate())
      });
    }
  }
  let i = 0;
  const sorted = [...orders].sort((a, b) => a.createdAt - b.createdAt);
  for (const b of list) {
    b.ifood = 0; b.anota = 0; b.profit = 0; b.orders = 0; b.cogs = 0; b.fees = 0;
  }
  for (const o of sorted) {
    if (o.status === "cancelado") continue;
    while (i < list.length && o.createdAt >= list[i].end) i++;
    if (i >= list.length) break;
    if (o.createdAt < list[i].start) continue;
    const m = orderMetrics(o, cfg);
    const b = list[i];
    b[o.platform] += m.revenue;
    b.profit += m.profit;
    b.cogs += m.cogs;
    b.fees += m.fees;
    b.orders += 1;
  }
  return list;
}
