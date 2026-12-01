import { test } from "node:test";
import assert from "node:assert/strict";
import * as ifood from "../js/integrations/ifood.js";
import * as anota from "../js/integrations/anota.js";
import { summarize, expensesInRange, periodRange } from "../js/finance.js";

const at = Date.parse("2026-11-20T20:15:00-03:00");
const lines = [
  { ext: "hot-roll-12", name: "Hot roll salmão 12 unidades", unitPrice: 20.9, qty: 2 },
  { ext: "coca-200", name: "Coca cola 200 ml", unitPrice: 4.9, qty: 1 }
];

test("iFood: pedido bruto vira pedido interno", () => {
  const raw = ifood.mockRawOrder({ seq: 1, at, lines, payment: { code: "PIX", online: true } });
  const o = ifood.normalizeOrder(raw);
  assert.equal(o.platform, "ifood");
  assert.equal(o.itemsTotal, 46.7);
  assert.equal(o.deliveryFee, 6.99);
  assert.equal(o.total, 53.69);
  assert.deepEqual(o.payment, { method: "pix", online: true });
  assert.equal(o.items[0].ext, "hot-roll-12");
  assert.equal(o.createdAt, at);
});

test("iFood: cancelado e desconto bancado pela loja", () => {
  const raw = ifood.mockRawOrder({ seq: 2, at, lines, payment: { code: "CASH", online: false } });
  raw.status = "CANCELLED";
  raw.benefits = [{ value: 10, sponsorshipValues: [{ name: "IFOOD", value: 6 }, { name: "MERCHANT", value: 4 }] }];
  const o = ifood.normalizeOrder(raw);
  assert.equal(o.status, "cancelado");
  assert.equal(o.discount, 4);
  assert.equal(o.payment.method, "dinheiro");
});

test("Anota AI: pedido bruto vira pedido interno, com cupom de 5%", () => {
  const raw = anota.mockRawOrder({ seq: 7, at, lines, payment: { name: "Cartão de Débito", online: false }, discountPct: 0.05 });
  const o = anota.normalizeOrder(raw);
  assert.equal(o.platform, "anota");
  assert.equal(o.itemsTotal, 46.7);
  assert.equal(o.discount, 2.34);
  assert.equal(o.payment.method, "debito");
});

test("lucro = faturamento − custo − taxas", () => {
  const o = ifood.normalizeOrder(ifood.mockRawOrder({ seq: 3, at, lines, payment: { code: "CREDIT", online: true } }));
  o.items[0].unitCost = 6.9; o.items[1].unitCost = 2.1;
  const s = summarize([o], { ifood: { commission: 0.12, paymentFee: 0.032 } }).total;
  const fees = 46.7 * 0.12 + (46.7 + 6.99) * 0.032;
  assert.equal(s.revenue, 46.7);
  assert.ok(Math.abs(s.cogs - 15.9) < 1e-9);
  assert.ok(Math.abs(s.profit - (46.7 - 15.9 - fees)) < 1e-9);
});

test("rateio dos gastos: semana atravessando dois meses", () => {
  const exp = [{ month: "2026-11", amount: 3000 }, { month: "2026-12", amount: 3100 }];
  const r = periodRange("semana", Date.parse("2026-12-01T12:00:00"));
  // seg 30/11 a dom 06/12: 1 dia de nov (3000/30) + 6 de dez (3100/31*6)
  const v = expensesInRange(exp, r.start, r.end).total;
  assert.ok(Math.abs(v - (100 + 600)) < 1e-6, String(v));
});
