# Kenyan Driver Ecosystem — Backend

NestJS + TypeORM (code-first) API for the platform described in
`.codex/prd.md`. Entities in `src/database/entities/` are the source of truth
for the schema; `.codex/schema.sql` is the design reference they mirror.

**Primary integration with `frontend/` is GraphQL at `/graphql`** (code-first
`@nestjs/graphql` + Apollo driver; resolvers in `src/graphql/` are a thin edge
over the same services the REST controllers use). The frontend browser talks to
the Next.js BFF (`/api/graphql`); only Next.js server code calls this backend
origin directly. Field shapes stay snake_case with money-as-strings. The REST
controllers remain available (and the Daraja M-Pesa callback
`POST /payments/stk/callback` must stay REST — Safaricom posts a webhook).

## Run

```bash
cp .env.example .env        # then adjust DATABASE_URL
createdb edereva
npm install
npm run seed                # local demo data and a staff admin user
npm run start:dev           # http://localhost:4000
```

Frontend: set `API_INTERNAL_URL=http://localhost:4000` in `frontend/.env.local`.
The seed creates `admin@edereva.local` by default. Set `STAFF_ADMIN_PASSWORD`
before seeding, or read the generated one-time local password printed by the
seed command.

## Gates

- `npm test` — Jest unit tests (M-Pesa idempotency, scheduling hard-locks,
  ledger math, phone/money utils, fee resolution, and a GraphQL schema-build
  gate in `src/graphql/schema.spec.ts` that pins query/mutation names and the
  money-as-String contract).
- `npm run build` — compile/typecheck.

## Endpoints

| Area | Routes |
|---|---|
| Health | `GET /health` |
| Catalog | `GET /catalog/{branches,courses,instructors,vehicles}` |
| Students | `GET /students`, `GET /students/:id`, `POST /students` |
| Leads | `GET /leads`, `POST /leads`, `PATCH /leads/:id/status` |
| Schedule | `GET /schedule/today`, `POST /schedule/lessons` |
| Payments | `POST /payments/stk`, `POST /payments/stk/callback`, `GET /payments/stk/:checkoutRequestId/status` |
| Director | `GET /director/collections` |
| Theory | `GET /theory/categories`, `GET /theory/questions/sample` |
| Public intake | `GET /public/lookups`, `POST /public/enquiries`, `POST /public/applications`, `GET /public/applications/:id` |

## Design decisions

- **Money is strings end-to-end.** Postgres `numeric` → node-postgres string →
  JSON string. Arithmetic only in `src/common/money.util.ts` (integer cents).
- **M-Pesa STK** (`src/finance/`): `mpesa_transactions` is the idempotency
  source of truth; callbacks are recorded exactly once and unknown/duplicate
  callbacks are acked without error (Daraja retries). Payment success is only
  ever set from a confirmed callback. The gateway is a seam
  (`MPESA_GATEWAY`); local dev and tests use `StubMpesaGateway` — **tests
  never call real M-Pesa**.
- **Scheduling hard locks** (REQ-SCH-002/NTSA-003) are enforced in
  `ScheduleService` (double-booking, expired NTSA badge, lapsed inspection).
- **Staff auth**: staff/admin login uses a signed short-lived token issued by
  GraphQL and stored by the frontend BFF in an HttpOnly cookie. Protected
  GraphQL resolvers use `StaffAuthGuard`.
- **Single-tenant shim**: public and not-yet-migrated services can still use
  `OrgContextService`; protected staff flows should migrate to authenticated
  organization context.

## Deviations from `.codex/schema.sql` (deliberate, revisit before production)

1. `citext` columns are `text`; phones are normalized to `254XXXXXXXXX` in
   services instead.
2. The GiST `EXCLUDE` double-booking constraints and the
   `fn_block_unfit_scheduling` trigger cannot be expressed code-first. The
   service enforces the same rules, but production databases should ALSO apply
   schema.sql §12/§18 as defense in depth (races between two concurrent
   bookings are otherwise possible).
3. Row-Level Security, audit triggers, and `updated_at` triggers from
   schema.sql are not applied (TypeORM's `@UpdateDateColumn` covers the
   latter).
4. Not modeled yet: subscriptions, campaigns, referrals,
   messages/comms, commissions, NTSA submissions/tests, corporate driver
   uploads, AI artifacts, audit/erasure tables. They map to later PRD phases.

## Open product questions (kept conservative in code)

- **Deposit rule**: `minimum_required_kes` currently equals the full fee
  (`src/public-intake/pricing.ts`). Deciding a deposit percentage is a product
  call; `pricing.spec.ts` pins the conservative default.
- **Staff enrollment installment plan**: `POST /students` creates a single
  full-fee installment due on enrollment; installment plan design is pending.

## Not covered (no executor yet)

- Live database behavior (no Postgres in the dev environment used to build
  this): synchronize/seed and the SQL in `CollectionsService` compile but have
  not been executed against a real database.
- Instructor leaderboard analytics, per-student theory progress, WhatsApp/SMS
  dispatch, email dispatch (statuses are recorded as `queued`, nothing sends).
