# How we build Repairportal (read before you start)

The core thread ("Build improved repair shop software") is lead and integrator. It reviews and merges every module PR into `main`. `main` auto-deploys to production (https://repairportal-nu.vercel.app), so main must always build.

## Branches and PRs
- Work on `feat/<module>` (finance, reviews, phone, billing). Keep PRs small (one feature each); open them against `main` and message the core thread with the PR number.
- Rebase on `main` before opening/updating a PR. Never force-push `main`.
- Before a PR: `npx tsc --noEmit` and `npm run build` pass, and you've clicked through the feature against a local Postgres.
- Do not run `npm install` for packages already present; if you add a dependency, say so in the PR (package-lock conflicts are the most common merge pain).

## Database (Prisma)
- New models go at the END of `prisma/schema.prisma` under a banner comment `// ===== <module> =====`.
- Every model has `storeId String` + `store Store @relation(fields: [storeId], references: [id], onDelete: Cascade)` + an `@@index([storeId, ...])`. Add the back-relation in `Store` on ONE line at the end of the Store block, prefixed with `// <module>`.
- Don't modify existing core models/columns without asking the core thread first. Adding a nullable/defaulted column is fine; mention it in the PR.
- One migration per PR: `npx prisma migrate dev --name <module>_<what>`. If main gained migrations after yours, delete yours and regenerate it after rebasing so its timestamp is last.
- Money is integer cents. Rates are basis points. Dates are UTC in the DB.

## Auth and tenancy (non-negotiable)
- Every page and server action calls `requireStore()` (or `requireStore(["OWNER","MANAGER"])`) from `lib/auth.ts`, and every query filters `storeId: ctx.store.id`. Look records up with `findFirst({ where: { id, storeId } })`, never `findUnique({ where: { id } })` alone.
- Webhooks (`app/api/<module>/...`) must verify the provider signature and resolve the store from a stored mapping, never from request params alone.
- Per-store secrets (OAuth/bank/Twilio tokens) are stored encrypted with `encrypt()`/`decrypt()` from `lib/crypto.ts`. Never log them.

## Shared helpers
- `lib/format.ts` – money, cents/int/str parsing, dates.
- `lib/ai.ts` – Claude client: `ai()`, `aiEnabled()`, `AI_MODEL`, `AI_FAST_MODEL`. Use these; don't create another client.
- `lib/crypto.ts` – `encrypt`, `decrypt`, `hasEncryptionKey`.
- Time zones: the finance/time-clock thread owns `Store.timezone` and `lib/time.ts`. Others use them once merged.

## Feature switches
A module whose keys are missing must still build and render: show a "Not connected yet" card explaining setup instead of crashing. Document new env vars in `.env.example` and README.

## UI
- Pages in `app/app/<module>/`, actions in `app/actions/<module>.ts`, components `components/<Module><Thing>.tsx`.
- Reuse classes from `app/globals.css`: `card`, `grid g2 g3`, `kpis`/`kpi`, `row`, `sp`, `tabs`, `btn pri`, `sm`, `mut`, `small`, `empty`, `err`, plain `table`. No new UI libraries.
- Navigation: add ONE entry to `LINKS` in `components/NavLinks.tsx`. Order: Home, Check in, Register, Tickets, Customers, Phone, Reviews, Inventory, Invoices, Time clock, Finance, Reports, Settings.
- Plain-language labels for shop staff; no developer jargon on screen.
