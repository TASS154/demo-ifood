// Gráfico de barras em SVG puro, com tooltip por barra. Sem dependências.
// Barras finas, topo arredondado (4px) só na ponta, 2px de respiro entre
// segmentos empilhados, uma única escala no eixo Y.

const NS = "http://www.w3.org/2000/svg";

function niceMax(v) {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const step = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return step * exp;
}

function compact(n) {
  const a = Math.abs(n);
  if (a >= 1000) return `${(n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return Math.round(n).toLocaleString("pt-BR");
}

function topRoundedRect(x, y, w, h, r) {
  // y = topo, h > 0; arredonda só os cantos de cima
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
function bottomRoundedRect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h);
  return `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`;
}

/**
 * @param host elemento .chart
 * @param opts { data: [{label, ...}], series: [{key, label, color}], height,
 *               format(n), tip(d) -> html, negColor, labelEvery }
 */
export function barChart(host, opts) {
  const { data, series, format, tip } = opts;
  const width = Math.max(host.clientWidth || 600, 280);
  const height = opts.height || 220;
  const m = { top: 10, right: 6, bottom: 24, left: 46 };
  const iw = width - m.left - m.right;
  const ih = height - m.top - m.bottom;

  let maxV = 0;
  let minV = 0;
  for (const d of data) {
    const pos = series.reduce((s, se) => s + Math.max(0, d[se.key] || 0), 0);
    const neg = series.reduce((s, se) => s + Math.min(0, d[se.key] || 0), 0);
    maxV = Math.max(maxV, pos);
    minV = Math.min(minV, neg);
  }
  const ticks = 4;
  // um passo "redondo" só, valendo para cima e para baixo do zero
  let step = niceMax(Math.max(maxV - minV, 1) / ticks);
  let top = Math.ceil(maxV / step) * step || step;
  let bottom = Math.floor(minV / step) * step;
  while (Math.round((top - bottom) / step) > 6) { step = niceMax(step * 1.5); top = Math.ceil(maxV / step) * step || step; bottom = Math.floor(minV / step) * step; }
  const y = (v) => m.top + ((top - v) / (top - bottom)) * ih;

  const slot = iw / data.length;
  const bw = Math.max(3, Math.min(28, slot * 0.62));

  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", opts.ariaLabel || "Gráfico de barras");

  let html = "";
  for (let v = bottom; v <= top + step / 2; v += step) {
    const yy = y(v);
    html += `<line class="${Math.abs(v) < 1e-9 ? "zero-line" : "grid-line"}" x1="${m.left}" x2="${width - m.right}" y1="${yy}" y2="${yy}"/>`;
    html += `<text class="axis" x="${m.left - 6}" y="${yy + 4}" text-anchor="end">${compact(v)}</text>`;
  }

  const every = opts.labelEvery || (data.length > 16 ? Math.ceil(data.length / 10) : 1);
  data.forEach((d, i) => {
    const cx = m.left + slot * i + slot / 2;
    const x = cx - bw / 2;
    let up = 0;
    let down = 0;
    const visible = series.filter((se) => Math.abs(d[se.key] || 0) > 0.004);
    visible.forEach((se, si) => {
      const v = d[se.key] || 0;
      const isLast = si === visible.length - 1 || visible.slice(si + 1).every((s2) => Math.sign(d[s2.key] || 0) !== Math.sign(v));
      const color = v < 0 && opts.negColor ? opts.negColor : se.color;
      if (v >= 0) {
        const y0 = y(up);
        const y1 = y(up + v);
        const gap = up > 0 ? 2 : 0;
        const h = Math.max(0, y0 - y1 - gap);
        if (h > 0) {
          html += isLast
            ? `<path d="${topRoundedRect(x, y1, bw, h, 4)}" fill="${color}"/>`
            : `<rect x="${x}" y="${y1}" width="${bw}" height="${h}" fill="${color}"/>`;
        }
        up += v;
      } else {
        const y0 = y(down);
        const y1 = y(down + v);
        const h = Math.max(0, y1 - y0);
        if (h > 0) html += `<path d="${bottomRoundedRect(x, y0, bw, h, 4)}" fill="${color}"/>`;
        down += v;
      }
    });
    if (i % every === 0) {
      html += `<text class="axis" x="${cx}" y="${height - 6}" text-anchor="middle">${d.label}</text>`;
    }
    html += `<rect class="hit" data-i="${i}" x="${m.left + slot * i}" y="${m.top}" width="${slot}" height="${ih}" rx="4"/>`;
  });
  svg.innerHTML = html;

  host.innerHTML = "";
  host.appendChild(svg);
  const tipEl = document.createElement("div");
  tipEl.className = "tip";
  tipEl.hidden = true;
  host.appendChild(tipEl);

  const show = (el) => {
    const i = Number(el.dataset.i);
    const d = data[i];
    svg.querySelectorAll(".hit.on").forEach((n) => n.classList.remove("on"));
    el.classList.add("on");
    tipEl.innerHTML = tip ? tip(d) : `<b>${d.label}</b>${series.map((se) => `<div class="row"><span><i style="background:${se.color}"></i>${se.label}</span>${format(d[se.key] || 0)}</div>`).join("")}`;
    tipEl.hidden = false;
    const scale = host.clientWidth / width;
    const cx = (m.left + slot * i + slot / 2) * scale;
    const half = tipEl.offsetWidth / 2;
    tipEl.style.left = `${Math.min(Math.max(cx, half), host.clientWidth - half)}px`;
    tipEl.style.top = `${m.top * scale + 4}px`;
  };
  svg.addEventListener("pointermove", (e) => {
    const el = e.target.closest(".hit");
    if (el) show(el);
  });
  svg.addEventListener("pointerleave", () => {
    tipEl.hidden = true;
    svg.querySelectorAll(".hit.on").forEach((n) => n.classList.remove("on"));
  });
}
