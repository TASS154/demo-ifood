// Ponto único de entrada de pedidos.
//
// A tela nunca sabe de onde o pedido veio: ela recebe sempre o pedido
// normalizado. Há duas fontes:
//   - "demo": gera pedidos no formato bruto de cada plataforma e passa pelo
//     mesmo `normalizeOrder` que a integração real usa.
//   - "api":  lê /api/orders (alimentado pelos webhooks em /api/webhooks/*).
// Trocar de uma para a outra é só mudar `config.mode`.

import * as ifood from "./ifood.js";
import * as anota from "./anota.js";

export const ADAPTERS = { ifood, anota };

export const PLATFORMS = {
  ifood: { key: "ifood", label: "iFood", short: "IF" },
  anota: { key: "anota", label: "Anota AI", short: "AA" }
};

export const PAYMENT_LABELS = {
  credito: "Crédito",
  debito: "Débito",
  pix: "Pix",
  dinheiro: "Dinheiro",
  vale: "Vale-refeição",
  outro: "Outro"
};

export function normalize(platform, raw) {
  const adapter = ADAPTERS[platform];
  if (!adapter) throw new Error(`Plataforma desconhecida: ${platform}`);
  return adapter.normalizeOrder(raw);
}

// ---------- Simulação ----------

export function rngFor(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function weighted(list, rng, w = (x) => x[1]) {
  const total = list.reduce((s, x) => s + w(x), 0);
  let r = rng() * total;
  for (const x of list) {
    r -= w(x);
    if (r <= 0) return x;
  }
  return list[list.length - 1];
}

// Itens que aparecem em pedidos mas não estão no cadastro: mostram o fluxo
// "item não reconhecido -> vincular ou cadastrar".
const OFF_MENU = [
  { ext: "misso-shiru", name: "Missô shiru", ifood: 12.9, anota: 10.99 },
  { ext: "molho-tare-extra", name: "Molho tarê extra", ifood: 3.5, anota: 2.99 }
];

// Movimento por hora (peso). Almoço fraco, jantar forte.
const HOURS = { 11: 2, 12: 4, 13: 3, 14: 1, 17: 2, 18: 6, 19: 10, 20: 11, 21: 8, 22: 4, 23: 1 };
// Movimento por dia da semana (0 = domingo).
const WEEKDAY = [1.35, 0.55, 0.8, 0.85, 0.95, 1.35, 1.5];

function dayKey(d) {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/**
 * Gera os pedidos brutos de um dia, sempre iguais para a mesma data.
 * Devolve [{ platform, raw }] em ordem de horário.
 */
export function rawOrdersForDay(date, products) {
  const key = dayKey(date);
  const rng = rngFor(key * 7919);
  const base = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  // leve tendência de crescimento ao longo dos meses
  const growth = 1 + ((key % 10000) / 1231) * 0.12;
  const count = Math.round((26 + rng() * 12) * WEEKDAY[date.getDay()] * growth);
  const hours = Object.entries(HOURS);
  const out = [];
  let seqIf = (key % 1000) * 100;
  let seqAa = (key % 1000) * 100;

  for (let i = 0; i < count; i++) {
    const hour = Number(weighted(hours, rng)[0]);
    const at = base + hour * 3600e3 + Math.floor(rng() * 3600e3);
    const platform = rng() < 0.6 ? "ifood" : "anota";
    const lines = [];
    const nLines = rng() < 0.45 ? 1 : rng() < 0.75 ? 2 : 3;
    for (let l = 0; l < nLines; l++) {
      const p = weighted(products.filter((x) => x.active[platform]), rng, (x) => x.weight || 1);
      if (!p) break;
      const existing = lines.find((x) => x.ext === p.ext[platform]);
      if (existing) { existing.qty += 1; continue; }
      lines.push({ ext: p.ext[platform], name: p.name, unitPrice: p.prices[platform], qty: rng() < 0.82 ? 1 : 2 });
    }
    if (rng() < 0.025) {
      const off = OFF_MENU[Math.floor(rng() * OFF_MENU.length)];
      lines.push({ ext: off.ext, name: off.name, unitPrice: off[platform], qty: 1 });
    }
    if (!lines.length) continue;
    const adapter = ADAPTERS[platform];
    const payment = weighted(adapter.MOCK_PAYMENTS, rng)[0];
    const subTotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
    const raw = platform === "ifood"
      ? adapter.mockRawOrder({ seq: ++seqIf, at, lines, payment })
      : adapter.mockRawOrder({
          seq: ++seqAa, at, lines, payment,
          // cupom "5% no pedido a partir de R$ 25" ativo na loja do Anota AI
          discountPct: subTotal >= 25 && rng() < 0.4 ? 0.05 : 0
        });
    if (rng() < 0.015) {
      if (platform === "ifood") raw.status = "CANCELLED";
      else raw.check = anota.FIELDS.cancelledStatus;
    }
    out.push({ platform, raw, at });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Pedido avulso, gerado na hora (botão "Simular pedido"). */
export function rawOrderNow(platform, products, at = Date.now()) {
  const rng = Math.random;
  const lines = [];
  const pool = products.filter((p) => p.active[platform]);
  if (!pool.length) return null;
  const n = rng() < 0.5 ? 1 : 2;
  for (let i = 0; i < n; i++) {
    const p = weighted(pool, rng, (x) => x.weight || 1);
    if (lines.some((l) => l.ext === p.ext[platform])) continue;
    lines.push({ ext: p.ext[platform], name: p.name, unitPrice: p.prices[platform], qty: 1 });
  }
  if (rng() < 0.12) {
    const off = OFF_MENU[Math.floor(rng() * OFF_MENU.length)];
    lines.push({ ext: off.ext, name: off.name, unitPrice: off[platform], qty: 1 });
  }
  const adapter = ADAPTERS[platform];
  const payment = weighted(adapter.MOCK_PAYMENTS, rng)[0];
  const seq = 9000 + Math.floor(rng() * 999);
  return adapter.mockRawOrder({ seq, at, lines, payment });
}

// ---------- Fonte "api" ----------

/** Busca pedidos já normalizados pelo backend desde um instante. */
export async function fetchOrdersSince(since) {
  const res = await fetch(`/api/orders?since=${encodeURIComponent(since)}`, {
    headers: { accept: "application/json" }
  });
  if (!res.ok) throw new Error(`API respondeu ${res.status}`);
  const body = await res.json();
  return Array.isArray(body.orders) ? body.orders : [];
}
