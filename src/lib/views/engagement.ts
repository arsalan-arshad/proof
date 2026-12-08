export const MAX_VIEW_GAP_SEC = 45

/** Seconds of presence since the previous touch. Questions count this gap too. */
export function engagementSeconds(lastSeenAt: Date, now: Date): number {
  const gap = Math.round((now.getTime() - lastSeenAt.getTime()) / 1000)
  return Math.min(Math.max(gap, 0), MAX_VIEW_GAP_SEC)
}
