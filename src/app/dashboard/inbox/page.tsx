import { requireCompany } from "@/lib/auth/current"
import { SubmitButton } from "@/components/submit-button"
import { Textarea } from "@/components/ui/textarea"
import { prisma } from "@/lib/db"
import { formatRelative, formatTimestampUtc } from "@/lib/format"
import { approveAnswer } from "@/server/inbox"

export const dynamic = "force-dynamic"

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { company } = await requireCompany()
  const { error } = await searchParams
  const questions = await prisma.investorQuestion.findMany({
    where: { companyId: company.id },
    orderBy: { createdAt: "desc" },
  })
  const pending = questions.filter((question) => question.status === "pending")
  const rest = questions.filter((question) => question.status !== "pending")
  const now = new Date()

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-heading text-4xl tracking-tight">Inbox</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Questions the metrics could not answer. Write the reply, edit it, then approve it. The investor sees it on the page. If they left an email and Resend is configured, it is emailed too.
      </p>
      {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}

      {questions.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground">No questions yet.</p>
      ) : null}

      <div className="mt-6 space-y-4">
        {[...pending, ...rest].map((question) => (
          <article key={question.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Status status={question.status} />
              <span>{question.visitorEmail ?? "Anonymous session"}</span>
              <span>{formatRelative(question.createdAt, now)}</span>
            </div>
            <p className="mt-3 text-sm leading-6">{question.question}</p>
            {question.agentAnswer && question.agentAnswer !== "I'll ask the founder." ? (
              <p className="mt-3 rounded-lg bg-secondary px-3 py-2 text-sm leading-6">
                {question.status === "pending" ? "Already answered from the metrics: " : null}
                {question.agentAnswer}
              </p>
            ) : null}
            {question.status === "pending" || question.status === "approved" ? (
              <form action={approveAnswer.bind(null, question.id)} className="mt-4 space-y-3">
                <label className="text-sm font-medium" htmlFor={`answer-${question.id}`}>
                  {question.status === "approved" ? "Edit the published reply" : "Your reply"}
                </label>
                <Textarea
                  id={`answer-${question.id}`}
                  name="answer"
                  required
                  maxLength={4000}
                  defaultValue={question.founderAnswer ?? ""}
                  placeholder="Write the answer the investor should see."
                />
                <SubmitButton pendingLabel="Publishing…">
                  {question.status === "approved" ? "Update reply" : "Approve and publish"}
                </SubmitButton>
              </form>
            ) : null}
            {question.status === "approved" ? <p className="mt-3 text-xs text-muted-foreground">{delivery(question)}</p> : null}
          </article>
        ))}
      </div>
    </div>
  )
}

function Status({ status }: { status: string }) {
  if (status === "pending") return <span className="rounded-full bg-[#f8efd4] px-2 py-0.5 text-[#6d4e09]">Needs a reply</span>
  if (status === "approved") return <span className="rounded-full bg-[#e5f3ec] px-2 py-0.5 text-[#0e6b4f]">Published</span>
  return <span className="rounded-full bg-secondary px-2 py-0.5">Answered from data</span>
}

function delivery(question: {
  visitorEmail: string | null
  emailSentAt: Date | null
  emailError: string | null
}) {
  if (!question.visitorEmail) return "No email was left. The reply is in their session on the page."
  if (question.emailSentAt) return `Emailed ${formatTimestampUtc(question.emailSentAt)}.`
  if (question.emailError) return `Shown on their page. ${question.emailError}`
  return "Shown on their page."
}
