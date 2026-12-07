export async function sendFounderReply(input: {
  to: string
  companyName: string
  question: string
  answer: string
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
      subject: `${input.companyName} replied to your question`,
      text: `You asked:\n${input.question}\n\n${input.companyName} replied:\n${input.answer}`,
    }),
  })

  if (!response.ok) {
    return { sent: false, reason: "The email provider rejected the message." }
  }
  return { sent: true }
}
