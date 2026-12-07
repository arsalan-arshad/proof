import { requireCompany } from "@/lib/auth/current"
import { prisma } from "@/lib/db"
import { formatDuration, formatRelative } from "@/lib/format"
import { viewerHeat } from "@/lib/viewers"

export const dynamic = "force-dynamic"

export default async function ViewersPage() {
  const { company } = await requireCompany()
  const now = new Date()
  const views = await prisma.pageView.findMany({
    where: { companyId: company.id },
    orderBy: { lastSeenAt: "desc" },
  })
  const ranked = views
    .map((view) => ({ view, ...viewerHeat(view, now) }))
    .sort((a, b) => b.score - a.score)

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-heading text-4xl tracking-tight">Viewers</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        A viewer is a browser session. Email is recorded only when the email gate is on. Time on page updates about every 20 seconds while the tab is open. In the last two days, hot means they asked a question and stayed at least 90 seconds, or they spent three minutes on the page.
      </p>

      {ranked.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground">No one has opened the public page yet.</p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-3 font-medium">Viewer</th>
                <th className="px-4 py-3 font-medium">Time</th>
                <th className="px-4 py-3 font-medium">Questions</th>
                <th className="px-4 py-3 font-medium">Last seen</th>
                <th className="px-4 py-3 font-medium">Score</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map(({ view, score, hot }) => (
                <tr key={view.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span>{view.email ?? "Anonymous session"}</span>
                      {hot ? <span className="rounded-full bg-[#9a3412] px-2 py-0.5 text-xs text-[#fff7ed]">Hot</span> : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{formatDuration(view.durationSec)}</td>
                  <td className="px-4 py-3 tabular-nums">{view.questionCount}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatRelative(view.lastSeenAt, now)}</td>
                  <td className="px-4 py-3 tabular-nums">{score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
