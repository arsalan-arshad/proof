import { requireCompany } from "@/lib/auth/current"
import { PublicToggle } from "@/components/public-toggle"
import { SourceBadge } from "@/components/source-badge"
import { prisma } from "@/lib/db"
import { formatMetricValue, formatTimestampUtc } from "@/lib/format"
import { METRIC_CATALOG } from "@/lib/metrics/catalog"
import { refreshCompanyMetrics } from "@/lib/metrics/refresh"

export const dynamic = "force-dynamic"

export default async function MetricsPage() {
  const { company } = await requireCompany()
  await refreshCompanyMetrics(company.id)
  const metrics = await prisma.metric.findMany({ where: { companyId: company.id } })

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-heading text-4xl tracking-tight">Metrics</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Hidden metrics stay off the public page and out of the investor chat. Stripe figures update on sync. Event figures recompute when this page or the proof page is opened.
      </p>
      <ul className="mt-6 divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10">
        {METRIC_CATALOG.map((definition) => {
          const metric = metrics.find((item) => item.key === definition.key)
          const connected = Boolean(metric?.syncedAt)
          const value = metric && (connected || company.isDemo) ? formatMetricValue(metric.unit, metric.value) : "—"
          return (
            <li key={definition.key} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
              <div>
                <p className="font-medium">{definition.label}</p>
                <p className="mt-1 font-heading text-2xl tabular-nums">{value}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {metric?.detail ? `${metric.detail} · ` : ""}
                  {metric?.syncedAt ? formatTimestampUtc(metric.syncedAt) : "Not synced"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <SourceBadge demo={company.isDemo} sourceLabel={definition.sourceLabel} connected={connected} />
                {metric ? <PublicToggle metricKey={metric.key} isPublic={metric.isPublic} /> : null}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
