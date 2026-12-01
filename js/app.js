import * as store from "./store.js";
import { PLATFORMS, PAYMENT_LABELS } from "./integrations/index.js";
import { CATEGORIES } from "./catalog.js";
import { EXPENSE_CATEGORIES } from "./catalog.js";
import {
  periodRange, shiftPeriod, summarize, expensesInRange, buckets, orderMetrics,
  startOfDay, addDays, startOfMonth, addMonths, monthKey, daysInMonth
} from "./finance.js";
import { barChart } from "./charts.js";

// ---------- utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const moneyFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const pctFmt = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const money = (n) => moneyFmt.format(Number.isFinite(n) ? n : 0);
const pct = (n) => (n == null || !Number.isFinite(n) ? "—" : pctFmt.format(n));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clock = (t) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const sign = (n) => (n >= 0 ? "pos" : "neg");
function parseMoney(v) {
  const s = String(v ?? "").trim().replace(/\s|R\$/gi, "");
  if (!s) return NaN;
  if (s.includes(",") && s.includes(".")) return Number(s.replace(/\./g, "").replace(",", "."));
  return Number(s.replace(",", "."));
}
const br = (n) => (n == null || !Number.isFinite(n) ? "" : n.toFixed(2).replace(".", ","));
const SERIES = {
  ifood: { key: "ifood", label: "iFood", color: "var(--ifood)" },
  anota: { key: "anota", label: "Anota AI", color: "var(--anota)" }
};

let toastTimer;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}

// ---------- estado da tela ----------
const ui = {
  tab: "painel",
  kind: "dia",           // dia | semana | mes
  anchor: Date.now(),
  platform: "all",       // filtro de pedidos
  payment: "all",
  showOrders: 60,
  search: "",
  category: "all",
  expMonth: startOfMonth(Date.now()),
  flash: null
};

const cfg = () => store.get().config.fees;

function periodLabel(kind, anchor) {
  const r = periodRange(kind, anchor);
  const today = startOfDay(Date.now());
  if (kind === "dia") {
    if (r.start === today) return "Hoje";
    if (r.start === addDays(today, -1)) return "Ontem";
    return new Date(r.start).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
  }
  if (kind === "semana") {
    const a = new Date(r.start);
    const b = new Date(addDays(r.end, -1));
    const f = (d) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
    return `${f(a)} – ${f(b)}`;
  }
  const s = new Date(r.start).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Fim efetivo do período: não conta o futuro (rateio e comparação justos). */
function effectiveEnd(range) {
  return Math.min(range.end, addDays(startOfDay(Date.now()), 1));
}

function periodData(kind, anchor) {
  const range = periodRange(kind, anchor);
  const end = effectiveEnd(range);
  const orders = store.ordersBetween(range.start, range.end);
  const sum = summarize(orders, cfg());
  const exp = expensesInRange(store.get().expenses, range.start, Math.max(end, range.start));
  return { range, orders, sum, exp, net: sum.total.profit - exp.total };
}

function previousComparable(kind, anchor) {
  const cur = periodRange(kind, anchor);
  const now = Date.now();
  const prevAnchor = shiftPeriod(kind, anchor, -1);
  const prev = periodRange(kind, prevAnchor);
  if (now >= cur.start && now < cur.end) {
    // período em andamento: compara com o mesmo ponto do período anterior
    const elapsed = now - cur.start;
    const cut = prev.start + elapsed;
    const orders = store.ordersBetween(prev.start, cut);
    const sum = summarize(orders, cfg());
    const exp = expensesInRange(store.get().expenses, prev.start, addDays(startOfDay(cut), 1));
    return { sum, net: sum.total.profit - exp.total, partial: true };
  }
  const d = periodData(kind, prevAnchor);
  return { sum: d.sum, net: d.net, partial: false };
}

function delta(cur, prev, asMoney = false) {
  if (!prev) return "";
  if (asMoney || prev < 0 || cur < 0) {
    // com valor negativo, % engana: mostra a diferença em reais
    const d = cur - prev;
    return `<span class="delta ${d >= 0 ? "up" : "down"}">${d >= 0 ? "▲" : "▼"} ${money(Math.abs(d))}</span>`;
  }
  const diff = (cur - prev) / Math.abs(prev);
  if (!Number.isFinite(diff)) return "";
  const up = diff >= 0;
  return `<span class="delta ${up ? "up" : "down"}">${up ? "▲" : "▼"} ${pctFmt.format(Math.abs(diff))}</span>`;
}

// ---------- barra de período (compartilhada) ----------
function periodBar() {
  const isCurrent = periodRange(ui.kind, ui.anchor).end > Date.now();
  return `<div class="periodbar">
    <div class="seg" role="group" aria-label="Período">
      ${[["dia", "Dia"], ["semana", "Semana"], ["mes", "Mês"]].map(([k, l]) =>
        `<button type="button" data-kind="${k}" aria-pressed="${ui.kind === k}">${l}</button>`).join("")}
    </div>
    <div class="stepper">
      <button type="button" data-step="-1" aria-label="Período anterior">‹</button>
      <button type="button" data-step="1" aria-label="Próximo período" ${isCurrent ? "disabled" : ""}>›</button>
    </div>
    <span class="period-label">${esc(periodLabel(ui.kind, ui.anchor))}</span>
    ${isCurrent ? "" : `<button type="button" class="btn ghost sm" data-today>Voltar para hoje</button>`}
  </div>`;
}

// ---------- PAINEL ----------
function renderPainel(view) {
  const d = periodData(ui.kind, ui.anchor);
  const prev = previousComparable(ui.kind, ui.anchor);
  const t = d.sum.total;
  const fat = t.revenue;
  const kindWord = { dia: "dia", semana: "semana", mes: "mês" }[ui.kind];
  const cmpWord = prev.partial ? `vs mesmo horário ${ui.kind === "dia" ? "de ontem" : ui.kind === "semana" ? "da semana passada" : "do mês passado"}` : `vs ${kindWord} anterior`;

  const parts = [
    ["Custo dos produtos", t.cogs, "var(--cogs)"],
    ["Taxas das plataformas", t.fees, "var(--fees)"],
    ["Gastos fixos (rateio)", d.exp.total, "var(--exp)"],
    ["Lucro líquido", Math.max(0, d.net), "var(--profit)"]
  ];
  const flowBase = Math.max(fat, parts.reduce((s, p) => s + p[1], 0)) || 1;

  view.innerHTML = `
    ${periodBar()}
    ${!t.orders && ui.kind === "dia" && d.range.end > Date.now() ? `<div class="notice"><b>Nenhum pedido hoje ainda.</b> A loja abre às 11h; os pedidos entram aqui sozinhos conforme chegam. <button class="linkish" data-step="-1">Ver ontem</button></div>` : ""}
    ${t.missingItems ? `<div class="notice"><b>${t.missingItems} ${t.missingItems === 1 ? "item vendido está" : "itens vendidos estão"} sem custo cadastrado</b> — ficam fora do custo e o lucro aparece maior do que é. <button class="linkish" data-goto="cardapio">Resolver no Cardápio</button></div>` : ""}
    <section class="kpis" aria-label="Resumo do período">
      <article class="kpi hero ${d.net < 0 ? "loss" : ""}">
        <span>Lucro líquido · ${kindWord}</span>
        <strong>${money(d.net)}</strong>
        <em>${delta(d.net, prev.net)} ${cmpWord}</em>
      </article>
      <article class="kpi">
        <span>Faturamento</span>
        <strong>${money(fat)}</strong>
        <em>${delta(fat, prev.sum.total.revenue)} ${t.orders} pedidos</em>
      </article>
      <article class="kpi">
        <span>Ticket médio</span>
        <strong>${money(t.ticket)}</strong>
        <em>${delta(t.ticket, prev.sum.total.ticket)} por pedido</em>
      </article>
      <article class="kpi">
        <span>Custos + taxas</span>
        <strong>${money(t.cogs + t.fees)}</strong>
        <em>CMV ${pct(fat ? t.cogs / fat : null)} · taxas ${pct(fat ? t.fees / fat : null)}</em>
      </article>
      <article class="kpi">
        <span>Gastos fixos</span>
        <strong>${money(d.exp.total)}</strong>
        <em>rateio ${ui.kind === "mes" ? "do mês" : "dos dias"}${d.range.end > Date.now() ? " até hoje" : ""}</em>
      </article>
    </section>

    <section class="panel" style="margin-bottom:14px">
      <div class="panel-head">
        <div><h2>Para onde vai cada real faturado</h2>
        <p>${fat ? `De ${money(fat)} faturados no período` : "Sem vendas no período"}</p></div>
      </div>
      <div class="flow" role="img" aria-label="Divisão do faturamento">
        ${parts.map(([l, v, c]) => v > 0 ? `<div style="flex:${v / flowBase};background:${c}" title="${l}: ${money(v)}"></div>` : "").join("")}
      </div>
      <div class="flow-legend">
        ${parts.map(([l, v, c]) => `<span><i style="background:${c}"></i>${l} <b>${money(l === "Lucro líquido" ? d.net : v)}</b> <span class="muted">${pct(fat ? (l === "Lucro líquido" ? d.net : v) / fat : null)}</span></span>`).join("")}
      </div>
    </section>

    <div class="grid two" style="margin-bottom:14px">
      <section class="panel">
        <div class="panel-head">
          <div><h2>Faturamento por ${ui.kind === "dia" ? "hora" : "dia"}</h2><p>Por plataforma</p></div>
          <div class="legend"><span><i style="background:var(--ifood)"></i>iFood</span><span><i style="background:var(--anota)"></i>Anota AI</span></div>
        </div>
        <div class="chart" id="chart-revenue"></div>
      </section>
      <section class="panel">
        <div class="panel-head">
          <div><h2>${ui.kind === "dia" ? "Lucro bruto por hora" : "Lucro líquido por dia"}</h2>
          <p>${ui.kind === "dia" ? "Faturamento − custo − taxas" : "Já descontado o rateio diário dos gastos fixos"}</p></div>
        </div>
        <div class="chart" id="chart-profit"></div>
      </section>
    </div>

    <div class="grid main-side" style="margin-bottom:14px">
      <section class="panel">
        <div class="panel-head"><div><h2>iFood × Anota AI</h2><p>Quanto cada canal deixa de lucro, depois de custo e taxas</p></div></div>
        ${versus(d.sum)}
      </section>
      <section class="panel">
        <div class="panel-head"><div><h2>Formas de pagamento</h2><p>Total recebido dos clientes, com entrega</p></div></div>
        ${payments(d.sum)}
      </section>
    </div>

    <section class="panel" style="margin-bottom:14px">
      <div class="panel-head"><div><h2>Produtos mais vendidos</h2><p>No período, com lucro por item (antes das taxas)</p></div></div>
      ${productTable(d.sum.byProduct)}
    </section>

    ${ui.kind === "mes" ? `<section class="panel"><div class="panel-head"><div><h2>Resumo mensal</h2><p>Todos os meses com vendas registradas</p></div></div>${monthlySummary()}</section>` : ""}
  `;

  // gráficos
  const bk = buckets(ui.kind, d.range, d.orders, cfg());
  const now = Date.now();
  const expDay = (b) => {
    const m = store.get().expenses.filter((e) => e.month === monthKey(b.start)).reduce((s, e) => s + e.amount, 0);
    return m / daysInMonth(b.start);
  };
  for (const b of bk) {
    b.future = b.start > now;
    b.net = ui.kind === "dia" ? b.profit : (b.future ? 0 : b.profit - expDay(b));
    b.rev = b.ifood + b.anota;
  }
  const fullLabel = (b) => ui.kind === "dia"
    ? `${clock(b.start)}–${clock(b.end)}`
    : new Date(b.start).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" });
  barChart($("#chart-revenue"), {
    data: bk,
    series: [SERIES.ifood, SERIES.anota],
    format: money,
    ariaLabel: "Faturamento por plataforma",
    tip: (b) => `<b>${fullLabel(b)}</b>
      <div class="row"><span><i style="background:var(--ifood)"></i>iFood</span>${money(b.ifood)}</div>
      <div class="row"><span><i style="background:var(--anota)"></i>Anota AI</span>${money(b.anota)}</div>
      <div class="row"><span>Total · ${b.orders} ped.</span>${money(b.rev)}</div>`
  });
  barChart($("#chart-profit"), {
    data: bk,
    series: [{ key: "net", label: "Lucro", color: "var(--profit)" }],
    negColor: "var(--loss)",
    format: money,
    ariaLabel: "Lucro por período",
    tip: (b) => `<b>${fullLabel(b)}</b>
      <div class="row"><span>Faturamento</span>${money(b.rev)}</div>
      <div class="row"><span>Custo + taxas</span>−${money(b.cogs + b.fees)}</div>
      ${ui.kind === "dia" ? "" : `<div class="row"><span>Gastos fixos</span>−${money(b.future ? 0 : expDay(b))}</div>`}
      <div class="row"><span>Lucro</span>${money(b.net)}</div>`
  });
}

function versus(sum) {
  const p = sum.byPlatform;
  const total = (p.ifood.revenue + p.anota.revenue) || 1;
  return `<div class="share" style="display:flex;gap:2px;height:10px;border-radius:5px;overflow:hidden;margin-bottom:10px">
      <div style="flex:${p.ifood.revenue / total};background:var(--ifood)"></div>
      <div style="flex:${p.anota.revenue / total};background:var(--anota)"></div>
    </div>
    <div class="versus">
    ${["ifood", "anota"].map((k) => {
      const x = p[k];
      const margin = x.revenue ? x.profit / x.revenue : null;
      return `<div class="card">
        <header><span class="mark ${k}">${PLATFORMS[k].label}</span><span class="muted small">${pct(x.revenue / total)} do faturamento</span></header>
        <dl>
          <dt>Faturamento</dt><dd>${money(x.revenue)}</dd>
          <dt>Pedidos · ticket</dt><dd>${x.orders} · ${money(x.ticket)}</dd>
          <dt>Custo dos produtos</dt><dd>−${money(x.cogs)}</dd>
          <dt>Comissão</dt><dd>−${money(x.commission)}</dd>
          <dt>Taxa pgto. online</dt><dd>−${money(x.paymentFees)}</dd>
          <dt>Lucro bruto</dt><dd class="big ${sign(x.profit)}">${money(x.profit)}</dd>
          <dt>Margem</dt><dd>${pct(margin)}</dd>
          ${x.cancelled ? `<dt>Cancelados</dt><dd>${x.cancelled}</dd>` : ""}
        </dl>
      </div>`;
    }).join("")}
  </div>`;
}

function payments(sum) {
  const list = sum.byPayment;
  if (!list.length) return `<div class="empty">Sem pedidos no período.</div>`;
  const total = list.reduce((s, x) => s + x.value, 0) || 1;
  return `<div class="hbars">${list.map((x) => `
    <div>
      <div class="hbar-top"><span>${PAYMENT_LABELS[x.method] || x.method}</span><b>${money(x.value)} <span class="muted">· ${pct(x.value / total)}</span></b></div>
      <div class="hbar-track"><div style="width:${(x.value / total) * 100}%"></div></div>
      <div class="hbar-sub">${x.orders} pedidos${x.online ? ` · ${x.online} pagos online` : " · pagos na entrega"}</div>
    </div>`).join("")}</div>`;
}

function productTable(rows) {
  if (!rows.length) return `<div class="empty">Sem vendas no período.</div>`;
  const top = rows.slice(0, 12);
  return `<div class="scroll"><table>
    <thead><tr><th>Produto</th><th class="num">Qtd</th><th class="num hide-sm">iFood</th><th class="num hide-sm">Anota</th><th class="num">Faturamento</th><th class="num">Custo</th><th class="num">Lucro</th></tr></thead>
    <tbody>${top.map((r) => {
      const profit = r.missing ? null : r.revenue - r.cogs;
      return `<tr class="${r.missing ? "warnrow" : ""}">
        <td>${esc(r.name)}${r.missing ? `<span class="cell-sub">sem custo cadastrado</span>` : ""}</td>
        <td class="num">${r.qty}</td><td class="num hide-sm">${r.ifood}</td><td class="num hide-sm">${r.anota}</td>
        <td class="num">${money(r.revenue)}</td>
        <td class="num">${r.missing ? "—" : money(r.cogs)}</td>
        <td class="num ${profit == null ? "" : sign(profit)}">${profit == null ? "—" : money(profit)}</td>
      </tr>`;
    }).join("")}</tbody>
  </table></div>${rows.length > top.length ? `<p class="muted small">+ ${rows.length - top.length} produtos com menos vendas.</p>` : ""}`;
}

function monthRows() {
  const orders = store.allOrders();
  if (!orders.length) return [];
  const first = startOfMonth(Math.min(...orders.map((o) => o.createdAt)));
  const rows = [];
  for (let m = startOfMonth(Date.now()); m >= first; m = addMonths(m, -1)) {
    const end = addMonths(m, 1);
    const s = summarize(store.ordersBetween(m, end), cfg()).total;
    const exp = store.get().expenses.filter((e) => e.month === monthKey(m)).reduce((a, e) => a + e.amount, 0);
    rows.push({ m, ...s, exp, net: s.profit - exp, partial: end > Date.now() });
  }
  return rows;
}

function monthlySummary() {
  const rows = monthRows();
  if (!rows.length) return `<div class="empty">Sem meses com dados.</div>`;
  return `<div class="scroll"><table>
    <thead><tr><th>Mês</th><th class="num">Pedidos</th><th class="num">Faturamento</th><th class="num">Custos</th><th class="num">Taxas</th><th class="num">Gastos</th><th class="num">Lucro líquido</th><th class="num">Margem</th></tr></thead>
    <tbody>${rows.map((r) => `<tr>
      <td>${new Date(r.m).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}${r.partial ? `<span class="cell-sub">em andamento · gastos do mês inteiro</span>` : ""}</td>
      <td class="num">${r.orders}</td><td class="num">${money(r.revenue)}</td><td class="num">${money(r.cogs)}</td>
      <td class="num">${money(r.fees)}</td><td class="num">${money(r.exp)}</td>
      <td class="num ${sign(r.net)}"><b>${money(r.net)}</b></td><td class="num">${pct(r.revenue ? r.net / r.revenue : null)}</td>
    </tr>`).join("")}</tbody>
  </table></div>`;
}

// ---------- PEDIDOS ----------
function renderPedidos(view) {
  const range = periodRange(ui.kind, ui.anchor);
  let orders = store.ordersBetween(range.start, range.end).sort((a, b) => b.createdAt - a.createdAt);
  if (ui.platform !== "all") orders = orders.filter((o) => o.platform === ui.platform);
  if (ui.payment !== "all") orders = orders.filter((o) => o.payment.method === ui.payment);
  const s = summarize(orders, cfg()).total;
  const shown = orders.slice(0, ui.showOrders);
  const demo = store.get().config.mode === "demo";

  view.innerHTML = `
    ${periodBar()}
    <section class="panel">
      <div class="panel-head">
        <div><h2>${orders.length} pedidos</h2><p>Faturamento ${money(s.revenue)} · lucro bruto <b class="${sign(s.profit)}">${money(s.profit)}</b>${s.cancelled ? ` · ${s.cancelled} cancelados` : ""}</p></div>
        ${demo ? `<div class="toolbar"><span class="muted small">Simular venda:</span>
          <button class="btn sm ifood" data-sim="ifood">+ iFood</button>
          <button class="btn sm anota" data-sim="anota">+ Anota AI</button></div>` : ""}
      </div>
      <div class="toolbar" style="margin-bottom:12px">
        <div class="seg" role="group" aria-label="Plataforma">
          ${[["all", "Todos"], ["ifood", "iFood"], ["anota", "Anota AI"]].map(([k, l]) => `<button type="button" data-platform="${k}" aria-pressed="${ui.platform === k}">${l}</button>`).join("")}
        </div>
        <select data-payment aria-label="Forma de pagamento">
          <option value="all">Todas as formas</option>
          ${Object.entries(PAYMENT_LABELS).map(([k, l]) => `<option value="${k}" ${ui.payment === k ? "selected" : ""}>${l}</option>`).join("")}
        </select>
      </div>
      <div class="orders">
        ${shown.length ? shown.map(orderCard).join("") : `<div class="empty">Nenhum pedido neste período e filtro.</div>`}
      </div>
      ${orders.length > shown.length ? `<p style="text-align:center"><button class="btn ghost sm" data-more>Mostrar mais ${Math.min(60, orders.length - shown.length)}</button></p>` : ""}
    </section>`;
}

function orderCard(o) {
  const m = orderMetrics(o, cfg());
  const cancel = o.status === "cancelado";
  const names = o.items.map((i) => `${i.qty}× ${i.name}`).join(", ");
  const sameDay = startOfDay(o.createdAt) === startOfDay(Date.now());
  const when = sameDay ? clock(o.createdAt) : new Date(o.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return `<details class="order ${cancel ? "cancel" : ""} ${m.missing ? "warn" : ""} ${ui.flash === o.id ? "new" : ""}">
    <summary>
      <span class="mark ${o.platform}">${PLATFORMS[o.platform].label}</span>
      <span class="what">${esc(names)}</span>
      <span class="when">${when} · ${esc(o.code)} · ${PAYMENT_LABELS[o.payment.method]}${o.payment.online ? " online" : ""}</span>
      <span class="val">${cancel ? "<s>" : ""}${money(m.revenue)}${cancel ? "</s>" : ""}<small class="${cancel ? "muted" : sign(m.profit)}">${cancel ? "cancelado" : m.missing ? "lucro parcial" : `lucro ${money(m.profit)}`}</small></span>
    </summary>
    <div class="body">
      <div class="scroll"><table>
        <thead><tr><th>Item</th><th class="num">Qtd</th><th class="num">Preço</th><th class="num">Custo</th><th class="num">Lucro</th></tr></thead>
        <tbody>${o.items.map((i) => `<tr>
          <td>${esc(i.name)}${i.productId ? "" : `<span class="cell-sub" style="color:var(--amber-ink)">não reconhecido — vincule no Cardápio</span>`}</td>
          <td class="num">${i.qty}</td><td class="num">${money(i.unitPrice)}</td>
          <td class="num">${i.unitCost == null ? "—" : money(i.unitCost * i.qty)}</td>
          <td class="num">${i.unitCost == null ? "—" : money((i.unitPrice - i.unitCost) * i.qty)}</td></tr>`).join("")}</tbody>
      </table></div>
      <table style="margin-top:6px"><tbody>
        <tr><td>Itens</td><td class="num">${money(o.itemsTotal)}</td></tr>
        ${o.discount ? `<tr><td>Desconto (loja)</td><td class="num">−${money(o.discount)}</td></tr>` : ""}
        <tr><td>Custo dos produtos</td><td class="num">−${money(m.cogs)}</td></tr>
        <tr><td>Comissão ${PLATFORMS[o.platform].label}</td><td class="num">−${money(m.feeParts.commission)}</td></tr>
        ${m.feeParts.payment ? `<tr><td>Taxa pagamento online</td><td class="num">−${money(m.feeParts.payment)}</td></tr>` : ""}
        <tr><td><b>Lucro do pedido</b></td><td class="num ${sign(m.profit)}"><b>${money(m.profit)}</b></td></tr>
        <tr><td class="muted">Taxa de entrega (fora do faturamento)</td><td class="num muted">${money(o.deliveryFee)}</td></tr>
        <tr><td class="muted">Cliente pagou</td><td class="num muted">${money(o.total)}</td></tr>
      </tbody></table>
    </div>
  </details>`;
}

// ---------- CARDÁPIO ----------
function unitResult(p, platform) {
  const price = p.prices[platform];
  if (price == null || !Number.isFinite(price)) return null;
  const fee = cfg()[platform].commission || 0;
  const profit = price * (1 - fee) - p.cost;
  return { price, profit, margin: price ? profit / price : null };
}

function renderCardapio(view) {
  const st = store.get();
  const unmatched = store.unmatchedItems();
  const since = addDays(startOfDay(Date.now()), -29);
  const sold = summarize(store.ordersBetween(since, Date.now() + 1), cfg()).byProduct;
  const soldBy = new Map(sold.map((r) => [r.productId, r.qty]));
  const q = ui.search.trim().toLowerCase();
  const products = st.products.filter((p) =>
    (ui.category === "all" || p.category === ui.category) && (!q || p.name.toLowerCase().includes(q)));
  const cats = [...new Set([...CATEGORIES, ...st.products.map((p) => p.category)])];
  const both = st.products.filter((p) => p.active.ifood && p.active.anota).length;
  const onlyIfood = st.products.filter((p) => p.active.ifood && !p.active.anota).length;
  const onlyAnota = st.products.filter((p) => !p.active.ifood && p.active.anota).length;
  const samePrice = st.products.filter((p) => p.active.ifood && p.active.anota && p.prices.ifood === p.prices.anota).length;
  const anyExampleCost = st.products.some((p) => p.costIsExample);
  const options = [...st.products].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
    .map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("");

  view.innerHTML = `
    ${unmatched.length ? `<div class="notice">
      <b>${unmatched.length} ${unmatched.length === 1 ? "item chegou" : "itens chegaram"} em pedidos e não ${unmatched.length === 1 ? "está ligado" : "estão ligados"} a nenhum produto.</b>
      Sem isso o custo não é aplicado. Vincule a um produto existente ou cadastre.
      ${unmatched.map((u) => `<div class="row">
        <span class="mark ${u.platform}">${PLATFORMS[u.platform].label}</span>
        <b>${esc(u.name)}</b> <span class="muted">${money(u.price)} · ${u.qty} vendidos${u.ext ? ` · código ${esc(u.ext)}` : ""}</span>
        <select data-link="${esc(u.key)}" aria-label="Vincular ${esc(u.name)}"><option value="">Vincular a…</option>${options}</select>
        <button class="btn sm" data-create='${esc(JSON.stringify({ name: u.name, platform: u.platform, price: u.price, ext: u.ext }))}'>Cadastrar produto</button>
      </div>`).join("")}
    </div>` : ""}
    <section class="panel">
      <div class="panel-head">
        <div><h2>Cardápio · ${st.products.length} itens</h2>
        <p>Preço por plataforma e custo unitário. O custo é aplicado automaticamente a cada venda.
        Lucro por unidade já descontada a comissão de cada plataforma.</p></div>
        <button class="btn" data-new>+ Novo produto</button>
      </div>
      <p class="small muted" style="margin:0 0 10px">
        ${both} nos dois · ${onlyIfood} só no iFood · ${onlyAnota} só no Anota AI${samePrice ? ` · ${samePrice} de ${both} com o mesmo preço nas duas — no iFood sobra menos por causa da comissão` : ""}
        ${anyExampleCost ? `<br><span class="tag est">exemplo</span> custo de exemplo — trocar pelo custo real.` : ""}</p>
      <div class="toolbar" style="margin-bottom:10px">
        <input type="search" placeholder="Buscar item" value="${esc(ui.search)}" data-search aria-label="Buscar item" />
        <select data-category aria-label="Categoria">
          <option value="all">Todas as categorias</option>
          ${cats.map((c) => `<option ${ui.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
        </select>
      </div>
      <div class="scroll"><table>
        <thead><tr>
          <th>Item</th><th class="num">Custo</th>
          <th class="num"><span class="mark ifood">iFood</span></th><th class="num">Lucro/un</th>
          <th class="num"><span class="mark anota">Anota AI</span></th><th class="num">Lucro/un</th>
          <th class="num hide-sm">Vendidos 30d</th><th></th>
        </tr></thead>
        <tbody>
        ${cats.map((c) => {
          const rows = products.filter((p) => p.category === c);
          if (!rows.length) return "";
          return `<tr><td colspan="8" style="padding-top:14px"><b>${esc(c)}</b></td></tr>` + rows.map((p) => {
            const ri = unitResult(p, "ifood");
            const ra = unitResult(p, "anota");
            const cell = (r, plat) => !p.active[plat] || !r
              ? `<td class="num muted">não vende</td><td></td>`
              : `<td class="num">${money(r.price)}</td>
                 <td class="num ${sign(r.profit)}">${money(r.profit)}<span class="cell-sub">${pct(r.margin)}</span></td>`;
            return `<tr>
              <td>${esc(p.name)}</td>
              <td class="num">${money(p.cost)}${p.costIsExample ? ` <span class="tag est">exemplo</span>` : ""}</td>
              ${cell(ri, "ifood")}${cell(ra, "anota")}
              <td class="num hide-sm">${soldBy.get(p.id) || 0}</td>
              <td><button class="btn ghost sm" data-edit="${p.id}">Editar</button></td>
            </tr>`;
          }).join("");
        }).join("")}
        </tbody>
      </table></div>
      ${products.length ? "" : `<div class="empty">Nenhum item com esse filtro.</div>`}
    </section>`;
}

// diálogo de produto
const dlg = () => $("#product-dialog");
let editing = null;

function openProduct(p, preset) {
  editing = p ? p.id : null;
  const f = $("#product-form");
  $("#pd-title").textContent = p ? "Editar produto" : "Novo produto";
  const cats = [...new Set([...CATEGORIES, ...store.get().products.map((x) => x.category)])];
  $("#pd-category").innerHTML = cats.map((c) => `<option>${esc(c)}</option>`).join("");
  const base = p || {
    name: preset?.name || "", category: cats[0], cost: null,
    prices: { ifood: preset?.platform === "ifood" ? preset.price : null, anota: preset?.platform === "anota" ? preset.price : null },
    ext: { ifood: preset?.platform === "ifood" ? preset.ext || "" : "", anota: preset?.platform === "anota" ? preset.ext || "" : "" },
    active: { ifood: true, anota: true }
  };
  f.name.value = base.name;
  f.category.value = base.category;
  f.cost.value = br(base.cost);
  for (const k of ["ifood", "anota"]) {
    f[`price_${k}`].value = br(base.prices[k]);
    f[`ext_${k}`].value = base.ext[k] || "";
    f[`active_${k}`].checked = base.active[k];
  }
  $("#pd-delete").hidden = !p;
  $("#pd-error").textContent = "";
  updateProductPreview();
  dlg().showModal();
  (preset ? f.cost : f.name).focus();
}

function updateProductPreview() {
  const f = $("#product-form");
  const cost = parseMoney(f.cost.value);
  for (const k of ["ifood", "anota"]) {
    const price = parseMoney(f[`price_${k}`].value);
    const el = $(`#pd-res-${k}`);
    if (!f[`active_${k}`].checked) { el.textContent = "Não vende nesta plataforma."; continue; }
    if (!Number.isFinite(price) || !Number.isFinite(cost)) { el.textContent = "Informe preço e custo."; continue; }
    const fee = cfg()[k].commission || 0;
    const profit = price * (1 - fee) - cost;
    el.innerHTML = `Lucro por unidade <b class="${sign(profit)}">${money(profit)}</b> · margem ${pct(price ? profit / price : null)}<br><span class="small">após comissão de ${pct(fee)}</span>`;
  }
}

function submitProduct(e) {
  e.preventDefault();
  const f = $("#product-form");
  const name = f.name.value.trim();
  const cost = parseMoney(f.cost.value);
  const err = (m) => { $("#pd-error").textContent = m; };
  if (!name) return err("Dê um nome ao produto.");
  if (!Number.isFinite(cost) || cost < 0) return err("Informe o custo unitário.");
  const prices = {};
  const active = {};
  const ext = {};
  for (const k of ["ifood", "anota"]) {
    active[k] = f[`active_${k}`].checked;
    const v = parseMoney(f[`price_${k}`].value);
    if (active[k] && (!Number.isFinite(v) || v <= 0)) return err(`Informe o preço no ${PLATFORMS[k].label} ou desmarque "vende".`);
    prices[k] = Number.isFinite(v) ? v : null;
    ext[k] = f[`ext_${k}`].value.trim();
  }
  const prev = editing ? store.get().products.find((p) => p.id === editing) : null;
  const priceSource = { ...(prev?.priceSource || {}) };
  for (const k of ["ifood", "anota"]) if (!prev || prev.prices[k] !== prices[k]) priceSource[k] = "manual";
  if (!editing) for (const k of ["ifood", "anota"]) if (!ext[k]) ext[k] = name.toLowerCase().normalize("NFD").replace(/[^\w]+/g, "-");
  store.saveProduct({ id: editing || undefined, name, category: f.category.value, cost, prices, active, ext, priceSource });
  dlg().close();
  toast(editing ? "Produto atualizado. Custos reaplicados às vendas." : "Produto cadastrado.");
}

// ---------- GASTOS ----------
function renderGastos(view) {
  const key = monthKey(ui.expMonth);
  const list = store.get().expenses.filter((e) => e.month === key);
  const total = list.reduce((s, e) => s + e.amount, 0);
  const prevKey = monthKey(addMonths(ui.expMonth, -1));
  const prevHas = store.get().expenses.some((e) => e.month === prevKey);
  const end = addMonths(ui.expMonth, 1);
  const s = summarize(store.ordersBetween(ui.expMonth, end), cfg()).total;
  const isCurrent = end > Date.now();
  const label = new Date(ui.expMonth).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  view.innerHTML = `
    <div class="periodbar">
      <div class="stepper">
        <button type="button" data-expstep="-1" aria-label="Mês anterior">‹</button>
        <button type="button" data-expstep="1" aria-label="Próximo mês">›</button>
      </div>
      <span class="period-label">${label.charAt(0).toUpperCase() + label.slice(1)}</span>
    </div>
    <div class="grid main-side" style="margin-bottom:14px">
      <section class="panel">
        <div class="panel-head">
          <div><h2>Gastos do mês</h2><p>Funcionários, aluguel, água, luz, motoboys e outros. Entram no lucro líquido rateados por dia.</p></div>
          ${!list.length && prevHas ? `<button class="btn ghost sm" data-copyprev>Copiar do mês anterior</button>` : ""}
        </div>
        <div class="scroll"><table>
          <thead><tr><th>Categoria</th><th>Descrição</th><th class="num">Valor (R$)</th><th></th></tr></thead>
          <tbody>
            ${list.map((e) => `<tr>
              <td><select data-exp="${e.id}" data-field="category" aria-label="Categoria">${EXPENSE_CATEGORIES.map((c) => `<option ${c === e.category ? "selected" : ""}>${c}</option>`).join("")}</select></td>
              <td><input data-exp="${e.id}" data-field="description" value="${esc(e.description)}" aria-label="Descrição" /></td>
              <td class="num"><input data-exp="${e.id}" data-field="amount" value="${br(e.amount)}" inputmode="decimal" style="text-align:right;max-width:120px" aria-label="Valor" /></td>
              <td><button class="linkish" data-delexp="${e.id}">remover</button></td>
            </tr>`).join("")}
            <tr>
              <td><select id="new-exp-cat" aria-label="Categoria do novo gasto">${EXPENSE_CATEGORIES.map((c) => `<option>${c}</option>`).join("")}</select></td>
              <td><input id="new-exp-desc" placeholder="Ex.: conta de luz" aria-label="Descrição do novo gasto" /></td>
              <td class="num"><input id="new-exp-amount" placeholder="0,00" inputmode="decimal" style="text-align:right;max-width:120px" aria-label="Valor do novo gasto" /></td>
              <td><button class="btn sm" data-addexp>Lançar</button></td>
            </tr>
          </tbody>
          <tfoot><tr><td colspan="2">Total do mês</td><td class="num">${money(total)}</td><td></td></tr></tfoot>
        </table></div>
      </section>
      <section class="panel">
        <div class="panel-head"><div><h2>Resultado do mês</h2><p>${isCurrent ? "Mês em andamento — gastos do mês inteiro" : "Mês fechado"}</p></div></div>
        <div class="versus" style="grid-template-columns:1fr"><div class="card"><dl>
          <dt>Faturamento</dt><dd>${money(s.revenue)}</dd>
          <dt>Custo dos produtos</dt><dd>−${money(s.cogs)}</dd>
          <dt>Taxas das plataformas</dt><dd>−${money(s.fees)}</dd>
          <dt>Lucro bruto</dt><dd>${money(s.profit)}</dd>
          <dt>Gastos do mês</dt><dd>−${money(total)}</dd>
          <dt>Lucro líquido</dt><dd class="big ${sign(s.profit - total)}">${money(s.profit - total)}</dd>
        </dl></div></div>
        <div class="hbars" style="margin-top:14px">
          ${EXPENSE_CATEGORIES.map((c) => {
            const v = list.filter((e) => e.category === c).reduce((a, e) => a + e.amount, 0);
            return v ? `<div><div class="hbar-top"><span>${c}</span><b>${money(v)} <span class="muted">· ${pct(v / (total || 1))}</span></b></div><div class="hbar-track"><div style="width:${(v / (total || 1)) * 100}%"></div></div></div>` : "";
          }).join("")}
        </div>
      </section>
    </div>
    <section class="panel"><div class="panel-head"><div><h2>Resumo mensal</h2><p>Faturamento, custos, gastos e lucro de cada mês</p></div></div>${monthlySummary()}</section>`;
}

// ---------- INTEGRAÇÕES ----------
function renderIntegracoes(view) {
  const st = store.get();
  const origin = location.origin.startsWith("http") ? location.origin : "https://seu-dominio.vercel.app";
  const demo = st.config.mode === "demo";
  const card = (k) => {
    const f = st.config.fees[k];
    const last = st.events.find((e) => e.platform === k);
    const needs = k === "ifood"
      ? [
          "Cadastro no Portal do Parceiro de desenvolvedor do iFood e app do tipo <b>centralizado</b> com o módulo <b>Order</b> (e <b>Financial</b>, para taxas reais).",
          "Lojista autoriza o app no Portal do Parceiro (código de vínculo).",
          `URL de webhook: <code>${esc(origin)}/api/webhooks/ifood</code>`,
          "Variáveis na Vercel: <code>IFOOD_CLIENT_ID</code>, <code>IFOOD_CLIENT_SECRET</code>, <code>IFOOD_MERCHANT_ID</code>.",
          "Preencher o <b>código PDV</b> de cada item no catálogo do iFood igual ao código em Cardápio."
        ]
      : [
          "Solicitar ao suporte do Anota AI a integração por API/webhook para a loja e receber o token.",
          `URL de webhook: <code>${esc(origin)}/api/webhooks/anota</code>`,
          "Variáveis na Vercel: <code>ANOTA_TOKEN</code> (e <code>ANOTA_WEBHOOK_SECRET</code>, se usado).",
          "Conferir o formato do pedido com a doc do Anota AI e ajustar <code>FIELDS</code> em <code>js/integrations/anota.js</code>."
        ];
    return `<section class="panel">
      <div class="panel-head">
        <div><span class="mark ${k}">${PLATFORMS[k].label}</span>
        <p style="margin-top:6px">${demo ? "Recebendo pedidos simulados no formato da plataforma" : "Aguardando pedidos do webhook"}</p></div>
        ${demo ? `<button class="btn sm ${k}" data-sim="${k}">Simular pedido</button>` : ""}
      </div>
      <div class="form-grid" style="margin-bottom:12px">
        <label class="field">Comissão sobre os itens (%)<input data-fee="${k}" data-field="commission" value="${br(f.commission * 100)}" inputmode="decimal" /></label>
        <label class="field">Taxa pagamento online (%)<input data-fee="${k}" data-field="paymentFee" value="${br(f.paymentFee * 100)}" inputmode="decimal" /></label>
      </div>
      ${k === "ifood" ? `<p class="muted small" style="margin-top:-4px">Plano Básico: 12% + 3,2%. Plano Entrega: 23% + 3,2%. Com o módulo Financial ligado, a taxa real de cada pedido substitui este percentual.</p>` : `<p class="muted small" style="margin-top:-4px">Anota AI cobra mensalidade (lançada em Gastos) e não comissão por pedido.</p>`}
      <h2 style="font-size:14px;margin-top:12px">Para ligar de verdade</h2>
      <ol class="steps">${needs.map((n) => `<li>${n}</li>`).join("")}</ol>
      <details style="margin-top:10px"><summary class="small"><b>Último pedido recebido (payload bruto)</b> ${last ? `· ${clock(last.at)}` : ""}</summary>
        ${last ? `<pre class="raw">${esc(JSON.stringify(last.raw, null, 2))}</pre>` : `<p class="muted small">Nenhum ainda nesta sessão. Use "Simular pedido".</p>`}
      </details>
    </section>`;
  };

  view.innerHTML = `
    <section class="panel" style="margin-bottom:14px">
      <div class="panel-head">
        <div><h2>Origem dos pedidos</h2>
        <p>Na demonstração os pedidos são gerados no formato exato de cada plataforma e passam pelo mesmo código que vai tratar os pedidos reais. Ao ligar as APIs, troca-se a origem para "API".</p></div>
        <div class="seg" role="group" aria-label="Origem">
          <button type="button" data-mode="demo" aria-pressed="${demo}">Demonstração</button>
          <button type="button" data-mode="api" aria-pressed="${!demo}">API (produção)</button>
        </div>
      </div>
      ${!demo ? `<p class="small" id="api-status">Buscando <code>/api/orders</code>…</p>` : ""}
    </section>
    <div class="grid two" style="margin-bottom:14px">${card("ifood")}${card("anota")}</div>
    <section class="panel">
      <div class="panel-head"><div><h2>Dados da demonstração</h2><p>Cardápio, custos, gastos e taxas ficam salvos neste navegador.</p></div>
      <button class="btn danger sm" data-resetall>Restaurar dados de exemplo</button></div>
    </section>`;
}

// ---------- roteamento / eventos ----------
const RENDER = { painel: renderPainel, pedidos: renderPedidos, cardapio: renderCardapio, gastos: renderGastos, integracoes: renderIntegracoes };

function render() {
  const st = store.get();
  const demo = st.config.mode === "demo";
  const b = $("#mode-badge");
  b.className = `badge ${demo ? "demo" : ""}`;
  b.lastElementChild.innerHTML = demo ? `Demonstração<span class="hide-sm"> · pedidos simulados</span>` : "Conectado às APIs";
  $("#user-badge").textContent = st.config.user;
  document.querySelectorAll("nav.tabs button").forEach((el) => {
    if (el.dataset.tab === ui.tab) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
  const un = store.unmatchedItems().length;
  const c = $("#unmatched-count");
  c.hidden = !un;
  c.textContent = un;
  RENDER[ui.tab]($("#view"));
}

let resizeT;
window.addEventListener("resize", () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => { if (ui.tab === "painel") render(); }, 150);
});

document.addEventListener("click", (e) => {
  const t = e.target.closest("button, [data-goto]");
  if (!t) return;
  const ds = t.dataset;
  if (ds.tab) { ui.tab = ds.tab; render(); window.scrollTo({ top: 0 }); return; }
  if (ds.goto) { ui.tab = ds.goto; render(); window.scrollTo({ top: 0 }); return; }
  if (ds.kind) { ui.kind = ds.kind; ui.anchor = Math.min(ui.anchor, Date.now()); ui.showOrders = 60; render(); return; }
  if (ds.step) { ui.anchor = Math.min(shiftPeriod(ui.kind, ui.anchor, Number(ds.step)), Date.now()); ui.showOrders = 60; render(); return; }
  if ("today" in ds) { ui.anchor = Date.now(); render(); return; }
  if (ds.platform) { ui.platform = ds.platform; ui.showOrders = 60; render(); return; }
  if ("more" in ds) { ui.showOrders += 60; render(); return; }
  if (ds.sim) {
    const o = store.simulateOrder(ds.sim);
    if (o) {
      ui.flash = o.id;
      if (ui.tab === "pedidos") { ui.anchor = Date.now(); }
      announce(o);
    }
    return;
  }
  if ("new" in ds) { openProduct(null); return; }
  if (ds.edit) { openProduct(store.get().products.find((p) => p.id === ds.edit)); return; }
  if (ds.create) { openProduct(null, JSON.parse(ds.create)); return; }
  if (ds.expstep) {
    const next = addMonths(ui.expMonth, Number(ds.expstep));
    ui.expMonth = next;
    render();
    return;
  }
  if ("addexp" in ds) {
    const amount = parseMoney($("#new-exp-amount").value);
    const description = $("#new-exp-desc").value.trim();
    if (!Number.isFinite(amount) || amount <= 0) { toast("Informe o valor do gasto."); $("#new-exp-amount").focus(); return; }
    store.saveExpense({ month: monthKey(ui.expMonth), category: $("#new-exp-cat").value, description: description || $("#new-exp-cat").value, amount });
    toast("Gasto lançado.");
    return;
  }
  if (ds.delexp) {
    const removed = store.get().expenses.find((x) => x.id === ds.delexp);
    store.removeExpense(ds.delexp);
    toast(`Removido: ${removed.description} (${money(removed.amount)})`);
    return;
  }
  if ("copyprev" in ds) {
    const n = store.copyExpenses(monthKey(addMonths(ui.expMonth, -1)), monthKey(ui.expMonth));
    toast(`${n} gastos copiados. Ajuste os valores do mês.`);
    return;
  }
  if (ds.mode) { store.setConfig({ mode: ds.mode }); startSources(); return; }
  if ("resetall" in ds) { store.resetAll(); toast("Dados de exemplo restaurados."); return; }
});

document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.matches("[data-payment]")) { ui.payment = t.value; render(); return; }
  if (t.matches("[data-category]")) { ui.category = t.value; render(); return; }
  if (t.matches("[data-link]") && t.value) {
    store.linkItem(t.dataset.link, t.value);
    toast("Item vinculado. Custo aplicado às vendas.");
    return;
  }
  if (t.matches("[data-exp]")) {
    const field = t.dataset.field;
    const value = field === "amount" ? parseMoney(t.value) : t.value;
    if (field === "amount" && (!Number.isFinite(value) || value < 0)) { toast("Valor inválido."); render(); return; }
    store.saveExpense({ id: t.dataset.exp, [field]: value });
    return;
  }
  if (t.matches("[data-fee]")) {
    const v = parseMoney(t.value);
    if (!Number.isFinite(v) || v < 0 || v > 100) { toast("Percentual inválido."); render(); return; }
    const k = t.dataset.fee;
    store.setConfig({ fees: { [k]: { ...store.get().config.fees[k], [t.dataset.field]: v / 100 } } });
    toast(`Taxa do ${PLATFORMS[k].label} atualizada. Lucros recalculados.`);
  }
});

let searchT;
document.addEventListener("input", (e) => {
  if (e.target.matches("[data-search]")) {
    ui.search = e.target.value;
    clearTimeout(searchT);
    searchT = setTimeout(() => {
      render();
      const s = $("[data-search]");
      if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
    }, 200);
  }
});

$("#product-form").addEventListener("input", updateProductPreview);
$("#product-form").addEventListener("submit", submitProduct);
$("#pd-cancel").addEventListener("click", () => dlg().close());
$("#pd-delete").addEventListener("click", () => {
  if (!editing) return;
  const p = store.get().products.find((x) => x.id === editing);
  store.removeProduct(editing);
  dlg().close();
  toast(`${p.name} excluído. Vendas já feitas continuam registradas.`);
});

function announce(o) {
  const m = orderMetrics(o, cfg());
  toast(`Novo pedido ${PLATFORMS[o.platform].label} ${o.code} · ${money(m.revenue)}${m.missing ? " · item sem custo" : ` · lucro ${money(m.profit)}`}`);
}

// ---------- fontes de pedidos ----------
let sourceTimer;
function startSources() {
  clearInterval(sourceTimer);
  if (store.get().config.mode === "demo") {
    sourceTimer = setInterval(() => {
      const arrived = store.tickDemo();
      if (arrived.length) { ui.flash = arrived[arrived.length - 1].id; announce(arrived[arrived.length - 1]); }
    }, 15000);
  } else {
    const poll = async () => {
      try {
        const n = await store.pollApi();
        const el = $("#api-status");
        if (el) el.textContent = `API respondeu · ${n} pedidos novos · ${clock(Date.now())}`;
      } catch (err) {
        const el = $("#api-status");
        if (el) el.innerHTML = `Sem resposta de <code>/api/orders</code> (${esc(err.message)}). Publique na Vercel com as variáveis configuradas.`;
      }
    };
    poll();
    sourceTimer = setInterval(poll, 15000);
  }
}

store.subscribe(() => render());
store.init();
render();
startSources();
