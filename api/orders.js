// GET /api/orders?since=<ms>
// Pedidos normalizados recebidos pelos webhooks. A tela, no modo "API",
// consulta esta rota a cada 15s.
// Em produção: exigir sessão (login dos 2 usuários — F01) antes de responder.

import { listOrders } from "./_lib/storage.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "method not allowed" });
  const url = new URL(req.url, "http://x");
  const since = Number(url.searchParams.get("since")) || 0;
  const orders = await listOrders(since);
  res.setHeader("cache-control", "no-store");
  return res.status(200).json({ orders });
}
