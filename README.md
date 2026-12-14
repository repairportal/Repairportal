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
1. In Stripe, create a product for each plan with a monthly price; put the price ids in `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_MULTI`.
2. Set `STRIPE_SECRET_KEY`.
3. Add a webhook endpoint `https://your-domain.com/api/stripe/webhook` for `customer.subscription.*` events and set `STRIPE_WEBHOOK_SECRET`.
4. Turn on the Stripe customer portal.

Plan names, prices and features live in `lib/plans.ts`.

## Reviews (online reputation)
`/app/reviews` is an inbox for Google, Yelp and Facebook reviews and private feedback. Claude drafts a reply in the shop's voice (Review settings); staff approve, edit or skip it. In automatic mode, 4-5 star reviews are answered without approval; negative ones always wait. Owners get a text and/or email for negative (or all) reviews. After a repair is marked Done, customers can get a "How did we do?" text/email linking to `/r/<token>`, which shows the shop's public review links to everyone and lets them send private feedback (no review gating, per Google policy).
- AI replies need `ANTHROPIC_API_KEY`. Alerts and requests need Resend and/or Twilio keys (see `.env.example`). Without keys the screen still works and says what's missing.
- `vercel.json` runs `/api/cron/reviews` once a day (Hobby plan limit); set `CRON_SECRET`. Requests are also sent whenever someone opens the Reviews screen.
- Google Business Profile and Facebook connections come next and need API approval from Google and Meta. Yelp has no reply API; staff paste Yelp reviews in by hand.

## Roadmap
Phone and texting (Twilio), AI receptionist, reviews and owner alerts, finance portal (Plaid, statement upload), live supplier connections (MobileSentrix, Injured Gadgets, Mobile Defenders need partner API agreements; `lib/suppliers.ts` has the adapter interface), customer status page and online estimate approval.
