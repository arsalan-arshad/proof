export type SubscriptionStatus = "active" | "past_due" | "canceled" | "trialing"

export type SubscriptionRecord = {
  customerExternalId: string
  status: SubscriptionStatus
  amountCents: number
  startedAt: Date
  canceledAt: Date | null
}

export type InvoiceRecord = {
  amountCents: number
  paidAt: Date
}

export type UsageEventRecord = {
  type: "signup" | "active"
  userId: string
  occurredAt: Date
}

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

export function addUtcDays(date: Date, days: number): Date {
  const next = new Date(date.getTime())
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

export function startOfUtcMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
}

export function addUtcMonths(date: Date, months: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1))
}

export function monthKey(date: Date): string {
  const month = String(date.getUTCMonth() + 1).padStart(2, "0")
  return `${date.getUTCFullYear()}-${month}`
}

export function monthStarts(asOf: Date, count: number): Date[] {
  const current = startOfUtcMonth(asOf)
  const months: Date[] = []
  for (let i = count - 1; i >= 0; i -= 1) {
    months.push(addUtcMonths(current, -i))
  }
  return months
}

/**
 * A subscription is paying at `asOf` when billing has started, it is not a trial,
 * and it has not been canceled yet. `past_due` still counts until it is canceled.
 * `canceledAt` wins over the current status so historical months stay accurate.
 */
export function isPayingAt(sub: SubscriptionRecord, asOf: Date): boolean {
  if (sub.status === "trialing") return false
  if (sub.startedAt.getTime() > asOf.getTime()) return false
  if (sub.canceledAt && sub.canceledAt.getTime() <= asOf.getTime()) return false
  if (sub.status === "canceled" && !sub.canceledAt) return false
  return true
}

export function monthlyRecurringRevenueCents(subs: SubscriptionRecord[], asOf: Date): number {
  return subs.filter((sub) => isPayingAt(sub, asOf)).reduce((sum, sub) => sum + sub.amountCents, 0)
}

export function payingCustomerIds(subs: SubscriptionRecord[], asOf: Date): Set<string> {
  const ids = new Set<string>()
  for (const sub of subs) {
    if (isPayingAt(sub, asOf)) ids.add(sub.customerExternalId)
  }
  return ids
}

export function payingCustomerCount(subs: SubscriptionRecord[], asOf: Date): number {
  return payingCustomerIds(subs, asOf).size
}

/**
 * Logo churn over [windowStart, windowEnd): customers paying at the start
 * who are not paying at the end, divided by the starting customer count.
 * Customers who both start and leave inside the window are not in the base.
 */
export function logoChurnRate(
  subs: SubscriptionRecord[],
  windowStart: Date,
  windowEnd: Date,
): { rate: number; churned: number; starting: number } {
  const starting = payingCustomerIds(subs, windowStart)
  const ending = payingCustomerIds(subs, windowEnd)
  let churned = 0
  for (const id of starting) {
    if (!ending.has(id)) churned += 1
  }
  return {
    rate: starting.size === 0 ? 0 : churned / starting.size,
    churned,
    starting: starting.size,
  }
}

export function sumRevenueCents(invoices: InvoiceRecord[], start: Date, end: Date): number {
  return invoices
    .filter((invoice) => invoice.paidAt >= start && invoice.paidAt < end)
    .reduce((sum, invoice) => sum + invoice.amountCents, 0)
}

function uniqueUsers(
  events: UsageEventRecord[],
  type: UsageEventRecord["type"],
  start: Date,
  end: Date,
): number {
  const ids = new Set<string>()
  for (const event of events) {
    if (event.type !== type) continue
    if (event.occurredAt < start || event.occurredAt >= end) continue
    ids.add(event.userId)
  }
  return ids.size
}

export function signupCount(events: UsageEventRecord[], start?: Date, end?: Date): number {
  const ids = new Set<string>()
  for (const event of events) {
    if (event.type !== "signup") continue
    if (start && event.occurredAt < start) continue
    if (end && event.occurredAt >= end) continue
    ids.add(event.userId)
  }
  return ids.size
}

export function activeUserCount(events: UsageEventRecord[], start: Date, end: Date): number {
  return uniqueUsers(events, "active", start, end)
}

export function dailyActiveUsers(events: UsageEventRecord[], asOf: Date): number {
  const start = startOfUtcDay(asOf)
  return activeUserCount(events, start, addUtcDays(start, 1))
}

export function weeklyActiveUsers(events: UsageEventRecord[], asOf: Date): number {
  const end = addUtcDays(startOfUtcDay(asOf), 1)
  return activeUserCount(events, addUtcDays(end, -7), end)
}

export function monthlyActiveUsers(events: UsageEventRecord[], asOf: Date): number {
  const end = addUtcDays(startOfUtcDay(asOf), 1)
  return activeUserCount(events, addUtcDays(end, -30), end)
}

/**
 * D30 retention: of users who signed up on UTC days [asOf-43, asOf-37],
 * the share with an active event on day 30 through day 36 after signup.
 * The cohort is old enough that day 36 has already happened.
 */
export function d30Retention(
  events: UsageEventRecord[],
  asOf: Date,
): { rate: number; cohortSize: number; retained: number } {
  const asOfDay = startOfUtcDay(asOf)
  const cohortStart = addUtcDays(asOfDay, -43)
  const cohortEnd = addUtcDays(asOfDay, -36)

  const signups = new Map<string, Date>()
  const actives = new Map<string, Date[]>()
  for (const event of events) {
    const day = startOfUtcDay(event.occurredAt)
    if (event.type === "signup") {
      const prev = signups.get(event.userId)
      if (!prev || day < prev) signups.set(event.userId, day)
    } else if (event.type === "active") {
      const list = actives.get(event.userId)
      if (list) list.push(day)
      else actives.set(event.userId, [day])
    }
  }

  let cohortSize = 0
  let retained = 0
  for (const [userId, signupDay] of signups) {
    if (signupDay < cohortStart || signupDay >= cohortEnd) continue
    cohortSize += 1
    const windowStart = addUtcDays(signupDay, 30)
    const windowEnd = addUtcDays(signupDay, 37)
    const days = actives.get(userId) ?? []
    if (days.some((day) => day >= windowStart && day < windowEnd)) retained += 1
  }

  return {
    rate: cohortSize === 0 ? 0 : retained / cohortSize,
    cohortSize,
    retained,
  }
}
