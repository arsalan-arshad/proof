import { FOUNDER_HANDOFF } from "@/lib/brand"
import { answerDeterministically } from "@/lib/qa/deterministic"
import { guardAnswer } from "@/lib/qa/guard"
import { executeTool, QA_TOOLS } from "@/lib/qa/tools"
import type { CompanyDataContext, ToolTraceEntry } from "@/lib/qa/types"

export type AgentReply = {
  text: string
  forwarded: boolean
  toolTrace: ToolTraceEntry[]
  source: "llm" | "deterministic"
}

type LlmMessage = {
  role?: string
  content?: string | null
  tool_calls?: {
    id: string
    type?: string
    function: { name: string; arguments: string }
  }[]
}

function systemPrompt(): string {
  return [
    "You answer investor questions about one company using only the provided tools.",
    "Never state a number, date, or percentage that was not returned by a tool in this turn.",
    "Call get_public_metrics before answering any question about traction, revenue, customers, churn, signups, active users, or retention.",
    "Call get_metric_series when the question asks how a metric changed. Copy period strings and values from the tool result.",
    "Copy syncedAt timestamps exactly. Do not rephrase them.",
    "If the question asks for a figure the tools do not return (ARR, NRR, LTV, CAC, burn, runway, or a count of customers who churned), call forward_to_founder. Do not answer those with MRR, paying customers, or logo churn.",
    `If the tools cannot answer (team, biography, valuation, fundraising, roadmap, hiring, security, named customers, contracts), call forward_to_founder.`,
    `If you did not retrieve a metric, the entire reply must be exactly: ${FOUNDER_HANDOFF}`,
    `If you can answer part of the question from metrics, state only those tool values, then include the sentence: ${FOUNDER_HANDOFF}`,
    "Do not invent causes, benchmarks, or customer stories.",
  ].join(" ")
}

function parseArgs(raw: string | undefined): Record<string, unknown> {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    return {}
  }
  return {}
}

async function callLlm(messages: unknown[]): Promise<LlmMessage | null> {
  const apiKey = process.env.LLM_API_KEY?.trim()
  if (!apiKey) return null
  const base = (process.env.LLM_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "")
  const model = process.env.LLM_MODEL?.trim() || "gpt-4o-mini"
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20_000)
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages,
        tools: QA_TOOLS,
      }),
      signal: controller.signal,
    })
    if (!response.ok) return null
    const json = (await response.json()) as { choices?: { message?: LlmMessage }[] }
    return json.choices?.[0]?.message ?? null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

async function answerWithLlm(
  question: string,
  ctx: CompanyDataContext,
): Promise<{ text: string; toolTrace: ToolTraceEntry[] } | null> {
  const messages: unknown[] = [
    { role: "system", content: systemPrompt() },
    { role: "user", content: question },
  ]
  const toolTrace: ToolTraceEntry[] = []

  for (let round = 0; round < 4; round += 1) {
    const message = await callLlm(messages)
    if (!message) return null
    const calls = message.tool_calls ?? []
    if (calls.length === 0) {
      const text = typeof message.content === "string" ? message.content.trim() : ""
      if (!text) return null
      return { text, toolTrace }
    }
    messages.push(message)
    for (const call of calls) {
      const args = parseArgs(call.function?.arguments)
      const result = executeTool(call.function?.name ?? "", args, ctx)
      toolTrace.push({ name: call.function?.name ?? "unknown", arguments: args, result })
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result),
      })
    }
  }

  return null
}

export async function answerInvestorQuestion(
  question: string,
  ctx: CompanyDataContext,
): Promise<AgentReply> {
  const llm = await answerWithLlm(question, ctx)
  if (llm) {
    const guarded = guardAnswer(llm.text, llm.toolTrace)
    return {
      text: guarded.text,
      forwarded: guarded.forwarded,
      toolTrace: llm.toolTrace,
      source: "llm",
    }
  }

  const deterministic = answerDeterministically(question, ctx)
  const guarded = guardAnswer(deterministic.text, deterministic.toolTrace)
  return {
    text: guarded.text,
    forwarded: guarded.forwarded || deterministic.forwarded,
    toolTrace: deterministic.toolTrace,
    source: "deterministic",
  }
}
