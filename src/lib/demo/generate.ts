import {
  addUtcMonths,
  monthKey,
  startOfUtcMonth,
  type SubscriptionRecord,
} from "@/lib/metrics/calculate"

export type DemoSubscription = SubscriptionRecord & {
  externalId: string
  currency: string
  source: "demo"
}

export type DemoInvoice = {
  externalId: string
  amountCents: number
  currency: string
  paidAt: Date
  source: "demo"
}

export type DemoEvent = {
  type: "signup" | "active"
  userId: string
  occurredAt: Date
  source: "demo"
}

const PLANS = [7900, 24000, 64000]

function mulberry32(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const HARBOR_LOGO = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><rect width="64" height="64" rx="14" fill="#1c1915"/><path d="M12 42c8-14 12-18 20-18s12 4 20 18" stroke="#f4efe4" stroke-width="3" stroke-linecap="round"/><path d="M32 14v12" stroke="#d7b98e" stroke-width="3" stroke-linecap="round"/></svg>`,
)}`

export function generateDemoBooks(asOf: Date): {
  subscriptions: DemoSubscription[]
  invoices: DemoInvoice[]
  events: DemoEvent[]
} {
  const rand = mulberry32(0x48415242)
  const monthCount = 16
  const origin = addUtcMonths(startOfUtcMonth(asOf), -(monthCount - 1))
  const newLogos = [2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 6, 7, 8, 7, 8, 7]

  type Account = { id: string; cents: number; startedAt: Date; users: string[] }
  const living: Account[] = []
  const subscriptions: DemoSubscription[] = []
  const invoices: DemoInvoice[] = []
  const events: DemoEvent[] = []
  let seq = 1

  for (let month = 0; month < monthCount; month += 1) {
    const monthStart = addUtcMonths(origin, month)
    const nextMonth = addUtcMonths(monthStart, 1)
    const periodEnd = nextMonth.getTime() > asOf.getTime() ? asOf : nextMonth
    if (periodEnd.getTime() <= monthStart.getTime()) continue
    const span = periodEnd.getTime() - monthStart.getTime()

    const churnTarget = Math.floor(living.length * 0.04)
    for (let i = 0; i < churnTarget; i += 1) {
      if (living.length === 0) break
      const index = Math.floor(rand() * living.length)
      const account = living[index]
      if (!account) continue
      const cancelAt = new Date(monthStart.getTime() + Math.floor(rand() * span * 0.9))
      if (cancelAt <= account.startedAt || cancelAt >= asOf) continue
      living.splice(index, 1)
      const subscription = subscriptions.find(
        (item) => item.customerExternalId === account.id && !item.canceledAt,
      )
      if (subscription) {
        subscription.canceledAt = cancelAt
        subscription.status = "canceled"
      }
    }

    const additions = newLogos[month] ?? 4
    for (let i = 0; i < additions; i += 1) {
      const startedAt = new Date(monthStart.getTime() + Math.floor(rand() * span * 0.85))
      if (startedAt >= asOf) continue
      const roll = rand()
      const cents = roll < 0.42 ? PLANS[0]! : roll < 0.78 ? PLANS[1]! : PLANS[2]!
      const id = `cus_demo_${String(seq).padStart(3, "0")}`
      seq += 1
      subscriptions.push({
        externalId: `sub_${id}`,
        customerExternalId: id,
        status: "active",
        amountCents: cents,
        currency: "usd",
        startedAt,
        canceledAt: null,
        source: "demo",
      })
      const users = Array.from({ length: 2 + Math.floor(rand() * 3) }, (_, user) => `${id}_u${user}`)
      for (const userId of users) {
        events.push({ type: "signup", userId, occurredAt: startedAt, source: "demo" })
      }
      living.push({ id, cents, startedAt, users })
    }

    const freeCount = 12 + month * 2 + Math.floor(rand() * 8)
    for (let i = 0; i < freeCount; i += 1) {
      const occurredAt = new Date(monthStart.getTime() + Math.floor(rand() * span))
      if (occurredAt >= asOf) continue
      const userId = `free_${month}_${i}`
      events.push({ type: "signup", userId, occurredAt, source: "demo" })
      const stick = rand()
      const sessions = stick > 0.72 ? 3 + Math.floor(rand() * 4) : stick > 0.45 ? 1 : 0
      for (let session = 0; session < sessions; session += 1) {
        const day = new Date(occurredAt.getTime() + Math.floor(rand() * 45) * 86_400_000 + 3_600_000)
        if (day < asOf) events.push({ type: "active", userId, occurredAt: day, source: "demo" })
      }
    }

    for (const account of living) {
      if (account.startedAt >= periodEnd) continue
      const paidAt = new Date(
        Math.max(account.startedAt.getTime(), monthStart.getTime()) + Math.floor(rand() * 4) * 86_400_000 + 7_200_000,
      )
      if (paidAt >= account.startedAt && paidAt < asOf && paidAt < nextMonth) {
        invoices.push({
          externalId: `in_${account.id}_${monthKey(monthStart)}`,
          amountCents: account.cents,
          currency: "usd",
          paidAt,
          source: "demo",
        })
      }
      const monthLength = nextMonth.getTime() - monthStart.getTime()
      const monthFraction = Math.min(1, span / monthLength)
      for (const userId of account.users) {
        const fullMonthHits = 3 + Math.floor(rand() * 5)
        const hits = Math.max(1, Math.round(fullMonthHits * monthFraction))
        for (let hit = 0; hit < hits; hit += 1) {
          const occurredAt = new Date(monthStart.getTime() + Math.floor(rand() * span))
          if (occurredAt >= account.startedAt && occurredAt < asOf) {
            events.push({ type: "active", userId, occurredAt, source: "demo" })
          }
        }
      }
    }
  }

  for (const signup of events.filter((event) => event.type === "signup")) {
    if (rand() > 0.4) continue
    const day = new Date(signup.occurredAt.getTime() + 32 * 86_400_000)
    if (day >= asOf) continue
    events.push({ type: "active", userId: signup.userId, occurredAt: day, source: "demo" })
  }

  const recentUsers = new Set(
    events
      .filter((event) => event.type === "active" && asOf.getTime() - event.occurredAt.getTime() < 14 * 86_400_000)
      .map((event) => event.userId),
  )
  const todayStart = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()))
  for (const userId of recentUsers) {
    if (rand() > 0.22) continue
    const occurredAt = new Date(todayStart.getTime() + Math.floor(rand() * Math.max(1, asOf.getTime() - todayStart.getTime())))
    events.push({ type: "active", userId, occurredAt, source: "demo" })
  }

  return { subscriptions, invoices, events }
}
