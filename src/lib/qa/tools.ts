import { SERIES_PARENT } from "@/lib/metrics/catalog"
import type { CompanyDataContext, PublicMetric } from "@/lib/qa/types"

export const QA_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "get_public_metrics",
      description:
        "Return the company profile and every public metric. Values, units, sources, and sync times come only from this payload.",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_metric_series",
      description:
        "Return the historical series for one public metric. Use a key from get_public_metrics, or mrr, revenue, paying_customers, signups, active_users, dau.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          key: { type: "string" },
        },
        required: ["key"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "forward_to_founder",
      description:
        "Use when the live metrics cannot answer. The investor-facing reply must include exactly: I'll ask the founder.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          reason: { type: "string" },
        },
        required: ["reason"],
      },
    },
  },
]

function visibleMetrics(ctx: CompanyDataContext): PublicMetric[] {
  return ctx.metrics.filter((metric) => metric.isPublic && metric.syncedAt)
}

export function resolveSeriesKey(key: string): string | null {
  if (key in SERIES_PARENT) return key
  const parent = SERIES_PARENT[key]
  if (parent) return key
  const metric = Object.entries(SERIES_PARENT).find(([, metricKey]) => metricKey === key)
  return metric ? metric[0] : null
}

function seriesVisible(seriesKey: string, ctx: CompanyDataContext): boolean {
  const parent = SERIES_PARENT[seriesKey]
  if (!parent) return false
  return visibleMetrics(ctx).some((metric) => metric.key === parent)
}

export function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: CompanyDataContext,
): unknown {
  if (name === "get_public_metrics") {
    return {
      company: {
        name: ctx.name,
        pitch: ctx.pitch,
        founderNote: ctx.founderNote,
      },
      demo: ctx.isDemo,
      metrics: visibleMetrics(ctx).map((metric) => ({
        key: metric.key,
        label: metric.label,
        value: metric.value,
        unit: metric.unit,
        source: metric.source,
        sourceLabel: metric.sourceLabel,
        syncedAt: metric.syncedAt,
        detail: metric.detail,
      })),
    }
  }

  if (name === "get_metric_series") {
    const requested = String(args.key ?? "")
    const seriesKey = requested in SERIES_PARENT ? requested : resolveSeriesKey(requested)
    if (!seriesKey || !seriesVisible(seriesKey, ctx)) {
      return { error: "That metric is not on the public page." }
    }
    const series = ctx.series.find((item) => item.key === seriesKey)
    if (!series) return { error: "No series for that metric." }
    return {
      key: series.key,
      source: series.source,
      syncedAt: series.syncedAt,
      points: series.points.map((point) => ({ period: point.period, value: point.value })),
    }
  }

  if (name === "forward_to_founder") {
    return { forwarded: true, reply: "I'll ask the founder." }
  }

  return { error: "Unknown tool." }
}
