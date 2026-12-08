export type ThreadItem = {
  id: string
  role: string
  content: string
  createdAt: string
  questionId?: string | null
}

const ROLE_RANK: Record<string, number> = {
  investor: 0,
  agent: 1,
  founder: 2,
}

function rank(role: string): number {
  return ROLE_RANK[role] ?? 3
}

/** Keep each founder reply under the question it answers, even if it was approved later. */
export function orderThreadMessages<T extends ThreadItem>(messages: T[]): T[] {
  const groups = new Map<string, T[]>()
  const order: string[] = []
  const chronological = [...messages].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  )
  for (const message of chronological) {
    const key = message.questionId || `solo:${message.id}`
    if (!groups.has(key)) {
      groups.set(key, [])
      order.push(key)
    }
    groups.get(key)?.push(message)
  }
  return order.flatMap((key) =>
    (groups.get(key) ?? []).sort(
      (a, b) => rank(a.role) - rank(b.role) || a.createdAt.localeCompare(b.createdAt),
    ),
  )
}
