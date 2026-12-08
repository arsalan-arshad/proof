import { prisma } from "@/lib/db"
import { engagementSeconds } from "@/lib/views/engagement"

export async function touchView(input: {
  companyId: string
  sessionId: string
  email?: string | null
  question?: boolean
}) {
  const now = new Date()
  const existing = await prisma.pageView.findUnique({
    where: { companyId_sessionId: { companyId: input.companyId, sessionId: input.sessionId } },
  })

  if (!existing) {
    await prisma.pageView.create({
      data: {
        companyId: input.companyId,
        sessionId: input.sessionId,
        email: input.email || null,
        startedAt: now,
        lastSeenAt: now,
        durationSec: 0,
        questionCount: input.question ? 1 : 0,
      },
    })
    return
  }

  const add = engagementSeconds(existing.lastSeenAt, now)
  await prisma.pageView.update({
    where: { id: existing.id },
    data: {
      lastSeenAt: now,
      durationSec: existing.durationSec + add,
      email: input.email || existing.email,
      questionCount: input.question ? { increment: 1 } : undefined,
    },
  })
}
