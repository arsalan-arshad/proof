import { describe, expect, it } from "vitest"
import { engagementSeconds } from "@/lib/views/engagement"

describe("engagementSeconds", () => {
  it("counts the time since the last touch, including a question", () => {
    const start = new Date("2026-12-08T10:00:00.000Z")
    const touches = [4, 5, 6, 5].map((seconds, index) => {
      const at = new Date(start.getTime() + [4, 9, 15, 20][index]! * 1000)
      return { at, add: engagementSeconds(index === 0 ? start : new Date(start.getTime() + [0, 4, 9, 15][index]! * 1000), at) }
    })
    expect(touches.map((touch) => touch.add)).toEqual([4, 5, 6, 5])
    expect(touches.reduce((sum, touch) => sum + touch.add, 0)).toBe(20)
  })

  it("caps a long gap so an idle tab does not inflate time on page", () => {
    const last = new Date("2026-12-08T10:00:00.000Z")
    const later = new Date("2026-12-08T10:10:00.000Z")
    expect(engagementSeconds(last, later)).toBe(45)
  })
})