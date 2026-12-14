-- CreateTable
CREATE TABLE "ReviewSettings" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "replyMode" TEXT NOT NULL DEFAULT 'approve',
    "autoMinStars" INTEGER NOT NULL DEFAULT 4,
    "voice" TEXT NOT NULL DEFAULT 'Friendly, professional and short. Thank the customer by first name, mention the repair if they did, and invite them back.',
    "signOff" TEXT NOT NULL DEFAULT '',
    "alertEmail" TEXT NOT NULL DEFAULT '',
    "alertPhone" TEXT NOT NULL DEFAULT '',
    "alertOn" TEXT NOT NULL DEFAULT 'negative',
    "negativeMaxStars" INTEGER NOT NULL DEFAULT 3,
    "requestOn" BOOLEAN NOT NULL DEFAULT false,
    "requestDelayHours" INTEGER NOT NULL DEFAULT 2,
    "requestChannel" TEXT NOT NULL DEFAULT 'sms',
    "googleReviewUrl" TEXT NOT NULL DEFAULT '',
    "yelpUrl" TEXT NOT NULL DEFAULT '',
    "facebookUrl" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReviewSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewSource" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "externalId" TEXT NOT NULL DEFAULT '',
    "displayName" TEXT NOT NULL DEFAULT '',
    "accessEnc" TEXT NOT NULL DEFAULT '',
    "refreshEnc" TEXT NOT NULL DEFAULT '',
    "expiresAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'connected',
    "lastError" TEXT NOT NULL DEFAULT '',
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "author" TEXT NOT NULL DEFAULT '',
    "rating" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL DEFAULT '',
    "url" TEXT NOT NULL DEFAULT '',
    "postedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentiment" TEXT NOT NULL DEFAULT 'neutral',
    "summary" TEXT NOT NULL DEFAULT '',
    "replyState" TEXT NOT NULL DEFAULT 'none',
    "replyDraft" TEXT NOT NULL DEFAULT '',
    "replyText" TEXT NOT NULL DEFAULT '',
    "repliedBy" TEXT NOT NULL DEFAULT '',
    "repliedAt" TIMESTAMP(3),
    "replyError" TEXT NOT NULL DEFAULT '',
    "alertedAt" TIMESTAMP(3),
    "customerId" TEXT,
    "ticketId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewRequest" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "ticketId" TEXT,
    "customerId" TEXT,
    "token" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'sms',
    "to" TEXT NOT NULL DEFAULT '',
    "sendAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'queued',
    "error" TEXT NOT NULL DEFAULT '',
    "rating" INTEGER,
    "feedback" TEXT NOT NULL DEFAULT '',
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReviewSettings_storeId_key" ON "ReviewSettings"("storeId");

-- CreateIndex
CREATE INDEX "ReviewSettings_storeId_idx" ON "ReviewSettings"("storeId");

-- CreateIndex
CREATE INDEX "ReviewSource_storeId_idx" ON "ReviewSource"("storeId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewSource_storeId_platform_key" ON "ReviewSource"("storeId", "platform");

-- CreateIndex
CREATE INDEX "Review_storeId_postedAt_idx" ON "Review"("storeId", "postedAt");

-- CreateIndex
CREATE INDEX "Review_storeId_replyState_idx" ON "Review"("storeId", "replyState");

-- CreateIndex
CREATE UNIQUE INDEX "Review_storeId_platform_externalId_key" ON "Review"("storeId", "platform", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewRequest_token_key" ON "ReviewRequest"("token");

-- CreateIndex
CREATE INDEX "ReviewRequest_storeId_status_sendAt_idx" ON "ReviewRequest"("storeId", "status", "sendAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewRequest_storeId_ticketId_key" ON "ReviewRequest"("storeId", "ticketId");

-- AddForeignKey
ALTER TABLE "ReviewSettings" ADD CONSTRAINT "ReviewSettings_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewSource" ADD CONSTRAINT "ReviewSource_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReviewRequest" ADD CONSTRAINT "ReviewRequest_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
