import { prisma } from "@/lib/db"
import { roundMetric } from "@/lib/format"
import { METRIC_CATALOG, SERIES_PARENT, type MetricKey } from "@/lib/metrics/catalog"
import {
  type SubscriptionStatus,
  type UsageEventRecord,
} from "@/lib/metrics/calculate"
import { buildSnapshot } from "@/lib/metrics/snapshot"
import { syncStripeCompany } from "@/lib/stripe/sync"

const SERIES_UNIT: Record<string, "currency" | "count"> = {
  mrr: "currency",
  paying_customers: "count",
  revenue: "currency",
  signups: "count",
  active_users: "count",
  dau: "count",
}

function asStatus(status: string): SubscriptionStatus {
  if (status === "active" || status === "past_due" || status === "trialing") return status
  return "canceled"
}

function asEventType(type: string): UsageEventRecord["type"] | null {
  if (type === "signup" || type === "active") return type
  return null
}

export async function refreshCompanyMetrics(companyId: string, asOf = new Date()) {
  const [company, subscriptions, invoices, events, existing] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, include: { stripe: true } }),
    prisma.stripeSubscription.findMany({ where: { companyId } }),
    prisma.stripeInvoice.findMany({ where: { companyId } }),
    prisma.usageEvent.findMany({ where: { companyId }, select: { type: true, userId: true, occurredAt: true } }),
    prisma.metric.findMany({ where: { companyId }, select: { key: true, isPublic: true } }),
  ])
  if (!company) return

  const snapshot = buildSnapshot({
    asOf,
    subscriptions: subscriptions.map((subscription) => ({
      customerExternalId: subscription.customerExternalId,
      status: asStatus(subscription.status),
      amountCents: subscription.amountCents,
      startedAt: subscription.startedAt,
      canceledAt: subscription.canceledAt,
    })),
    invoices: invoices.map((invoice) => ({
      amountCents: invoice.amountCents,
      paidAt: invoice.paidAt,
    })),
    events: events.flatMap((event) => {
      const type = asEventType(event.type)
      if (!type) return []
      return [{ type, userId: event.userId, occurredAt: event.occurredAt }]
    }),
  })

  const stripeSyncedAt = company.stripe?.lastSyncAt ?? null
  const latestEvent = events.reduce<Date | null>((latest, event) => {
    if (!latest || event.occurredAt > latest) return event.occurredAt
    return latest
  }, null)
  const visibility = new Map(existing.map((metric) => [metric.key, metric.isPublic]))

  await prisma.$transaction([
    prisma.metricPoint.deleteMany({ where: { companyId } }),
    ...METRIC_CATALOG.map((definition) => {
      const raw = snapshot.metrics.find((metric) => metric.key === definition.key)?.value ?? 0
      const syncedAt = definition.source === "stripe" ? stripeSyncedAt : latestEvent
      const data = {
        label: definition.label,
        value: roundMetric(definition.unit, raw),
        unit: definition.unit,
        source: definition.source,
        sourceLabel: definition.sourceLabel,
        detail: definition.detail,
        syncedAt,
        computedAt: asOf,
      }
      return prisma.metric.upsert({
        where: { companyId_key: { companyId, key: definition.key } },
        create: {
          companyId,
          key: definition.key,
          isPublic: visibility.get(definition.key) ?? true,
          ...data,
        },
        update: data,
      })
    }),
  ])

  if (snapshot.points.length === 0) return

  await prisma.metricPoint.createMany({
    data: snapshot.points.map((point) => {
      const parent = SERIES_PARENT[point.key] as MetricKey | undefined
      const definition = METRIC_CATALOG.find((metric) => metric.key === parent)
      const source = definition?.source ?? "events"
      return {
        companyId,
        key: point.key,
        period: point.period,
        value: roundMetric(SERIES_UNIT[point.key] ?? "count", point.value),
        source,
        syncedAt: source === "stripe" ? stripeSyncedAt : latestEvent,
      }
    }),
  })
}

const STRIPE_FRESH_MS = 15 * 60 * 1000

export async function refreshOnView(companyId: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    include: { stripe: true },
  })
  if (!company) return
  const connection = company.stripe
  const stale =
    !connection?.lastSyncAt || Date.now() - connection.lastSyncAt.getTime() > STRIPE_FRESH_MS
  if (!company.isDemo && connection?.encryptedKey && connection.mode === "restricted_key" && stale) {
    await syncStripeCompany(companyId)
  }
  await refreshCompanyMetrics(companyId)
}
