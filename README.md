# Proof

![Proof social preview](assets/social/og.png)

Proof is a public traction page for early-stage founders who do not have an audience. A founder connects Stripe and a small product-events feed. Investors get one link. The numbers on that page are computed from those sources, and a chat on the page can only answer from the same data. Questions the data cannot answer go to the founder, who edits and approves the reply.

The product name defaults to Proof. Set `NEXT_PUBLIC_PRODUCT_NAME` to change it.

## Stack

Next.js App Router, TypeScript, Tailwind, Prisma, Postgres. Founder sessions are signed cookies. Stripe restricted keys are encrypted at rest. The investor chat uses an OpenAI-compatible chat API when `LLM_API_KEY` is set, and a deterministic tool router when it is not. Both paths run through the same number guard.

## Run locally

Node 20 or newer, and Postgres 16.

```bash
docker compose up -d
cp .env.example .env
npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

The app listens on [http://127.0.0.1:3457](http://127.0.0.1:3457).

If you already have Postgres, create a database and set `DATABASE_URL`. `docker compose` is only a convenience for a local server with user `proof`, password `proof`, database `proof`.

### Demo founder

After seeding:

- Email: `maya@harbor.test`
- Password: `harbor-demo`
- Public page: [http://127.0.0.1:3457/p/harbor](http://127.0.0.1:3457/p/harbor)

Harbor is labeled demo data everywhere it appears. The events key for that company is `pf_demo_harbor_public`. `npm run db:seed` rebuilds Harbor's books, viewers, and sample inbox. It does not delete other companies.

## Environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string |
| `SESSION_SECRET` | yes | Signs founder sessions and the email-gate cookie |
| `ENCRYPTION_KEY` | yes | Encrypts Stripe keys at rest |
| `NEXT_PUBLIC_PRODUCT_NAME` | no | UI name. Defaults to Proof |
| `NEXT_PUBLIC_APP_URL` | no | Origin used in the events snippet |
| `LLM_BASE_URL` | no | OpenAI-compatible base URL. Defaults to `https://api.openai.com/v1` |
| `LLM_API_KEY` | no | When empty, metric questions are answered by the deterministic tool router |
| `LLM_MODEL` | no | Defaults to `gpt-4o-mini` |
| `RESEND_API_KEY` | no | Sends founder replies. Without it, replies still appear on the page |
| `EMAIL_FROM` | no | From address for Resend, for example `Proof <proof@yourdomain.com>` |
| `CRON_SECRET` | for cron | `Authorization: Bearer` secret for `/api/cron/sync` |

## Connect Stripe

1. In the Stripe Dashboard open Developers → API keys → Create restricted key.
2. Grant **Read** on Customers, Subscriptions, Prices, and Invoices. Proof does not write to Stripe.
3. Paste the `rk_test_` or `rk_live_` key on Connections. A secret key (`sk_`) also works, but a restricted key is the right scope.
4. The key is encrypted with `ENCRYPTION_KEY`. The dashboard shows only the last four characters.

What the sync stores:

- **MRR** — monthly-normalized amount of active and past-due USD subscriptions. Trials are excluded. Annual, weekly, and daily prices are converted to a monthly amount. A cancellation timestamp is kept so older months stay accurate.
- **Revenue** — sum of paid USD invoices. The headline is the last 30 days. The chart is by month, up to about 18 months of invoices.
- **Paying customers** — distinct customers with a paying subscription.
- **Logo churn** — customers paying 30 days ago who are not paying now, divided by the starting count.

Non-USD prices are skipped. Sync runs when you save a key, when you press Sync Stripe now, when the public page is opened and the last sync is older than 15 minutes, and from the hourly cron route.

Saving a Stripe key on a demo company deletes the generated billing rows and generated events and turns off the demo label.

## Product events

```bash
curl -X POST http://127.0.0.1:3457/api/events \
  -H "Authorization: Bearer YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{"type":"active","userId":"user_123"}'
```

`type` is `signup` or `active`. `userId` is your stable id for that person. `occurredAt` is an optional ISO timestamp and cannot be in the future.

From those events the page computes:

- **Signups** — distinct people with a signup event.
- **DAU** — distinct people with an active event on the current UTC day.
- **WAU / MAU** — the last 7 and last 30 UTC days, including today.
- **D30 retention** — among people who signed up 37 to 43 days ago, the share with an active event on day 30 through day 36 after signup.

The connections page shows a copyable `fetch` snippet. Metrics recompute when the dashboard or the public page is opened, and on the cron run. They are not recomputed on every single event.

## Investor chat

The model, when configured, may answer only by calling tools: `get_public_metrics`, `get_metric_series`, and `forward_to_founder`. A reply that contains a number the tools did not return is replaced, and the question is sent to the founder. With no API key, the same tools are called by a keyword router so the demo still answers MRR, revenue, customers, churn, signups, active users, and retention.

Questions about team, valuation, fundraising, roadmap, hiring, security, or named customers get exactly: `I'll ask the founder.` The founder writes or edits the reply in the inbox and approves it. It shows up in that visitor's chat. Email is sent only when Resend is configured and the visitor left an address.

Private metrics are omitted from the tools.

## Viewer analytics

The dashboard records a browser session, time on the page, questions asked, and the email if the gate is on. The founder's own views are not counted. A viewer is marked hot when, in the last 48 hours, they asked a question and stayed at least 90 seconds, or their score is otherwise high.

## Tests

```bash
npm test
```

`src/lib/metrics/calculate.test.ts` covers MRR, paying customers, logo churn, revenue windows, DAU/WAU/MAU, D30 retention, and the snapshot the page stores.

`src/lib/qa/guard.test.ts` covers the tool guard: invented numbers are rejected, timestamp digits cannot stand in for a metric, private metrics are not returned, and non-data questions are forwarded with no figures.

## Deploy

Postgres (Neon, Supabase, or similar), then:

```bash
npx prisma migrate deploy
npm run build
```

Set the environment variables above in the host. `vercel.json` schedules `GET /api/cron/sync` hourly. Vercel sends `Authorization: Bearer $CRON_SECRET` when that variable is set. The route recomputes every company and syncs Stripe connections older than 15 minutes.

The public page also refreshes on view, so a cron is not required for a single company.

## Open source

The public repo is [github.com/arsalan-arshad/proof](https://github.com/arsalan-arshad/proof). It is MIT licensed.

Protect `main` once from a `gh` session logged in as the repo owner. The Actions bot is not allowed to create rulesets:

```bash
gh api --method POST repos/arsalan-arshad/proof/rulesets --input .github/protect-main.json
```

That blocks deleting `main`, force-pushing it, and pushing commits that did not arrive through a pull request. The definition is `.github/protect-main.json`.

Brand files:

- `assets/brand/mark.svg`, `og.svg`, `linkedin.svg` are the sources.
- `npm run brand` renders `assets/social/og.png`, `assets/social/linkedin.png`, the icons, `public/favicon.ico`, and the Next.js app icons.
- `assets/social/linkedin-post.md` is the post text. Attach the LinkedIn image when you publish it.

## Deploy on Railway

Railway reads `railway.toml`. The start command runs `prisma migrate deploy` and then `next start` on Railway's `PORT`.

1. Create a project and add a Postgres plugin.
2. Connect this GitHub repo, or run `railway up` from a checkout.
3. Set the variables from `.env.example`. Generate new values for `SESSION_SECRET`, `ENCRYPTION_KEY`, and `CRON_SECRET`. Set `NEXT_PUBLIC_APP_URL` to the Railway URL, with no trailing slash.
4. After the first deploy, seed the sample company once: `railway run npm run db:seed`.

Do not run the seed on every boot. It rebuilds the Harbor sample company.

## Not in this version

- Stripe Connect OAuth. Restricted keys are the supported connection.
- Email delivery without a Resend key. Approved replies still render on the page.
- A hosted model. Leave `LLM_API_KEY` empty and the deterministic router answers metric questions.
- Multiple companies per login in the UI. The schema allows it; the app uses the first company.
- Non-USD Stripe prices, webhooks, team seats, custom domains, and an audit log of tool calls in the UI. Tool traces are stored on the question row.
