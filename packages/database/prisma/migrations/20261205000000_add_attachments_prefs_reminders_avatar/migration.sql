-- Additive only: attachment metadata, notification preferences,
-- calendar reminder log, avatar config.

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "avatarConfig" JSONB;

-- AlterTable
ALTER TABLE "email" ADD COLUMN     "attachmentCount" INTEGER,
ADD COLUMN     "attachments" JSONB;

-- CreateTable
CREATE TABLE "notification_preference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "newEmail" BOOLEAN NOT NULL DEFAULT true,
    "importantOnly" BOOLEAN NOT NULL DEFAULT false,
    "calendarReminders" BOOLEAN NOT NULL DEFAULT true,
    "ruleAlerts" BOOLEAN NOT NULL DEFAULT false,
    "sound" BOOLEAN NOT NULL DEFAULT true,
    "soundName" TEXT NOT NULL DEFAULT 'default',
    "vibration" BOOLEAN NOT NULL DEFAULT true,
    "preview" TEXT NOT NULL DEFAULT 'full',
    "quietHoursEnabled" BOOLEAN NOT NULL DEFAULT false,
    "quietStart" TEXT NOT NULL DEFAULT '22:00',
    "quietEnd" TEXT NOT NULL DEFAULT '07:00',
    "timeZone" TEXT NOT NULL DEFAULT 'UTC',
    "mutedSenders" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "mutedCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_preference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendar_reminder_log" (
    "id" TEXT NOT NULL,
    "mailboxId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "remindAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "calendar_reminder_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "notification_preference_userId_key" ON "notification_preference"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_reminder_log_mailboxId_eventId_remindAt_key" ON "calendar_reminder_log"("mailboxId", "eventId", "remindAt");

-- AddForeignKey
ALTER TABLE "notification_preference" ADD CONSTRAINT "notification_preference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calendar_reminder_log" ADD CONSTRAINT "calendar_reminder_log_mailboxId_fkey" FOREIGN KEY ("mailboxId") REFERENCES "mailbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;
