import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/db"
import { refreshOnView } from "@/lib/metrics/refresh"
import { answerInvestorQuestion } from "@/lib/qa/agent"
import { loadCompanyDataContext } from "@/lib/qa/context"
import { touchView } from "@/lib/views"

export type ThreadMessage = {
  id: string
  role: string
  content: string
  createdAt: string
  questionId: string | null
}

export async function listThread(companyId: string, sessionId: string): Promise<ThreadMessage[]> {
  const messages = await prisma.chatMessage.findMany({
    where: { companyId, sessionId },
    orderBy: { createdAt: "asc" },
  })
  return messages.map((message) => ({
    id: message.id,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
    questionId: message.questionId,
  }))
}

export async function askCompany(input: {
  companyId: string
  sessionId: string
  email: string | null
  question: string
}): Promise<ThreadMessage[]> {
  await refreshOnView(input.companyId)
  const context = await loadCompanyDataContext(input.companyId)
  if (!context) throw new Error("Company not found")

  const reply = await answerInvestorQuestion(input.question, context)
  const now = new Date()
  const question = await prisma.investorQuestion.create({
    data: {
      companyId: input.companyId,
      sessionId: input.sessionId,
      visitorEmail: input.email,
      question: input.question,
      status: reply.forwarded ? "pending" : "agent",
      agentAnswer: reply.text,
      answerSource: reply.source,
      toolTrace: reply.toolTrace as Prisma.InputJsonValue,
      createdAt: now,
    },
  })

  await prisma.chatMessage.createMany({
    data: [
      {
        companyId: input.companyId,
        sessionId: input.sessionId,
        questionId: question.id,
        role: "investor",
        content: input.question,
        createdAt: now,
      },
      {
        companyId: input.companyId,
        sessionId: input.sessionId,
        questionId: question.id,
        role: "agent",
        content: reply.text,
        createdAt: new Date(now.getTime() + 1),
      },
    ],
  })

  await touchView({
    companyId: input.companyId,
    sessionId: input.sessionId,
    email: input.email,
    question: true,
  })

  return listThread(input.companyId, input.sessionId)
}
