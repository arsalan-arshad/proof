import { FOUNDER_HANDOFF } from "@/lib/brand"
import { formatTimestampUtc } from "@/lib/format"
import type { ToolTraceEntry } from "@/lib/qa/types"

const NUMBER_RE = /[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[kKmM])?%?/g

const SAFE_FALLBACK = `I can only share figures that come from the live data. ${FOUNDER_HANDOFF}`

export function extractNumbers(text: string): number[] {
  const numbers: number[] = []
  for (const match of text.matchAll(NUMBER_RE)) {
    const parsed = parseNumberToken(match[0])
    if (parsed !== null) numbers.push(parsed)
  }
  return numbers
}

function parseNumberToken(token: string): number | null {
  let raw = token
  if (raw.endsWith("%")) raw = raw.slice(0, -1)
  let multiplier = 1
  const suffix = raw.slice(-1)
  if (suffix === "k" || suffix === "K") {
    multiplier = 1_000
    raw = raw.slice(0, -1)
  } else if (suffix === "m" || suffix === "M") {
    multiplier = 1_000_000
    raw = raw.slice(0, -1)
  }
  const value = Number(raw.replace(/,/g, ""))
  if (!Number.isFinite(value)) return null
  return value * multiplier
}

function collectNumbers(value: unknown, into: number[] = []): number[] {
  if (typeof value === "number" && Number.isFinite(value)) into.push(value)
  else if (Array.isArray(value)) value.forEach((item) => collectNumbers(item, into))
  else if (value && typeof value === "object") {
    Object.values(value).forEach((item) => collectNumbers(item, into))
  }
  return into
}

function collectStrings(value: unknown, into: string[] = []): string[] {
  if (typeof value === "string") into.push(value)
  else if (Array.isArray(value)) value.forEach((item) => collectStrings(item, into))
  else if (value && typeof value === "object") {
    Object.values(value).forEach((item) => collectStrings(item, into))
  }
  return into
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/** Remove payload strings that contain digits, plus canonical timestamps, before number checks. */
export function stripPayloadQuotations(answer: string, payload: unknown): string {
  let text = answer
  const strings = collectStrings(payload).filter((item) => /\d/.test(item))
  strings.sort((a, b) => b.length - a.length)
  for (const item of strings) {
    text = text.replace(new RegExp(escapeRegExp(item), "gi"), " ")
    if (/^\d{4}-\d{2}-\d{2}T/.test(item)) {
      const formatted = formatTimestampUtc(item)
      if (formatted) text = text.split(formatted).join(" ")
    }
  }
  return text
}

export function isGrounded(candidate: number, allowed: number[]): boolean {
  for (const raw of allowed) {
    const forms = [raw]
    if (raw > 0 && raw <= 1) forms.push(raw * 100)
    for (const form of forms) {
      if (Math.abs(candidate - form) <= 1e-6) return true
      for (const decimals of [0, 1, 2, 3]) {
        const factor = 10 ** decimals
        const rounded = Math.round(form * factor) / factor
        if (Math.abs(candidate - rounded) <= 1e-9) return true
      }
    }
  }
  return false
}

export type GuardResult = {
  ok: boolean
  text: string
  forwarded: boolean
}

/**
 * An answer may state a number only when a metric tool returned that number
 * (or a rounded form of it). With no metric tool, the only reply is the founder handoff.
 */
export function guardAnswer(answer: string, toolTrace: ToolTraceEntry[]): GuardResult {
  const metricCalls = toolTrace.filter((entry) => entry.name !== "forward_to_founder")
  const forwardedCall = toolTrace.some((entry) => entry.name === "forward_to_founder")

  if (metricCalls.length === 0) {
    return { ok: answer.trim() === FOUNDER_HANDOFF, text: FOUNDER_HANDOFF, forwarded: true }
  }

  const payload = metricCalls.map((entry) => entry.result)
  const allowed = collectNumbers(payload)
  const remaining = stripPayloadQuotations(answer, payload)
  const used = extractNumbers(remaining)
  const ok = used.every((number) => isGrounded(number, allowed))

  if (!ok) {
    return { ok: false, text: SAFE_FALLBACK, forwarded: true }
  }

  return { ok: true, text: answer.trim(), forwarded: forwardedCall }
}
