import { describe, expect, it } from "vitest"
import {
  activeUserCount,
  addUtcDays,
  dailyActiveUsers,
  d30Retention,
  logoChurnRate,
  monthlyActiveUsers,
  monthlyRecurringRevenueCents,
  payingCustomerCount,
  signupCount,
  startOfUtcDay,
  sumRevenueCents,
  weeklyActiveUsers,
  type SubscriptionRecord,
  type UsageEventRecord,
} from "@/lib/metrics/calculate"
import { buildSnapshot } from "@/lib/metrics/snapshot"

function sub(partial: Partial<SubscriptionRecord> & Pick<SubscriptionRecord, "customerExternalId">): SubscriptionRecord {
  return {
    status: "active",
    amountCents: 1000,
    startedAt: new Date(Date.UTC(2025, 0, 1)),
    canceledAt: null,
    ...partial,
  }
}

const asOf = new Date(Date.UTC(2026, 5, 15, 15, 0, 0))

describe("subscription metrics", () => {
  const subs = [
    sub({ customerExternalId: "stay", amountCents: 1000 }),
    sub({
      customerExternalId: "churned",
      amountCents: 1000,
      status: "canceled",
      canceledAt: new Date(Date.UTC(2026, 0, 15)),
    }),
    sub({
      customerExternalId: "joined",
      amountCents: 5000,
      startedAt: new Date(Date.UTC(2026, 0, 10)),
    }),
    sub({
      customerExternalId: "trial",
      status: "trialing",
      amountCents: 9000,
    }),
    sub({
      customerExternalId: "late",
      status: "past_due",
      amountCents: 2000,
    }),
    sub({
      customerExternalId: "stay",
      amountCents: 500,
      startedAt: new Date(Date.UTC(2025, 6, 1)),
    }),
  ]

  it("sums MRR for subs that are paying at the instant, once per subscription", () => {
    const start = new Date(Date.UTC(2026, 0, 1))
    expect(monthlyRecurringRevenueCents(subs, start)).toBe(1000 + 1000 + 2000 + 500)
    expect(monthlyRecurringRevenueCents(subs, new Date(Date.UTC(2026, 1, 1)))).toBe(1000 + 5000 + 2000 + 500)
  })

  it("counts a customer once even with two subscriptions", () => {
    expect(payingCustomerCount(subs, new Date(Date.UTC(2026, 1, 1)))).toBe(3)
  })

  it("keeps a canceled subscription in historical MRR until canceledAt", () => {
    const historical = new Date(Date.UTC(2026, 0, 9))
    expect(payingCustomerCount(subs, historical)).toBe(3)
    expect(monthlyRecurringRevenueCents(subs, historical)).toBe(4500)
  })

  it("excludes trials and cancellations with no timestamp", () => {
    const broken = sub({ customerExternalId: "gone", status: "canceled", canceledAt: null, amountCents: 8000 })
    expect(monthlyRecurringRevenueCents([broken], asOf)).toBe(0)
    expect(payingCustomerCount([sub({ customerExternalId: "t", status: "trialing" })], asOf)).toBe(0)
  })

  it("computes logo churn from the customers paying at the start of the window", () => {
    const result = logoChurnRate(subs, new Date(Date.UTC(2026, 0, 1)), new Date(Date.UTC(2026, 1, 1)))
    expect(result.starting).toBe(3)
    expect(result.churned).toBe(1)
    expect(result.rate).toBeCloseTo(1 / 3)
  })

  it("does not treat a new customer who leaves inside the window as starting churn", () => {
    const flash = [
      sub({
        customerExternalId: "flash",
        startedAt: new Date(Date.UTC(2026, 0, 5)),
        canceledAt: new Date(Date.UTC(2026, 0, 20)),
        status: "canceled",
      }),
      sub({ customerExternalId: "base" }),
    ]
    const result = logoChurnRate(flash, new Date(Date.UTC(2026, 0, 1)), new Date(Date.UTC(2026, 1, 1)))
    expect(result).toEqual({ rate: 0, churned: 0, starting: 1 })
  })
})

describe("revenue", () => {
  const invoices = [
    { amountCents: 1000, paidAt: new Date(Date.UTC(2026, 0, 1)) },
    { amountCents: 2500, paidAt: new Date(Date.UTC(2026, 0, 20)) },
    { amountCents: 9000, paidAt: new Date(Date.UTC(2026, 1, 1)) },
  ]

  it("sums paid invoices in a half-open window", () => {
    expect(sumRevenueCents(invoices, new Date(Date.UTC(2026, 0, 1)), new Date(Date.UTC(2026, 1, 1)))).toBe(3500)
    expect(sumRevenueCents(invoices, new Date(Date.UTC(2026, 1, 1)), new Date(Date.UTC(2026, 2, 1)))).toBe(9000)
  })
})

describe("product usage", () => {
  const events: UsageEventRecord[] = [
    { type: "signup", userId: "u1", occurredAt: new Date(Date.UTC(2026, 4, 4, 12)) },
    { type: "signup", userId: "u1", occurredAt: new Date(Date.UTC(2026, 4, 5, 12)) },
    { type: "signup", userId: "u2", occurredAt: new Date(Date.UTC(2026, 4, 5, 12)) },
    { type: "signup", userId: "u3", occurredAt: new Date(Date.UTC(2026, 4, 1, 12)) },
    { type: "signup", userId: "u4", occurredAt: new Date(Date.UTC(2026, 4, 20, 12)) },
    { type: "signup", userId: "u5", occurredAt: new Date(Date.UTC(2026, 4, 9, 12)) },
    { type: "active", userId: "u1", occurredAt: new Date(Date.UTC(2026, 5, 5, 8)) },
    { type: "active", userId: "u1", occurredAt: new Date(Date.UTC(2026, 5, 15, 9)) },
    { type: "active", userId: "u2", occurredAt: new Date(Date.UTC(2026, 5, 15, 10)) },
    { type: "active", userId: "u2", occurredAt: new Date(Date.UTC(2026, 5, 15, 11)) },
    { type: "active", userId: "u6", occurredAt: new Date(Date.UTC(2026, 5, 8, 23)) },
    { type: "active", userId: "u5", occurredAt: new Date(Date.UTC(2026, 5, 8, 12)) },
    { type: "active", userId: "u9", occurredAt: new Date(Date.UTC(2026, 5, 9, 0)) },
  ]

  it("counts signup people, not signup events", () => {
    expect(signupCount(events)).toBe(5)
    expect(
      signupCount(events, new Date(Date.UTC(2026, 4, 4)), new Date(Date.UTC(2026, 4, 6))),
    ).toBe(2)
  })

  it("counts unique active users for DAU, WAU, and MAU", () => {
    expect(dailyActiveUsers(events, asOf)).toBe(2)
    expect(weeklyActiveUsers(events, asOf)).toBe(3)
    expect(monthlyActiveUsers(events, asOf)).toBe(5)
    const day = startOfUtcDay(asOf)
    expect(activeUserCount(events, day, addUtcDays(day, 1))).toBe(2)
  })

  it("measures D30 retention on a cohort whose day-36 window has closed", () => {
    const result = d30Retention(events, asOf)
    expect(result.cohortSize).toBe(3)
    expect(result.retained).toBe(2)
    expect(result.rate).toBeCloseTo(2 / 3)
  })
})

describe("buildSnapshot", () => {
  it("publishes display units and a monthly MRR point", () => {
    const at = new Date(Date.UTC(2026, 5, 15, 12))
    const snapshot = buildSnapshot({
      asOf: at,
      subscriptions: [
        sub({ customerExternalId: "a", amountCents: 2500, startedAt: new Date(Date.UTC(2026, 4, 1)) }),
      ],
      invoices: [{ amountCents: 2500, paidAt: new Date(Date.UTC(2026, 5, 2)) }],
      events: [
        { type: "signup", userId: "a", occurredAt: new Date(Date.UTC(2026, 4, 2)) },
        { type: "active", userId: "a", occurredAt: new Date(Date.UTC(2026, 5, 15, 1)) },
      ],
    })

    expect(snapshot.metrics.find((metric) => metric.key === "mrr")?.value).toBe(25)
    expect(snapshot.metrics.find((metric) => metric.key === "paying_customers")?.value).toBe(1)
    expect(snapshot.metrics.find((metric) => metric.key === "revenue_30d")?.value).toBe(25)
    expect(snapshot.metrics.find((metric) => metric.key === "dau")?.value).toBe(1)
    const june = snapshot.points.find((point) => point.key === "mrr" && point.period === "2026-06")
    expect(june?.value).toBe(25)
    expect(snapshot.points.filter((point) => point.key === "dau")).toHaveLength(30)
  })
})
