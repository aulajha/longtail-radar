/* LongTail Radar — Solana token scanner + paper trading
   Data: CoinGecko API (Analyst/Pro key -> pro-api, else public demo, else bundled sample)
   Solana: Phantom wallet connect + read-only mainnet JSON-RPC (balance, signatures) */
"use strict";

const $ = (s) => document.querySelector(s);
const SOLANA_RPCS = ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"];
const DEMO_WALLET = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"; // well-known public demo address (read-only)
const LS = { key: "ltr_cg_key", account: "ltr_paper_account_v1" };

/* ---------- Bundled sample dataset (final fallback, clearly labelled) ---------- */
function seededSpark(seed, start, drift, vol, n = 42) {
  let s = seed, p = start; const out = [];
  for (let i = 0; i < n; i++) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const r = (s / 2147483648 - 0.5) * 2;
    p = Math.max(p * (1 + drift + r * vol), start * 0.05);
    out.push(p);
  }
  return out;
}
const SAMPLE_RAW = [
  ["solana","SOL","Solana",214.52,0.8,3.4,11.2,4.1e9,1.09e11,-26.4],
  ["jupiter-exchange-solana","JUP","Jupiter",0.812,1.9,6.8,18.5,3.4e8,2.3e9,-58.1],
  ["raydium","RAY","Raydium",2.94,-0.6,4.2,9.8,1.8e8,7.6e8,-63.7],
  ["pyth-network","PYTH","Pyth Network",0.284,2.4,8.9,21.3,1.5e8,1.5e9,-72.8],
  ["jito-governance-token","JTO","Jito",2.61,0.4,-2.1,3.2,9.6e7,8.4e8,-44.9],
  ["bonk","BONK","Bonk",0.0000284,3.1,12.6,28.4,4.2e8,2.1e9,-51.2],
  ["dogwifcoin","WIF","dogwifhat",1.84,-1.8,-5.4,-9.6,2.6e8,1.8e9,-63.0],
  ["popcat","POPCAT","Popcat",0.612,1.2,5.1,14.7,1.1e8,6.0e8,-70.3],
  ["render-token","RENDER","Render",6.92,0.9,2.8,7.4,1.9e8,3.6e9,-49.5],
  ["helium","HNT","Helium",5.48,-0.3,1.6,4.9,4.8e7,9.5e8,-88.2],
  ["wormhole","W","Wormhole",0.238,1.5,7.3,16.1,8.9e7,1.1e9,-86.4],
  ["orca","ORCA","Orca",3.87,0.6,-1.4,2.1,2.7e7,2.1e8,-79.6],
  ["marinade","MNDE","Marinade",0.142,-0.9,-3.8,-6.2,1.4e7,1.1e8,-95.1],
  ["drift-protocol","DRIFT","Drift Protocol",0.684,2.8,10.4,24.6,6.3e7,3.4e8,-72.0],
  ["kamino","KMNO","Kamino",0.118,1.1,4.9,12.8,3.9e7,2.9e8,-66.5],
  ["tensor","TNSR","Tensor",0.392,-1.4,-6.7,-11.3,2.2e7,1.6e8,-83.9],
  ["sanctum","CLOUD","Sanctum",0.214,0.7,3.9,8.6,1.8e7,7.4e7,-57.8],
  ["zebec-protocol","ZBCN","Zebec Network",0.00412,0.5,2.2,5.5,3.1e7,3.8e8,-93.4],
  ["stepn","GMT","STEPN",0.148,-0.5,-2.9,-4.4,2.9e7,7.4e8,-96.2],
  ["solana-name-service","FIDA","Bonfida",0.286,1.7,6.1,13.9,1.2e7,1.4e8,-91.7],
];
const SAMPLE = SAMPLE_RAW.map((r, i) => ({
  id: r[0], symbol: r[1], name: r[2], price: r[3], chg1h: r[4], chg24h: r[5], chg7d: r[6],
  volume: r[7], mcap: r[8], athChg: r[9], rank: i + 1, image: "",
  spark: seededSpark(1234 + i * 777, r[3] / (1 + r[6] / 100), r[6] / 100 / 42, 0.018),
}));

/* ---------- State ---------- */
let tokens = [];
let selectedId = "solana";
let sortKey = "momentum", sortDir = -1;
let tradeSide = "buy";
let solPrice = 214.52;
let account = loadAccount();

function loadAccount() {
  try {
    const a = JSON.parse(localStorage.getItem(LS.account));
    if (a && typeof a.balanceSol === "number") return a;
  } catch (e) { /* fresh */ }
  return { balanceSol: 100, positions: {}, history: [], peakEquitySol: 100, realizedPnlSol: 0 };
}
function saveAccount() { localStorage.setItem(LS.account, JSON.stringify(account)); }

/* ---------- Formatting ---------- */
const fmtUsd = (v) => v == null || isNaN(v) ? "—" :
  v >= 1 ? "$" + v.toLocaleString("en-US", { maximumFractionDigits: 2 }) :
  v >= 0.01 ? "$" + v.toFixed(4) : "$" + v.toPrecision(3);
const fmtBig = (v) => v == null || isNaN(v) ? "—" :
  v >= 1e9 ? "$" + (v / 1e9).toFixed(2) + "B" : v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M" :
  v >= 1e3 ? "$" + (v / 1e3).toFixed(1) + "K" : fmtUsd(v);
const fmtPct = (v) => (v == null || isNaN(v) ? "—" : (v >= 0 ? "+" : "") + v.toFixed(2) + "%");
const pctClass = (v) => (v >= 0 ? "up" : "down");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(msg, isError) {
  const t = $("#toast"); t.textContent = msg;
  t.className = "toast" + (isError ? " error" : "");
  setTimeout(() => t.classList.add("hidden"), 3600);
}

/* ---------- Momentum score (0-100) ---------- */
function momentumScore(t) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let s = 50;
  s += clamp((t.chg1h || 0) * 2.2, -14, 14);
  s += clamp((t.chg24h || 0) * 1.5, -20, 20);
  s += clamp((t.chg7d || 0) * 0.55, -12, 12);
  const turnover = t.mcap > 0 ? t.volume / t.mcap : 0;
  s += clamp(turnover * 60, 0, 12);                    // liquidity / interest
  s += clamp(((t.athChg ?? -60) + 60) * 0.08, -6, 5); // closer to ATH = stronger trend
  return Math.round(clamp(s, 1, 99));
}

/* ---------- CoinGecko data layer ---------- */
// CoinGecko's solana-ecosystem category includes dollar stablecoins near the
// top by market cap. They have no momentum to scan, so exclude them.
const STABLECOIN_IDS = new Set([
  "tether", "usd-coin", "dai", "paypal-usd", "first-digital-usd",
  "usds", "ethena-usde", "usdd", "true-usd", "pax-dollar",
  "frax", "liquity-usd", "mountain-protocol-usdm", "usual-usd",
]);
const STABLECOIN_SYMBOLS = new Set([
  "USDT", "USDC", "DAI", "PYUSD", "FDUSD", "USDS", "USDE", "USDD",
  "TUSD", "USDP", "FRAX", "LUSD", "USDM", "USD0", "USD1", "GUSD", "BUSD",
  "USDG", "USYC", "EURC", "EURT",
]);
function isStablecoin(t) {
  const sym = (t.symbol || "").toUpperCase();
  // Any symbol carrying "USD" (USDT, PYUSD, syrupUSDC, apxUSD…) is a
  // dollar-pegged token, including ones too new for the list above.
  return STABLECOIN_IDS.has(t.id) || STABLECOIN_SYMBOLS.has(sym) || sym.includes("USD");
}
async function fetchCoinGecko() {
  const key = localStorage.getItem(LS.key) || "";
  const path = "/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc" +
    "&per_page=100&page=1&sparkline=true&price_change_percentage=1h,24h,7d";
  const attempts = [];
  if (key) attempts.push({ mode: "live", url: "https://pro-api.coingecko.com/api/v3" + path, headers: { "x-cg-pro-api-key": key } });
  attempts.push({ mode: "public", url: "https://api.coingecko.com/api/v3" + path, headers: {} });
  for (const a of attempts) {
    try {
      const res = await fetch(a.url, { headers: a.headers });
      if (res.status === 429) { toast("CoinGecko rate limit hit — showing cached/sample data.", true); continue; }
      if (!res.ok) continue;
      const data = await res.json();
      if (!Array.isArray(data) || !data.length) continue;
      const mapped = data.map(mapCoin).filter((t) => !isStablecoin(t));
      if (!mapped.length) continue;
      return { mode: a.mode, tokens: mapped };
    } catch (e) { /* try next tier */ }
  }
  return { mode: "sample", tokens: SAMPLE.map((t) => ({ ...t })) };
}
function mapCoin(c) {
  return {
    id: c.id, symbol: (c.symbol || "").toUpperCase(), name: c.name, image: c.image || "",
    price: c.current_price, chg1h: c.price_change_percentage_1h_in_currency,
    chg24h: c.price_change_percentage_24h_in_currency ?? c.price_change_percentage_24h,
    chg7d: c.price_change_percentage_7d_in_currency,
    volume: c.total_volume, mcap: c.market_cap, athChg: c.ath_change_percentage,
    rank: c.market_cap_rank, spark: (c.sparkline_in_7d && c.sparkline_in_7d.price) || [],
    high24h: c.high_24h, low24h: c.low_24h, circ: c.circulating_supply,
  };
}

async function loadData() {
  $("#refreshBtn").textContent = "↻ Loading…";
  const { mode, tokens: list } = await fetchCoinGecko();
  tokens = list.map((t) => ({ ...t, momentum: momentumScore(t) }));
  const sol = tokens.find((t) => t.id === "solana");
  if (sol && sol.price > 0) solPrice = sol.price;
  if (!tokens.find((t) => t.id === selectedId) && tokens.length) selectedId = tokens[0].id;
  const badge = $("#dataMode");
  if (mode === "live") { badge.textContent = "● LIVE · COINGECKO ANALYST"; badge.className = "badge badge-live"; }
  else if (mode === "public") { badge.textContent = "● LIVE · COINGECKO PUBLIC"; badge.className = "badge badge-public"; }
  else { badge.textContent = "SAMPLE DATA — ADD API KEY FOR LIVE"; badge.className = "badge badge-sample"; }
  $("#updatedAt").textContent = "Updated " + new Date().toLocaleTimeString() +
    (mode === "sample" ? " · sample dataset (CoinGecko unreachable or rate-limited)" : " · CoinGecko Solana ecosystem category");
  $("#refreshBtn").textContent = "↻ Refresh";
  renderAll();
}

/* ---------- Rendering ---------- */
function visibleTokens() {
  const q = $("#search").value.trim().toLowerCase();
  const f = $("#filter").value;
  let list = tokens.filter((t) => !q || t.name.toLowerCase().includes(q) || t.symbol.toLowerCase().includes(q));
  if (f === "gainers") list = list.filter((t) => t.chg24h > 0);
  if (f === "losers") list = list.filter((t) => t.chg24h < 0);
  if (f === "momentum") list = list.filter((t) => t.momentum >= 70);
  if (f === "volume") list = list.filter((t) => t.volume >= 5e7);
  const keyMap = { rank: "rank", name: "name", price: "price", chg1h: "chg1h", chg24h: "chg24h", volume: "volume", mcap: "mcap", momentum: "momentum" };
  const k = keyMap[sortKey] || "momentum";
  list.sort((a, b) => {
    const av = a[k] ?? -Infinity, bv = b[k] ?? -Infinity;
    return (typeof av === "string" ? av.localeCompare(bv) : av - bv) * sortDir;
  });
  return list;
}
function miniSpark(points, up) {
  if (!points || points.length < 2) return "";
  const w = 84, h = 26, min = Math.min(...points), max = Math.max(...points), rng = max - min || 1;
  const pts = points.map((p, i) => (i / (points.length - 1) * w).toFixed(1) + "," + (h - 2 - (p - min) / rng * (h - 4)).toFixed(1)).join(" ");
  return `<svg width="${w}" height="${h}"><polyline points="${pts}" fill="none" stroke="${up ? "#16c784" : "#ea3943"}" stroke-width="1.8"/></svg>`;
}
function renderScanner() {
  const list = visibleTokens();
  $("#scannerBody").innerHTML = list.map((t) => `
    <tr data-id="${esc(t.id)}" class="${t.id === selectedId ? "selected" : ""}">
      <td>${t.rank ?? "—"}</td>
      <td><div class="token-cell">${t.image ? `<span class="token-icon"><img src="${esc(t.image)}" alt=""></span>` : `<span class="token-icon">${esc(t.symbol.slice(0, 2))}</span>`}
        <span><strong>${esc(t.name)}</strong><small>${esc(t.symbol)}</small></span></div></td>
      <td class="num"><strong>${fmtUsd(t.price)}</strong></td>
      <td class="num ${pctClass(t.chg1h)}">${fmtPct(t.chg1h)}</td>
      <td class="num ${pctClass(t.chg24h)}">${fmtPct(t.chg24h)}</td>
      <td class="num">${fmtBig(t.volume)}</td>
      <td class="num">${fmtBig(t.mcap)}</td>
      <td class="num"><span class="momentum-pill ${t.momentum >= 70 ? "m-hot" : t.momentum >= 45 ? "m-warm" : "m-cold"}">${t.momentum}</span></td>
      <td>${miniSpark(t.spark, (t.chg7d ?? 0) >= 0)}</td>
    </tr>`).join("") || `<tr><td colspan="9" class="empty">No tokens match. Try clearing search/filter.</td></tr>`;
  document.querySelectorAll("#scannerBody tr[data-id]").forEach((row) =>
    row.addEventListener("click", () => { selectedId = row.dataset.id; renderAll(); }));
  $("#ticker").innerHTML = tokens.slice(0, 12).map((t) =>
    `<span class="tick"><b>${esc(t.symbol)}</b> ${fmtUsd(t.price)} <span class="${pctClass(t.chg24h)}">${fmtPct(t.chg24h)}</span></span>`).join("");
}
function selected() { return tokens.find((t) => t.id === selectedId) || tokens[0]; }

function renderDetail() {
  const t = selected(); if (!t) return;
  $("#detailTitle").textContent = `${t.name} (${t.symbol})`;
  const mb = $("#detailMomentum");
  mb.textContent = "MOMENTUM " + t.momentum;
  mb.className = "badge " + (t.momentum >= 70 ? "badge-live" : t.momentum >= 45 ? "badge-sample" : "");
  $("#detailPrice").textContent = fmtUsd(t.price);
  const chg = $("#detailChg");
  chg.textContent = fmtPct(t.chg24h) + " (24h)"; chg.className = pctClass(t.chg24h);
  const stats = [
    ["1h change", fmtPct(t.chg1h)], ["7d change", fmtPct(t.chg7d)],
    ["Volume 24h", fmtBig(t.volume)], ["Market cap", fmtBig(t.mcap)],
    ["Volume / MCap", t.mcap ? (t.volume / t.mcap * 100).toFixed(1) + "%" : "—"],
    ["From ATH", fmtPct(t.athChg)],
    ["24h high", fmtUsd(t.high24h)], ["24h low", fmtUsd(t.low24h)],
  ];
  $("#detailStats").innerHTML = stats.map(([l, v]) => `<div class="stat"><label>${l}</label><strong>${v}</strong></div>`).join("");
  drawSpark(t);
  updateTradePanel();
}
function drawSpark(t) {
  const cv = $("#spark"), ctx = cv.getContext("2d");
  const W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H);
  const pts = t.spark && t.spark.length > 1 ? t.spark : [t.price, t.price];
  const min = Math.min(...pts), max = Math.max(...pts), rng = max - min || 1;
  const up = pts[pts.length - 1] >= pts[0];
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = i / (pts.length - 1) * (W - 16) + 8, y = H - 14 - (p - min) / rng * (H - 28);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.strokeStyle = up ? "#16c784" : "#ea3943"; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.lineTo(W - 8, H - 6); ctx.lineTo(8, H - 6); ctx.closePath();
  ctx.fillStyle = up ? "rgba(22,199,132,.14)" : "rgba(234,57,67,.14)"; ctx.fill();
  ctx.fillStyle = "#8fa3c0"; ctx.font = "20px system-ui";
  ctx.fillText("7d  " + fmtUsd(min) + " – " + fmtUsd(max), 12, 26);
}

/* ---------- Paper trading ---------- */
function positionValueSol(pos) {
  const t = tokens.find((x) => x.id === pos.id);
  if (!t || !solPrice) return pos.costSol;
  return pos.qty * t.price / solPrice;
}
function equitySol() {
  return account.balanceSol + Object.values(account.positions).reduce((s, p) => s + positionValueSol(p), 0);
}
function updateTradePanel() {
  const t = selected(); if (!t) return;
  const eq = equitySol();
  account.peakEquitySol = Math.max(account.peakEquitySol || 100, eq);
  $("#balanceSol").textContent = account.balanceSol.toFixed(2) + " SOL";
  $("#balanceUsd").textContent = "≈ " + fmtUsd(account.balanceSol * solPrice);
  $("#portfolioVal").textContent = eq.toFixed(2) + " SOL";
  const pnl = eq - 100;
  const pnlEl = $("#portfolioPnl");
  pnlEl.textContent = (pnl >= 0 ? "+" : "") + pnl.toFixed(2) + " SOL (" + (pnl >= 0 ? "+" : "") + pnl.toFixed(1) + "% vs start)";
  pnlEl.className = pctClass(pnl);
  const pos = account.positions[t.id];
  $("#execBtn").textContent = tradeSide === "buy"
    ? `Buy ${t.symbol} with virtual SOL`
    : `Sell ${t.symbol}${pos ? " (holding " + pos.qty.toLocaleString("en-US", { maximumFractionDigits: 4 }) + ")" : " (no position)"}`;
  $("#execBtn").className = "btn btn-block " + (tradeSide === "buy" ? "btn-buy" : "btn-sell");
  // Position-sizing helper: risk% of equity / stop distance
  const riskPct = parseFloat($("#riskPct").value) || 0;
  const stopPct = parseFloat($("#stopPct").value) || 0;
  if (riskPct > 0 && stopPct > 0) {
    const sizeSol = eq * (riskPct / 100) / (stopPct / 100);
    $("#sizingHint").innerHTML =
      `Sizing helper: risking <strong>${riskPct}%</strong> of equity (${(eq * riskPct / 100).toFixed(2)} SOL) ` +
      `with a <strong>${stopPct}%</strong> stop suggests a position of ≈ <strong>${sizeSol.toFixed(2)} SOL</strong> ` +
      `(≈ ${fmtUsd(sizeSol * solPrice)}). <a href="#" id="applySize">Apply</a>`;
    const link = $("#applySize");
    if (link) link.addEventListener("click", (e) => { e.preventDefault(); $("#tradeSol").value = sizeSol.toFixed(2); });
  }
  renderPositions(); renderRisk(eq); renderHistory();
}
function renderPositions() {
  const list = Object.values(account.positions);
  $("#positions").innerHTML = list.length ? list.map((p) => {
    const t = tokens.find((x) => x.id === p.id);
    const val = positionValueSol(p), pnl = val - p.costSol;
    return `<div class="pos"><div class="pos-head"><span>${esc(p.symbol)} · ${p.qty.toLocaleString("en-US", { maximumFractionDigits: 4 })}</span>
      <span class="${pctClass(pnl)}">${pnl >= 0 ? "+" : ""}${pnl.toFixed(2)} SOL</span></div>
      <small>Avg entry ${fmtUsd(p.avgPrice)} · now ${t ? fmtUsd(t.price) : "—"} · value ${val.toFixed(2)} SOL · cost ${p.costSol.toFixed(2)} SOL</small></div>`;
  }).join("") : `<p class="empty">No positions yet. Pick a token and place a paper trade.</p>`;
}
function renderRisk(eq) {
  const invested = eq - account.balanceSol;
  const exposure = eq > 0 ? invested / eq * 100 : 0;
  const vals = Object.values(account.positions).map(positionValueSol);
  const conc = eq > 0 && vals.length ? Math.max(...vals) / eq * 100 : 0;
  const dd = account.peakEquitySol > 0 ? (eq - account.peakEquitySol) / account.peakEquitySol * 100 : 0;
  $("#riskStats").innerHTML = [
    ["Equity", eq.toFixed(2) + " SOL"], ["Cash", account.balanceSol.toFixed(2) + " SOL"],
    ["Exposure", exposure.toFixed(1) + "%"], ["Positions", String(vals.length)],
    ["Drawdown from peak", dd.toFixed(1) + "%"], ["Realized P&L", (account.realizedPnlSol >= 0 ? "+" : "") + account.realizedPnlSol.toFixed(2) + " SOL"],
  ].map(([l, v]) => `<div class="stat"><label>${l}</label><strong>${v}</strong></div>`).join("");
  $("#exposureBar").style.width = Math.min(100, exposure) + "%";
  $("#concBar").style.width = Math.min(100, conc) + "%";
  $("#riskHint").textContent = conc > 40
    ? "⚠ One position is over 40% of equity — concentration risk is high. Consider trimming or diversifying."
    : exposure > 80
      ? "⚠ Over 80% invested — little dry powder left if momentum flips."
      : "Risk looks balanced. Keep single-position size in check with the sizing helper.";
}
function renderHistory() {
  const h = account.history.slice(0, 8);
  $("#history").innerHTML = h.length ? h.map((x) =>
    `<div class="hist"><div class="hist-head"><span class="${x.side === "buy" ? "up" : "down"}">${x.side.toUpperCase()} ${esc(x.symbol)}</span><span>${x.sol.toFixed(2)} SOL</span></div>
     <small>${x.qty.toLocaleString("en-US", { maximumFractionDigits: 4 })} @ ${fmtUsd(x.price)} · ${new Date(x.at).toLocaleString()}</small></div>`).join("")
    : `<p class="empty">No paper trades yet.</p>`;
}
function executeTrade() {
  const t = selected(); if (!t) return;
  const sol = parseFloat($("#tradeSol").value);
  if (!sol || sol <= 0) return toast("Enter an amount in SOL first.", true);
  if (!t.price || !solPrice) return toast("No price available for this token.", true);
  if (tradeSide === "buy") {
    if (sol > account.balanceSol + 1e-9) return toast(`Not enough virtual SOL (balance ${account.balanceSol.toFixed(2)}).`, true);
    const qty = sol * solPrice / t.price;
    const pos = account.positions[t.id] || { id: t.id, symbol: t.symbol, qty: 0, costSol: 0, avgPrice: 0 };
    pos.avgPrice = (pos.avgPrice * pos.qty + t.price * qty) / (pos.qty + qty);
    pos.qty += qty; pos.costSol += sol;
    account.positions[t.id] = pos; account.balanceSol -= sol;
    account.history.unshift({ side: "buy", symbol: t.symbol, sol, qty, price: t.price, at: Date.now() });
    toast(`Paper bought ${qty.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${t.symbol} for ${sol.toFixed(2)} SOL`);
  } else {
    const pos = account.positions[t.id];
    if (!pos) return toast(`No ${t.symbol} position to sell.`, true);
    const maxSol = positionValueSol(pos);
    const sellSol = Math.min(sol, maxSol);
    const qty = sellSol * solPrice / t.price;
    const costPart = pos.costSol * (qty / pos.qty);
    account.realizedPnlSol += sellSol - costPart;
    pos.qty -= qty; pos.costSol -= costPart;
    if (pos.qty <= 1e-10) delete account.positions[t.id];
    account.balanceSol += sellSol;
    account.history.unshift({ side: "sell", symbol: t.symbol, sol: sellSol, qty, price: t.price, at: Date.now() });
    toast(`Paper sold ${qty.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${t.symbol} for ${sellSol.toFixed(2)} SOL`);
  }
  saveAccount(); renderAll();
}

/* ---------- Solana wallet (Phantom + read-only RPC) ---------- */
async function rpc(method, params) {
  let lastErr;
  for (const url of SOLANA_RPCS) {
    try {
      const res = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      const j = await res.json();
      if (j.error) throw new Error(j.error.message || "RPC error");
      return j.result;
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("RPC unreachable");
}
async function showWallet(address, label) {
  $("#walletBadge").textContent = label;
  $("#walletBadge").className = "badge badge-live";
  $("#walletBtn").textContent = address.slice(0, 4) + "…" + address.slice(-4);
  $("#walletInfo").innerHTML = `<p class="wallet-addr">${esc(address)}</p><p class="empty">Reading Solana mainnet…</p>`;
  try {
    const [bal, sigs] = await Promise.all([
      rpc("getBalance", [address]),
      rpc("getSignaturesForAddress", [address, { limit: 5 }]),
    ]);
    const sol = bal.value / 1e9;
    $("#walletInfo").innerHTML = `
      <p class="wallet-addr">${esc(address)}</p>
      <div class="stat-grid">
        <div class="stat"><label>On-chain SOL balance</label><strong>${sol.toFixed(4)} SOL</strong></div>
        <div class="stat"><label>Value</label><strong>${fmtUsd(sol * solPrice)}</strong></div>
      </div>
      <p class="hint" style="margin-top:12px"><strong>Recent signatures</strong> (Solana mainnet RPC, read-only)</p>
      ${sigs.length ? sigs.map((s) => `<p class="sig">${esc(s.signature.slice(0, 44))}… ${s.err ? '<span class="down">failed</span>' : '<span class="up">confirmed</span>'}${s.blockTime ? " · " + new Date(s.blockTime * 1000).toLocaleDateString() : ""}</p>`).join("") : '<p class="empty">No recent transactions.</p>'}`;
  } catch (e) {
    $("#walletInfo").innerHTML = `<p class="wallet-addr">${esc(address)}</p><p class="empty">Could not reach Solana RPC right now (${esc(e.message)}). Wallet address is set; balances will load on retry.</p>`;
  }
}
async function connectWallet() {
  const provider = window.solana;
  if (provider && provider.isPhantom) {
    try {
      const resp = await provider.connect();
      showWallet(resp.publicKey.toString(), "PHANTOM CONNECTED");
      toast("Phantom connected (read-only use)");
    } catch (e) { toast("Wallet connection cancelled.", true); }
  } else {
    toast("Phantom not detected — showing demo wallet instead.", true);
    showWallet(DEMO_WALLET, "DEMO WALLET");
  }
}

/* ---------- Wire up ---------- */
function renderAll() { renderScanner(); renderDetail(); }
document.querySelectorAll("#scannerTable th[data-sort]").forEach((th) =>
  th.addEventListener("click", () => {
    if (sortKey === th.dataset.sort) sortDir *= -1;
    else { sortKey = th.dataset.sort; sortDir = th.dataset.sort === "name" || th.dataset.sort === "rank" ? 1 : -1; }
    renderScanner();
  }));
$("#search").addEventListener("input", renderScanner);
$("#filter").addEventListener("change", renderScanner);
$("#refreshBtn").addEventListener("click", loadData);
$("#tabBuy").addEventListener("click", () => { tradeSide = "buy"; $("#tabBuy").className = "tab active-buy"; $("#tabSell").className = "tab"; updateTradePanel(); });
$("#tabSell").addEventListener("click", () => { tradeSide = "sell"; $("#tabSell").className = "tab active-sell"; $("#tabBuy").className = "tab"; updateTradePanel(); });
document.querySelectorAll(".pct-row button").forEach((b) => b.addEventListener("click", () => {
  const pct = parseFloat(b.dataset.pct) / 100;
  const base = tradeSide === "buy" ? account.balanceSol
    : (account.positions[selectedId] ? positionValueSol(account.positions[selectedId]) : 0);
  $("#tradeSol").value = (base * pct).toFixed(2);
}));
$("#riskPct").addEventListener("input", updateTradePanel);
$("#stopPct").addEventListener("input", updateTradePanel);
$("#execBtn").addEventListener("click", executeTrade);
$("#resetBtn").addEventListener("click", () => {
  account = { balanceSol: 100, positions: {}, history: [], peakEquitySol: 100, realizedPnlSol: 0 };
  saveAccount(); renderAll(); toast("Paper account reset to 100 SOL");
});
$("#walletBtn").addEventListener("click", connectWallet);
$("#demoWalletBtn").addEventListener("click", () => showWallet(DEMO_WALLET, "DEMO WALLET"));

const modal = $("#settingsModal");
$("#settingsBtn").addEventListener("click", () => {
  $("#apiKeyInput").value = localStorage.getItem(LS.key) || "";
  $("#keyStatus").textContent = localStorage.getItem(LS.key) ? "A key is saved in this browser." : "No key saved — using public/sample data.";
  modal.classList.remove("hidden");
});
$("#closeSettingsBtn").addEventListener("click", () => modal.classList.add("hidden"));
modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.add("hidden"); });
$("#saveKeyBtn").addEventListener("click", () => {
  const v = $("#apiKeyInput").value.trim();
  if (v) localStorage.setItem(LS.key, v); else localStorage.removeItem(LS.key);
  modal.classList.add("hidden"); loadData();
  toast(v ? "API key saved locally — loading live Analyst data" : "Key cleared");
});
$("#clearKeyBtn").addEventListener("click", () => {
  localStorage.removeItem(LS.key); $("#apiKeyInput").value = "";
  $("#keyStatus").textContent = "Key cleared.";
});

loadData();
setInterval(loadData, 120000); // gentle auto-refresh; sample/public tiers tolerate this
