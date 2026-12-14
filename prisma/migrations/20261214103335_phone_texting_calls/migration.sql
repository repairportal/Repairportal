-- CreateTable
CREATE TABLE "PhoneLine" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "numberSid" TEXT NOT NULL DEFAULT '',
    "accountSid" TEXT NOT NULL,
    "authTokenEnc" TEXT NOT NULL,
    "ringTo" TEXT NOT NULL DEFAULT '',
    "ringSeconds" INTEGER NOT NULL DEFAULT 20,
    "aiAnswer" BOOLEAN NOT NULL DEFAULT true,
    "hours" TEXT NOT NULL DEFAULT '',
    "aiNotes" TEXT NOT NULL DEFAULT '',
    "alertTo" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhoneLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhoneMessage" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "counterpart" TEXT NOT NULL,
    "customerId" TEXT,
    "ticketId" TEXT,
    "direction" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT '',
    "sid" TEXT,
    "author" TEXT NOT NULL DEFAULT '',
    "ai" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhoneMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhoneCall" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "sid" TEXT NOT NULL,
    "counterpart" TEXT NOT NULL,
    "customerId" TEXT,
    "direction" TEXT NOT NULL DEFAULT 'in',
    "status" TEXT NOT NULL DEFAULT 'ringing',
    "durationSec" INTEGER NOT NULL DEFAULT 0,
    "transcript" JSONB NOT NULL DEFAULT '[]',
    "summary" TEXT NOT NULL DEFAULT '',
    "messageTaken" TEXT NOT NULL DEFAULT '',
    "recordingUrl" TEXT NOT NULL DEFAULT '',
    "handledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "PhoneCall_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PhoneLine_storeId_key" ON "PhoneLine"("storeId");

-- CreateIndex
CREATE UNIQUE INDEX "PhoneLine_number_key" ON "PhoneLine"("number");

-- CreateIndex
CREATE UNIQUE INDEX "PhoneMessage_sid_key" ON "PhoneMessage"("sid");

-- CreateIndex
CREATE INDEX "PhoneMessage_storeId_counterpart_createdAt_idx" ON "PhoneMessage"("storeId", "counterpart", "createdAt");

-- CreateIndex
CREATE INDEX "PhoneMessage_storeId_createdAt_idx" ON "PhoneMessage"("storeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PhoneCall_sid_key" ON "PhoneCall"("sid");

-- CreateIndex
CREATE INDEX "PhoneCall_storeId_createdAt_idx" ON "PhoneCall"("storeId", "createdAt");

-- AddForeignKey
ALTER TABLE "PhoneLine" ADD CONSTRAINT "PhoneLine_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhoneMessage" ADD CONSTRAINT "PhoneMessage_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhoneCall" ADD CONSTRAINT "PhoneCall_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
