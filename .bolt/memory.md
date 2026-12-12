# Project memory

## Product intent & audience

- **KeyForge** — multi-provider API gateway/reseller platform on Vite + React + Supabase, operating a **seller model**: sellers connect/upload provider credentials; admin resells API access downstream.
- Roles: **Admin** (approves/suspends seller GCP projects & credentials, manages wallets/funds, handles withdrawals, sets earnings rate, profit overview) and **Seller** (registers with auto role `seller`, connects GCP projects, tracks usage/earnings, requests withdrawals).
- **Earnings model switched from active-time counting to usage-based**: admin sets a rate = dollars earned per **$100 of GCP usage** (default $3). Earnings only display after a seller crosses a **minimum $100 real usage** threshold (first shown earning starts at $3-equivalent); progress indicator shows remaining amount until threshold. Old per-file live time counters superseded by this metric.
- **GCP auto-connect flow (new "Connect GCP" seller page)**: seller submits a project ID, receives a **one-time Cloud Shell script** that automatically creates a service account, assigns roles, lifts key-creation restriction, generates a JSON key, and posts it **directly to admin** — key never passes through the seller's hands. Sellers may connect **unlimited projects** and can **remove** any project from KeyForge (project remains on Google's side; only the connection is deleted). Script shows a warning if org policy blocks key creation, for admin review.
- Script provisions: `Service Usage Consumer`, `Service Account User`, Vertex AI/Agent Platform admin role, and disables the `DisableServiceAccountKeyCreation` restriction.
- Withdrawal flow unchanged: request deducts from wallet immediately; admin Approve (payout) or Reject (auto refund). Payouts crypto-only to seller-supplied BEP20 address, processed manually by admin.
- Marketplace/Packages pages removed — no package purchase flow. Gateway mechanics (token verify, balance check, forward to provider, deduct cost×markup, usage log with seller attribution) remain the engine.

## Brand personality & voice

- Professional reseller/tooling product tone; Bengali communication with English technical terms (brand "KeyForge").

## Visual design & UX direction

- Admin side: Seller Files/Projects (approve/suspend), Sellers (suspend/activate, wallet ± funds), Withdrawals (BEP20 copy + approve/reject), Overview with **"Seller Earnings Rate"** config box + spend/gross-profit/usage metrics.
- Seller side: Dashboard (wallet balance, **usage-based Earnings card** with min-threshold progress bar), My JSON Files, **Connect GCP** page (project ID input → one-time script display, connected projects list with Remove), Withdraw (BEP20 form).
- Vendor stack per `.bolt/prompt` (Tailwind, lucide-react, `@/` alias, react-router); no extra UI packages.

## Decisions, constraints & rationale

- Auth via Supabase; signup trigger creates profiles; role constraint includes `admin`/`seller` (new signups default seller).
- Earnings computed from **real GCP usage credits**, not time — rationale: aligns seller income with actual consumption; threshold prevents micro-payout noise.
- Credential JSONs, admin credentials, wallet addresses, and service-account keys are sensitive — stored server-side (Supabase), never in client code or memory; keys routed straight to admin by design.
- Supabase `apply_migration` silently failed for DDL previously — use `execute_sql` with idempotent SQL in small chunks; keep this pattern.
- Admin-set earnings rate stored as a configurable setting (not hardcoded) so it can change anytime.

## Open questions & assumptions

- Exact payout timing for usage-based earnings (withdrawable immediately after threshold, or periodic settlement?).
- Whether org-policy-blocked sellers get a manual admin approval path or are rejected outright.
- Which providers beyond Gemini/GCP to support; provider IAM/commercial-use authorization.
- Rate limiting / per-seller usage caps and provider failover strategy undefined.
- Whether automated on-chain crypto payout or API self-serve key rotation is wanted next.