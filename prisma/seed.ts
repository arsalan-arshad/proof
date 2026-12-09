import { PrismaClient } from "@prisma/client"
import { hashPassword } from "../src/lib/auth/password"
import { HARBOR_LOGO } from "../src/lib/demo/generate"
import { replaceCompanyWithDemo } from "../src/lib/demo/load"
import { answerDeterministically } from "../src/lib/qa/deterministic"
import { guardAnswer } from "../src/lib/qa/guard"
import { loadCompanyDataContext } from "../src/lib/qa/context"

const prisma = new PrismaClient()

function ago(now: Date, ms: number) {
  return new Date(now.getTime() - ms)
}

async function main() {
  const passwordHash = await hashPassword("harbor-demo")
  const user = await prisma.user.upsert({
    where: { email: "maya@harbor.test" },
    update: { name: "Maya Chen", passwordHash, emailVerifiedAt: new Date(), emailVerifyToken: null },
    create: {
      email: "maya@harbor.test",
      name: "Maya Chen",
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  })

  const company = await prisma.company.upsert({
    where: { slug: "harbor" },
    update: {
      name: "Harbor",
      pitch: "Invoicing and payouts for freelance studios.",
      founderNote:
        "We sell to small studios. Expansion is mostly seat upgrades, not new logos. Happy to walk through the cohort math.",
      logoUrl: HARBOR_LOGO,
      emailGate: false,
      isDemo: true,
      ownerId: user.id,
    },
    create: {
      slug: "harbor",
      name: "Harbor",
      pitch: "Invoicing and payouts for freelance studios.",
      founderNote:
        "We sell to small studios. Expansion is mostly seat upgrades, not new logos. Happy to walk through the cohort math.",
      logoUrl: HARBOR_LOGO,
      emailGate: false,
      isDemo: true,
      eventApiKey: "pf_demo_harbor_public",
      ownerId: user.id,
    },
  })

  await prisma.chatMessage.deleteMany({ where: { companyId: company.id } })
  await prisma.investorQuestion.deleteMany({ where: { companyId: company.id } })
  await prisma.pageView.deleteMany({ where: { companyId: company.id } })
  await replaceCompanyWithDemo(company.id)

  const now = new Date()
  const ada = "demo-session-ada"
  const jules = "demo-session-jules"
  const priya = "demo-session-priya"
  const bounce = "demo-session-bounce"

  await prisma.pageView.createMany({
    data: [
      {
        companyId: company.id,
        sessionId: ada,
        email: "ada@example.com",
        startedAt: ago(now, 40 * 60 * 1000),
        lastSeenAt: ago(now, 18 * 60 * 1000),
        durationSec: 420,
        questionCount: 2,
      },
      {
        companyId: company.id,
        sessionId: jules,
        email: "jules@example.com",
        startedAt: ago(now, 26 * 60 * 60 * 1000),
        lastSeenAt: ago(now, 25 * 60 * 60 * 1000),
        durationSec: 160,
        questionCount: 1,
      },
      {
        companyId: company.id,
        sessionId: priya,
        email: "priya@example.com",
        startedAt: ago(now, 6 * 24 * 60 * 60 * 1000),
        lastSeenAt: ago(now, 6 * 24 * 60 * 60 * 1000 + 10 * 60 * 1000),
        durationSec: 240,
        questionCount: 1,
      },
      {
        companyId: company.id,
        sessionId: bounce,
        email: null,
        startedAt: ago(now, 3 * 60 * 60 * 1000),
        lastSeenAt: ago(now, 3 * 60 * 60 * 1000),
        durationSec: 22,
        questionCount: 0,
      },
    ],
  })

  const context = await loadCompanyDataContext(company.id)
  if (!context) throw new Error("Harbor context missing after seed")

  const mrrQuestion = "What is your MRR, and how has it changed?"
  const mrr = answerDeterministically(mrrQuestion, context)
  const guarded = guardAnswer(mrr.text, mrr.toolTrace)
  if (!guarded.ok) throw new Error(`Seeded MRR answer failed the guard: ${guarded.text}`)

  const mrrRow = await prisma.investorQuestion.create({
    data: {
      companyId: company.id,
      sessionId: ada,
      visitorEmail: "ada@example.com",
      question: mrrQuestion,
      status: "agent",
      agentAnswer: guarded.text,
      answerSource: "deterministic",
      toolTrace: mrr.toolTrace as object,
      createdAt: ago(now, 30 * 60 * 1000),
    },
  })
  await prisma.chatMessage.createMany({
    data: [
      {
        companyId: company.id,
        sessionId: ada,
        questionId: mrrRow.id,
        role: "investor",
        content: mrrQuestion,
        createdAt: ago(now, 30 * 60 * 1000),
      },
      {
        companyId: company.id,
        sessionId: ada,
        questionId: mrrRow.id,
        role: "agent",
        content: guarded.text,
        createdAt: ago(now, 30 * 60 * 1000 + 1000),
      },
    ],
  })

  const intro = "Could you introduce us to a couple of customers?"
  const introRow = await prisma.investorQuestion.create({
    data: {
      companyId: company.id,
      sessionId: ada,
      visitorEmail: "ada@example.com",
      question: intro,
      status: "pending",
      agentAnswer: "I'll ask the founder.",
      answerSource: "deterministic",
      createdAt: ago(now, 22 * 60 * 1000),
    },
  })
  await prisma.chatMessage.createMany({
    data: [
      {
        companyId: company.id,
        sessionId: ada,
        questionId: introRow.id,
        role: "investor",
        content: intro,
        createdAt: ago(now, 22 * 60 * 1000),
      },
      {
        companyId: company.id,
        sessionId: ada,
        questionId: introRow.id,
        role: "agent",
        content: "I'll ask the founder.",
        createdAt: ago(now, 22 * 60 * 1000 + 1000),
      },
    ],
  })

  const team = "Who else is on the founding team, and what valuation are you raising at?"
  const teamRow = await prisma.investorQuestion.create({
    data: {
      companyId: company.id,
      sessionId: jules,
      visitorEmail: "jules@example.com",
      question: team,
      status: "pending",
      agentAnswer: "I'll ask the founder.",
      answerSource: "deterministic",
      createdAt: ago(now, 25 * 60 * 60 * 1000),
    },
  })
  await prisma.chatMessage.createMany({
    data: [
      {
        companyId: company.id,
        sessionId: jules,
        questionId: teamRow.id,
        role: "investor",
        content: team,
        createdAt: ago(now, 25 * 60 * 60 * 1000),
      },
      {
        companyId: company.id,
        sessionId: jules,
        questionId: teamRow.id,
        role: "agent",
        content: "I'll ask the founder.",
        createdAt: ago(now, 25 * 60 * 60 * 1000 + 1000),
      },
    ],
  })

  const soc = "Do you have SOC 2?"
  const socAnswer = "Not yet. The Type I audit is booked for next quarter. I can share the security overview under NDA."
  const socRow = await prisma.investorQuestion.create({
    data: {
      companyId: company.id,
      sessionId: priya,
      visitorEmail: "priya@example.com",
      question: soc,
      status: "approved",
      agentAnswer: "I'll ask the founder.",
      answerSource: "deterministic",
      founderAnswer: socAnswer,
      createdAt: ago(now, 6 * 24 * 60 * 60 * 1000),
      approvedAt: ago(now, 5 * 24 * 60 * 60 * 1000),
      emailError: "Demo companies never send email.",
    },
  })
  await prisma.chatMessage.createMany({
    data: [
      {
        companyId: company.id,
        sessionId: priya,
        questionId: socRow.id,
        role: "investor",
        content: soc,
        createdAt: ago(now, 6 * 24 * 60 * 60 * 1000),
      },
      {
        companyId: company.id,
        sessionId: priya,
        questionId: socRow.id,
        role: "agent",
        content: "I'll ask the founder.",
        createdAt: ago(now, 6 * 24 * 60 * 60 * 1000 + 1000),
      },
      {
        companyId: company.id,
        sessionId: priya,
        questionId: socRow.id,
        role: "founder",
        content: socAnswer,
        createdAt: ago(now, 5 * 24 * 60 * 60 * 1000),
      },
    ],
  })

  const metrics = await prisma.metric.findMany({
    where: { companyId: company.id },
    orderBy: { key: "asc" },
  })
  console.log("Harbor metrics:")
  for (const metric of metrics) {
    console.log(`  ${metric.key}: ${metric.value} (${metric.source}, public=${metric.isPublic})`)
  }
  console.log("Demo login: maya@harbor.test / harbor-demo")
  console.log("Proof page: /p/harbor")
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error)
    await prisma.$disconnect()
    process.exit(1)
  })
