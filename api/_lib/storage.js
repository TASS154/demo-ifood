// Armazenamento de pedidos no servidor.
//
// DEMO: memória do processo (some a cada deploy/cold start).
// PRODUÇÃO: trocar as três funções por um banco — ex.: Vercel Postgres/Neon,
// Supabase ou Upstash Redis. A assinatura das funções não muda, então os
// webhooks e /api/orders continuam iguais.

const mem = globalThis.__orders || (globalThis.__orders = new Map());

/** Grava (ou atualiza, se o id já existe) um pedido normalizado. */
export async function saveOrder(order) {
  const prev = mem.get(order.id);
  mem.set(order.id, { ...prev, ...order, receivedAt: prev?.receivedAt || Date.now() });
}

/** Marca um pedido como cancelado. */
export async function cancelOrder(id) {
  const o = mem.get(id);
  if (o) mem.set(id, { ...o, status: "cancelado", receivedAt: Date.now() });
}

/** Pedidos recebidos/alterados depois de `since` (ms). */
export async function listOrders(since = 0) {
  return [...mem.values()].filter((o) => (o.receivedAt || 0) > since).sort((a, b) => a.createdAt - b.createdAt);
}
