-- CreateTable
CREATE TABLE "saved_contact" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "saved_contact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "saved_contact_userId_idx" ON "saved_contact"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "saved_contact_userId_email_key" ON "saved_contact"("userId", "email");

-- AddForeignKey
ALTER TABLE "saved_contact" ADD CONSTRAINT "saved_contact_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

