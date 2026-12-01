// Adaptador iFood.
//
// Fluxo real (Merchant API do iFood — developer.ifood.com.br):
//   1. O iFood chama o nosso webhook (/api/webhooks/ifood) com um evento,
//      ex.: { code: "PLC", fullCode: "PLACED", orderId: "...", merchantId: "..." }.
//      Cabeçalho X-IFood-Signature = HMAC-SHA256(corpo, clientSecret).
//   2. Com o orderId, buscamos GET /order/v1.0/orders/{orderId}
//      (token via POST /authentication/v1.0/oauth/token, grant client_credentials).
//   3. O JSON do pedido passa por `normalizeOrder` abaixo e vira o formato
//      interno do sistema — o mesmo que a tela já consome.
//
// Este arquivo não usa nada de navegador nem de Node: roda nos dois lados.

export const PLATFORM = "ifood";

const PAYMENT_MAP = {
  CREDIT: "credito",
  DEBIT: "debito",
  PIX: "pix",
  CASH: "dinheiro",
  MEAL_VOUCHER: "vale",
  FOOD_VOUCHER: "vale",
  DIGITAL_WALLET: "credito"
};

const round = (n) => Math.round(n * 100) / 100;

/**
 * Pedido do iFood (GET /order/v1.0/orders/{id}) -> pedido interno.
 * Itens são ligados ao cadastro por `externalCode` (código PDV do item no
 * catálogo do iFood). Sem código, cai no nome.
 */
export function normalizeOrder(raw) {
  const items = (raw.items || []).map((it) => ({
    ext: it.externalCode || null,
    name: it.name,
    qty: Number(it.quantity) || 1,
    unitPrice: Number(it.unitPrice) || 0,
    options: (it.options || []).map((o) => o.name)
  }));
  const total = raw.total || {};
  const methods = (raw.payments && raw.payments.methods) || [];
  const main = methods[0] || {};
  // Benefícios (cupons): só o que é bancado pela loja reduz a receita dela.
  const merchantDiscount = (raw.benefits || []).reduce((sum, b) => {
    const share = (b.sponsorshipValues || []).find((s) => s.name === "MERCHANT");
    return sum + (share ? Number(share.value) || 0 : 0);
  }, 0);

  return {
    id: `ifood:${raw.id}`,
    platform: PLATFORM,
    externalId: raw.id,
    code: `#${raw.displayId}`,
    createdAt: Date.parse(raw.createdAt),
    status: raw.status === "CANCELLED" ? "cancelado" : "confirmado",
    items,
    itemsTotal: round(Number(total.subTotal) || items.reduce((s, i) => s + i.unitPrice * i.qty, 0)),
    discount: round(merchantDiscount),
    deliveryFee: round(Number(total.deliveryFee) || 0),
    total: round(Number(total.orderAmount) || 0),
    payment: {
      method: PAYMENT_MAP[main.method] || "outro",
      online: main.type === "ONLINE"
    },
    // Quando a API financeira do iFood for ligada, as taxas reais entram aqui
    // e substituem o cálculo por percentual configurado.
    fees: null
  };
}

/** Monta um pedido no formato do iFood — usado pela simulação da demo. */
export function mockRawOrder({ seq, at, lines, payment, deliveryFee = 6.99 }) {
  const subTotal = round(lines.reduce((s, l) => s + l.unitPrice * l.qty, 0));
  return {
    id: `if-${at.toString(36)}-${seq}`,
    displayId: String(seq).padStart(4, "0"),
    orderType: "DELIVERY",
    salesChannel: "IFOOD",
    createdAt: new Date(at).toISOString(),
    status: "CONFIRMED",
    merchant: { id: "f137f576-f385-410e-b00a-4bde4c256b0d", name: "Japa Sushi Express - Centro" },
    items: lines.map((l, i) => ({
      index: i + 1,
      id: `${seq}-${i}`,
      externalCode: l.ext,
      name: l.name,
      quantity: l.qty,
      unitPrice: l.unitPrice,
      totalPrice: round(l.unitPrice * l.qty),
      options: []
    })),
    benefits: [],
    total: {
      subTotal,
      deliveryFee,
      benefits: 0,
      additionalFees: 0,
      orderAmount: round(subTotal + deliveryFee)
    },
    payments: {
      prepaid: payment.online ? round(subTotal + deliveryFee) : 0,
      pending: payment.online ? 0 : round(subTotal + deliveryFee),
      methods: [{
        value: round(subTotal + deliveryFee),
        currency: "BRL",
        method: payment.code,
        type: payment.online ? "ONLINE" : "OFFLINE"
      }]
    }
  };
}

// Como os clientes do iFood pagam (peso relativo) — só para a simulação.
export const MOCK_PAYMENTS = [
  [{ code: "CREDIT", online: true }, 42],
  [{ code: "PIX", online: true }, 22],
  [{ code: "DEBIT", online: false }, 10],
  [{ code: "CREDIT", online: false }, 8],
  [{ code: "MEAL_VOUCHER", online: true }, 7],
  [{ code: "CASH", online: false }, 11]
];
