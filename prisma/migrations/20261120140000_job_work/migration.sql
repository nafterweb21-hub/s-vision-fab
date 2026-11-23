-- CreateTable
CREATE TABLE "JobWorkInward" (
    "id" TEXT NOT NULL,
    "jwiNo" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "customerId" TEXT NOT NULL,
    "workOrderNo" TEXT,
    "customerDcNo" TEXT,
    "customerDcDate" TIMESTAMP(3),
    "vehicleNo" TEXT,
    "receivedById" TEXT NOT NULL,
    "remark" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobWorkInward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobWorkInwardItem" (
    "id" TEXT NOT NULL,
    "inwardId" TEXT NOT NULL,
    "partNo" TEXT,
    "description" TEXT NOT NULL,
    "uomId" TEXT NOT NULL,
    "quantity" DECIMAL(65,30) NOT NULL,
    "remark" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobWorkInwardItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobWorkReturn" (
    "id" TEXT NOT NULL,
    "jwrNo" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "customerId" TEXT NOT NULL,
    "deliveryOrderNo" TEXT,
    "vehicleNo" TEXT,
    "issuedById" TEXT NOT NULL,
    "remark" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobWorkReturn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobWorkReturnItem" (
    "id" TEXT NOT NULL,
    "returnId" TEXT NOT NULL,
    "inwardItemId" TEXT NOT NULL,
    "quantity" DECIMAL(65,30) NOT NULL,
    "returnType" TEXT NOT NULL DEFAULT 'Processed',
    "remark" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobWorkReturnItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "JobWorkInward_jwiNo_key" ON "JobWorkInward"("jwiNo");

-- CreateIndex
CREATE INDEX "JobWorkInward_customerId_idx" ON "JobWorkInward"("customerId");

-- CreateIndex
CREATE INDEX "JobWorkInward_workOrderNo_idx" ON "JobWorkInward"("workOrderNo");

-- CreateIndex
CREATE INDEX "JobWorkInward_status_idx" ON "JobWorkInward"("status");

-- CreateIndex
CREATE INDEX "JobWorkInwardItem_inwardId_idx" ON "JobWorkInwardItem"("inwardId");

-- CreateIndex
CREATE UNIQUE INDEX "JobWorkReturn_jwrNo_key" ON "JobWorkReturn"("jwrNo");

-- CreateIndex
CREATE INDEX "JobWorkReturn_customerId_idx" ON "JobWorkReturn"("customerId");

-- CreateIndex
CREATE INDEX "JobWorkReturn_status_idx" ON "JobWorkReturn"("status");

-- CreateIndex
CREATE INDEX "JobWorkReturnItem_returnId_idx" ON "JobWorkReturnItem"("returnId");

-- CreateIndex
CREATE INDEX "JobWorkReturnItem_inwardItemId_idx" ON "JobWorkReturnItem"("inwardItemId");

-- AddForeignKey
ALTER TABLE "JobWorkInward" ADD CONSTRAINT "JobWorkInward_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "CustomerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobWorkInward" ADD CONSTRAINT "JobWorkInward_workOrderNo_fkey" FOREIGN KEY ("workOrderNo") REFERENCES "WorkOrder"("workOrderNo") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobWorkInward" ADD CONSTRAINT "JobWorkInward_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobWorkInwardItem" ADD CONSTRAINT "JobWorkInwardItem_inwardId_fkey" FOREIGN KEY ("inwardId") REFERENCES "JobWorkInward"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobWorkInwardItem" ADD CONSTRAINT "JobWorkInwardItem_uomId_fkey" FOREIGN KEY ("uomId") REFERENCES "UomProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobWorkReturn" ADD CONSTRAINT "JobWorkReturn_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "CustomerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobWorkReturn" ADD CONSTRAINT "JobWorkReturn_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobWorkReturnItem" ADD CONSTRAINT "JobWorkReturnItem_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "JobWorkReturn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobWorkReturnItem" ADD CONSTRAINT "JobWorkReturnItem_inwardItemId_fkey" FOREIGN KEY ("inwardItemId") REFERENCES "JobWorkInwardItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

