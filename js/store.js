// Estado da aplicação. Na demo vive no localStorage; na versão de produção
// produtos, gastos e configuração passam a ser lidos/gravados na API
// (as funções públicas abaixo são o contrato que a tela usa).

import { seedProducts, SEED_EXPENSES } from "./catalog.js";
import { normalize, rawOrdersForDay, rawOrderNow, fetchOrdersSince } from "./integrations/index.js";
import { addDays, addMonths, monthKey, startOfDay, startOfMonth } from "./finance.js";

const KEY = "japa-gestao-v3";
const HISTORY_DAYS = 150;
const MAX_EVENTS = 30;

export const DEFAULT_CONFIG = {
  mode: "demo", // "demo" | "api"
  // Plano Básico do iFood (entrega própria): 12% + 3,2% no pagamento online.
  // Plano Entrega (motoboy do iFood): 23% + 3,2%. Ajustável na tela Integrações.
  fees: {
    ifood: { commission: 0.12, paymentFee: 0.032 },
    anota: { commission: 0, paymentFee: 0.0099 }
  },
  user: "Sócio 1"
};

let state = null;
let history = [];       // pedidos gerados (simulação), recalculados ao carregar
const listeners = new Set();

function uid() { return Math.random().toString(36).slice(2, 10); }

function blank() {
  const now = Date.now();
  const expenses = [];
  // gastos para os meses cobertos pela simulação + mês atual
  for (let m = -5; m <= 0; m++) {
    const key = monthKey(addMonths(startOfMonth(now), m));
    for (const [category, description, amount] of SEED_EXPENSES) {
      // pequena variação de luz/água/motoboy mês a mês
      const jitter = ["Luz", "Água", "Motoboys"].includes(category) ? 1 + ((m * 37) % 9) / 100 : 1;
      expenses.push({ id: uid(), month: key, category, description, amount: Math.round(amount * jitter * 100) / 100 });
    }
  }
  return {
    version: 3,
    products: seedProducts(),
    expenses,
    config: structuredClone(DEFAULT_CONFIG),
    extraOrders: [],   // pedidos simulados pelo botão ou vindos da API
    events: [],        // últimos payloads brutos recebidos (tela Integrações)
    links: {}          // "plataforma:códigoExterno" -> productId (vínculos manuais)
  };
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* cheio: demo segue */ }
}

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || "null");
    if (data && data.version === 3 && Array.isArray(data.products)) return data;
  } catch { /* ignora */ }
  return null;
}

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(reason) { for (const fn of listeners) fn(reason); }

export const get = () => state;

// ---------- Pedidos ----------

function findProduct(platform, item) {
  const linked = state.links[`${platform}:${item.ext || item.name}`];
  if (linked) return state.products.find((p) => p.id === linked) || null;
  if (item.ext) {
    const byExt = state.products.find((p) => p.ext[platform] === item.ext);
    if (byExt) return byExt;
  }
  const name = String(item.name || "").trim().toLowerCase();
  return state.products.find((p) => p.name.toLowerCase() === name) || null;
}

/**
 * Liga cada item do pedido ao produto cadastrado e grava o custo do momento.
 * É aqui que o "custo aplicado automaticamente às vendas" (F04) acontece.
 */
export function enrich(order) {
  for (const it of order.items) {
    const p = findProduct(order.platform, it);
    it.productId = p ? p.id : null;
    it.unitCost = p ? p.cost : null;
  }
  return order;
}

function rebuildHistory(until = Date.now()) {
  const today = startOfDay(until);
  const list = [];
  for (let d = HISTORY_DAYS; d >= 0; d--) {
    const day = addDays(today, -d);
    for (const { platform, raw, at } of rawOrdersForDay(new Date(day), state.products)) {
      if (at > until) break;
      list.push(enrich(normalize(platform, raw)));
    }
  }
  history = list;
}

export function allOrders() {
  return state.config.mode === "api" ? state.extraOrders : history.concat(state.extraOrders);
}

export function ordersBetween(start, end) {
  return allOrders().filter((o) => o.createdAt >= start && o.createdAt < end);
}

function logEvent(platform, raw, source) {
  state.events.unshift({ at: Date.now(), platform, source, raw });
  state.events.length = Math.min(state.events.length, MAX_EVENTS);
}

/**
 * Recebe um pedido bruto de qualquer plataforma. É a mesma função que o
 * webhook usa no servidor: normaliza -> liga ao cadastro -> grava.
 */
export function ingestRaw(platform, raw, source = "simulado") {
  const order = enrich(normalize(platform, raw));
  if (allOrders().some((o) => o.id === order.id)) return null;
  logEvent(platform, raw, source);
  state.extraOrders.push(order);
  if (state.extraOrders.length > 2000) state.extraOrders.splice(0, state.extraOrders.length - 2000);
  save();
  emit({ type: "order", order });
  return order;
}

export function simulateOrder(platform) {
  const raw = rawOrderNow(platform, state.products);
  return raw ? ingestRaw(platform, raw, "simulado") : null;
}

// Pedidos da agenda simulada de hoje que "chegam" enquanto a tela está aberta.
let lastTick = Date.now();
export function tickDemo() {
  if (state.config.mode !== "demo") return [];
  const now = Date.now();
  const arrived = [];
  for (const { platform, raw, at } of rawOrdersForDay(new Date(now), state.products)) {
    if (at > lastTick && at <= now) {
      const order = enrich(normalize(platform, raw));
      history.push(order);
      logEvent(platform, raw, "simulado");
      arrived.push(order);
    }
  }
  lastTick = now;
  if (arrived.length) { save(); emit({ type: "order", order: arrived[arrived.length - 1] }); }
  return arrived;
}

let apiCursor = 0;
export async function pollApi() {
  const orders = await fetchOrdersSince(apiCursor);
  let added = 0;
  for (const o of orders) {
    if (state.extraOrders.some((x) => x.id === o.id)) continue;
    state.extraOrders.push(enrich(o));
    apiCursor = Math.max(apiCursor, o.receivedAt || o.createdAt);
    added++;
  }
  if (added) { save(); emit({ type: "order" }); }
  return added;
}

/** Itens que chegaram em pedidos e não estão ligados a nenhum produto. */
export function unmatchedItems() {
  const map = new Map();
  for (const o of allOrders()) {
    for (const it of o.items) {
      if (it.productId) continue;
      const k = `${o.platform}:${it.ext || it.name}`;
      if (!map.has(k)) map.set(k, { key: k, platform: o.platform, ext: it.ext, name: it.name, price: it.unitPrice, qty: 0 });
      map.get(k).qty += it.qty;
    }
  }
  return [...map.values()];
}

function reapplyCosts() {
  for (const o of state.extraOrders) enrich(o);
  rebuildHistory();
}

export function linkItem(key, productId) {
  state.links[key] = productId;
  reapplyCosts();
  save();
  emit({ type: "products" });
}

// ---------- Produtos ----------

export function saveProduct(data) {
  if (data.id && state.products.some((p) => p.id === data.id)) {
    const p = state.products.find((x) => x.id === data.id);
    Object.assign(p, data, { costIsExample: false });
  } else {
    const id = data.id || uid();
    state.products.push({
      id,
      weight: 2,
      active: { ifood: true, anota: true },
      ext: { ifood: id, anota: id },
      priceSource: { ifood: "manual", anota: "manual" },
      ...data,
      id,
      costIsExample: false
    });
  }
  // Mudança de custo vale para vendas futuras; as já gravadas mantêm o custo
  // da época. Na demo o histórico é simulado, então ele é recalculado.
  reapplyCosts();
  save();
  emit({ type: "products" });
}

export function removeProduct(id) {
  state.products = state.products.filter((p) => p.id !== id);
  reapplyCosts();
  save();
  emit({ type: "products" });
}

// ---------- Gastos ----------

export function saveExpense(e) {
  if (e.id) Object.assign(state.expenses.find((x) => x.id === e.id) || {}, e);
  else state.expenses.push({ ...e, id: uid() });
  save();
  emit({ type: "expenses" });
}

export function removeExpense(id) {
  state.expenses = state.expenses.filter((e) => e.id !== id);
  save();
  emit({ type: "expenses" });
}

export function copyExpenses(fromMonth, toMonth) {
  const src = state.expenses.filter((e) => e.month === fromMonth);
  for (const e of src) state.expenses.push({ ...e, id: uid(), month: toMonth });
  save();
  emit({ type: "expenses" });
  return src.length;
}

// ---------- Configuração ----------

export function setConfig(patch) {
  state.config = { ...state.config, ...patch, fees: { ...state.config.fees, ...(patch.fees || {}) } };
  save();
  emit({ type: "config" });
}

export function resetAll() {
  state = blank();
  rebuildHistory();
  save();
  emit({ type: "reset" });
}

export function init() {
  state = load() || blank();
  rebuildHistory();
  lastTick = Date.now();
  save();
}
