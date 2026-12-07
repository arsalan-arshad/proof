export function curlSnippet(origin: string, apiKey: string): string {
  return `curl -X POST ${origin}/api/events \\
  -H "Authorization: Bearer ${apiKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"type":"active","userId":"user_123"}'`
}

export function jsSnippet(origin: string, apiKey: string): string {
  return `await fetch("${origin}/api/events", {
  method: "POST",
  headers: {
    Authorization: "Bearer ${apiKey}",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ type: "signup", userId }),
})`
}
