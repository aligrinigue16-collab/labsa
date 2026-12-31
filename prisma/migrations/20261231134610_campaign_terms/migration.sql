ALTER TABLE "GroupDrop"
 ADD COLUMN "designId" TEXT REFERENCES "Design"(id) ON DELETE SET NULL ON UPDATE CASCADE,
 ADD COLUMN "unitPrice" DECIMAL(14,3) CHECK ("unitPrice">0),
 ADD COLUMN "deliveryFee" DECIMAL(14,3) CHECK ("deliveryFee">=0),
 ADD COLUMN "commissionBps" INTEGER CHECK ("commissionBps" BETWEEN 0 AND 10000);
CREATE INDEX "GroupDrop_designId_idx" ON "GroupDrop"("designId");
ALTER TABLE "DropParticipant" ADD COLUMN address JSONB,
 ADD COLUMN "orderId" TEXT UNIQUE REFERENCES "Order"(id) ON DELETE SET NULL ON UPDATE CASCADE;
