export function viewerHeat(
  view: { lastSeenAt: Date; durationSec: number; questionCount: number },
  now: Date,
): { score: number; hot: boolean } {
  const hours = (now.getTime() - view.lastSeenAt.getTime()) / 3_600_000
  const recency = Math.max(0, 36 - hours)
  const attentionMinutes = Math.min(view.durationSec, 20 * 60) / 60
  const score = Math.round(recency + attentionMinutes * 2 + view.questionCount * 12)
  const hot =
    hours < 48 &&
    ((view.questionCount >= 1 && view.durationSec >= 90) || view.durationSec >= 180)
  return { score, hot }
}
