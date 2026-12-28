# Sqr Project Rules

> **Plan first:** Always read `PLAN.md` before starting any new milestone or feature, and verify scope against it[cite: 1].

## 1. Brand & Licensing
- **Wordmark / prose / domains / legal text:** Always use **Sqr**.
- **Logo / header mark:** Use **Sqr.** only in the stylized logo component.
- **License posture:** Proprietary / closed-source (WinRAR-style: free personal/non-commercial, paid commercial/org workspaces). Do not add OSS/MIT/AGPL headers or suggest public forks unless explicitly requested.

## 2. Non-Negotiable Architecture Invariants
- **Zero custody (RBI PA exempt):** Never add wallets, escrow, balances held by Sqr, or server-side UPI Collect flows[cite: 1]. Settlements stay client-side deep links/QRs + copy fallback + soft confirmation[cite: 1].
- **Integer minor units only:** All money math and DB minor-unit fields use `bigint` (paise/cents)[cite: 1]. Never use floating-point numbers for currency calculations[cite: 1].
- **Immutable source of truth:** **Simplified** (Greedy) and **Pairwise** are pure read-time projections over `expenses`, `expense_splits`, and `settlements`—never mutate ledger history on mode toggle[cite: 1].
- **Identity separation:** Ledger math and foreign keys reference `group_members.id`, not `auth.users.id`, so placeholders, claiming, and DPDP anonymization stay lossless[cite: 1].

## 3. Module Boundaries
- `src/lib/engine/**`: Pure TypeScript only. Zero React, Next.js, or Supabase imports[cite: 1]. Deterministic tie-breaking (`member_id ASC`)[cite: 1].
- `src/lib/rails/**`: Modular payment-rail adapters (`upi.ts` active; international adapters stay isolated/stubbed until enabled)[cite: 1].
- `src/app/api/**` & `supabase/migrations/**`: Enforce auth, DPDP export/anonymization, and strict RLS/RPC state transitions (`PENDING_CONFIRMATION` -> `CONFIRMED` / `DISPUTED`)[cite: 1].

## 4. Security, Privacy & Agent Hygiene
- Never commit or paste real `.env` values, API keys, or service-role secrets into prompts or diffs.
- Keep placeholder domain/grievance values in config/env constants (`sqr.app`, `grievance@sqr.app`) rather than hardcoding them across components[cite: 1].
- Preserve DPDP anonymization (`"Deleted Member"`) when modifying member or account-deletion flows[cite: 1].

## 5. Verification & Repo Sync Before Finishing
- Scope changes to the active milestone (`PLAN.md`); avoid unrequested refactors[cite: 1].
- Run and report: `npm test`, `npm run typecheck`, and `npm run build` (when UI/routing changes).
- At the end of every completed milestone or feature, always output exact Git commands to sync the repo (adjusting `<branch>` if not on `main`):
  ```bash
  git status
  git add -A
  git commit -m "<type>(<scope>): <short summary>"
  git pull --rebase origin <branch>
  git push -u origin <branch>