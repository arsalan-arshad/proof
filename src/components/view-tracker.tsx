"use client"

import { useEffect } from "react"

export function ViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    let stopped = false
    const beat = () => {
      if (stopped) return
      void fetch("/api/view", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
        keepalive: true,
      })
    }
    beat()
    const id = window.setInterval(beat, 20_000)
    window.addEventListener("pagehide", beat)
    return () => {
      stopped = true
      window.clearInterval(id)
      window.removeEventListener("pagehide", beat)
    }
  }, [slug])

  return null
}
