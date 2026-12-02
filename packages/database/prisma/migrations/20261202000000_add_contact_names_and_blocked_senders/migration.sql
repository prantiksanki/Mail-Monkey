-- Additive only: custom display names and blocked senders.
ALTER TABLE "email_organization" ADD COLUMN "customName" TEXT;
ALTER TABLE "email_sender" ADD COLUMN "customName" TEXT;

CREATE TABLE "blocked_sender" (
    "id" TEXT NOT NULL,
    "mailboxId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blocked_sender_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "blocked_sender_mailboxId_email_key" ON "blocked_sender"("mailboxId", "email");

ALTER TABLE "blocked_sender" ADD CONSTRAINT "blocked_sender_mailboxId_fkey" FOREIGN KEY ("mailboxId") REFERENCES "mailbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;
