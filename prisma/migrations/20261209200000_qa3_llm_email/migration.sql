-- AlterTable
ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "emailVerifyToken" TEXT;
ALTER TABLE "User" ADD COLUMN "emailVerifySentAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "InvestorQuestion" ADD COLUMN "answerSource" TEXT;
