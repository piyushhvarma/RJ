-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "customers" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "customerCode" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "guardianName" TEXT,
    "dateOfBirth" DATETIME,
    "mobile" TEXT,
    "alternateMobile" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "occupation" TEXT,
    "photoUrl" TEXT,
    "signatureUrl" TEXT,
    "kycStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "biometricStatus" TEXT NOT NULL DEFAULT 'NOT_ENROLLED',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "legacySourceRef" TEXT
);

-- CreateTable
CREATE TABLE "customer_documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentCode" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "docType" TEXT NOT NULL,
    "docNumberMasked" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "issueDate" DATETIME,
    "expiryDate" DATETIME,
    "verificationStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "verifiedById" TEXT,
    "verifiedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "customer_documents_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "biometric_enrollments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "enrollmentCode" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "templateRef" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ENROLLED',
    "enrolledById" TEXT NOT NULL,
    "enrolledAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "biometric_enrollments_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "biometric_verification_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "customerId" TEXT NOT NULL,
    "loanId" TEXT,
    "deviceId" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "fallbackUsed" BOOLEAN NOT NULL DEFAULT false,
    "fallbackReason" TEXT,
    "verifiedById" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "biometric_verification_logs_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "biometric_verification_logs_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "loans" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "loan_schemes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "interestType" TEXT NOT NULL,
    "interestRate" REAL NOT NULL,
    "ltvThreshold" REAL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "config" JSONB
);

-- CreateTable
CREATE TABLE "loans" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "loanCode" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "schemeId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "principalAmount" INTEGER,
    "interestRate" REAL,
    "interestType" TEXT,
    "processingCharges" INTEGER DEFAULT 0,
    "otherCharges" INTEGER DEFAULT 0,
    "sanctionedDate" DATETIME,
    "maturityDate" DATETIME,
    "holdReason" TEXT,
    "holdNotes" TEXT,
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "legacyPledgeNo" TEXT,
    CONSTRAINT "loans_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "loans_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "loan_schemes" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "jewellery_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "itemCode" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "metalType" TEXT NOT NULL DEFAULT 'GOLD',
    "description" TEXT NOT NULL,
    "grossWeight" REAL NOT NULL,
    "stoneWeight" REAL NOT NULL DEFAULT 0,
    "netWeight" REAL NOT NULL,
    "purityKarat" TEXT NOT NULL,
    "fineness" INTEGER,
    "valuationRate" REAL NOT NULL,
    "valuation" INTEGER NOT NULL,
    "hallmarkDetails" TEXT,
    "identifyingMarks" TEXT,
    "condition" TEXT,
    "ownershipDeclaration" BOOLEAN NOT NULL DEFAULT false,
    "appraisalRemarks" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PLEDGED',
    "releasedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "jewellery_items_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "loans" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "jewellery_photos" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jewelleryItemId" TEXT NOT NULL,
    "angle" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "capturedById" TEXT NOT NULL,
    "capturedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "jewellery_photos_jewelleryItemId_fkey" FOREIGN KEY ("jewelleryItemId") REFERENCES "jewellery_items" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "appraisals" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "loanId" TEXT NOT NULL,
    "appraiserId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "approvedById" TEXT,
    "approvedAt" DATETIME,
    "goldRateSource" TEXT,
    "goldRateValue" REAL,
    "goldRateAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "appraisals_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "loans" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "paymentCode" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "paymentDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mode" TEXT NOT NULL,
    "principalComponent" INTEGER NOT NULL DEFAULT 0,
    "interestComponent" INTEGER NOT NULL DEFAULT 0,
    "penaltyComponent" INTEGER NOT NULL DEFAULT 0,
    "otherCharges" INTEGER NOT NULL DEFAULT 0,
    "cashierId" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "transactionRef" TEXT,
    "notes" TEXT,
    "lifecycle" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payments_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "loans" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "loanId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "reason" TEXT,
    "relatedPaymentId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ledger_entries_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "loans" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "storage_locations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "branch" TEXT NOT NULL DEFAULT 'Main Branch',
    "safe" TEXT NOT NULL,
    "locker" TEXT NOT NULL,
    "shelf" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "label" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "packets" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "packetCode" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CREATED',
    "storageLocationId" TEXT,
    "sealedAt" DATETIME,
    "storedAt" DATETIME,
    "releasedAt" DATETIME,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "packets_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "loans" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "packets_storageLocationId_fkey" FOREIGN KEY ("storageLocationId") REFERENCES "storage_locations" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "packet_movements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "packetId" TEXT NOT NULL,
    "fromLocationId" TEXT,
    "toLocationId" TEXT,
    "reason" TEXT NOT NULL,
    "movedById" TEXT NOT NULL,
    "returned" BOOLEAN NOT NULL DEFAULT false,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "packet_movements_packetId_fkey" FOREIGN KEY ("packetId") REFERENCES "packets" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "packet_movements_fromLocationId_fkey" FOREIGN KEY ("fromLocationId") REFERENCES "storage_locations" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "packet_movements_toLocationId_fkey" FOREIGN KEY ("toLocationId") REFERENCES "storage_locations" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "documents" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentCode" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'GENERATED',
    "currentVersion" INTEGER NOT NULL DEFAULT 1,
    "verificationCode" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "documents_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "loans" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "document_versions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "reason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scannedSignedCopyUrl" TEXT,
    CONSTRAINT "document_versions_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "documents" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "customerId" TEXT NOT NULL,
    "loanId" TEXT,
    "type" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "sentAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "id_sequences" (
    "prefix" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "lastValue" INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY ("prefix", "year")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roleAtTime" TEXT NOT NULL,
    "oldValue" JSONB,
    "newValue" JSONB,
    "reason" TEXT,
    "approvedById" TEXT,
    "ipAddress" TEXT,
    "deviceId" TEXT,
    "result" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_employeeCode_key" ON "users"("employeeCode");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "customers_customerCode_key" ON "customers"("customerCode");

-- CreateIndex
CREATE INDEX "customers_mobile_idx" ON "customers"("mobile");

-- CreateIndex
CREATE INDEX "customers_fullName_idx" ON "customers"("fullName");

-- CreateIndex
CREATE UNIQUE INDEX "customer_documents_documentCode_key" ON "customer_documents"("documentCode");

-- CreateIndex
CREATE UNIQUE INDEX "biometric_enrollments_enrollmentCode_key" ON "biometric_enrollments"("enrollmentCode");

-- CreateIndex
CREATE UNIQUE INDEX "biometric_enrollments_customerId_key" ON "biometric_enrollments"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "loans_loanCode_key" ON "loans"("loanCode");

-- CreateIndex
CREATE UNIQUE INDEX "loans_legacyPledgeNo_key" ON "loans"("legacyPledgeNo");

-- CreateIndex
CREATE INDEX "loans_status_idx" ON "loans"("status");

-- CreateIndex
CREATE UNIQUE INDEX "jewellery_items_itemCode_key" ON "jewellery_items"("itemCode");

-- CreateIndex
CREATE UNIQUE INDEX "payments_paymentCode_key" ON "payments"("paymentCode");

-- CreateIndex
CREATE UNIQUE INDEX "payments_receiptNumber_key" ON "payments"("receiptNumber");

-- CreateIndex
CREATE INDEX "ledger_entries_loanId_createdAt_idx" ON "ledger_entries"("loanId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "storage_locations_label_key" ON "storage_locations"("label");

-- CreateIndex
CREATE UNIQUE INDEX "storage_locations_branch_safe_locker_shelf_position_key" ON "storage_locations"("branch", "safe", "locker", "shelf", "position");

-- CreateIndex
CREATE UNIQUE INDEX "packets_packetCode_key" ON "packets"("packetCode");

-- CreateIndex
CREATE UNIQUE INDEX "packets_loanId_key" ON "packets"("loanId");

-- CreateIndex
CREATE UNIQUE INDEX "documents_documentCode_key" ON "documents"("documentCode");

-- CreateIndex
CREATE UNIQUE INDEX "documents_verificationCode_key" ON "documents"("verificationCode");

-- CreateIndex
CREATE UNIQUE INDEX "document_versions_documentId_versionNumber_key" ON "document_versions"("documentId", "versionNumber");

-- CreateIndex
CREATE INDEX "audit_logs_entityType_entityId_idx" ON "audit_logs"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "audit_logs_timestamp_idx" ON "audit_logs"("timestamp");
