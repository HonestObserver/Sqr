# Sqr (`Sqr.`) — Technical Architecture & Product Blueprint

> **Scope:** Phase 1 MVP (India / UPI, Personal free forever) with clean architectural seams for Phase 2 (international rails, multi-currency FX) and the Commercial/Organization tier (WinRAR-style paid workspaces).  
> **Brand rule:** Use **Sqr** in prose, domains, titles, and legal text. Use **Sqr.** strictly as the stylized logo/header mark.

---

## 0. Opinionated Stack Decision

Use **Next.js (App Router) + TypeScript + Tailwind CSS + Framer Motion + `qrcode.react` + Serwist (PWA) + Supabase (Postgres, Auth, Realtime, RLS)**.

**Why Next.js App Router over Vite SPA:**
- Dynamic Open Graph previews for `sqr.app/join/<code>` invite links shared on WhatsApp/Telegram.
- Clean server-side Route Handlers for DPDP Act one-click JSON/CSV export, account deletion/anonymization, and (Phase 2) FX rate snapshotting.
- Fast marketing landing page + zero-friction installable PWA shell for the authenticated `(app)` group.

**Key architectural invariants:**
1. **Zero custody / RBI PA exempt:** Sqr never touches, pools, routes, or verifies funds through a bank API. It generates client-side deep links/QRs and records soft, user-attested confirmation states.
2. **Integer minor units everywhere:** Every monetary column and calculation uses `BIGINT` minor units (paise/cents). Floats (`0.1 + 0.2`) are banned from the ledger and calculation engine.
3. **Immutable source of truth:** Toggling between **Simplified** and **Direct/Pairwise** is a pure read-time projection over `expenses`, `expense_splits`, and `settlements`. It never mutates rows.
4. **Ledger identity ≠ Auth identity:** Expenses and settlements reference `group_members.id`, never `auth.users.id`. This makes placeholder members, account claiming, and DPDP deletion/anonymization mathematically lossless.

---

## 1. Finalized Folder & Module Architecture

Strict separation between UI, deterministic math, payment-rail adapters, and Supabase I/O so the debt engine and adapters are 100% unit-testable without React or network mocks.

```text
sqr/
├── supabase/
│   ├── migrations/
│   │   ├── 0001_core_schema.sql          # profiles, payment_handles, orgs, groups, members
│   │   ├── 0002_ledger_and_audit.sql     # expenses, splits, settlements, audit_logs, consent_logs
│   │   ├── 0003_rls_and_rpcs.sql         # RLS policies, security-definer helpers, join/claim/delete RPCs
│   │   └── 0004_realtime.sql             # Publication setup for live sync
│   └── seed.sql                          # Local dev fixtures
├── public/
│   ├── manifest.json                     # PWA manifest (name: "Sqr", short_name: "Sqr")
│   └── icons/                            # Maskable & monochrome icons
└── src/
    ├── app/
    │   ├── layout.tsx                    # ThemeProvider (dark/light), fonts (Geist/Inter + tabular nums)
    │   ├── (marketing)/
    │   │   ├── page.tsx                  # Clean product page + WinRAR licensing note
    │   │   └── privacy/page.tsx          # DPDP notice + Grievance Officer contact placeholder
    │   ├── (auth)/
    │   │   ├── login/page.tsx            # Google OAuth + Email Magic Link + DPDP consent checkbox
    │   │   └── callback/route.ts         # Supabase OAuth / Magic Link exchange
    │   ├── join/[code]/page.tsx          # Dynamic OG card + join/claim placeholder flow
    │   ├── (app)/
    │   │   ├── layout.tsx                # Sidebar/bottom-nav shell, global search/cmd+k, Realtime provider
    │   │   ├── dashboard/page.tsx        # Global "You Owe" / "You Are Owed" aggregator
    │   │   ├── groups/[id]/page.tsx      # Group ledger + Simplified/Pairwise toggle
    │   │   ├── org/[slug]/page.tsx       # Commercial workspace (Treasurer/Auditor/Exports)
    │   │   └── settings/
    │   │       ├── profile/page.tsx      # Display name + global payment_handles
    │   │       └── privacy/page.tsx      # DPDP 1-click export & account deletion
    │   └── api/
    │       ├── dpdp/export/route.ts      # Server-generated portable JSON/CSV archive
    │       └── dpdp/delete/route.ts      # Triggers anonymize_and_delete_account() RPC
    ├── components/
    │   ├── ui/                           # Primitives (Button, Dialog/Drawer, Toggle, Badge, Input)
    │   ├── brand/SqrLogo.tsx             # Stylized "Sqr." wordmark SVG
    │   ├── dashboard/                    # BalanceSummaryCard, ActionableTransferRow
    │   ├── groups/                       # SettlementModeToggle, ExpenseFormSheet, MemberChip
    │   ├── settle/                       # SettleUpModal, UpiQrCard, CopyFallbackBar, UtrInput
    │   └── org/                          # RoleBadge, AuditLogTable, ExportMenu
    ├── lib/
    │   ├── engine/                       # PURE TS — zero React, zero Supabase imports
    │   │   ├── types.ts                  # MinorUnit, LedgerExpense, LedgerSettlement, TransferEdge
    │   │   ├── split.ts                  # Equal/exact/percentage/shares + largest-remainder allocation
    │   │   ├── balances.ts               # Net balance computation per group_member_id
    │   │   ├── simplified.ts             # Greedy min-cash-flow (+ optional exact subset pre-pass)
    │   │   ├── pairwise.ts               # Direct per-pair netted IOUs
    │   │   ├── currency.ts               # Formatting (INR ₹ / Intl.NumberFormat) + minor-unit parsing
    │   │   └── __tests__/                # Property-based & edge-case unit tests (Vitest)
    │   ├── rails/                        # Modular Payment-Rail Adapter Pattern
    │   │   ├── types.ts                  # PaymentRailAdapter interface & PayPayload
    │   │   ├── registry.ts               # Resolves best adapter for (rail, currency, platform)
    │   │   ├── upi.ts                    # Phase 1: upi://pay deep link, QR payload, copy text, UTR regex
    │   │   └── adapters/                 # Phase 2 stubs (unregistered until enabled)
    │   │       ├── venmo.ts
    │   │       ├── cashapp.ts
    │   │       ├── paypal.ts
    │   │       ├── sepa-epc.ts
    │   │       ├── pix.ts
    │   │       └── paynow.ts
    │   ├── supabase/
    │   │   ├── client.ts                 # Browser client
    │   │   ├── server.ts                 # SSR/Route Handler client
    │   │   ├── database.types.ts         # Generated via `supabase gen types`
    │   │   └── realtime.ts               # Group & global subscription hooks
    │   └── compliance/
    │       ├── dpdp.ts                   # Consent version constant, grievance metadata
    │       └── exports/                  # CSV / PDF / Tally XML builders (Org tier)
    └── hooks/
        ├── useDevicePlatform.ts          # Mobile vs. Desktop detection for Intent vs. QR default
        └── useSettlementView.ts          # Switches Simplified/Pairwise via pure engine memo
```

### Payment-Rail Adapter Contract (`src/lib/rails/types.ts`)
```ts
export type RailCode = 'upi' | 'venmo' | 'cashapp' | 'paypal' | 'sepa_epc' | 'pix' | 'paynow';

export interface PaymentIntentInput {
  handle: string;
  recipientName: string;
  amountMinor: bigint;
  currency: string;
  note: string;
}

export interface PaymentRailAdapter {
  readonly code: RailCode;
  readonly supportedCurrencies: readonly string[];
  validateHandle(handle: string): boolean;
  buildDeepLink(input: PaymentIntentInput): string | null; // e.g., upi://pay?pa=...&am=...&cu=INR
  buildQrPayload(input: PaymentIntentInput): string | null;
  buildCopyFallback(input: PaymentIntentInput): { label: string; handle: string; amountFormatted: string };
  validateReference?(ref: string): boolean; // e.g., 12-digit numeric UTR for UPI
}
```
> **UPI implementation detail (`upi.ts`):** Format `am` strictly to 2 decimal places (`(Number(amountMinor) / 100).toFixed(2)`), sanitize `tn` (note) to alphanumeric/spaces max 50 chars, and keep `tr` (optional short settlement ID) safe for GPay/PhonePe/Paytm parsers. Always expose the Copy Fallback regardless of platform because several apps strip `am` from web-originated intents.

---

## 2. Complete Postgres Schema & RLS Policy Strategy

### Core Entity Relationships
```mermaid
erDiagram
    profiles ||--o{ payment_handles : owns
    profiles ||--o{ consent_logs : accepts
    profiles ||--o{ group_members : "maps to (nullable)"
    organizations ||--o{ organization_members : has
    organizations ||--o{ groups : "scopes (optional)"
    groups ||--o{ group_members : contains
    groups ||--o{ expenses : tracks
    groups ||--o{ settlements : records
    expenses ||--o{ expense_splits : allocates
    group_members ||--o{ expense_splits : owes
    group_members ||--o{ expenses : pays
```

### Schema SQL Design (Summary of Tables & Constraints)

1. **Enums**
   - `rail_code`: `'upi' | 'venmo' | 'cashapp' | 'paypal' | 'sepa_epc' | 'pix' | 'paynow'`
   - `org_plan`: `'free' | 'commercial'`
   - `org_role`: `'owner' | 'admin' | 'treasurer' | 'auditor' | 'member'`
   - `group_type`: `'group' | 'direct'`
   - `member_status`: `'active' | 'placeholder' | 'left' | 'deleted'`
   - `split_type`: `'equal' | 'exact' | 'percentage' | 'shares'`
   - `settlement_mode`: `'simplified' | 'pairwise'`
   - `settlement_status`: `'PENDING_CONFIRMATION' | 'CONFIRMED' | 'DISPUTED' | 'CANCELLED'` *(Note: `UNPAID` is a virtual/computed state for open suggested edges; persisting only initiated payments keeps the DB clean and avoids stale rows when new expenses are added.)*

2. **`profiles`**
   - `id uuid PK REFERENCES auth.users(id) ON DELETE CASCADE`
   - `display_name text NOT NULL`
   - `avatar_url text`
   - `default_currency char(3) NOT NULL DEFAULT 'INR'`
   - `dpdp_consent_version text`
   - `dpdp_consent_at timestamptz`
   - `is_deleted boolean NOT NULL DEFAULT false`
   - `created_at timestamptz NOT NULL DEFAULT now()`

3. **`payment_handles`** (global, future-proofed for multi-rail)
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`
   - `rail rail_code NOT NULL`
   - `handle_value text NOT NULL`
   - `display_label text`
   - `country_code char(2) NOT NULL DEFAULT 'IN'`
   - `is_default boolean NOT NULL DEFAULT false`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - Partial unique index: `UNIQUE (profile_id, rail) WHERE is_default = true`

4. **`organizations` & `organization_members`** (Commercial tier ready)
   - `organizations`: `id`, `name`, `slug UNIQUE`, `plan org_plan DEFAULT 'free'`, `gstin text`, `brand_color text`, `logo_url text`, `require_utr boolean DEFAULT false`, `created_at`
   - `organization_members`: `org_id FK`, `profile_id FK`, `role org_role NOT NULL`, `PRIMARY KEY (org_id, profile_id)`

5. **`groups`**
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `org_id uuid REFERENCES organizations(id) ON DELETE SET NULL` (NULL = personal free group)
   - `name text NOT NULL`
   - `type group_type NOT NULL DEFAULT 'group'`
   - `invite_code text UNIQUE NOT NULL` (short high-entropy base32 code)
   - `base_currency char(3) NOT NULL DEFAULT 'INR'`
   - `default_settlement_mode settlement_mode NOT NULL DEFAULT 'simplified'`
   - `is_archived boolean NOT NULL DEFAULT false`
   - `created_by uuid REFERENCES profiles(id) ON DELETE SET NULL`
   - `created_at timestamptz NOT NULL DEFAULT now()`

6. **`group_members`** (the true ledger identity)
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE`
   - `profile_id uuid REFERENCES profiles(id) ON DELETE SET NULL` (NULL when `placeholder` or `deleted`)
   - `display_name text NOT NULL` (copied on join; set to `'Deleted Member'` on DPDP deletion)
   - `status member_status NOT NULL DEFAULT 'active'`
   - `is_admin boolean NOT NULL DEFAULT false`
   - `joined_at timestamptz NOT NULL DEFAULT now()`
   - `claimed_at timestamptz`
   - Partial unique index: `UNIQUE (group_id, profile_id) WHERE profile_id IS NOT NULL`

7. **`expenses`**
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE`
   - `title text NOT NULL`
   - `notes text`
   - `amount_minor bigint NOT NULL CHECK (amount_minor > 0)`
   - `currency char(3) NOT NULL DEFAULT 'INR'`
   - `base_currency char(3) NOT NULL DEFAULT 'INR'`
   - `exchange_rate numeric(18,8) NOT NULL DEFAULT 1.0 CHECK (exchange_rate > 0)`
   - `base_amount_minor bigint NOT NULL CHECK (base_amount_minor > 0)`
   - `paid_by_member_id uuid NOT NULL REFERENCES group_members(id)`
   - `split_type split_type NOT NULL DEFAULT 'equal'`
   - `category text`
   - `incurred_at timestamptz NOT NULL DEFAULT now()`
   - `created_by uuid REFERENCES profiles(id) ON DELETE SET NULL`
   - `is_deleted boolean NOT NULL DEFAULT false` (soft delete preserves audit trail)
   - `updated_at timestamptz NOT NULL DEFAULT now()`

8. **`expense_splits`**
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE`
   - `member_id uuid NOT NULL REFERENCES group_members(id)`
   - `owed_amount_minor bigint NOT NULL CHECK (owed_amount_minor >= 0)`
   - `owed_base_amount_minor bigint NOT NULL CHECK (owed_base_amount_minor >= 0)`
   - `raw_share numeric(12,4)` (optional % or share weight for edit replay)
   - `UNIQUE (expense_id, member_id)`

9. **`settlements`**
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE`
   - `from_member_id uuid NOT NULL REFERENCES group_members(id)`
   - `to_member_id uuid NOT NULL REFERENCES group_members(id)`
   - `CHECK (from_member_id <> to_member_id)`
   - `amount_minor bigint NOT NULL CHECK (amount_minor > 0)`
   - `currency char(3) NOT NULL DEFAULT 'INR'`
   - `exchange_rate numeric(18,8) NOT NULL DEFAULT 1.0`
   - `base_amount_minor bigint NOT NULL CHECK (base_amount_minor > 0)`
   - `rail_used rail_code`
   - `status settlement_status NOT NULL DEFAULT 'PENDING_CONFIRMATION'`
   - `utr_reference text` (optional on personal; enforced by app/RPC when `organizations.require_utr = true`)
   - `note text`
   - `paid_at timestamptz NOT NULL DEFAULT now()`
   - `confirmed_at timestamptz`
   - `dispute_reason text`

10. **`audit_logs` & `consent_logs`**
    - `audit_logs`: Append-only for Org workspaces (`org_id`, `group_id`, `actor_profile_id`, `entity_type`, `entity_id`, `action`, `payload jsonb`, `created_at`).
    - `consent_logs`: DPDP Act proof of consent (`profile_id`, `policy_version`, `purpose`, `accepted_at`).

**Key Indexes:**
- `expenses(group_id, is_deleted, incurred_at DESC)`
- `expense_splits(member_id)`
- `settlements(group_id, status)`
- `group_members(profile_id) WHERE profile_id IS NOT NULL`

### RLS Policy Strategy (Strict Default-Deny)

Use `SECURITY DEFINER` SQL helper functions (`STABLE`, locked `search_path = public`) to avoid infinite RLS recursion and maximize index usage:
- `public.is_group_member(gid uuid) RETURNS boolean`
- `public.my_member_id(gid uuid) RETURNS uuid`
- `public.has_org_role(oid uuid, roles org_role[]) RETURNS boolean`

| Table | SELECT | INSERT | UPDATE / DELETE |
| :--- | :--- | :--- | :--- |
| `profiles` | Self, OR shares a group/org with viewer | Self (`id = auth.uid()`) | Self only (delete via DPDP RPC) |
| `payment_handles` | Self, OR shares an active group (so payers can render UPI QR) | Self only | Self only |
| `groups` | `is_group_member(id)` or org Treasurer/Auditor | Authenticated user | Group admin / Org admin |
| `group_members` | `is_group_member(group_id)` | Group admin / member adding placeholder | Group admin, or self leaving (if balance = 0) |
| `expenses` & `expense_splits` | `is_group_member(group_id)` | `is_group_member(group_id)` | Creator or group admin (soft delete via `is_deleted`) |
| `settlements` | `is_group_member(group_id)` | **Only via RPC** or `from_member_id = my_member_id(group_id)` | Transition **only via RPC** (`confirm_settlement` / `dispute_settlement` by payee or org Treasurer) |
| `audit_logs` | Org `owner`/`admin`/`treasurer`/`auditor` | **Triggers only** (no client INSERT) | **Immutable** (no UPDATE/DELETE) |

**Required `SECURITY DEFINER` RPCs:**
1. `join_group_by_code(p_code text)` — validates code without exposing `groups` publicly; returns group preview or adds caller to `group_members`.
2. `claim_placeholder_member(p_member_id uuid, p_code text)` — links `auth.uid()` to an existing `placeholder` row and sets `status = 'active'`, `claimed_at = now()`.
3. `mark_settlement_paid(...)` — validates `require_utr` if org group, inserts `PENDING_CONFIRMATION` row.
4. `resolve_settlement(p_id uuid, p_action text, p_reason text)` — payee-only (`to_member_id = my_member_id`) transition to `CONFIRMED` or `DISPUTED`.
5. `anonymize_and_delete_account()` — wipes `payment_handles`, sets `group_members.display_name = 'Deleted Member'`, `profile_id = NULL`, `status = 'deleted'`, blanks PII in `profiles`, removes `auth.users` row.

---

## 3. Edge-Case Analysis: Greedy Simplification vs. Direct Pairwise Engine

Both algorithms consume the exact same normalized inputs (`expenses`, `expense_splits`, and `settlements`) in `BIGINT` base-currency minor units.

### Fundamental Conservation Invariant
For every group, across both modes:
$$\sum_{m \in M} \text{netBalance}(m) \equiv 0$$
Unit tests must assert this invariant after every random ledger mutation.

### 1. Floating-Point Rounding (Paise / Cents)
- **Rule:** Never divide floats. For an equal split of `amountMinor` across `k` members:
  - `base = amountMinor / BigInt(k)` (integer division)
  - `remainder = amountMinor % BigInt(k)` (0 to `k-1` paise)
- **Deterministic remainder assignment:** Sort split participants deterministically by `member_id` (or place the payer last so peers don't absorb extra paise inconsistently) and give `+1n` to the first `remainder` entries.
- **Invariant:** `sum(owed_base_amount_minor) === base_amount_minor`.
- **Percentage/shares splits:** Use Largest Remainder Method (Hamilton method) on integer basis points (`0..10000`) so shares always sum cleanly to `amountMinor`.

### 2. Greedy Simplification Algorithm Edge Cases
- **Algorithm:** Compute `netBalance[m] = totalPaid[m] - totalOwed[m] + totalConfirmedSent[m] - totalConfirmedReceived[m]`. Separate into `creditors` (`> 0`) and `debtors` (`< 0`). Repeatedly match the largest creditor with the largest debtor for `min(creditor, |debtor|)`.
- **Flicker-free tie-breaking:** Always sort ties by `member_id ASC` so the suggested transfer list never jumps order between renders.
- **Optimality note:** Greedy is `O(n log n)` and guarantees at most `n - 1` transfers. Finding the *global* minimum is NP-hard, so for small groups (`n <= 12`) you can optionally add a tiny pre-pass that cancels exact 2-member and 3-member zero-sum subsets before running Greedy.

### 3. Direct / Pairwise Mode Edge Cases
- **Algorithm:** Ignore net-across-group cancellation. For each expense paid by `P`, add `owed` to directed edge `member -> P`. For each `CONFIRMED` settlement from `A` to `B`, subtract `amount` from edge `A -> B` (equivalently add to `B -> A`). Then net strictly within each unordered pair `{A, B}`.
- **Cross-mode settlement interaction:** Suppose A owes B `₹500` and B owes C `₹500`. In Simplified Mode, A pays C `₹500`. When that settlement is `CONFIRMED`, switching to Pairwise Mode accurately shows `A owes B ₹500`, `B owes C ₹500`, and `C owes A ₹500`—every individual's *net* balance is still identical (`0`), and personal pairwise transparency is preserved. Surface a subtle tooltip explaining: *"Includes cross-settled transfer from Simplified mode."*

### 4. Partial & Custom Settlements
- Allow the payer to edit the payment amount in the Settle-Up Modal (e.g., pay `₹300` toward a `₹1,000` balance).
- **State rule:**
  - `PENDING_CONFIRMATION`: Does **not** alter the authoritative ledger balance yet (prevents fake "I paid" spoofing from wiping debts). Instead, the UI renders a **"₹300 pending confirmation"** badge on the transfer row and warns before double-paying.
  - `CONFIRMED`: Subtracts from the authoritative balance immediately in both modes.

### 5. Disputed Payments
- When a payee clicks **Not received / Dispute**, status moves to `DISPUTED` with an optional reason.
- `DISPUTED` settlements are excluded from the authoritative balance (debt remains open), highlighted with an amber alert icon, and allow the payer to attach a corrected UTR and resubmit (creating a fresh `PENDING_CONFIRMATION` entry or reverting with audit log).

### 6. Deleted & Placeholder Members
- **Deleted user (`status = 'deleted'`):** Still participates in historical `expenses` as `"Deleted Member"`. Ledger math never shifts. If a deleted member still has a non-zero balance, flag it as an admin-settleable archival line rather than showing a broken Pay button.
- **Placeholder member (`status = 'placeholder'`):** Can owe/be owed immediately. On the Settle-Up Modal, if they have no linked `payment_handle`, show a manual *"Record cash/direct payment"* action + a 1-tap **"Share invite link to claim"** button.
- **Leaving a group:** Block self-leave if `netBalance !== 0n` until settled or cleared by a group admin.

### 7. Multi-Currency FX Snapshots (Phase 2 Ready)
- Expenses always lock `exchange_rate` and `base_amount_minor` at creation time. Historical balances never drift with live currency fluctuations. Phase 1 simply writes `currency = 'INR'`, `base_currency = 'INR'`, `exchange_rate = 1.0`.

---

## 4. Screen-by-Screen UI/UX Blueprint

### Visual Direction: High-Craft Linear / Raycast Aesthetic
- **Theme:** Dark-first with crisp light mode parity (`class` strategy in Tailwind).
  - Dark canvas `#0A0A0B`, elevated cards `#111114`, hairlines `rgba(255,255,255,0.08)`.
  - Light canvas `#FAFAFA`, elevated cards `#FFFFFF`, hairlines `rgba(0,0,0,0.08)`.
- **Typography:** `Inter` or `Geist Sans` for UI; **`font-variant-numeric: tabular-nums`** enforced on every currency figure.
- **Semantic color restraint:** Emerald (`#10B981`) strictly for *Owed to you / Confirmed*; Amber-Coral (`#F59E0B` / `#F43F5E`) for *You owe / Pending / Disputed*; crisp neutral zinc for everything else.
- **Brand mark:** **Sqr.** rendered with tight geometric tracking and a subtle accent dot in the header/sidebar.

### Settlement State Machine
```mermaid
stateDiagram-v2
    [*] --> UNPAID : Virtual computed edge
    UNPAID --> PENDING_CONFIRMATION : Payer taps "Mark as Paid" (+ optional UTR)
    PENDING_CONFIRMATION --> CONFIRMED : Payee taps "Received"
    PENDING_CONFIRMATION --> DISPUTED : Payee taps "Not Received"
    PENDING_CONFIRMATION --> CANCELLED : Payer cancels
    DISPUTED --> PENDING_CONFIRMATION : Payer retries / updates UTR
    CONFIRMED --> [*] : Authoritative balance updated
```

### Core Screens

1. **Global Dashboard (`/dashboard`)**
   - **Header:** **Sqr.** logo, Quick Add Expense (`+` / `Cmd+K`), theme toggle, profile menu.
   - **Top Bento Strip (2 cards):**
     - **You Owe** (total aggregated across all groups & 1-on-1s, crisp large tabular figure, subtle action list with direct **Pay** buttons).
     - **You Are Owed** (total aggregated, list with 1-tap **Nudge** copy/WhatsApp reminder + **Confirm** badge if any `PENDING_CONFIRMATION` awaits your approval).
   - **Needs Action Feed:** Pinned incoming payment confirmations ("Rahul marked ₹650 paid • UTR 4123... • [Confirm] [Dispute]").
   - **Groups & 1-on-1s List:** Compact rows with net position pill per group (`+₹1,240`, `-₹320`, `Settled`).

2. **Group View + Dual Settlement Toggle (`/groups/[id]`)**
   - **Header:** Group name, avatar stack (showing placeholder badge if unclaimed), **Invite** button (`join/<code>`), settings icon.
   - **Segmented Settlement Toggle (signature control):** `[ Simplified | Pairwise ]` with Framer Motion `layoutId` spring indicator.
     - Displays the computed transfer list for the active mode immediately below (updating with zero DB write and smooth layout transition).
     - Micro-caption shows transfer count difference (e.g., *"Simplified: 2 transfers vs. 5 direct"*).
   - **Two-Column Desktop / Tabbed Mobile Layout:**
     - Left/Main: Chronological **Expenses & Settlements Feed** (month-grouped, soft visual separation between confirmed settlements, pending confirmations, and expenses).
     - Right/Sticky: **Balances & Suggested Transfers** with inline **Settle Up** buttons.

3. **Settle-Up Modal / Drawer**
   - Adaptive: Centered modal on desktop, spring bottom sheet on mobile.
   - **Header:** `You → Priya` + editable **Amount Input** (pre-filled with suggested balance, supports partial payments).
   - **Primary Pay Action (Platform-Aware):**
     - **Mobile:** Prominent **"Pay ₹650 via UPI App"** button (`upi://pay?...` deep link) + secondary toggle *"Show QR instead"* (for paying from a second phone).
     - **Desktop:** Crisp high-contrast SVG QR code via `qrcode.react` (`level="M"`, quiet zone preserved for reliable scanning) with recipient name & verified-format handle below.
   - **Always-Visible Copy Fallback Bar:** One-tap buttons for **[Copy UPI ID]** and **[Copy ₹650.00]** (with instant checkmark feedback) in case a UPI app strips the pre-filled amount from web intents.
   - **Soft Verification Stepper:**
     - Button: **"I've Paid"** → reveals optional **12-digit UTR / Reference ID** input (required if group belongs to a Commercial Org with `require_utr = true`) + note field → submits `PENDING_CONFIRMATION`.

4. **Org Workspace View (`/org/[slug]`) — Commercial Tier Shell**
   - Clean, denser Linear-style table layout.
   - Header displays Org name, GSTIN (optional), Plan badge, and custom brand accent.
   - **Role-Aware Controls:** Treasurer/Auditor see full ledger across org groups, mandatory UTR status chips, date-range filter, and **Export Menu** (`CSV`, `GST-Ready PDF`, `Tally XML`).
   - **Audit Log Tab:** Immutable timeline showing who logged/edited expenses, confirmed settlements, or updated UTRs.

5. **Settings & DPDP Privacy (`/settings/privacy`)**
   - Manage global `payment_handles` (Phase 1: UPI ID with live regex check; labeled slot for future international rails).
   - Consent summary (accepted policy version + timestamp) + Grievance Officer email placeholder (`grievance@sqr.app`).
   - **Download My Data** (one-click JSON/CSV archive) and **Delete My Account** (confirmation modal clearly explaining ledger anonymization to `"Deleted Member"`).

---

## 5. Step-by-Step Build Roadmap (Vibe-Codeable Milestones)

Each milestone ends with a runnable, verifiable checkpoint.

| Milestone | Status | Goal | Key Deliverables | Verification Check |
| :--- | :--- | :--- | :--- | :--- |
| **M0 — Foundation** | ✅ Done | Scaffold repo & Supabase | Next.js App Router + Tailwind + Framer Motion + Vitest; `SqrLogo` (`Sqr.`); Supabase local config + `.env.example` + theme provider + `siteConfig` | Dark/light shell renders; `npm test` (3/3), `npm run typecheck`, `npm run build` green |
| **M1 — Pure Engine & Adapters** | ✅ Done | Nail the math before UI | `src/lib/engine/` (`split`, `balances`, `simplified`, `pairwise`) + `src/lib/rails/upi.ts` + comprehensive edge-case Vitest suite | Paise rounding, partial/disputed settlements, cross-mode parity, deleted members & 0-sum invariant all pass |
| **M2 — Schema, Auth & RLS** | ✅ Done | Live multi-user backend | Migrations `0001–0004`, RLS helpers & RPCs (`join`, `claim`, `mark_paid`, `resolve`, `delete`), Email Magic Link / OTP first (Google OAuth flag-gated before beta) + DPDP signup consent | Two test users cannot read each other's private groups; `join/<code>` & placeholder claiming work |
| **M3 — Core MVP Flows** | ✅ Done | Complete splitting loop | Global Dashboard, Group View with **Simplified / Pairwise** toggle, Add/Edit Expense sheet, Realtime subscriptions | Adding an expense on Browser A updates Browser B live; toggling modes never mutates DB |
| **M4 — Universal Direct Pay** | ✅ Done | UPI & soft verification | `SettleUpModal` (mobile `upi://pay` intent, desktop `qrcode.react` SVG, Copy UPI/Amount fallback), `PENDING_CONFIRMATION → CONFIRMED / DISPUTED` UI & UTR input | Full pay-and-confirm cycle works end-to-end across desktop QR and mobile intent |
| **M5 — PWA, DPDP & Org Shell** | ✅ Done | Production-ready v1 | Serwist installable PWA manifest/service worker, `/settings/privacy` export & anonymization delete routes, `/org/[slug]` shell + CSV/audit-log foundation, Phase 2 rail adapter stubs | Lighthouse PWA installable; deleting a test account turns them into `"Deleted Member"` with zero math breakage |

---

## Locked Decisions
1. **Domain & Grievance Email:** Confirmed — keep `sqr.app` and `grievance@sqr.app` strictly as env/config placeholders in `src/lib/config/site.ts` (never hardcoded outside config/constants).
2. **Simplification Engine (M1):** Confirmed — pure Greedy (`O(n log n)`) with deterministic `member_id ASC` tie-breaking. Exact subset-sum pre-pass deferred.
3. **Auth Rollout (M2):** Confirmed — Email Magic Link / OTP first for local testing; Google OAuth stays flag-gated (`NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH=false`) until external beta.

## Progress Log
- **Dashboard Create & Join Group UI (Completed 2026-12-28):** Added atomic `public.create_group` RPC (`supabase/migrations/0006_create_group_rpc.sql`) respecting org scoping (allowing personal non-org groups with `org_id = null`, enforcing `owner`/`admin`/`treasurer` role when `org_id` is set) and inserting the creator as an active `group_members` admin row. Added pure validation helpers (`src/lib/groups.ts` + `src/lib/__tests__/groups.test.ts`), `CreateGroupModal.tsx`, and `JoinGroupForm.tsx` (supports raw invite codes or pasted `/join/<code>` links). Wired both into `DashboardView.tsx` (empty state + header/section actions), gated strictly on an authenticated session, refreshing via existing `load()` and Realtime without touching `AppHeader` auth state.
- **Auth Session Sync Fix (Completed 2026-12-28):** Fixed post-magic-link session state on `/dashboard`. `/callback` now validates `code`/`token_hash`/`type`, forwards provider errors, preserves `next`, and redirects to `/login` with a clear `error`/`error_description` message instead of silently bouncing; `/login` maps those params into readable errors. Added `src/middleware.ts` to refresh Supabase SSR cookies on every request so server components, route handlers, and the browser client stay in sync on client navigation and full reloads. Replaced the static header `Sign in` link with a client `AppHeader` seeded by the server layout's `getUser()` and kept in sync via `onAuthStateChange` (with sign-out). `DashboardView` now reloads on auth state changes and links to sign in when unauthenticated.
- **M5 — PWA, DPDP & Org Shell (Completed 2026-12-28):** Added Serwist PWA (`@serwist/next` + `src/app/sw.ts`, `public/manifest.json`, generated PNG icons). The service worker precaches only the public shell and static assets; non-GET, `/api/*`, and cross-origin requests (Supabase auth/REST/RPC/Realtime) use `NetworkOnly` so authenticated mutations are never cached. Added `/login` (Email Magic Link + Email OTP, required DPDP consent checkbox, Google OAuth gated by `NEXT_PUBLIC_ENABLE_GOOGLE_OAUTH`), `/callback` route (code/token-hash exchange + profile/consent logging), and `/join/[code]` (dynamic OG metadata, invite preview and placeholder claiming via new `preview_group_invite` RPC). Added public `/privacy` notice and `/settings/privacy` (UPI payment handle management with live VPA validation, consent version/timestamp, grievance info from `siteConfig`, JSON/CSV export, and account deletion). Added `/api/dpdp/export` (JSON/CSV archive) and `/api/dpdp/delete` (`anonymize_and_delete_account`). Added `/org/[slug]` role-aware workspace for owner/admin/treasurer/auditor with date-range filter, UTR status chips, CSV export foundation (`ExportMenu`, `src/lib/compliance/exports/csv.ts`), and audit timeline; added migration `0005_audit_triggers_and_invite_preview.sql` with org write triggers on `expenses`/`settlements` and an append-only `audit_logs` guard. Added unregistered Phase 2 rail stubs under `src/lib/rails/adapters/`. Extracted pure settlement helpers (`src/lib/settle.ts`) and added regression tests for exact bigint copy amounts, invalid amount rejection before `mark_settlement_paid`, and fresh `PENDING_CONFIRMATION` retry args. Verified `npm test`, `npm run typecheck`, and `npm run build`.
- **M4 — Universal Direct Pay (Completed 2026-12-28):** Installed `qrcode.react` and added `src/hooks/useDevicePlatform.ts` plus `src/components/settle/{SettleUpModal,UpiQrCard,CopyFallbackBar,UtrInput}.tsx`. `SettleUpModal` shows payer → payee from `group_members`, an editable amount parsed to `bigint` minor units for partial payments, platform-aware pay actions (mobile `upi://pay` deep link via `src/lib/rails/upi.ts` with a QR toggle; desktop SVG QR with `level="M"` and quiet zone), an always-visible Copy UPI ID / Copy amount bar, and a two-step soft verification flow (`I've Paid` → optional 12-digit UTR, required for org groups with `require_utr = true`, + note → `mark_settlement_paid` RPC). Placeholder payees get a copy invite link and a manual cash/direct payment path; deleted payees show an archival notice instead of a pay button. Extended `fetchGroupLedger` with group payment handles, `requireUtr`, and `canResolveSettlements` (org owner/admin/treasurer), and included org resolvers in dashboard pending confirmations. Pending settlements show amber badges and double-pay warnings; disputed settlements get a payer retry/resubmit flow that records a new `PENDING_CONFIRMATION` row. Only `CONFIRMED` settlements affect engine balances. Verified `npm test` (3 files, 41/41 passed), `npm run typecheck` (exit 0), and `npm run build` (exit 0).
- **M2/M3 Audit Remediation (Completed 2026-12-28):** Fixed RLS recursion on `organizations_select` and `organization_members_select` with SECURITY DEFINER helper `is_org_member(uuid)` (plus `org_has_members(uuid)` for the org bootstrap insert). Added `member_net_balance(uuid)` and a `BEFORE UPDATE` trigger `group_members_enforce_update` so non-admins cannot change `is_admin`/identity and cannot self-leave (`status = 'left'`) with a non-zero balance; claim and DPDP delete RPCs bypass the trigger with a transaction-local flag. Extended SELECT policies on `expenses`, `expense_splits`, and `settlements` to org `owner`/`admin`/`treasurer`/`auditor` (read-only for the last two), and allowed active group members to insert placeholder `group_members` rows (`status = 'placeholder'`, `profile_id IS NULL`). Added transactional RPC `edit_expense_with_splits` (validates splits sum and membership, updates expense and replaces splits atomically) and wired `ExpenseFormSheet` edit flow to it.
- **M3 — Core MVP Flows (Completed 2026-12-28):** Added typed Supabase scaffolding (`client.ts`, `server.ts`, `realtime.ts`, `database.types.ts`), DPDP helpers (`src/lib/compliance/dpdp.ts`), and ledger query/mapping helpers. Built Global Dashboard (`/dashboard`) with You Owe / You Are Owed totals, incoming `PENDING_CONFIRMATION` confirm/dispute actions, and groups/1-on-1s list; Group View (`/groups/[id]`) with read-time Simplified/Pairwise toggle, suggested transfers, net balances, expenses/settlements feed, and member/placeholder chips; Add/Edit Expense sheet with equal/exact/percentage/shares splits backed by the bigint engine; Realtime hooks for groups, group_members, expenses, expense_splits, and settlements. Kept `src/lib/engine` and `src/lib/rails` free of React/Supabase imports. Verified `npm test` (3 files, 41/41 passed), `npm run typecheck` (exit 0), and `npm run build` (exit 0).
- **M2 — Schema, Auth & RLS (Completed 2026-12-28):** Added Supabase migrations `0001_core_schema.sql` (enums, `profiles`, `payment_handles`, `organizations`, `organization_members`, `groups`, `group_members`), `0002_ledger_and_audit.sql` (`expenses`, `expense_splits`, `settlements`, `audit_logs`, `consent_logs`, indexes, `updated_at` trigger), `0003_rls_and_rpcs.sql` (strict default-deny RLS on all 11 tables, SECURITY DEFINER helpers `is_group_member`, `my_member_id`, `has_org_role`, `is_group_admin`, `group_org_id`, `has_group_org_role`, `shares_context_with_profile`, and RPCs `join_group_by_code`, `claim_placeholder_member`, `mark_settlement_paid`, `resolve_settlement`, `anonymize_and_delete_account`), and `0004_realtime.sql` (guarded publication setup). Verified `npm test` (2 files, 36/36 passed) and `npm run typecheck` (exit 0).
- **M1 — Pure Engine & Adapters (Completed 2026-12-28):** Added pure-TS engine (`types.ts`, `split.ts`, `balances.ts`, `simplified.ts`, `pairwise.ts`, `currency.ts`) and rail layer (`types.ts`, `registry.ts`, `upi.ts`). Largest-remainder splits (equal/exact/percentage/shares), deterministic `member_id ASC` tie-breaking, greedy O(n log n) simplification, pairwise projection with cross-mode parity, CONFIRMED-only settlement authority, deleted/placeholder member retention, and UPI deep-link/QR/copy/UTR handling. Added `engine.test.ts` with conservation checks on every balance test.
- **M0 — Foundation (Completed 2026-12-28):** Scaffolded Next.js 15 App Router, React 19, TypeScript, Tailwind v3.4 (`class` dark mode), Framer Motion, `next-themes`, and Vitest. Added centralized `src/lib/config/site.ts`, stylized `SqrLogo` (`Sqr.`), `ThemeProvider`, `ThemeToggle`, `supabase/config.toml`, `.env.example`, and smoke test. Verified `npm test` (1 file, 3/3 passed), `npm run typecheck` (exit 0), and `npm run build` (exit 0).
