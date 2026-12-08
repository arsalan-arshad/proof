"use client"

import { useEffect, useRef, useState } from "react"
import type { ThreadMessage } from "@/lib/qa/ask"
import { metricReplyLabel } from "@/lib/qa/labels"
import { orderThreadMessages } from "@/lib/qa/thread"
import { Button } from "@/components/ui/button"

export function InvestorChat({ slug, initialMessages }: { slug: string; initialMessages: ThreadMessage[] }) {
  const [messages, setMessages] = useState(initialMessages)
  const [question, setQuestion] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    pendingRef.current = pending
  }, [pending])

  useEffect(() => {
    const refresh = async () => {
      if (pendingRef.current) return
      const response = await fetch(`/api/thread?slug=${encodeURIComponent(slug)}`)
      if (!response.ok) return
      const data = (await response.json()) as { messages: ThreadMessage[] }
      setMessages(data.messages)
    }
    const id = window.setInterval(() => void refresh(), 4000)
    return () => window.clearInterval(id)
  }, [slug])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight })
  }, [messages, pending])

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const text = question.trim()
    if (!text || pending) return
    setQuestion("")
    setError("")
    setPending(true)
    setMessages((current) => [
      ...current,
      {
        id: `local-${Date.now()}`,
        role: "investor",
        content: text,
        createdAt: new Date().toISOString(),
        questionId: null,
      },
    ])
    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, question: text }),
      })
      const data = (await response.json()) as { messages?: ThreadMessage[]; error?: string }
      if (!response.ok || !data.messages) {
        setError(data.error ?? "Could not ask that.")
        return
      }
      setMessages(data.messages)
    } catch {
      setError("Could not reach the server.")
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="flex min-h-[32rem] flex-col rounded-xl bg-card ring-1 ring-foreground/10 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)]">
      <div className="border-b border-border px-4 py-3">
        <h2 className="font-heading text-xl">Ask about the numbers</h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Answers are computed from this page&apos;s metrics. If the data doesn&apos;t cover it, the founder approves a reply.
        </p>
      </div>
      <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <p className="text-sm leading-6 text-muted-foreground">
            Try MRR, revenue, paying customers, churn, signups, active users, or retention.
          </p>
        ) : null}
        {orderThreadMessages(messages).map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}
        {pending ? <p className="text-sm text-muted-foreground">Checking the live metrics…</p> : null}
      </div>
      <form onSubmit={onSubmit} className="border-t border-border p-3">
        <label htmlFor="question" className="sr-only">
          Question
        </label>
        <textarea
          id="question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="What is MRR, and how has it changed?"
          rows={3}
          className="w-full resize-none rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
        <div className="mt-2 flex justify-end">
          <Button type="submit" disabled={pending || question.trim().length === 0} className="h-9 px-3">
            Ask
          </Button>
        </div>
      </form>
    </section>
  )
}

function MessageBubble({ message }: { message: ThreadMessage }) {
  if (message.role === "investor") {
    return (
      <div className="ml-8 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">{message.content}</div>
    )
  }
  const fromFounder = message.role === "founder"
  const label = metricReplyLabel(message.role, message.content)
  return (
    <div className={`mr-6 rounded-lg px-3 py-2 text-sm ${fromFounder ? "bg-[#e5f3ec]" : "bg-secondary"}`}>
      <p className="mb-1 text-[11px] tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p className="leading-6 whitespace-pre-wrap">{message.content}</p>
    </div>
  )
}
