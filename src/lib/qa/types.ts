export type MetricUnit = "currency" | "count" | "percent"
export type MetricSource = "stripe" | "events"

export type PublicMetric = {
  key: string
  label: string
  value: number
  unit: MetricUnit
  source: MetricSource
  sourceLabel: string
  syncedAt: string
  detail: string | null
  isPublic: boolean
}

export type MetricSeries = {
  key: string
  points: { period: string; value: number }[]
  source: MetricSource
  syncedAt: string
}

export type CompanyDataContext = {
  name: string
  pitch: string
  founderNote: string | null
  isDemo: boolean
  metrics: PublicMetric[]
  series: MetricSeries[]
}

export type ToolTraceEntry = {
  name: string
  arguments: Record<string, unknown>
  result: unknown
}
