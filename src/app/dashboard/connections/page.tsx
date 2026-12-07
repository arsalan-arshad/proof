import { StripeForm } from "@/components/account-forms"
import { CopyButton } from "@/components/copy-button"
import { SubmitButton } from "@/components/submit-button"
import { requireCompany } from "@/lib/auth/current"
import { prisma } from "@/lib/db"
import { formatTimestampUtc } from "@/lib/format"
import { appOrigin } from "@/lib/origin"
import { curlSnippet, jsSnippet } from "@/lib/snippets"
import { loadDemo, syncNow } from "@/server/company"

export const dynamic = "force-dynamic"

export default async function ConnectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { company } = await requireCompany()
  const { error } = await searchParams
  const connection = await prisma.stripeConnection.findUnique({ where: { companyId: company.id } })
  const origin = await appOrigin()
  const curl = curlSnippet(origin, company.eventApiKey)
  const js = jsSnippet(origin, company.eventApiKey)

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <div>
        <h1 className="font-heading text-4xl tracking-tight">Connections</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Stripe feeds MRR, revenue, paying customers, and logo churn. Product events feed signups, DAU, WAU, MAU, and D30 retention.
        </p>
      </div>

      {company.isDemo ? (
        <p className="rounded-lg bg-[#f8efd4] px-3 py-3 text-sm text-[#6d4e09]">
          This company is showing demo data. Saving a Stripe key replaces the sample billing rows and sample events, and removes the demo label.
        </p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <section className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="font-heading text-2xl">Stripe</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
          <li>In the Stripe Dashboard, open Developers, then API keys, then create a restricted key.</li>
          <li>Grant Read on Customers, Subscriptions, Prices, and Invoices. Write access is not used.</li>
          <li>Paste the rk_ key below. It is encrypted before it is stored, and only the last four characters are shown again.</li>
        </ol>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          MRR is the monthly value of active and past-due USD subscriptions, excluding trials. Revenue is paid USD invoices. Logo churn is customers paying 30 days ago who are not paying now.
        </p>
        {connection?.keyLast4 ? (
          <p className="mt-4 text-sm">
            Key ending {connection.keyLast4}
            {connection.lastSyncAt ? ` · synced ${formatTimestampUtc(connection.lastSyncAt)}` : " · not synced yet"}
            {connection.livemode ? " · live" : ""}
          </p>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No Stripe key saved.</p>
        )}
        {connection?.lastError ? <p className="mt-2 text-sm text-destructive">{connection.lastError}</p> : null}
        <div className="mt-4">
          <StripeForm />
        </div>
        {connection?.encryptedKey ? (
          <form action={syncNow} className="mt-3">
            <SubmitButton variant="outline" pendingLabel="Syncing…">
              Sync Stripe now
            </SubmitButton>
          </form>
        ) : null}
      </section>

      <section className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="font-heading text-2xl">Product events</h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          POST JSON to <span className="font-mono text-xs">/api/events</span> with the company key. Use <span className="font-mono text-xs">signup</span> when an account is created and <span className="font-mono text-xs">active</span> when someone uses the product. <span className="font-mono text-xs">userId</span> must stay stable per person.
        </p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <code className="truncate text-xs">{company.eventApiKey}</code>
          <CopyButton value={company.eventApiKey} />
        </div>
        <Snippet title="curl" code={curl} />
        <Snippet title="Browser or server" code={js} />
      </section>

      <section className="rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <h2 className="font-heading text-2xl">Demo data</h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Replaces subscriptions, invoices, and product events for this company with a generated dataset, and labels the public page as demo data. A saved Stripe key is kept, but it is not synced until you ask.
        </p>
        <form action={loadDemo} className="mt-4">
          <SubmitButton variant="outline" pendingLabel="Loading demo…">
            Replace with demo data
          </SubmitButton>
        </form>
      </section>
    </div>
  )
}

function Snippet({ title, code }: { title: string; code: string }) {
  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs tracking-wide text-muted-foreground uppercase">{title}</p>
        <CopyButton value={code} />
      </div>
      <pre className="overflow-x-auto rounded-lg bg-[#1c1915] p-3 text-xs leading-5 text-[#f6f1e7]">{code}</pre>
    </div>
  )
}
