ALTER TABLE "Order" ADD COLUMN "deliveryFee" DECIMAL(14,3) CHECK ("deliveryFee">=0);
