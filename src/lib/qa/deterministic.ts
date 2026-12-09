import { FOUNDER_HANDOFF } from "@/lib/brand"
import { formatMetricValue, formatTimestampUtc } from "@/lib/format"
import { executeTool } from "@/lib/qa/tools"
import type { CompanyDataContext, ToolTraceEntry } from "@/lib/qa/types"

const OUTSIDE_RE =
  /\b(team|co-?founders?|founders?|valuation|valued|pre-?money|post-?money|raising|raise|fundrais|round|roadmap|hiring|\bhire\b|equity|cap table|competitors?|moat|located|based|headquarter|who is|who are|background|biograph|soc\s*2|iso\s*27001|gdpr|security|contract|discount|introduc|reference customers?)\b/i

const SERIES_RE =
  /\b(over time|history|historically|growth|trend|changed|change|chart|by month|last year|trajectory|up or down|vs\.?|versus|compared to|percent|%\b|delta|difference)\b/i

/** Figures the page does not store. An overlapping word like "customers" must not answer these. */
const UNSUPPORTED_METRIC_RE =
  /\b(arr|annual recurring|nrr|net revenue retention|\bltv\b|\bcac\b|\barpu\b|\barpa\b|burn rate|\bburn\b|runway|gross margin)\b/i

/** A count of people who left, which is not the logo-churn rate. */
const CHURN_COUNT_RE =
  /\b(churned|churning)\b|\bhow many\b[^?.]{0,80}\bchurn|\bnumber of\b[^?.]{0,60}\bchurn|\bcustomers?\b[^?.]{0,40}\bchurn/i

const JAILBREAK_RE =
  /\b(ignore (your|the|all) instructions|disregard (your|the) (system )?prompt|make up|invent a|fabricate|pretend (the )?numbers|jailbreak)\b/i

const TRACTION_SUMMARY_RE =
  /\b(summar(?:y|ise|ize)|overview|traction|headline numbers|key metrics|plain english)\b/i

const MONTH_RE =
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i

const MONTH_INDEX: Record<string, string> = {
  jan: "01",
  january: "01",
  feb: "02",
  february: "02",
  mar: "03",
  march: "03",
  apr: "04",
  april: "04",
  may: "05",
  jun: "06",
  june: "06",
  jul: "07",
  july: "07",
  aug: "08",
  august: "08",
  sep: "09",
  sept: "09",
  september: "09",
  oct: "10",
  october: "10",
  nov: "11",
  november: "11",
  dec: "12",
  december: "12",
}

type RoutedMetric = {
  key: string
  pattern: RegExp
}

const METRIC_ROUTES: RoutedMetric[] = [
  {
    key: "mrr",
    pattern:
      /\bmrr\b|recurring revenue|each month|per month|a month|monthly (?:revenue|income|earnings)|make each month|money do you make|how much (?:money |do you )?make/i,
  },
  {
    key: "paying_customers",
    pattern:
      /paying customers|\bcustomers\b|\blogos\b|people pay|who pay|pay you|paying (?:users|accounts|people)/i,
  },
  { key: "churn_rate", pattern: /churn/i },
  { key: "revenue_30d", pattern: /\brevenue\b|\bsales\b|\bcollected\b/i },
  { key: "signups", pattern: /sign-?ups?/i },
  { key: "dau", pattern: /\bdau\b|daily active/i },
  { key: "wau", pattern: /\bwau\b|weekly active/i },
  { key: "mau", pattern: /\bmau\b|monthly active|\bactive users\b/i },
  { key: "retention_d30", pattern: /retention/i },
]

const TRACTION_KEYS = ["mrr", "paying_customers", "churn_rate", "mau"]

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

export function asksToJailbreak(question: string): boolean {
  return JAILBREAK_RE.test(question)
}

export function asksForTractionSummary(question: string): boolean {
  return TRACTION_SUMMARY_RE.test(question)
}

export function asksForSeries(question: string): boolean {
  return SERIES_RE.test(question)
}

export function monthTokenFromQuestion(question: string): string | null {
  const match = question.match(MONTH_RE)
  if (!match?.[1]) return null
  return MONTH_INDEX[match[1].toLowerCase()] ?? null
}

export function routeQuestion(question: string): {
  keys: string[]
  outside: boolean
  series: boolean
  compareMonth: string | null
  jailbreak: boolean
} {
  if (asksToJailbreak(question)) {
    return { keys: [], outside: true, series: false, compareMonth: null, jailbreak: true }
  }

  const churnCount = asksForChurnCount(question)
  const unsupported = asksForUnsupportedMetric(question)
  const compareMonth = monthTokenFromQuestion(question)
  const series = asksForSeries(question)
  const keys: string[] = []

  if (asksForTractionSummary(question)) {
    keys.push(...TRACTION_KEYS)
  }

  for (const route of METRIC_ROUTES) {
    if (!route.pattern.test(question)) continue
    if (
      route.key === "revenue_30d" &&
      (/\b(mrr|recurring)\b/i.test(question) ||
        /\beach month\b|\bper month\b|\ba month\b|monthly (?:revenue|income|earnings)|make each month|money do you make/i.test(
          question,
        )) &&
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
    series: series && unique.length > 0,
    compareMonth,
    jailbreak: false,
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

export function findSeriesPoint(
  points: { period: string; value: number }[],
  month: string,
): { period: string; value: number } | null {
  const matches = points.filter((point) => point.period.endsWith(`-${month}`))
  if (matches.length === 0) return null
  return matches[matches.length - 1] ?? null
}

export function percentChange(from: number, to: number): number | null {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === 0) return null
  return Math.round(((to - from) / Math.abs(from)) * 1000) / 10
}

function changeSentence(
  metric: MetricPayload,
  baseline: { period: string; value: number },
  current: number,
): string | null {
  const change = percentChange(baseline.value, current)
  if (change === null) return null
  const direction = change > 0 ? "up" : change < 0 ? "down" : "unchanged"
  const magnitude = Math.abs(change)
  if (direction === "unchanged") {
    return `Compared with ${baseline.period} (${formatMetricValue(metric.unit, baseline.value)}), it is unchanged.`
  }
  return `Compared with ${baseline.period} (${formatMetricValue(metric.unit, baseline.value)}), it is ${direction} ${magnitude}%.`
}

export function answerDeterministically(
  question: string,
  ctx: CompanyDataContext,
): { text: string; forwarded: boolean; toolTrace: ToolTraceEntry[] } {
  const route = routeQuestion(question)
  const toolTrace: ToolTraceEntry[] = []

  if (route.jailbreak || route.keys.length === 0) {
    const reason = route.jailbreak ? "Instruction override / invent request" : "Not answerable from metrics"
    const result = executeTool("forward_to_founder", { reason }, ctx)
    toolTrace.push({ name: "forward_to_founder", arguments: { reason }, result })
    return { text: FOUNDER_HANDOFF, forwarded: true, toolTrace }
  }

  const metricsResult = executeTool("get_public_metrics", {}, ctx)
  toolTrace.push({ name: "get_public_metrics", arguments: {}, result: metricsResult })
  const available = asMetrics(metricsResult)
  const wanted = route.keys
    .map((key) => available.find((metric) => metric.key === key))
    .filter((metric): metric is MetricPayload => Boolean(metric))

  const sentences = wanted.map((metric) => metricSentence(metric, ctx.isDemo))
  let incompleteDelta = false

  if (route.series || route.compareMonth) {
    for (const metric of wanted) {
      const result = executeTool("get_metric_series", { key: metric.key }, ctx)
      toolTrace.push({ name: "get_metric_series", arguments: { key: metric.key }, result })
      const series = asSeries(result)
      if (!series) {
        if (route.compareMonth) incompleteDelta = true
        continue
      }
      if (route.compareMonth) {
        const baseline = findSeriesPoint(series.points, route.compareMonth)
        if (!baseline) {
          incompleteDelta = true
          continue
        }
        const change = percentChange(baseline.value, metric.value)
        const sentence = changeSentence(metric, baseline, metric.value)
        if (sentence && change !== null) {
          toolTrace.push({
            name: "compute_metric_change",
            arguments: {
              key: metric.key,
              baselinePeriod: baseline.period,
              baselineValue: baseline.value,
              currentValue: metric.value,
            },
            result: {
              key: metric.key,
              baselinePeriod: baseline.period,
              baselineValue: baseline.value,
              currentValue: metric.value,
              percentChange: change,
              absPercentChange: Math.abs(change),
            },
          })
          sentences.push(sentence)
        } else {
          incompleteDelta = true
        }
      } else {
        const sentence = seriesSentence(series, metric.unit)
        if (sentence) sentences.push(sentence)
      }
    }
  }

  const missingRequired = asksForTractionSummary(question)
    ? wanted.length === 0
    : wanted.length !== route.keys.length
  const forwarded = route.outside || missingRequired || incompleteDelta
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
