# AGENTS.md — Sqr (`Sqr.`)

> Always read `PLAN.md` before making architectural or schema changes.
> **Brand rule:** Use **Sqr** in prose, domains, titles, and legal text. Use **Sqr.** strictly as the stylized logo/header mark.

## Brand & Licensing
- **Wordmark / prose / domains / legal text:** Always use **Sqr**.
- **Logo / header mark:** Use **Sqr.** only in the stylized logo component.
- **License posture:** Proprietary / closed-source (WinRAR-style: free personal/non-commercial, paid commercial/org workspaces). Do not add OSS/MIT/AGPL headers or suggest public forks unless explicitly requested.

## Architectural Invariants
1. **Zero custody / RBI PA exempt:** Never integrate bank payout/collection APIs, escrow, or server-side fund routing. All payments are client-side deep links/QRs with user-attested soft confirmations.
2. **Integer minor units everywhere:** All monetary values and calculations use `bigint` minor units (paise/cents). Floating-point money math is strictly banned.
3. **Immutable source of truth:** Switching between **Simplified** and **Direct/Pairwise** is a pure read-time projection over `expenses`, `expense_splits`, and `settlements`. Never mutate rows when toggling modes.
4. **Ledger identity ≠ Auth identity:** Expenses and settlements reference `group_members.id`, never `auth.users.id`.

## Module Boundaries
- `src/lib/engine/**` — Pure TypeScript only. Zero React, Next.js, or Supabase imports.
- `src/lib/rails/**` — Modular payment-rail adapters implementing `PaymentRailAdapter` (`types.ts`). Zero React or Supabase imports.
- `src/lib/config/site.ts` — Centralized brand/domain/grievance metadata (`sqr.app`, `grievance@sqr.app`). Do not hardcode outside config/constants.

## Engine & Rail Rules
- **Simplification:** Greedy `O(n log n)` with deterministic `member_id ASC` tie-breaking.
- **UPI (`src/lib/rails/upi.ts`):** Validate VPA, format `am` strictly to 2 decimal places, sanitize `tn` (alphanumeric/spaces, max 50 chars), keep optional `tr` parser-safe, expose Copy Fallback unconditionally, and validate 12-digit numeric UTRs.
- **Conservation invariant:** Every engine test must assert `sum(netBalances) === 0n`.

## Workflow & Git Sync
After completing a milestone:
1. Update the status and Progress Log in `PLAN.md`.
2. Run `npm test`, `npm run typecheck`, and (for UI/build milestones) `npm run build`.
3. Provide the exact Git sync commands:

```bash
git status
git add -A
git commit -m "<conventional-commit-message>"
git push -u origin main