import {
  activeUserCount,
  addUtcDays,
  addUtcMonths,
  dailyActiveUsers,
  d30Retention,
  logoChurnRate,
  monthKey,
  monthStarts,
  monthlyActiveUsers,
  monthlyRecurringRevenueCents,
  payingCustomerCount,
  signupCount,
  startOfUtcDay,
  sumRevenueCents,
  weeklyActiveUsers,
  type InvoiceRecord,
  type SubscriptionRecord,
  type UsageEventRecord,
} from "@/lib/metrics/calculate"

export type SnapshotInput = {
  subscriptions: SubscriptionRecord[]
  invoices: InvoiceRecord[]
  events: UsageEventRecord[]
  asOf: Date
}

export type SnapshotPoint = {
  key: string
  period: string
  value: number
}

export type SnapshotMetric = {
  key: string
  value: number
}

export function buildSnapshot(input: SnapshotInput): { metrics: SnapshotMetric[]; points: SnapshotPoint[] } {
  const { subscriptions, invoices, events, asOf } = input
  const trailingStart = addUtcDays(asOf, -30)
  const throughNow = new Date(asOf.getTime() + 1)
  const churn = logoChurnRate(subscriptions, trailingStart, asOf)
  const retention = d30Retention(events, asOf)

  const metrics: SnapshotMetric[] = [
    { key: "mrr", value: monthlyRecurringRevenueCents(subscriptions, asOf) / 100 },
    { key: "paying_customers", value: payingCustomerCount(subscriptions, asOf) },
    { key: "churn_rate", value: churn.rate * 100 },
    { key: "revenue_30d", value: sumRevenueCents(invoices, trailingStart, throughNow) / 100 },
    { key: "signups", value: signupCount(events) },
    { key: "dau", value: dailyActiveUsers(events, asOf) },
    { key: "wau", value: weeklyActiveUsers(events, asOf) },
    { key: "mau", value: monthlyActiveUsers(events, asOf) },
    { key: "retention_d30", value: retention.rate * 100 },
  ]

  const points: SnapshotPoint[] = []
  for (const monthStart of monthStarts(asOf, 12)) {
    const next = addUtcMonths(monthStart, 1)
    const at = new Date(Math.min(asOf.getTime(), next.getTime() - 1))
    const periodEnd = next.getTime() > asOf.getTime() ? new Date(asOf.getTime() + 1) : next
    const period = monthKey(monthStart)
    points.push({
      key: "mrr",
      period,
      value: monthlyRecurringRevenueCents(subscriptions, at) / 100,
    })
    points.push({
      key: "paying_customers",
      period,
      value: payingCustomerCount(subscriptions, at),
    })
    points.push({
      key: "revenue",
      period,
      value: sumRevenueCents(invoices, monthStart, periodEnd) / 100,
    })
    points.push({
      key: "signups",
      period,
      value: signupCount(events, monthStart, periodEnd),
    })
    points.push({
      key: "active_users",
      period,
      value: activeUserCount(events, monthStart, periodEnd),
    })
  }

  for (let i = 29; i >= 0; i -= 1) {
    const day = addUtcDays(startOfUtcDay(asOf), -i)
    points.push({
      key: "dau",
      period: day.toISOString().slice(0, 10),
      value: activeUserCount(events, day, addUtcDays(day, 1)),
    })
  }

  return { metrics, points }
}
