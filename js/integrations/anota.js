// Adaptador Anota AI.
//
// O Anota AI entrega pedidos a parceiros por webhook (o painel do Anota AI
// envia cada pedido novo para uma URL nossa: /api/webhooks/anota) e também
// expõe consulta de pedidos via API de integração, mediante token liberado
// pelo suporte do Anota AI para a loja.
//
// IMPORTANTE: os nomes de campo abaixo seguem o formato mais comum dos
// pedidos do Anota AI, mas precisam ser conferidos com a documentação que o
// Anota AI libera junto com o token. Por isso o mapeamento fica concentrado
// em FIELDS — se um nome mudar, ajusta-se só aqui.

export const PLATFORM = "anota";

export const FIELDS = {
  id: "_id",
  code: "shortReference",
  createdAt: "createdAt",
  status: "check",              // 0..4 em andamento, 5 = cancelado (conferir)
  cancelledStatus: 5,
  items: "items",
  itemExt: "externalId",
  itemName: "name",
  itemQty: "quantity",
  itemPrice: "price",
  total: "total",
  deliveryFee: "deliveryFee",
  discount: "discount",
  payments: "payments",
  paymentName: "name",
  paymentOnline: "prepaid"
};

const round = (n) => Math.round(n * 100) / 100;

function paymentFromName(name) {
  const s = String(name || "").toLowerCase();
  if (s.includes("pix")) return "pix";
  if (s.includes("créd") || s.includes("cred")) return "credito";
  if (s.includes("déb") || s.includes("deb")) return "debito";
  if (s.includes("dinheiro")) return "dinheiro";
  if (s.includes("vale") || s.includes("refei") || s.includes("aliment")) return "vale";
  return "outro";
}

/** Pedido do Anota AI -> pedido interno. */
export function normalizeOrder(raw, F = FIELDS) {
  const items = (raw[F.items] || []).map((it) => ({
    ext: it[F.itemExt] || null,
    name: it[F.itemName],
    qty: Number(it[F.itemQty]) || 1,
    unitPrice: Number(it[F.itemPrice]) || 0,
    options: (it.subItems || []).map((o) => o.name)
  }));
  const pay = (raw[F.payments] || [])[0] || {};
  const itemsTotal = round(items.reduce((s, i) => s + i.unitPrice * i.qty, 0));
  return {
    id: `anota:${raw[F.id]}`,
    platform: PLATFORM,
    externalId: raw[F.id],
    code: `#${raw[F.code]}`,
    createdAt: Date.parse(raw[F.createdAt]),
    status: raw[F.status] === F.cancelledStatus ? "cancelado" : "confirmado",
    items,
    itemsTotal,
    discount: round(Number(raw[F.discount]) || 0),
    deliveryFee: round(Number(raw[F.deliveryFee]) || 0),
    total: round(Number(raw[F.total]) || 0),
    payment: { method: paymentFromName(pay[F.paymentName]), online: Boolean(pay[F.paymentOnline]) },
    fees: null
  };
}

/** Monta um pedido no formato do Anota AI — usado pela simulação da demo. */
export function mockRawOrder({ seq, at, lines, payment, discountPct = 0, deliveryFee = 5 }) {
  const subTotal = round(lines.reduce((s, l) => s + l.unitPrice * l.qty, 0));
  const discount = round(subTotal * discountPct);
  return {
    _id: `aa${at.toString(16)}${seq}`,
    shortReference: seq,
    createdAt: new Date(at).toISOString(),
    check: 1,
    salesChannel: "anota-ai",
    items: lines.map((l) => ({
      externalId: l.ext,
      name: l.name,
      quantity: l.qty,
      price: l.unitPrice,
      total: round(l.unitPrice * l.qty),
      subItems: []
    })),
    discount,
    deliveryFee,
    total: round(subTotal - discount + deliveryFee),
    payments: [{ name: payment.name, prepaid: payment.online, value: round(subTotal - discount + deliveryFee) }]
  };
}

export const MOCK_PAYMENTS = [
  [{ name: "Pix", online: false }, 38],
  [{ name: "Dinheiro", online: false }, 18],
  [{ name: "Cartão de Crédito", online: false }, 26],
  [{ name: "Cartão de Débito", online: false }, 14],
  [{ name: "Vale Refeição", online: false }, 4]
];
