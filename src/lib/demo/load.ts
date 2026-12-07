import { prisma } from "@/lib/db"
import { generateDemoBooks } from "@/lib/demo/generate"
import { refreshCompanyMetrics } from "@/lib/metrics/refresh"

export async function replaceCompanyWithDemo(companyId: string, asOf = new Date()) {
  const books = generateDemoBooks(asOf)
  await prisma.$transaction([
    prisma.stripeSubscription.deleteMany({ where: { companyId } }),
    prisma.stripeInvoice.deleteMany({ where: { companyId } }),
    prisma.usageEvent.deleteMany({ where: { companyId } }),
    prisma.metricPoint.deleteMany({ where: { companyId } }),
    prisma.company.update({ where: { id: companyId }, data: { isDemo: true } }),
    prisma.stripeConnection.upsert({
      where: { companyId },
      create: {
        companyId,
        mode: "demo",
        lastSyncAt: asOf,
        lastError: null,
      },
      update: {
        mode: "demo",
        lastSyncAt: asOf,
        lastError: null,
      },
    }),
  ])

  await prisma.stripeSubscription.createMany({
    data: books.subscriptions.map((subscription) => ({
      companyId,
      externalId: subscription.externalId,
      customerExternalId: subscription.customerExternalId,
      status: subscription.status,
      amountCents: subscription.amountCents,
      currency: subscription.currency,
      startedAt: subscription.startedAt,
      canceledAt: subscription.canceledAt,
      source: subscription.source,
      syncedAt: asOf,
    })),
  })

  const invoiceBatch = 500
  for (let i = 0; i < books.invoices.length; i += invoiceBatch) {
    await prisma.stripeInvoice.createMany({
      data: books.invoices.slice(i, i + invoiceBatch).map((invoice) => ({
        companyId,
        ...invoice,
        syncedAt: asOf,
      })),
    })
  }

  const eventBatch = 1000
  for (let i = 0; i < books.events.length; i += eventBatch) {
    await prisma.usageEvent.createMany({
      data: books.events.slice(i, i + eventBatch).map((event) => ({
        companyId,
        type: event.type,
        userId: event.userId,
        occurredAt: event.occurredAt,
        source: event.source,
      })),
    })
  }

  await refreshCompanyMetrics(companyId, asOf)
}
