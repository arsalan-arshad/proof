import { describe, expect, it } from "vitest"
import { orderThreadMessages } from "@/lib/qa/thread"

describe("orderThreadMessages", () => {
  it("places a later founder reply under the question it answers", () => {
    const ordered = orderThreadMessages([
      {
        id: "q1",
        role: "investor",
        content: "What's your valuation?",
        createdAt: "2026-12-08T08:00:00.000Z",
        questionId: "question-1",
      },
      {
        id: "a1",
        role: "agent",
        content: "I'll ask the founder.",
        createdAt: "2026-12-08T08:00:01.000Z",
        questionId: "question-1",
      },
      {
        id: "q2",
        role: "investor",
        content: "What is MRR?",
        createdAt: "2026-12-08T08:05:00.000Z",
        questionId: "question-2",
      },
      {
        id: "a2",
        role: "agent",
        content: "MRR is $24,800.",
        createdAt: "2026-12-08T08:05:01.000Z",
        questionId: "question-2",
      },
      {
        id: "f1",
        role: "founder",
        content: "We have not set a valuation.",
        createdAt: "2026-12-08T09:00:00.000Z",
        questionId: "question-1",
      },
    ])

    expect(ordered.map((message) => message.id)).toEqual(["q1", "a1", "f1", "q2", "a2"])
  })
})
