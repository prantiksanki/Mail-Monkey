-- AlterTable
ALTER TABLE "email" ADD COLUMN     "aiSummarizedAt" TIMESTAMP(3),
ADD COLUMN     "aiSummary" TEXT,
ADD COLUMN     "aiSummaryError" TEXT,
ADD COLUMN     "aiSummaryStatus" TEXT,
ADD COLUMN     "directoryIndexedAt" TIMESTAMP(3),
ADD COLUMN     "isOutgoing" BOOLEAN,
ADD COLUMN     "organizationId" TEXT,
ADD COLUMN     "senderIdentityId" TEXT;

-- CreateTable
CREATE TABLE "email_organization" (
    "id" TEXT NOT NULL,
    "mailboxId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "domain" TEXT,
    "avatarUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_sender" (
    "id" TEXT NOT NULL,
    "mailboxId" TEXT NOT NULL,
    "normalizedEmail" TEXT NOT NULL,
    "displayName" TEXT,
    "domain" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "providerMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_sender_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_processing_log" (
    "id" TEXT NOT NULL,
    "mailboxId" TEXT NOT NULL,
    "emailId" TEXT,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_processing_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_organization_mailboxId_idx" ON "email_organization"("mailboxId");

-- CreateIndex
CREATE UNIQUE INDEX "email_organization_mailboxId_key_key" ON "email_organization"("mailboxId", "key");

-- CreateIndex
CREATE INDEX "email_sender_organizationId_idx" ON "email_sender"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "email_sender_mailboxId_normalizedEmail_key" ON "email_sender"("mailboxId", "normalizedEmail");

-- CreateIndex
CREATE INDEX "ai_processing_log_mailboxId_createdAt_idx" ON "ai_processing_log"("mailboxId", "createdAt");

-- CreateIndex
CREATE INDEX "email_mailboxId_organizationId_internalDate_idx" ON "email"("mailboxId", "organizationId", "internalDate" DESC);

-- CreateIndex
CREATE INDEX "email_mailboxId_directoryIndexedAt_idx" ON "email"("mailboxId", "directoryIndexedAt");

-- AddForeignKey
ALTER TABLE "email" ADD CONSTRAINT "email_senderIdentityId_fkey" FOREIGN KEY ("senderIdentityId") REFERENCES "email_sender"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email" ADD CONSTRAINT "email_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "email_organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_organization" ADD CONSTRAINT "email_organization_mailboxId_fkey" FOREIGN KEY ("mailboxId") REFERENCES "mailbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_sender" ADD CONSTRAINT "email_sender_mailboxId_fkey" FOREIGN KEY ("mailboxId") REFERENCES "mailbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_sender" ADD CONSTRAINT "email_sender_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "email_organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_processing_log" ADD CONSTRAINT "ai_processing_log_mailboxId_fkey" FOREIGN KEY ("mailboxId") REFERENCES "mailbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;

