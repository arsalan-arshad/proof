export const METRIC_CATALOG = [
  {
    key: "mrr",
    label: "MRR",
    unit: "currency",
    source: "stripe",
    sourceLabel: "Stripe",
    detail: null,
    seriesKey: "mrr",
  },
  {
    key: "paying_customers",
    label: "Paying customers",
    unit: "count",
    source: "stripe",
    sourceLabel: "Stripe",
    detail: null,
    seriesKey: "paying_customers",
  },
  {
    key: "churn_rate",
    label: "Logo churn",
    unit: "percent",
    source: "stripe",
    sourceLabel: "Stripe",
    detail: "Last 30 days",
    seriesKey: null,
  },
  {
    key: "revenue_30d",
    label: "Revenue",
    unit: "currency",
    source: "stripe",
    sourceLabel: "Stripe",
    detail: "Last 30 days",
    seriesKey: "revenue",
  },
  {
    key: "signups",
    label: "Signups",
    unit: "count",
    source: "events",
    sourceLabel: "events",
    detail: "All time",
    seriesKey: "signups",
  },
  {
    key: "dau",
    label: "DAU",
    unit: "count",
    source: "events",
    sourceLabel: "events",
    detail: "Today, UTC",
    seriesKey: "dau",
  },
  {
    key: "wau",
    label: "WAU",
    unit: "count",
    source: "events",
    sourceLabel: "events",
    detail: "Last 7 days",
    seriesKey: null,
  },
  {
    key: "mau",
    label: "MAU",
    unit: "count",
    source: "events",
    sourceLabel: "events",
    detail: "Last 30 days",
    seriesKey: "active_users",
  },
  {
    key: "retention_d30",
    label: "D30 retention",
    unit: "percent",
    source: "events",
    sourceLabel: "events",
    detail: "Day 30-36 of a matured cohort",
    seriesKey: null,
  },
] as const

export type MetricKey = (typeof METRIC_CATALOG)[number]["key"]
export type MetricUnit = (typeof METRIC_CATALOG)[number]["unit"]
export type MetricSource = (typeof METRIC_CATALOG)[number]["source"]

export function metricDefinition(key: string) {
  return METRIC_CATALOG.find((metric) => metric.key === key) ?? null
}

export const SERIES_PARENT: Record<string, MetricKey> = {
  mrr: "mrr",
  paying_customers: "paying_customers",
  revenue: "revenue_30d",
  signups: "signups",
  dau: "dau",
  active_users: "mau",
}
