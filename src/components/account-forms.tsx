"use client"

import { useActionState } from "react"
import Link from "next/link"
import { deleteAccount, login, signup, type AuthState } from "@/server/auth"
import { createCompany, unlockProof, updateProfile, connectStripe, type FormState } from "@/server/company"
import { LogoField } from "@/components/logo-field"
import { SubmitButton } from "@/components/submit-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

const initialAuth: AuthState = { error: "" }
const initialForm: FormState = { error: "" }

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(login, initialAuth)
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? "/dashboard"} />
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
    </form>
  )
}

export function SignupForm() {
  const [state, action] = useActionState(signup, initialAuth)
  return (
    <form action={action} className="space-y-4">
      <Field label="Your name" name="name" autoComplete="name" />
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field label="Password" name="password" type="password" autoComplete="new-password" />
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      <SubmitButton pendingLabel="Creating account…">Create account</SubmitButton>
    </form>
  )
}

export function OnboardingForm() {
  const [state, action] = useActionState(createCompany, initialForm)
  return (
    <form action={action} className="space-y-4">
      <Field label="Company name" name="name" />
      <div className="space-y-2">
        <Label htmlFor="pitch">One-line pitch</Label>
        <Textarea id="pitch" name="pitch" required maxLength={160} placeholder="Invoicing for freelance studios." />
      </div>
      <LogoField />
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      <SubmitButton pendingLabel="Creating…">Create company</SubmitButton>
    </form>
  )
}

export function ProfileForm({
  company,
}: {
  company: {
    name: string
    pitch: string
    founderNote: string | null
    logoUrl: string | null
    emailGate: boolean
  }
}) {
  const [state, action] = useActionState(updateProfile, initialForm)
  return (
    <form action={action} className="space-y-4">
      <Field label="Company name" name="name" defaultValue={company.name} />
      <div className="space-y-2">
        <Label htmlFor="pitch">One-line pitch</Label>
        <Textarea id="pitch" name="pitch" required maxLength={160} defaultValue={company.pitch} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="founderNote">Founder note</Label>
        <Textarea
          id="founderNote"
          name="founderNote"
          maxLength={600}
          defaultValue={company.founderNote ?? ""}
          placeholder="A short note investors see under the metrics."
        />
      </div>
      <LogoField defaultUrl={company.logoUrl} />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="emailGate" defaultChecked={company.emailGate} className="mt-1" />
        <span>Require an email before showing metrics. Replies can then be emailed as well as shown on the page.</span>
      </label>
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      {state.saved ? <p className="text-sm text-[#0e6b4f]">Saved.</p> : null}
      <SubmitButton pendingLabel="Saving…">Save page</SubmitButton>
    </form>
  )
}

export function StripeForm() {
  const [state, action] = useActionState(connectStripe, initialForm)
  return (
    <form action={action} className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor="key">Restricted key</Label>
        <Input id="key" name="key" type="password" autoComplete="off" placeholder="rk_live_…" className="h-10" />
      </div>
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      {state.saved ? <p className="text-sm text-[#0e6b4f]">Stripe synced.</p> : null}
      <SubmitButton pendingLabel="Syncing Stripe…">Save and sync</SubmitButton>
    </form>
  )
}

export function GateForm({ slug }: { slug: string }) {
  const [state, action] = useActionState(unlockProof.bind(null, slug), initialForm)
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Work email</Label>
        <Input id="email" name="email" type="email" required autoComplete="email" className="h-10" />
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        The founder sees this address with your visit. If you ask something the data can&apos;t answer, the reply is emailed here.
      </p>
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      <SubmitButton pendingLabel="Opening…">View metrics</SubmitButton>
      <p className="text-xs text-muted-foreground">
        Already have an account? <Link href="/login" className="underline">Log in</Link>
      </p>
    </form>
  )
}

export function DeleteAccountForm({ companyName }: { companyName: string }) {
  const [state, action] = useActionState(deleteAccount, initialAuth)
  return (
    <form action={action} className="space-y-4">
      <p className="text-sm leading-6 text-muted-foreground">
        Permanently deletes your founder account, {companyName}, metrics, questions, chat messages, and page views.
        This cannot be undone.
      </p>
      <div className="space-y-2">
        <Label htmlFor="confirmation">Type DELETE to confirm</Label>
        <Input id="confirmation" name="confirmation" autoComplete="off" className="h-10" required />
      </div>
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      <SubmitButton pendingLabel="Deleting…" variant="destructive">
        Delete account
      </SubmitButton>
    </form>
  )
}

function Field({
  label,
  name,
  type = "text",
  defaultValue,
  autoComplete,
}: {
  label: string
  name: string
  type?: string
  defaultValue?: string
  autoComplete?: string
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} required defaultValue={defaultValue} autoComplete={autoComplete} className="h-10" />
    </div>
  )
}
