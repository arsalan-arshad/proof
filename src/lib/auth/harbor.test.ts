import { describe, expect, it } from "vitest"
import { isProtectedHarborAccount } from "@/lib/auth/harbor"

describe("Harbor account protection", () => {
  it("blocks the seeded Harbor owner email", () => {
    expect(
      isProtectedHarborAccount({
        email: "maya@harbor.test",
        companies: [{ slug: "other" }],
      }),
    ).toBe(true)
  })

  it("blocks any account that owns the harbor slug", () => {
    expect(
      isProtectedHarborAccount({
        email: "founder@example.com",
        companies: [{ slug: "harbor" }],
      }),
    ).toBe(true)
  })

  it("allows ordinary founder accounts", () => {
    expect(
      isProtectedHarborAccount({
        email: "j4d3s5rx+qa4@mail.grokbot.com",
        companies: [{ slug: "qa4-test-company" }],
      }),
    ).toBe(false)
  })
})
