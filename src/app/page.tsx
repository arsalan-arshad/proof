import Link from "next/link"
import { PRODUCT_NAME } from "@/lib/brand"
import { Button } from "@/components/ui/button"
import { prisma } from "@/lib/db"
import { formatMetricValue } from "@/lib/format"
import { METRIC_CATALOG } from "@/lib/metrics/catalog"

export const dynamic = "force-dynamic"

async function demoMetrics() {
  try {
    const company = await prisma.company.findUnique({
      where: { slug: "harbor" },
      include: { metrics: true },
    })
    if (!company) return []
    return METRIC_CATALOG.flatMap((definition) => {
      const metric = company.metrics.find((item) => item.key === definition.key)
      if (!metric?.isPublic || !metric.syncedAt) return []
      if (!["mrr", "paying_customers", "churn_rate", "mau"].includes(metric.key)) return []
      return [{ label: metric.label, value: formatMetricValue(metric.unit, metric.value), detail: metric.detail }]
    })
  } catch {
    return []
  }
}

export default async function HomePage() {
  const metrics = await demoMetrics()

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5">
        <Link href="/" className="font-heading text-2xl tracking-tight">
          {PRODUCT_NAME}
        </Link>
        <nav className="flex flex-wrap items-center justify-end gap-1 sm:gap-2">
          <Button variant="ghost" asChild>
            <Link href="/p/harbor">Demo</Link>
          </Button>
          <Button variant="ghost" asChild className="px-2 sm:px-2.5">
            <Link href="/login">Log in</Link>
          </Button>
          <div className="flex flex-col items-end gap-1">
            <Button asChild className="h-9 px-3">
              <Link href="/signup">Create a page</Link>
            </Button>
            <p className="text-xs text-muted-foreground">Free during beta. No credit card needed.</p>
          </div>
        </nav>
      </header>

      <main className="mx-auto grid max-w-6xl gap-12 px-5 pt-10 pb-20 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-end">
        <div>
          <p className="text-xs tracking-[0.18em] text-muted-foreground uppercase">For founders raising without an audience</p>
          <h1 className="mt-4 max-w-xl font-heading text-5xl leading-[1.05] tracking-tight sm:text-6xl">
            Send one link. The numbers are not typed in.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted-foreground">
            {PRODUCT_NAME} reads Stripe and your product events, then publishes a page an investor can open from a cold email.
            Questions are answered from that live data. If the data doesn&apos;t know, the question comes to you.
          </p>
          <div className="mt-8 flex flex-wrap items-start gap-3">
            <div className="flex flex-col gap-1">
              <Button asChild className="h-10 px-4">
                <Link href="/signup">Create your page</Link>
              </Button>
              <p className="text-sm text-muted-foreground">Free during beta. No credit card needed.</p>
            </div>
            <Button asChild variant="outline" className="h-10 px-4">
              <Link href="/p/harbor">Open the Harbor demo</Link>
            </Button>
          </div>
        </div>

        <aside className="rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-heading text-2xl">Harbor</p>
            <p className="text-xs text-muted-foreground">Sample page</p>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Invoicing and payouts for freelance studios.</p>
          {metrics.length > 0 ? (
            <dl className="mt-6 grid grid-cols-2 gap-4">
              {metrics.map((metric) => (
                <div key={metric.label}>
                  <dt className="text-xs text-muted-foreground">{metric.label}</dt>
                  <dd className="mt-1 font-heading text-3xl tabular-nums">{metric.value}</dd>
                  {metric.detail ? <p className="text-[11px] text-muted-foreground">{metric.detail}</p> : null}
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-6 text-sm text-muted-foreground">
              Seed the database to see Harbor&apos;s sample metrics here. The public page is at /p/harbor.
            </p>
          )}
          <p className="mt-6 text-xs leading-5 text-[#6d4e09]">Demo data, labeled as such on the page. Not a live Stripe account.</p>
        </aside>
      </main>

      <section className="border-t border-border">
        <ol className="mx-auto grid max-w-6xl gap-8 px-5 py-14 sm:grid-cols-3">
          <li>
            <p className="text-xs tracking-[0.16em] text-muted-foreground uppercase">01</p>
            <h2 className="mt-2 font-heading text-2xl">Connect the sources</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              A read-only Stripe key for MRR, revenue, paying customers, and churn. A small events endpoint for signups, active users, and retention.
            </p>
          </li>
          <li>
            <p className="text-xs tracking-[0.16em] text-muted-foreground uppercase">02</p>
            <h2 className="mt-2 font-heading text-2xl">Choose what is public</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Each metric keeps its source and the last sync time. Hide anything you are not ready to show. An optional email gate sits in front of the page.
            </p>
          </li>
          <li>
            <p className="text-xs tracking-[0.16em] text-muted-foreground uppercase">03</p>
            <h2 className="mt-2 font-heading text-2xl">Let them ask</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              The investor chat can only quote numbers the tools returned. Team, valuation, and roadmap questions wait in your inbox until you approve a reply.
            </p>
          </li>
        </ol>
      </section>
    </div>
  )
}
