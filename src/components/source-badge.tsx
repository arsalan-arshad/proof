import { Badge } from "@/components/ui/badge"

export function SourceBadge({
  demo,
  sourceLabel,
  connected = true,
}: {
  demo: boolean
  sourceLabel: string
  connected?: boolean
}) {
  if (!connected && !demo) {
    return (
      <Badge variant="outline" className="h-auto">
        {sourceLabel} not connected
      </Badge>
    )
  }
  if (demo) {
    return (
      <Badge variant="outline" className="h-auto border-[#e4d3a1] bg-[#f8efd4] text-[#6d4e09]">
        Demo data · {sourceLabel}
      </Badge>
    )
  }
  return <Badge className="h-auto bg-[#0e6b4f] text-[#f4fbf7]">Verified from {sourceLabel}</Badge>
}
