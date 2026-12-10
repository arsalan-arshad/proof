import Link from "next/link"
import { DeleteAccountForm, ProfileForm } from "@/components/account-forms"
import { requireCompany } from "@/lib/auth/current"
import { isProtectedHarborAccount } from "@/lib/auth/harbor"
import { prisma } from "@/lib/db"
import { formatDuration, formatRelative, plural } from "@/lib/format"
import { refreshCompanyMetrics } from "@/lib/metrics/refresh"
import { viewerHeat } from "@/lib/viewers"

export const dynamic = "force-dynamic"

export default async function DashboardPage() {
  const { user, company } = await requireCompany()
  await refreshCompanyMetrics(company.id)
  const harborProtected = isProtectedHarborAccount(user)
  const now = new Date()
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

  const [views, pending, pendingCount] = await Promise.all([
    prisma.pageView.findMany({
      where: { companyId: company.id },
      orderBy: { lastSeenAt: "desc" },
      take: 40,
    }),
    prisma.investorQuestion.findMany({
      where: { companyId: company.id, status: "pending" },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
    prisma.investorQuestion.count({
      where: { companyId: company.id, status: "pending" },
    }),
  ])

  const ranked = views
    .map((view) => ({ view, ...viewerHeat(view, now) }))
    .sort((a, b) => b.score - a.score)
  const hot = ranked.filter((item) => item.hot)
  const recentViewers = views.filter((view) => view.lastSeenAt >= weekAgo).length

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-4xl tracking-tight">Overview</h1>
          {company.isDemo ? (
            <span className="rounded-full bg-[#f8efd4] px-2 py-0.5 text-xs text-[#6d4e09]">Demo data</span>
          ) : null}
        </div>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          {company.pitch} Hot viewers, in the last two days, asked a question and stayed at least 90 seconds, or spent three minutes on the page.
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="Pending questions" value={String(pendingCount)} href="/dashboard/inbox" />
        <Stat label="Viewers, 7 days" value={String(recentViewers)} href="/dashboard/viewers" />
        <Stat label="Hot right now" value={String(hot.length)} href="/dashboard/viewers" />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="font-heading text-2xl">Hot viewers</h2>
          {hot.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No hot viewers yet. Share /p/{company.slug}.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10">
              {hot.slice(0, 5).map(({ view, score }) => (
                <li key={view.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium">{view.email ?? "Anonymous session"}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDuration(view.durationSec)} on page · {plural(view.questionCount, "question")} · {formatRelative(view.lastSeenAt, now)}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#9a3412] px-2 py-0.5 text-xs text-[#fff7ed]">Hot · {score}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h2 className="font-heading text-2xl">Waiting on you</h2>
          {pending.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No questions need a reply.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {pending.map((question) => (
                <li key={question.id} className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
                  <p className="text-sm">{question.question}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {question.visitorEmail ?? "Anonymous"} · {formatRelative(question.createdAt, now)}
                  </p>
                  <Link href="/dashboard/inbox" className="mt-2 inline-block text-sm underline">
                    Reply
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="max-w-xl">
        <h2 className="font-heading text-2xl">Page settings</h2>
        <p className="mt-2 text-sm text-muted-foreground">The note and email gate show up on the public page. The link stays /p/{company.slug}.</p>
        <div className="mt-4">
          <ProfileForm company={company} />
        </div>
      </section>

      <section className="max-w-xl border-t border-border pt-10">
        <h2 className="font-heading text-2xl">Delete account</h2>
        {harborProtected ? (
          <p className="mt-2 text-sm text-muted-foreground">
            The Harbor demo account is protected and cannot be deleted from the dashboard.
          </p>
        ) : (
          <div className="mt-4">
            <DeleteAccountForm companyName={company.name} />
          </div>
        )}
      </section>
    </div>
  )
}

function Stat({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link href={href} className="rounded-xl bg-card px-4 py-4 ring-1 ring-foreground/10">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-2 font-heading text-4xl tabular-nums">{value}</p>
    </Link>
  )
}
