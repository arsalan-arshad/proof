import { FOUNDER_HANDOFF } from "@/lib/brand"

export function metricReplyLabel(role: string, content: string): string {
  if (role === "founder") return "From the founder"
  if (role === "investor") return ""
  const trimmed = content.trim()
  if (trimmed === FOUNDER_HANDOFF) return "Sent to the founder"
  if (trimmed.includes(FOUNDER_HANDOFF)) return "Partly sent to the founder"
  return "From the metrics"
}
