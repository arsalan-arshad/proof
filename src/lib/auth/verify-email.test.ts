import { describe, expect, it } from "vitest"
import {
  EMAIL_VERIFY_DAILY_RESEND_CAP,
  EMAIL_VERIFY_RESEND_COOLDOWN_MS,
  EMAIL_VERIFY_TTL_MS,
  isTokenExpired,
  nextResendState,
  tokenExpiresAt,
} from "@/lib/auth/verify-email"

describe("email verification tokens", () => {
  it("expires 24 hours after issue", () => {
    const sentAt = new Date("2026-12-10T10:00:00.000Z")
    expect(tokenExpiresAt(sentAt).toISOString()).toBe("2026-12-11T10:00:00.000Z")
    expect(isTokenExpired(sentAt, new Date(sentAt.getTime() + EMAIL_VERIFY_TTL_MS - 1))).toBe(false)
    expect(isTokenExpired(sentAt, new Date(sentAt.getTime() + EMAIL_VERIFY_TTL_MS + 1))).toBe(true)
    expect(isTokenExpired(null)).toBe(true)
  })

  it("enforces a 60 second resend cooldown", () => {
    const now = new Date("2026-12-10T12:00:00.000Z")
    const last = new Date(now.getTime() - EMAIL_VERIFY_RESEND_COOLDOWN_MS + 15_000)
    const blocked = nextResendState({ lastResendAt: last, resendCount: 1, now })
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) expect(blocked.reason).toContain("Wait")
  })

  it("caps resends per UTC day and resets the next day", () => {
    const dayOne = new Date("2026-12-10T22:00:00.000Z")
    const capped = nextResendState({
      lastResendAt: dayOne,
      resendCount: EMAIL_VERIFY_DAILY_RESEND_CAP,
      now: new Date("2026-12-10T23:00:00.000Z"),
    })
    expect(capped.ok).toBe(false)

    const nextDay = nextResendState({
      lastResendAt: dayOne,
      resendCount: EMAIL_VERIFY_DAILY_RESEND_CAP,
      now: new Date("2026-12-11T00:01:00.000Z"),
    })
    expect(nextDay).toEqual({ ok: true, count: 1 })
  })
})
