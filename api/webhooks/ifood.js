// POST /api/webhooks/ifood
// Recebe eventos do iFood, confere a assinatura, busca o pedido completo e
// grava já normalizado (mesmo normalizeOrder usado pela tela).

import { normalizeOrder } from "../../js/integrations/ifood.js";
import { getOrder } from "../_lib/ifood-client.js";
import { saveOrder, cancelOrder } from "../_lib/storage.js";
import { rawBody, validHmac } from "../_lib/http.js";

export const config = { api: { bodyParser: false } };

const PLACED = new Set(["PLC", "PLACED", "CFM", "CONFIRMED"]);
const CANCELLED = new Set(["CAN", "CANCELLED"]);

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });
  const body = await rawBody(req);
  if (!validHmac(body, req.headers["x-ifood-signature"], process.env.IFOOD_CLIENT_SECRET)) {
    return res.status(401).json({ error: "assinatura inválida" });
  }
  let events;
  try {
    events = JSON.parse(body);
  } catch {
    return res.status(400).json({ error: "json inválido" });
  }
  events = Array.isArray(events) ? events : [events];

  // O iFood espera resposta rápida (202); o processamento é curto aqui.
  for (const ev of events) {
    const code = ev.code || ev.fullCode;
    try {
      if (PLACED.has(code)) {
        const raw = await getOrder(ev.orderId);
        await saveOrder(normalizeOrder(raw));
      } else if (CANCELLED.has(code)) {
        await cancelOrder(`ifood:${ev.orderId}`);
      }
    } catch (err) {
      console.error("[ifood webhook]", code, ev.orderId, err.message);
    }
  }
  return res.status(202).json({ ok: true });
}
