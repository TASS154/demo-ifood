// POST /api/webhooks/anota
// Recebe o pedido do Anota AI, confere o segredo e grava normalizado.
// O formato exato vem da documentação liberada pelo Anota AI junto com o
// token; o mapeamento de campos fica em js/integrations/anota.js (FIELDS).

import { normalizeOrder } from "../../js/integrations/anota.js";
import { saveOrder } from "../_lib/storage.js";
import { rawBody, validHmac } from "../_lib/http.js";

export const config = { api: { bodyParser: false } };

function authorized(req, body) {
  const secret = process.env.ANOTA_WEBHOOK_SECRET;
  if (!secret) return false;
  // Aceita HMAC no cabeçalho ou token simples (?token= / Authorization),
  // conforme o que o Anota AI disponibilizar para a loja.
  if (validHmac(body, req.headers["x-anota-signature"], secret)) return true;
  const url = new URL(req.url, "http://x");
  const token = url.searchParams.get("token") || String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  return token === secret;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });
  const body = await rawBody(req);
  if (!authorized(req, body)) return res.status(401).json({ error: "não autorizado" });
  let raw;
  try {
    raw = JSON.parse(body);
  } catch {
    return res.status(400).json({ error: "json inválido" });
  }
  const list = Array.isArray(raw) ? raw : [raw.order || raw];
  for (const r of list) {
    try {
      await saveOrder(normalizeOrder(r));
    } catch (err) {
      console.error("[anota webhook]", err.message);
    }
  }
  return res.status(200).json({ ok: true });
}
