import Stripe from "stripe"
import { decryptSecret } from "@/lib/crypto"
import { prisma } from "@/lib/db"
import type { SubscriptionStatus } from "@/lib/metrics/calculate"

export function isStripeSecretKey(key: string): boolean {
  return /^(?:rk|sk)_(?:test|live)_/.test(key.trim())
}

function mapStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  if (status === "active") return "active"
  if (status === "past_due") return "past_due"
  if (status === "trialing") return "trialing"
  return "canceled"
}

function monthlyUsdCents(subscription: Stripe.Subscription): number {
  let total = 0
  for (const item of subscription.items?.data ?? []) {
    const price = item.price
    if (!price?.recurring || price.unit_amount == null || price.currency !== "usd") continue
    const quantity = item.quantity ?? 1
    const amount = price.unit_amount * quantity
    const count = price.recurring.interval_count || 1
    switch (price.recurring.interval) {
      case "month":
        total += amount / count
        break
      case "year":
        total += amount / (12 * count)
        break
      case "week":
        total += (amount * 52) / (12 * count)
        break
      case "day":
        total += (amount * 365) / (12 * count)
        break
      default:
        break
    }
  }
  return Math.round(total)
}

function billingStarted(subscription: Stripe.Subscription): Date {
  const start = new Date(subscription.start_date * 1000)
  if (!subscription.trial_end) return start
  return new Date(subscription.trial_end * 1000)
}

function canceledAt(subscription: Stripe.Subscription, status: SubscriptionStatus): Date | null {
  if (subscription.canceled_at) return new Date(subscription.canceled_at * 1000)
  if (status !== "canceled") return null
  if (subscription.ended_at) return new Date(subscription.ended_at * 1000)
  return new Date(subscription.start_date * 1000)
}

export async function syncStripeCompany(companyId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const connection = await prisma.stripeConnection.findUnique({ where: { companyId } })
  if (!connection?.encryptedKey) {
    return { ok: false, error: "No Stripe key is saved for this company." }
  }

  const stripe = new Stripe(decryptSecret(connection.encryptedKey))
  const syncedAt = new Date()

  try {
    const subscriptions: Stripe.Subscription[] = []
    for await (const subscription of stripe.subscriptions.list({ status: "all", limit: 100 })) {
      subscriptions.push(subscription)
    }

    const since = Math.floor(Date.now() / 1000) - 60 * 60 * 24 * 540
    const invoices: Stripe.Invoice[] = []
    for await (const invoice of stripe.invoices.list({ status: "paid", limit: 100, created: { gte: since } })) {
      invoices.push(invoice)
    }

    const subscriptionRows = subscriptions.flatMap((subscription) => {
      const amountCents = monthlyUsdCents(subscription)
      if (amountCents <= 0) return []
      const status = mapStatus(subscription.status)
      const customer = subscription.customer
      const customerExternalId = typeof customer === "string" ? customer : customer?.id
      if (!customerExternalId) return []
      return [
        {
          companyId,
          externalId: subscription.id,
          customerExternalId,
          status,
          amountCents,
          currency: "usd",
          startedAt: billingStarted(subscription),
          canceledAt: canceledAt(subscription, status),
          source: "stripe",
          syncedAt,
        },
      ]
    })

    const invoiceRows = invoices.flatMap((invoice) => {
      if (invoice.currency !== "usd" || invoice.amount_paid <= 0) return []
      const paidAtUnix = invoice.status_transitions?.paid_at
      if (!paidAtUnix) return []
      return [
        {
          companyId,
          externalId: invoice.id,
          amountCents: invoice.amount_paid,
          currency: "usd",
          paidAt: new Date(paidAtUnix * 1000),
          source: "stripe",
          syncedAt,
        },
      ]
    })

    await prisma.$transaction([
      prisma.stripeSubscription.deleteMany({ where: { companyId } }),
      prisma.stripeInvoice.deleteMany({ where: { companyId } }),
      prisma.usageEvent.deleteMany({ where: { companyId, source: "demo" } }),
      prisma.company.update({ where: { id: companyId }, data: { isDemo: false } }),
      prisma.stripeConnection.update({
        where: { companyId },
        data: {
          mode: "restricted_key",
          lastSyncAt: syncedAt,
          lastError: null,
          livemode: subscriptions.some((subscription) => subscription.livemode),
        },
      }),
    ])

    if (subscriptionRows.length > 0) {
      await prisma.stripeSubscription.createMany({ data: subscriptionRows })
    }
    if (invoiceRows.length > 0) {
      await prisma.stripeInvoice.createMany({ data: invoiceRows })
    }

    return { ok: true }
  } catch (error) {
    const message =
      error instanceof Stripe.errors.StripeError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Stripe sync failed"
    const safe = message.slice(0, 500)
    await prisma.stripeConnection.update({
      where: { companyId },
      data: { lastError: safe },
    })
    return { ok: false, error: safe }
  }
}
