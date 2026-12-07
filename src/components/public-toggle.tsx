"use client"

import { useState, useTransition } from "react"
import { setMetricPublic } from "@/server/company"

export function PublicToggle({ metricKey, isPublic }: { metricKey: string; isPublic: boolean }) {
  const [on, setOn] = useState(isPublic)
  const [pending, startTransition] = useTransition()

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={pending}
      onClick={() => {
        const next = !on
        setOn(next)
        startTransition(async () => {
          await setMetricPublic(metricKey, next)
        })
      }}
      className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
        on ? "bg-[#e5f3ec] text-[#0e6b4f] ring-[#b7dccb]" : "bg-secondary text-muted-foreground ring-border"
      }`}
    >
      {on ? "Public" : "Hidden"}
    </button>
  )
}
