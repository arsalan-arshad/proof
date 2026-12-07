import { prisma } from "@/lib/db"
import type { CompanyDataContext, MetricSource, MetricUnit, PublicMetric } from "@/lib/qa/types"

function asUnit(unit: string): MetricUnit {
  if (unit === "currency" || unit === "percent") return unit
  return "count"
}

function asSource(source: string): MetricSource {
  return source === "stripe" ? "stripe" : "events"
}

export async function loadCompanyDataContext(companyId: string): Promise<CompanyDataContext | null> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    include: {
      metrics: { orderBy: { key: "asc" } },
      metricPoints: { orderBy: { period: "asc" } },
    },
  })
  if (!company) return null

  const metrics: PublicMetric[] = company.metrics.map((metric) => ({
    key: metric.key,
    label: metric.label,
    value: metric.value,
    unit: asUnit(metric.unit),
    source: asSource(metric.source),
    sourceLabel: metric.sourceLabel,
    syncedAt: metric.syncedAt ? metric.syncedAt.toISOString() : "",
    detail: metric.detail,
    isPublic: metric.isPublic,
  }))

  const grouped = new Map<string, { period: string; value: number }[]>()
  for (const point of company.metricPoints) {
    const list = grouped.get(point.key) ?? []
    list.push({ period: point.period, value: point.value })
    grouped.set(point.key, list)
  }

  return {
    name: company.name,
    pitch: company.pitch,
    founderNote: company.founderNote,
    isDemo: company.isDemo,
    metrics,
    series: [...grouped.entries()].map(([key, points]) => ({
      key,
      points,
      source: asSource(company.metricPoints.find((point) => point.key === key)?.source ?? "events"),
      syncedAt:
        metrics.find((metric) => metric.source === (key === "signups" || key === "active_users" || key === "dau" ? "events" : "stripe"))
          ?.syncedAt || points[points.length - 1]?.period || "",
    })),
  }
}
