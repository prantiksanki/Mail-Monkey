-- CreateTable
CREATE TABLE "off_duty_settings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "subject" TEXT NOT NULL DEFAULT 'Out of office',
    "body" TEXT NOT NULL DEFAULT '',
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "includeReturnDate" BOOLEAN NOT NULL DEFAULT true,
    "replyTo" TEXT NOT NULL DEFAULT 'everyone',
    "cooldownHours" INTEGER NOT NULL DEFAULT 24,
    "timeZone" TEXT NOT NULL DEFAULT 'UTC',
    "activatedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "off_duty_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "off_duty_reply_log" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "senderEmail" TEXT NOT NULL,
    "repliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "off_duty_reply_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "off_duty_settings_userId_key" ON "off_duty_settings"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "off_duty_reply_log_userId_senderEmail_key" ON "off_duty_reply_log"("userId", "senderEmail");

-- CreateIndex
CREATE INDEX "off_duty_reply_log_userId_repliedAt_idx" ON "off_duty_reply_log"("userId", "repliedAt");

-- AddForeignKey
ALTER TABLE "off_duty_settings" ADD CONSTRAINT "off_duty_settings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
