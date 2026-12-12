# 📡 LongTail Radar — Solana Token Scanner & Paper-Trading Dashboard

A Solana token scanner and paper-trading dashboard using **CoinGecko API** data to spot momentum, size positions, and track risk — built for the **Long Tail: CoinGecko × Superteam Solana Hackathon** (Trading & Financial Markets track).

![Scanner](screenshots/scanner.png)
![Paper trading & risk desk](screenshots/paper-trading.png)

## What it does

- **🔎 Solana token scanner** — live table of the Solana ecosystem (price, 1h/24h/7d change, 24h volume, market cap) with a computed **momentum score (0–100)** blending short/medium-term trend, volume-vs-market-cap turnover, and distance from ATH. Sortable columns, search, and filters (gainers / losers / high momentum / high volume).
- **📈 Token detail** — 7-day sparkline chart (canvas), key stats, volume/market-cap ratio, distance from ATH.
- **📝 Paper trading** — virtual **100 SOL** account. Buy/sell any scanned token at the live price, percentage quick-size buttons, average-entry tracking, realized + unrealized P&L, full trade history — persisted in `localStorage`.
- **🎯 Position-sizing helper** — enter risk-per-trade % and stop distance %; the app suggests a position size in SOL (risk ÷ stop), one click to apply.
- **🛡 Risk desk** — equity, cash, exposure %, position count, drawdown from peak, realized P&L, plus exposure and concentration bars with plain-language warnings.
- **◎ Solana wallet** — connect Phantom (`window.solana`) or use a read-only demo wallet. Real on-chain SOL balance and recent transaction signatures are read live from Solana mainnet JSON-RPC. **Read-only: the app never sends transactions or asks for signatures.**
- **Never looks broken** — three-tier data fallback (Analyst key → CoinGecko public API → bundled sample dataset, clearly labelled in the UI), graceful rate-limit handling, gentle 2-minute auto-refresh. Dark trading-terminal UI, mobile-friendly.

## How CoinGecko API is used

CoinGecko data is the core of the scanner, detail view, momentum score, and paper-trading prices.

- Endpoint: `GET /coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=50&page=1&sparkline=true&price_change_percentage=1h,24h,7d`
  - With an **Analyst key**: `https://pro-api.coingecko.com/api/v3/...` with the `x-cg-pro-api-key` header.
  - Without a key: the same path on the public `https://api.coingecko.com/api/v3` demo tier.
  - If both are unreachable/rate-limited: a bundled sample dataset renders instead, with a **SAMPLE DATA** badge so it is never mistaken for live prices.
- Fields used: `current_price`, `price_change_percentage_1h/24h/7d_in_currency`, `total_volume`, `market_cap`, `market_cap_rank`, `ath_change_percentage`, `high_24h`, `low_24h`, `sparkline_in_7d.price`, `image`.
- The SOL/USD price from the same response converts paper-trading balances (SOL ↔ USD) and wallet values.
- The API key is **never hardcoded**: paste it in-app via **⚙ API Key** (stored only in your browser's `localStorage`, sent only to CoinGecko), or see `.env.example` for the variable name used by tooling.

## How Solana is used

- **Wallet connect** — Phantom via the injected `window.solana` provider (`connect()` → public key). No signing, no transactions.
- **On-chain reads (Solana mainnet JSON-RPC, `https://api.mainnet-beta.solana.com`)**:
  - `getBalance` — the connected/demo wallet's real SOL balance, shown with USD value.
  - `getSignaturesForAddress` — the wallet's 5 most recent transaction signatures with confirmation status and date.
- **Solana-native denomination** — the paper account, position sizing, and risk desk are all denominated in SOL, priced off CoinGecko's SOL/USD feed, so traders think in the unit they actually trade.
- A read-only **demo wallet** is built in so judges without Phantom can still see live on-chain data.

## Setup

No build step — plain HTML/CSS/JS.

```bash
git clone <this-repo>
cd long-tail-coingecko
cp .env.example .env   # optional, for reference; the browser app takes the key via ⚙ API Key
python3 -m http.server 8000
# open http://localhost:8000
```

Or deploy the folder as-is to any static host (Netlify, Vercel, GitHub Pages).

### `.env.example`

```bash
# CoinGecko Analyst API key (hackathon complimentary access).
# In the browser app, paste the key via the "⚙ API Key" button instead —
# it is stored only in localStorage and sent only to CoinGecko.
# NEVER commit a real key to git.
COINGECKO_API_KEY=CG-your-analyst-key-here

# Optional: Solana JSON-RPC endpoint (defaults to public mainnet-beta)
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
```

## Tech

Vanilla HTML/CSS/JavaScript, canvas sparklines, `localStorage` persistence. No frameworks, no build step, no backend — the API key never leaves the user's browser except to CoinGecko itself.

## Screenshots

| Scanner | Paper trading & risk |
|---|---|
| ![Scanner](screenshots/scanner.png) | ![Paper trading](screenshots/paper-trading.png) |

## Disclaimer

Paper trading only, with virtual funds. Momentum scores are a screening aid, not financial advice. Market data by [CoinGecko](https://www.coingecko.com/en/api).

## License

MIT — see [LICENSE](LICENSE).
