"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { requireCompany } from "@/lib/auth/current"
import { prisma } from "@/lib/db"
import { dailyReplyEmailLimit, sendFounderReply } from "@/lib/email"
import { isEmail, normalizeEmail } from "@/lib/validators"

export async function approveAnswer(questionId: string, formData: FormData) {
  const { user, company } = await requireCompany()
  const answer = String(formData.get("answer") ?? "").trim()
  if (answer.length < 1 || answer.length > 4000) {
    redirect("/dashboard/inbox?error=Write a reply before approving it.")
  }

  const question = await prisma.investorQuestion.findFirst({
    where: { id: questionId, companyId: company.id },
  })
  if (!question) redirect("/dashboard/inbox")

  const existing = await prisma.chatMessage.findFirst({
    where: { questionId: question.id, role: "founder" },
    orderBy: { createdAt: "desc" },
  })

  await prisma.investorQuestion.update({
    where: { id: question.id },
    data: {
      status: "approved",
      founderAnswer: answer,
      approvedAt: question.approvedAt ?? new Date(),
    },
  })

  if (existing) {
    await prisma.chatMessage.update({
      where: { id: existing.id },
      data: { content: answer },
    })
  } else {
    await prisma.chatMessage.create({
      data: {
        companyId: company.id,
        sessionId: question.sessionId,
        questionId: question.id,
        role: "founder",
        content: answer,
      },
    })
  }

  if (question.visitorEmail && !question.emailSentAt) {
    const emailResult = await maybeEmailFounderReply({
      companyId: company.id,
      companyName: company.name,
      companySlug: company.slug,
      isDemo: company.isDemo,
      founderVerified: Boolean(user.emailVerifiedAt),
      visitorEmail: question.visitorEmail,
      question: question.question,
      answer,
    })
    await prisma.investorQuestion.update({
      where: { id: question.id },
      data: emailResult.sent
        ? { emailSentAt: new Date(), emailError: null }
        : { emailError: emailResult.reason },
    })
  }

  revalidatePath("/dashboard/inbox")
  revalidatePath(`/p/${company.slug}`)
  redirect("/dashboard/inbox")
}

export async function deleteQuestion(questionId: string) {
  const { company } = await requireCompany()
  const question = await prisma.investorQuestion.findFirst({
    where: { id: questionId, companyId: company.id },
    select: { id: true, sessionId: true },
  })
  if (!question) redirect("/dashboard/inbox")

  await prisma.chatMessage.deleteMany({ where: { questionId: question.id } })
  await prisma.investorQuestion.delete({ where: { id: question.id } })

  const remaining = await prisma.investorQuestion.count({
    where: { companyId: company.id, sessionId: question.sessionId },
  })
  if (remaining === 0) {
    await prisma.pageView.updateMany({
      where: { companyId: company.id, sessionId: question.sessionId, email: null },
      data: { questionCount: 0 },
    })
  } else {
    await prisma.pageView.updateMany({
      where: { companyId: company.id, sessionId: question.sessionId },
      data: { questionCount: remaining },
    })
  }

  revalidatePath("/dashboard/inbox")
  revalidatePath(`/p/${company.slug}`)
  redirect("/dashboard/inbox")
}

export async function deleteFounderReply(questionId: string) {
  const { company } = await requireCompany()
  const question = await prisma.investorQuestion.findFirst({
    where: { id: questionId, companyId: company.id },
  })
  if (!question) redirect("/dashboard/inbox")

  await prisma.chatMessage.deleteMany({
    where: { questionId: question.id, role: "founder" },
  })
  await prisma.investorQuestion.update({
    where: { id: question.id },
    data: {
      founderAnswer: null,
      approvedAt: null,
      status: question.agentAnswer && question.agentAnswer !== "I'll ask the founder." ? "agent" : "pending",
      emailSentAt: null,
      emailError: null,
    },
  })

  revalidatePath("/dashboard/inbox")
  revalidatePath(`/p/${company.slug}`)
  redirect("/dashboard/inbox")
}

async function maybeEmailFounderReply(input: {
  companyId: string
  companyName: string
  companySlug: string
  isDemo: boolean
  founderVerified: boolean
  visitorEmail: string
  question: string
  answer: string
}): Promise<{ sent: true } | { sent: false; reason: string }> {
  if (input.isDemo) {
    return { sent: false, reason: "Demo companies never send email." }
  }
  if (!input.founderVerified) {
    return { sent: false, reason: "Verify your founder email before replies can be emailed." }
  }
  const to = normalizeEmail(input.visitorEmail)
  if (!isEmail(to)) {
    return { sent: false, reason: "The visitor address is not a valid email." }
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const sentToday = await prisma.investorQuestion.count({
    where: {
      companyId: input.companyId,
      emailSentAt: { gte: since },
    },
  })
  if (sentToday >= dailyReplyEmailLimit()) {
    return {
      sent: false,
      reason: `Reply email limit reached (${dailyReplyEmailLimit()} per day for this company).`,
    }
  }

  return sendFounderReply({
    to,
    companyName: input.companyName,
    companySlug: input.companySlug,
    question: input.question,
    answer: input.answer,
  })
}
