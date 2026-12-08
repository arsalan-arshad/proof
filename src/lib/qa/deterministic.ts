import { FOUNDER_HANDOFF } from "@/lib/brand"
import { formatMetricValue, formatTimestampUtc } from "@/lib/format"
import { executeTool } from "@/lib/qa/tools"
import type { CompanyDataContext, ToolTraceEntry } from "@/lib/qa/types"

const OUTSIDE_RE =
  /\b(team|co-?founders?|founders?|valuation|valued|pre-?money|post-?money|raising|raise|fundrais|round|roadmap|hiring|\bhire\b|equity|cap table|competitors?|moat|located|based|headquarter|who is|who are|background|biograph|soc\s*2|iso\s*27001|gdpr|security|contract|discount|introduc|reference customers?)\b/i

const SERIES_RE =
  /\b(over time|history|historically|growth|trend|changed|change|chart|by month|last year|trajectory)\b/i

/** Figures the page does not store. An overlapping word like "customers" must not answer these. */
const UNSUPPORTED_METRIC_RE =
  /\b(arr|annual recurring|nrr|net revenue retention|\bltv\b|\bcac\b|\barpu\b|\barpa\b|burn rate|runway|gross margin)\b/i

/** A count of people who left, which is not the logo-churn rate. */
const CHURN_COUNT_RE =
  /\b(churned|churning)\b|\bhow many\b[^?.]{0,80}\bchurn|\bnumber of\b[^?.]{0,60}\bchurn|\bcustomers?\b[^?.]{0,40}\bchurn/i

type RoutedMetric = {
  key: string
  pattern: RegExp
}

const METRIC_ROUTES: RoutedMetric[] = [
  { key: "mrr", pattern: /\bmrr\b|recurring revenue/i },
  { key: "paying_customers", pattern: /paying customers|\bcustomers\b|\blogos\b/i },
  { key: "churn_rate", pattern: /churn/i },
  { key: "revenue_30d", pattern: /\brevenue\b|\bsales\b|\bcollected\b/i },
  { key: "signups", pattern: /sign-?ups?/i },
  { key: "dau", pattern: /\bdau\b|daily active/i },
  { key: "wau", pattern: /\bwau\b|weekly active/i },
  { key: "mau", pattern: /\bmau\b|monthly active|\bactive users\b/i },
  { key: "retention_d30", pattern: /retention/i },
]

type MetricPayload = {
  key: string
  label: string
  value: number
  unit: "currency" | "count" | "percent"
  sourceLabel: string
  syncedAt: string
  detail: string | null
}

type SeriesPayload = {
  key: string
  points: { period: string; value: number }[]
}

export function asksForChurnCount(question: string): boolean {
  return CHURN_COUNT_RE.test(question) && !/\bchurn rate\b|\blogo churn\b/i.test(question)
}

export function asksForUnsupportedMetric(question: string): boolean {
  return UNSUPPORTED_METRIC_RE.test(question) || asksForChurnCount(question)
}

export function routeQuestion(question: string): { keys: string[]; outside: boolean; series: boolean } {
  const churnCount = asksForChurnCount(question)
  const unsupported = asksForUnsupportedMetric(question)
  const keys: string[] = []
  for (const route of METRIC_ROUTES) {
    if (!route.pattern.test(question)) continue
    if (
      route.key === "revenue_30d" &&
      /\b(mrr|recurring)\b/i.test(question) &&
      !/\b(cash|collected|sales|bookings|invoices?)\b/i.test(question)
    ) {
      continue
    }
    if (route.key === "mrr" && /\barr\b|annual recurring/i.test(question) && !/\bmrr\b/i.test(question)) {
      continue
    }
    if (route.key === "churn_rate" && churnCount) continue
    if (
      route.key === "paying_customers" &&
      churnCount &&
      !/paying customers|\blogos\b/i.test(question)
    ) {
      continue
    }
    if (route.key === "mau" && /\bdau\b|daily active|\bwau\b|weekly active/i.test(question) && !/\bmau\b|monthly active/i.test(question)) {
      if (/\bactive users\b/i.test(question)) keys.push(route.key)
      continue
    }
    keys.push(route.key)
  }
  const unique = [...new Set(keys)]
  return {
    keys: unique,
    outside: OUTSIDE_RE.test(question) || unsupported || unique.length === 0,
    series: SERIES_RE.test(question) && unique.length > 0,
  }
}

function asMetrics(result: unknown): MetricPayload[] {
  if (!result || typeof result !== "object" || !("metrics" in result)) return []
  const metrics = (result as { metrics?: unknown }).metrics
  if (!Array.isArray(metrics)) return []
  return metrics.filter((metric): metric is MetricPayload => {
    if (!metric || typeof metric !== "object") return false
    const row = metric as MetricPayload
    return typeof row.key === "string" && typeof row.value === "number"
  })
}

function asSeries(result: unknown): SeriesPayload | null {
  if (!result || typeof result !== "object" || !("points" in result)) return null
  const points = (result as { points?: unknown }).points
  if (!Array.isArray(points)) return null
  return result as SeriesPayload
}

function metricSentence(metric: MetricPayload, demo: boolean): string {
  const value = formatMetricValue(metric.unit, metric.value)
  const via = demo ? `Demo data from ${metric.sourceLabel}` : `Verified from ${metric.sourceLabel}`
  const detail = metric.detail ? `${metric.detail}. ` : ""
  const synced = formatTimestampUtc(metric.syncedAt)
  return `${metric.label} is ${value}. ${detail}${via}. Synced ${synced}.`
}

function seriesSentence(series: SeriesPayload, unit: MetricPayload["unit"]): string {
  if (series.points.length < 2) return ""
  const first = series.points[0]
  const last = series.points[series.points.length - 1]
  if (!first || !last) return ""
  return `It was ${formatMetricValue(unit, first.value)} in ${first.period} and ${formatMetricValue(unit, last.value)} in ${last.period}.`
}

export function answerDeterministically(
  question: string,
  ctx: CompanyDataContext,
): { text: string; forwarded: boolean; toolTrace: ToolTraceEntry[] } {
  const route = routeQuestion(question)
  const toolTrace: ToolTraceEntry[] = []

  if (route.keys.length === 0) {
    const result = executeTool("forward_to_founder", { reason: "Not answerable from metrics" }, ctx)
    toolTrace.push({ name: "forward_to_founder", arguments: { reason: "Not answerable from metrics" }, result })
    return { text: FOUNDER_HANDOFF, forwarded: true, toolTrace }
  }

  const metricsResult = executeTool("get_public_metrics", {}, ctx)
  toolTrace.push({ name: "get_public_metrics", arguments: {}, result: metricsResult })
  const available = asMetrics(metricsResult)
  const wanted = route.keys
    .map((key) => available.find((metric) => metric.key === key))
    .filter((metric): metric is MetricPayload => Boolean(metric))

  const sentences = wanted.map((metric) => metricSentence(metric, ctx.isDemo))

  if (route.series) {
    for (const metric of wanted) {
      const result = executeTool("get_metric_series", { key: metric.key }, ctx)
      toolTrace.push({ name: "get_metric_series", arguments: { key: metric.key }, result })
      const series = asSeries(result)
      if (!series) continue
      const sentence = seriesSentence(series, metric.unit)
      if (sentence) sentences.push(sentence)
    }
  }

  const missing = wanted.length !== route.keys.length
  const forwarded = route.outside || missing
  if (forwarded) {
    const result = executeTool("forward_to_founder", { reason: question }, ctx)
    toolTrace.push({ name: "forward_to_founder", arguments: { reason: question }, result })
  }

  if (sentences.length === 0) {
    return { text: FOUNDER_HANDOFF, forwarded: true, toolTrace }
  }

  const text = forwarded ? `${sentences.join(" ")} ${FOUNDER_HANDOFF}` : sentences.join(" ")
  return { text, forwarded, toolTrace }
}
