const DAILY_REPLY_EMAIL_LIMIT = 20

function publicOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://127.0.0.1:3457").replace(/\/$/, "")
}

export async function sendFounderReply(input: {
  to: string
  companyName: string
  companySlug: string
  question: string
  answer: string
}): Promise<{ sent: true } | { sent: false; reason: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim()
  if (!apiKey || !from) {
    return { sent: false, reason: "Email is not configured. Set RESEND_API_KEY and EMAIL_FROM." }
  }

  const pageUrl = `${publicOrigin()}/p/${input.companySlug}`
  const replyTo = process.env.EMAIL_REPLY_TO?.trim()

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject: `${input.companyName} replied to your question`,
      text: [
        `You asked:`,
        input.question,
        ``,
        `${input.companyName} replied:`,
        input.answer,
        ``,
        `View the live page: ${pageUrl}`,
      ].join("\n"),
    }),
  })

  if (!response.ok) {
    return { sent: false, reason: "The email provider rejected the message." }
  }
  return { sent: true }
}

export async function sendVerificationEmail(input: {
  to: string
  name: string
  verifyUrl: string
}): Promise<{ sent: true } | { sent: false; reason: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim()
  if (!apiKey || !from) {
    return { sent: false, reason: "Email is not configured. Set RESEND_API_KEY and EMAIL_FROM." }
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: "Verify your email for Proof",
      text: [
        `Hi ${input.name},`,
        ``,
        `Confirm this email before Proof can send founder replies from your account.`,
        ``,
        `Verify: ${input.verifyUrl}`,
        ``,
        `If you did not create an account, ignore this message.`,
      ].join("\n"),
    }),
  })

  if (!response.ok) {
    return { sent: false, reason: "The email provider rejected the message." }
  }
  return { sent: true }
}

export function dailyReplyEmailLimit(): number {
  return DAILY_REPLY_EMAIL_LIMIT
}
