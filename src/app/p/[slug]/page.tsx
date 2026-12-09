import Link from "next/link"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cookies } from "next/headers"
import { PRODUCT_NAME } from "@/lib/brand"
import { GateForm } from "@/components/account-forms"
import { GrowthChart } from "@/components/growth-chart"
import { InvestorChat } from "@/components/investor-chat"
import { SourceBadge } from "@/components/source-badge"
import { ViewTracker } from "@/components/view-tracker"
import { gateEmailFor, getCurrentUser } from "@/lib/auth/current"
import { VISITOR_COOKIE } from "@/lib/auth/session"
import { prisma } from "@/lib/db"
import { formatMetricValue, formatTimestampUtc } from "@/lib/format"
import { METRIC_CATALOG } from "@/lib/metrics/catalog"
import { refreshOnView } from "@/lib/metrics/refresh"
import { listThread } from "@/lib/qa/ask"

export const dynamic = "force-dynamic"

const CHARTS = [
  { key: "mrr", title: "MRR", parent: "mrr", unit: "currency" },
  { key: "revenue", title: "Revenue", parent: "revenue_30d", unit: "currency" },
  { key: "active_users", title: "Active users", parent: "mau", unit: "count" },
] as const

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const company = await prisma.company.findUnique({ where: { slug }, select: { name: true, pitch: true } })
  if (!company) return { title: "Not found" }
  const path = `/p/${slug}`
  return {
    title: company.name,
    description: company.pitch,
    alternates: { canonical: path },
    openGraph: {
      title: company.name,
      description: company.pitch,
      url: path,
      type: "website",
      images: [{ url: `${path}/opengraph-image`, width: 1200, height: 630, alt: company.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: company.name,
      description: company.pitch,
      images: [`${path}/opengraph-image`],
    },
  }
}

export default async function ProofPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const company = await prisma.company.findUnique({
    where: { slug },
    select: { id: true, slug: true, name: true, pitch: true, logoUrl: true, founderNote: true, emailGate: true, isDemo: true, ownerId: true },
  })
  if (!company) notFound()

  const user = await getCurrentUser()
  const isOwner = user?.id === company.ownerId
  const email = await gateEmailFor(slug)

  const publishedCount = await prisma.metric.count({
    where: { companyId: company.id, isPublic: true, syncedAt: { not: null } },
  })

  if (company.emailGate && !email && !isOwner) {
    return (
      <ProofFrame verified={publishedCount > 0}>
        {company.isDemo ? <DemoBanner name={company.name} /> : null}
        <main className="mx-auto max-w-lg px-5 py-16">
          <CompanyHeading company={company} />
          <div className="mt-8 rounded-xl bg-card p-5 ring-1 ring-foreground/10">
            <h2 className="font-heading text-2xl">This page is shared privately</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Enter your email to see metrics that come from {company.name}&apos;s connected sources.
            </p>
            <div className="mt-4">
              <GateForm slug={slug} />
            </div>
          </div>
        </main>
      </ProofFrame>
    )
  }

  await refreshOnView(company.id)
  const full = await prisma.company.findUnique({
    where: { id: company.id },
    include: { metrics: true, metricPoints: { orderBy: { period: "asc" } } },
  })
  if (!full) notFound()

  const visible = METRIC_CATALOG.flatMap((definition) => {
    const metric = full.metrics.find((item) => item.key === definition.key)
    if (!metric?.isPublic || !metric.syncedAt) return []
    return [metric]
  })

  const jar = await cookies()
  const sessionId = jar.get(VISITOR_COOKIE)?.value
  const messages = sessionId ? await listThread(company.id, sessionId) : []

  return (
    <ProofFrame verified={visible.length > 0}>
      {full.isDemo ? <DemoBanner name={full.name} /> : null}
      {isOwner ? (
        <div className="border-b border-border bg-card">
          <p className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-2 text-sm">
            <span>You&apos;re viewing this as the founder. Visitors see the same published metrics.</span>
            <Link href="/dashboard" className="underline">
              Back to dashboard
            </Link>
          </p>
        </div>
      ) : (
        <ViewTracker slug={slug} />
      )}
      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-10">
          <CompanyHeading company={full} />
          {full.founderNote ? (
            <blockquote className="max-w-2xl border-l-2 border-[#0e6b4f] pl-4 text-sm leading-6">{full.founderNote}</blockquote>
          ) : null}
          <section>
            <h2 className="text-xs tracking-[0.16em] text-muted-foreground uppercase">Metrics</h2>
            {visible.length === 0 ? (
              <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground">
                No metrics are public yet. This page will show figures after the founder publishes them from a connected source.
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {visible.map((metric) => (
                  <article key={metric.key} className="rounded-xl bg-card px-4 py-4 ring-1 ring-foreground/10">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm text-muted-foreground">{metric.label}</p>
                      <SourceBadge demo={full.isDemo} sourceLabel={metric.sourceLabel} />
                    </div>
                    <p className="mt-3 font-heading text-4xl tabular-nums">{formatMetricValue(metric.unit, metric.value)}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Updated {metric.syncedAt ? formatTimestampUtc(metric.syncedAt) : "—"}
                      {metric.detail ? ` · ${metric.detail}` : ""}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
          <section className="grid gap-4">
            {CHARTS.flatMap((chart) => {
              const parent = visible.find((metric) => metric.key === chart.parent)
              if (!parent) return []
              const points = full.metricPoints
                .filter((point) => point.key === chart.key)
                .map((point) => ({ period: point.period, value: point.value }))
              if (points.length === 0) return []
              return [<GrowthChart key={chart.key} title={chart.title} unit={chart.unit} points={points} />]
            })}
          </section>
        </div>
        <InvestorChat slug={slug} initialMessages={messages} />
      </main>
    </ProofFrame>
  )
}

function ProofFrame({ verified, children }: { verified: boolean; children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/" className="font-heading text-xl tracking-tight">
            {PRODUCT_NAME}
          </Link>
          {verified ? (
            <span className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Verified traction</span>
          ) : (
            <span className="text-[11px] tracking-[0.16em] text-muted-foreground uppercase">No public metrics</span>
          )}
        </div>
      </header>
      {children}
    </div>
  )
}

function DemoBanner({ name }: { name: string }) {
  return (
    <div className="border-b border-[#e4d3a1] bg-[#f8efd4] text-[#6d4e09]">
      <p className="mx-auto max-w-6xl px-5 py-3 text-sm leading-6">
        <strong>Demo data.</strong> {name}&apos;s figures were generated for this sample. They are not pulled from a live Stripe account. Demo companies never send email. Founder login for this sample is on the private demo notes, not the public login page.
      </p>
    </div>
  )
}

function CompanyHeading({
  company,
}: {
  company: { name: string; pitch: string; logoUrl: string | null }
}) {
  return (
    <div className="flex items-start gap-4">
      {company.logoUrl ? (
        // Logos are founder uploads: data URLs or arbitrary https images.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={company.logoUrl} alt="" className="size-14 rounded-xl bg-secondary object-cover" />
      ) : (
        <div className="flex size-14 items-center justify-center rounded-xl bg-primary font-heading text-2xl text-primary-foreground">
          {company.name.slice(0, 1)}
        </div>
      )}
      <div>
        <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">{company.name}</h1>
        <p className="mt-2 max-w-xl text-lg text-muted-foreground">{company.pitch}</p>
      </div>
    </div>
  )
}
