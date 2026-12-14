# Repairportal

Cloud repair shop software sold by subscription. One codebase serves the public website (home, pricing, sign-up) and the app every store logs into at `/app`. Each store's data is kept separate: every record carries a `storeId` and every query filters by the logged-in store.

## What's in it
- Website: home, features, pricing, sign-up (creates a store with a 14-day trial), log in
- Stores and staff: owner, manager, technician and front-desk roles; owners add staff in Settings
- Check-in on one screen with duplicate-customer warning and automatic quote (part price + standard labor, optional discount)
- Ticket board (drag and drop), ticket page with parts, labor, discount, estimate tracking, payments, notes, printable invoice, customer message templates
- Customers and devices, inventory with low-stock warnings, supplier price-list import that updates costs and sell prices
- Register: sell accessories and devices (IMEI/serial recorded), collect repair balances in the same sale, receipts/invoices, void; paying a ticket at the register records the payment on the ticket and can mark it picked up
- Supplier catalogue import (MobileSentrix, PhoneLCDParts, Cell Phone Parts Express or any CSV) with screen-grade filtering: iPhone keeps Incell (good) and Soft OLED (best); Samsung keeps OLED (good) and Premium (best)
- Receive supplier purchase invoices: adds stock, updates costs and auto prices
- Reports including a sales tax summary (parts-only tax by default, labor untaxed; per-store setting)
- Time clock: staff clock in/out from their own login or a shared tablet with a PIN; managers fix missed punches on the timesheet (every change is marked with their name)
- Payroll report: hours, weekly overtime over 40h at 1.5x, hourly rates, gross pay per pay period (weekly or every two weeks), CSV export for Gusto/ADP/QuickBooks Payroll. Days and workweeks follow the store's time zone (`Store.timezone`, helpers in `lib/time.ts`)
- Finance (owner only): upload bank statement CSVs (Chase, Bank of America, most US banks), automatic categories with one-tap fixes that the app remembers, income and expense report by month or year (income = payments taken in Repairportal minus sales tax; card/cash deposits, transfers, owner draws and sales tax payments are not counted twice)
- Stripe subscription billing (off until keys are set)

## Run locally
```bash
cp .env.example .env        # set DATABASE_URL to a Postgres database
npm install
npx prisma migrate deploy
npm run dev                 # http://localhost:3000
```

## Deploy (recommended: Vercel + Neon or Supabase Postgres)
1. Create a Postgres database (Neon or Supabase) and copy its connection string.
2. Import this repository in Vercel. Set environment variables from `.env.example` (`DATABASE_URL`, `APP_URL`).
3. Database migrations run automatically on every Vercel build (`prisma migrate deploy` is part of `npm run build`). Easiest: in Vercel open Storage → Create Database → Neon and connect it to the project; it sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for you (migrations use the unpooled one). `APP_URL` is optional on Vercel.
4. Point your domain at Vercel.

## Turn on billing (Stripe)
Plans, prices, staff limits and which modules each plan includes live in `lib/plans.ts`.
1. Set `STRIPE_SECRET_KEY` (and redeploy). Prices are created in Stripe automatically from `lib/plans.ts` on first checkout (lookup key `rp_<plan>_monthly_<cents>`); changing a price in the file creates a new Stripe price for new subscribers. To pin a price instead, set `STRIPE_PRICE_STARTER` / `_PRO` / `_MULTI`.
2. Add a webhook endpoint `https://your-domain.com/api/stripe/webhook` for `checkout.session.completed`, `customer.subscription.created/updated/deleted/paused/resumed`, `invoice.paid`, `invoice.payment_failed`, and set `STRIPE_WEBHOOK_SECRET`.
3. The customer portal is configured automatically through the API (card updates, invoices, plan switching with proration, cancel at period end); no dashboard setup needed.
4. In Stripe Billing settings, turn on Smart Retries and set "if all retries fail" to cancel or mark unpaid.

Access rules (`lib/billing.ts`): trials get every module; when the trial ends without a plan, or a subscription is canceled/unpaid, the shop is read-only (pages load, server actions redirect to billing, enforced in `requireStore`). Past-due shops keep working with a banner while Stripe retries. Other modules gate plan features with `hasFeature(store, "phone" | "reviews" | "finance")`.

## Reviews (online reputation)
`/app/reviews` is an inbox for Google, Yelp and Facebook reviews and private feedback. Claude drafts a reply in the shop's voice (Review settings); staff approve, edit or skip it. In automatic mode, 4-5 star reviews are answered without approval; negative ones always wait. Owners get a text and/or email for negative (or all) reviews. After a repair is marked Done, customers can get a "How did we do?" text/email linking to `/r/<token>`, which shows the shop's public review links to everyone and lets them send private feedback (no review gating, per Google policy).
- AI replies need `ANTHROPIC_API_KEY`. Review-request texts go out from the shop's own number (phone module `PhoneLine`) and are logged in its message inbox; there is no platform fallback for customer texts. Owner alert texts use the shop number when there is one, else the platform `TWILIO_*` sender. Email uses Resend. Without keys the screen still works and says what's missing.
- `vercel.json` runs `/api/cron/reviews` once a day (Hobby plan limit); set `CRON_SECRET`. Requests are also sent whenever someone opens the Reviews screen.
- Google Business Profile and Facebook Page: owners tap Connect on the Reviews screen (OAuth), pick their location/page, and reviews sync every time Reviews is opened (at most every 15 min) and in the daily cron. Replies post straight to the site. Needs `ENCRYPTION_KEY` plus `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` (Cloud project approved for Business Profile API; add redirect URI `<APP_URL>/api/reviews/google/callback`) and/or `FACEBOOK_APP_ID`/`FACEBOOK_APP_SECRET` (app approved for pages_show_list, pages_read_user_content, pages_manage_engagement; redirect `<APP_URL>/api/reviews/facebook/callback`). Google uses the v4.9 reviews endpoints. Yelp has no reply API; staff paste Yelp reviews in by hand.

## Roadmap
Phone and texting (Twilio), AI receptionist, reviews and owner alerts, finance portal (Plaid, statement upload), live supplier connections (MobileSentrix, Injured Gadgets, Mobile Defenders need partner API agreements; `lib/suppliers.ts` has the adapter interface), customer status page and online estimate approval.
