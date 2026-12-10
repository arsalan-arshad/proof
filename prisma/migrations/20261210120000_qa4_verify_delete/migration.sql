-- AlterTable
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "emailVerifyLastResendAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "emailVerifyResendCount" INTEGER NOT NULL DEFAULT 0;

-- Idempotent Harbor / demo data cleanup (does not delete seeded rows)
UPDATE "InvestorQuestion" AS iq
SET "answerSource" = 'deterministic'
FROM "Company" AS c
WHERE iq."companyId" = c.id
  AND c.slug = 'harbor'
  AND iq."answerSource" IS NULL;

UPDATE "InvestorQuestion" AS iq
SET "emailError" = 'Demo companies never send email.'
FROM "Company" AS c
WHERE iq."companyId" = c.id
  AND c."isDemo" = true
  AND iq."emailError" = 'Email is not configured. Set RESEND_API_KEY and EMAIL_FROM.';
