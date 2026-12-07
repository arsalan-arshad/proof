"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { requireCompany } from "@/lib/auth/current"
import { prisma } from "@/lib/db"
import { sendFounderReply } from "@/lib/email"

export async function approveAnswer(questionId: string, formData: FormData) {
  const { company } = await requireCompany()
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
    const result = await sendFounderReply({
      to: question.visitorEmail,
      companyName: company.name,
      question: question.question,
      answer,
    })
    await prisma.investorQuestion.update({
      where: { id: question.id },
      data: result.sent
        ? { emailSentAt: new Date(), emailError: null }
        : { emailError: result.reason },
    })
  }

  revalidatePath("/dashboard/inbox")
  revalidatePath(`/p/${company.slug}`)
  redirect("/dashboard/inbox")
}
