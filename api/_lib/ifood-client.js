// Cliente da Merchant API do iFood (lado servidor).
// Docs: https://developer.ifood.com.br — módulos Authentication e Order.

const BASE = process.env.IFOOD_API_BASE || "https://merchant-api.ifood.com.br";

let cached = { token: null, exp: 0 };

export async function getToken() {
  if (cached.token && Date.now() < cached.exp - 60e3) return cached.token;
  const body = new URLSearchParams({
    grantType: "client_credentials",
    clientId: process.env.IFOOD_CLIENT_ID || "",
    clientSecret: process.env.IFOOD_CLIENT_SECRET || ""
  });
  const res = await fetch(`${BASE}/authentication/v1.0/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body
  });
  if (!res.ok) throw new Error(`iFood auth ${res.status}`);
  const data = await res.json();
  cached = { token: data.accessToken, exp: Date.now() + (data.expiresIn || 3600) * 1000 };
  return cached.token;
}

export async function getOrder(orderId) {
  const token = await getToken();
  const res = await fetch(`${BASE}/order/v1.0/orders/${encodeURIComponent(orderId)}`, {
    headers: { authorization: `Bearer ${token}` }
  });
  if (!res.ok) throw new Error(`iFood order ${orderId}: ${res.status}`);
  return res.json();
}

/** Alternativa ao webhook: polling de eventos (a cada 30s) + acknowledgment. */
export async function pollEvents() {
  const token = await getToken();
  const res = await fetch(`${BASE}/order/v1.0/events:polling`, {
    headers: { authorization: `Bearer ${token}`, "x-polling-merchants": process.env.IFOOD_MERCHANT_ID || "" }
  });
  if (res.status === 204) return [];
  if (!res.ok) throw new Error(`iFood polling ${res.status}`);
  return res.json();
}

export async function ackEvents(events) {
  if (!events.length) return;
  const token = await getToken();
  await fetch(`${BASE}/order/v1.0/events/acknowledgment`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(events.map((e) => ({ id: e.id })))
  });
}
