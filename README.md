# Inculcate Kids — Influencer Suite

A self-serve portal where partnered influencers track the users they refer,
view conversion analytics in near real time, see their earnings, get paid out,
and chat with the rest of the creator community. Built per the
[PRD](../inculcate_influencer_suite_prd%20(1).md).

**Stack**

| Layer        | Choice                                                              |
| ------------ | ------------------------------------------------------------------- |
| Frontend     | React 18 + Vite + TypeScript + Tailwind CSS                         |
| Routing      | `react-router-dom` v7                                               |
| Charts       | `recharts`                                                          |
| Backend      | Cloudflare Workers (`hono` v4)                                      |
| Database     | Cloudflare **D1** (SQLite at the edge)                              |
| Sessions/RL  | Cloudflare **KV**                                                   |
| File storage | Cloudflare **R2** (S3-compatible)                                   |
| Real-time    | Cloudflare **Durable Objects** + native WebSocket                   |
| Auth         | JWT (HS256) in HttpOnly cookies, hand-rolled via Web Crypto         |
| Money rails  | Razorpay X (default, configurable per env)                          |

The Worker bundles both the JSON API (`/api/*`) and the public referral
redirect (`/r/:code`), and serves the React SPA from the built static
`dist/client` directory via the `[assets]` binding. One deploy, one origin.

---

## Brand

Themed with the official [Inculcate Kids brand kit](../) — Plus Jakarta Sans
+ Fredoka One, navy `#232045`, cream `#F7EAC2`, and the five-petal palette
(marigold `#FB7539`, sun `#FFB517`, leaf `#D4DF2A`, sky `#26AEF5`,
lotus `#BB5CFF`).

All tokens live in [tailwind.config.js](./tailwind.config.js) and
[src/client/styles/globals.css](./src/client/styles/globals.css).

---

## Quick start

```bash
cd in.kids-app-influncer
cp .env.example .env
npm install

# Provision Cloudflare bindings (one-time)
npx wrangler d1 create inculcate-influencer       # paste the id into wrangler.toml
npx wrangler kv namespace create KV                # paste the id into wrangler.toml
npx wrangler r2 bucket create inculcate-influencer-assets

# Run migrations locally
npm run db:migrate:local
npm run db:seed:local                              # optional dev seed

# Start the API (Wrangler) and the SPA (Vite) in two terminals
npm run dev:worker      # → http://127.0.0.1:8787
npm run dev             # → http://localhost:5173 (proxies /api and /r to :8787)
```

**Dev login (after seed):**
- `admin@inculcate.app` / `password123` → super-admin
- `demo@inculcate.app` / `password123` → approved influencer with sample links

---

## Deploying to Cloudflare

```bash
# Set secrets per environment
npx wrangler secret put JWT_SECRET
npx wrangler secret put RAZORPAY_KEY_ID
npx wrangler secret put RAZORPAY_KEY_SECRET
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put EMAIL_FROM

# Run remote migrations
npm run db:migrate:remote

# Build SPA + deploy worker
npm run deploy
```

> All business knobs (commission rate, attribution window, TDS thresholds…)
> live in [wrangler.toml](./wrangler.toml) and [.env.example](./.env.example).
> Product can override them per environment without code changes.

---

## Project layout

```
in.kids-app-influncer/
├── src/
│   ├── client/                    # React SPA
│   │   ├── components/
│   │   │   ├── layout/            # SuiteLayout, AdminLayout
│   │   │   └── ui/                # Logo, Button, Input, Card, Badge, EmptyState
│   │   ├── lib/                   # api, auth context, cn, format
│   │   ├── pages/
│   │   │   ├── admin/             # Admin console pages
│   │   │   └── (Login, Signup, Onboarding, Dashboard, Links, …)
│   │   ├── styles/globals.css
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── worker/                    # Cloudflare Worker (API)
│   │   ├── durable/chat-room.ts   # Global community chat DO
│   │   ├── lib/                   # env, crypto, auth, rate-limit
│   │   ├── routes/                # auth, referral, influencer, admin, chat
│   │   └── index.ts               # Hono app + DO export + SPA fallback
│   └── shared/types.ts            # API DTOs shared by client & worker
├── migrations/                    # D1 schema + dev seed
├── public/                        # favicon
├── index.html
├── vite.config.ts
├── wrangler.toml
├── tailwind.config.js
├── tsconfig.json
└── package.json
```

---

## What's implemented

- ✅ Email/password auth with HttpOnly-cookie JWT (15m access + 30d refresh planned)
- ✅ KYC onboarding form (name, PAN, mobile, UPI, bank, address, social handles)
- ✅ Referral link generator (base62 8-char slug) + click handler with cookie attribution
- ✅ Analytics dashboard — KPIs, funnel, daily chart, per-link table, recent activity
- ✅ Earnings ledger + status lifecycle (`pending → available → paid_out`)
- ✅ Payouts (monthly cycles, TDS auto-calc above ₹15k FY)
- ✅ Asset library (R2-backed, platform-tag filters)
- ✅ Community chat over a Durable Object (WS, @mentions → notifications, pin, soft-delete)
- ✅ Admin console (approve/reject/ban/mute, payout queue, ledger, asset uploads, announcements)
- ✅ Self-referral block, IP/device fingerprint capture, rate limiting on `/r/`
- ✅ Razorpay X / refund webhooks (`/api/internal/track-conversion`, `…/track-refund`)

## Open decisions (PRD §13)

| #   | Decision                     | Current default in code                       |
| --- | ---------------------------- | --------------------------------------------- |
| 1   | Refund clawback window       | 7 days (`REFUND_CLAWBACK_DAYS`)               |
| 2   | Attribution                  | First-click, 30-day cookie                    |
| 3   | Onboarding                   | Self-signup → KYC → admin approval            |
| 4   | Payout rail                  | Razorpay X (`PAYOUT_RAIL`)                    |
| 5   | Tech stack                   | React + Cloudflare (this repo)                |
| 6   | Self-signup form             | Built-in (`/signup`)                          |

---

## Useful commands

```bash
npm run typecheck          # Project-wide TS check (client + worker)
npm run build              # Build the SPA into dist/client
npm run dev                # Vite dev server (5173) with /api & /r proxied to wrangler
npm run dev:worker         # Wrangler dev (D1, KV, R2, DO bindings active)
npm run db:migrate:local   # Apply migrations to local D1
npm run db:seed:local      # Insert seed admin + demo influencer
```

---

## License

© Inculcate Technologies. All rights reserved.
