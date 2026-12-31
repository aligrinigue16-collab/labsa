BEGIN;
-- DropForeignKey
ALTER TABLE "CartItem" DROP CONSTRAINT "CartItem_designId_fkey";

-- DropIndex
DROP INDEX "Variant_productId_color_size_key";

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "kind" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "price" SET DATA TYPE DECIMAL(14,3);

-- AlterTable
ALTER TABLE "Variant" ADD COLUMN     "gsm" INTEGER NOT NULL DEFAULT 240;

-- AlterTable
ALTER TABLE "Design" ADD COLUMN     "gsm" INTEGER NOT NULL DEFAULT 240,
ADD COLUMN     "method" TEXT NOT NULL DEFAULT 'DTF',
ADD COLUMN     "projectId" TEXT,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1,
ALTER COLUMN "price" SET DATA TYPE DECIMAL(14,3);

-- AlterTable
ALTER TABLE "CartItem" ADD COLUMN     "variantId" TEXT,
ALTER COLUMN "designId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "cancellationRequestedAt" TIMESTAMP(3),
ALTER COLUMN "total" SET DATA TYPE DECIMAL(14,3);

-- AlterTable
ALTER TABLE "OrderItem" ALTER COLUMN "price" SET DATA TYPE DECIMAL(14,3);

-- AlterTable
ALTER TABLE "Atelier" ALTER COLUMN "fee" SET DATA TYPE DECIMAL(14,3);

-- AlterTable
ALTER TABLE "ProductionJob" ALTER COLUMN "fee" SET DATA TYPE DECIMAL(14,3);

-- AlterTable
ALTER TABLE "Payout" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(14,3);

-- CreateTable
CREATE TABLE "Address" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Address_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Color" (
    "name" TEXT NOT NULL,

    CONSTRAINT "Color_pkey" PRIMARY KEY ("name")
);

-- CreateTable
CREATE TABLE "Size" (
    "code" TEXT NOT NULL,

    CONSTRAINT "Size_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "FabricWeight" (
    "gsm" INTEGER NOT NULL,

    CONSTRAINT "FabricWeight_pkey" PRIMARY KEY ("gsm")
);

-- CreateTable
CREATE TABLE "PrintArea" (
    "side" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "PrintArea_pkey" PRIMARY KEY ("side")
);

-- CreateTable
CREATE TABLE "DesignProject" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "currentVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "DesignProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesignDraft" (
    "userId" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DesignDraft_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "ArtworkAsset" (
    "id" TEXT NOT NULL,
    "layerId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArtworkAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesignPreview" (
    "id" TEXT NOT NULL,
    "designId" TEXT NOT NULL,
    "view" TEXT NOT NULL,
    "path" TEXT NOT NULL,

    CONSTRAINT "DesignPreview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'COD',
    "amount" DECIMAL(14,3) NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "reference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Creator" (
    "userId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "bio" TEXT NOT NULL,

    CONSTRAINT "Creator_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Collection" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "Collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CollectionDesign" (
    "collectionId" TEXT NOT NULL,
    "designId" TEXT NOT NULL,

    CONSTRAINT "CollectionDesign_pkey" PRIMARY KEY ("collectionId","designId")
);

-- CreateTable
CREATE TABLE "GroupDrop" (
    "id" TEXT NOT NULL,
    "collectionId" TEXT NOT NULL,
    "minQuantity" INTEGER NOT NULL,
    "deadline" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',

    CONSTRAINT "GroupDrop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DropParticipant" (
    "dropId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DropParticipant_pkey" PRIMARY KEY ("dropId","userId")
);

-- CreateTable
CREATE TABLE "Commission" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "amount" DECIMAL(14,3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Commission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PricingRule" (
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "development" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingRule_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "AIGeneration" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "referencePath" TEXT,
    "resultPath" TEXT,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttempt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3),
    "costMillimes" INTEGER,
    "errorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIGeneration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Address_userId_idx" ON "Address"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PrintArea_name_key" ON "PrintArea"("name");

-- CreateIndex
CREATE INDEX "DesignProject_userId_deletedAt_updatedAt_idx" ON "DesignProject"("userId", "deletedAt", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DesignProject_id_userId_key" ON "DesignProject"("id", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "ArtworkAsset_layerId_key" ON "ArtworkAsset"("layerId");

-- CreateIndex
CREATE UNIQUE INDEX "ArtworkAsset_path_key" ON "ArtworkAsset"("path");

-- CreateIndex
CREATE UNIQUE INDEX "DesignPreview_path_key" ON "DesignPreview"("path");

-- CreateIndex
CREATE UNIQUE INDEX "DesignPreview_designId_view_key" ON "DesignPreview"("designId", "view");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_reference_key" ON "Payment"("reference");

-- CreateIndex
CREATE INDEX "Payment_orderId_state_idx" ON "Payment"("orderId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "Creator_slug_key" ON "Creator"("slug");

-- CreateIndex
CREATE INDEX "Collection_creatorId_publishedAt_idx" ON "Collection"("creatorId", "publishedAt");

-- CreateIndex
CREATE INDEX "CollectionDesign_designId_idx" ON "CollectionDesign"("designId");

-- CreateIndex
CREATE INDEX "GroupDrop_collectionId_idx" ON "GroupDrop"("collectionId");

-- CreateIndex
CREATE INDEX "GroupDrop_status_deadline_idx" ON "GroupDrop"("status", "deadline");

-- CreateIndex
CREATE INDEX "DropParticipant_userId_idx" ON "DropParticipant"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Commission_itemId_key" ON "Commission"("itemId");

-- CreateIndex
CREATE INDEX "Commission_creatorId_idx" ON "Commission"("creatorId");

-- CreateIndex
CREATE INDEX "AIGeneration_status_nextAttempt_idx" ON "AIGeneration"("status", "nextAttempt");

-- CreateIndex
CREATE INDEX "AIGeneration_userId_createdAt_idx" ON "AIGeneration"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AIGeneration_userId_key_key" ON "AIGeneration"("userId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "Variant_productId_color_size_gsm_key" ON "Variant"("productId", "color", "size", "gsm");

-- CreateIndex
CREATE UNIQUE INDEX "Design_projectId_version_key" ON "Design"("projectId", "version");

-- CreateIndex
CREATE INDEX "CartItem_variantId_idx" ON "CartItem"("variantId");

-- CreateIndex
CREATE UNIQUE INDEX "CartItem_cartId_variantId_key" ON "CartItem"("cartId", "variantId");

-- Existing immutable designs become the first revision of independent projects.
INSERT INTO "DesignProject" (id,"userId","createdAt","updatedAt") SELECT id,"userId","createdAt","createdAt" FROM "Design";
UPDATE "Design" SET "projectId"=id;
ALTER TABLE "Design" ALTER COLUMN "projectId" SET NOT NULL;

INSERT INTO "Role" (id,name) SELECT role,role FROM unnest(ARRAY['customer','creator','atelier','admin','super_admin']) AS roles(role) ON CONFLICT (name) DO NOTHING;
ALTER TABLE "User" ADD CONSTRAINT "User_role_check" CHECK (role IN ('customer','creator','atelier','admin','super_admin'));
INSERT INTO "PrintArea" (side,name) VALUES (0,'front'),(1,'back'),(2,'left_sleeve'),(3,'right_sleeve'),(4,'neck_label');
INSERT INTO "Size" (code) VALUES ('XS'),('S'),('M'),('L'),('XL'),('XXL');
INSERT INTO "Color" (name) SELECT DISTINCT color FROM "Variant";
INSERT INTO "Color" (name) VALUES ('White'),('Charcoal'),('Forest'),('Cobalt'),('Sand') ON CONFLICT DO NOTHING;
INSERT INTO "FabricWeight" (gsm) VALUES (180),(240),(320),(400);
UPDATE "Product" SET kind=1 WHERE name ILIKE '%hoodie%';
UPDATE "Variant" SET gsm=320 WHERE "productId" IN (SELECT id FROM "Product" WHERE kind=1);
UPDATE "Design" SET gsm=320 WHERE kind=1;
ALTER TABLE "Product" ADD CHECK(kind IN (0,1) AND price>=0);
ALTER TABLE "Design" ADD CHECK(kind IN (0,1) AND version>0 AND shade BETWEEN 0 AND 4 AND price>=0);
ALTER TABLE "DesignPreview" ADD CHECK(view IN ('front','back','left','right'));
ALTER TABLE "CartItem" ADD CHECK(qty BETWEEN 1 AND 50 AND num_nonnulls("designId","variantId")=1);
ALTER TABLE "OrderItem" ADD CHECK(qty>0 AND price>=0 AND num_nonnulls("designId","variantId")=1);
ALTER TABLE "Order" ADD CHECK(total>=0);
ALTER TABLE "Payment" ADD CHECK(amount>=0);
ALTER TABLE "GroupDrop" ADD CHECK("minQuantity">0);
ALTER TABLE "DropParticipant" ADD CHECK(qty>0);
ALTER TABLE "Commission" ADD CHECK(amount>=0);
ALTER TABLE "Atelier" ADD CHECK(capacity>0 AND fee>=0);
ALTER TABLE "ProductionJob" ADD CHECK(fee>=0);

-- AddForeignKey
ALTER TABLE "Variant" ADD CONSTRAINT "Variant_gsm_fkey" FOREIGN KEY ("gsm") REFERENCES "FabricWeight"("gsm") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Variant" ADD CONSTRAINT "Variant_size_fkey" FOREIGN KEY ("size") REFERENCES "Size"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Variant" ADD CONSTRAINT "Variant_color_fkey" FOREIGN KEY ("color") REFERENCES "Color"("name") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Design" ADD CONSTRAINT "Design_projectId_userId_fkey" FOREIGN KEY ("projectId", "userId") REFERENCES "DesignProject"("id", "userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Design" ADD CONSTRAINT "Design_gsm_fkey" FOREIGN KEY ("gsm") REFERENCES "FabricWeight"("gsm") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Design" ADD CONSTRAINT "Design_size_fkey" FOREIGN KEY ("size") REFERENCES "Size"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesignLayer" ADD CONSTRAINT "DesignLayer_side_fkey" FOREIGN KEY ("side") REFERENCES "PrintArea"("side") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "Variant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintFile" ADD CONSTRAINT "PrintFile_side_fkey" FOREIGN KEY ("side") REFERENCES "PrintArea"("side") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Address" ADD CONSTRAINT "Address_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesignProject" ADD CONSTRAINT "DesignProject_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesignDraft" ADD CONSTRAINT "DesignDraft_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArtworkAsset" ADD CONSTRAINT "ArtworkAsset_layerId_fkey" FOREIGN KEY ("layerId") REFERENCES "DesignLayer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesignPreview" ADD CONSTRAINT "DesignPreview_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Creator" ADD CONSTRAINT "Creator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "Creator"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionDesign" ADD CONSTRAINT "CollectionDesign_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "Collection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionDesign" ADD CONSTRAINT "CollectionDesign_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupDrop" ADD CONSTRAINT "GroupDrop_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "Collection"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DropParticipant" ADD CONSTRAINT "DropParticipant_dropId_fkey" FOREIGN KEY ("dropId") REFERENCES "GroupDrop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DropParticipant" ADD CONSTRAINT "DropParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Commission" ADD CONSTRAINT "Commission_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "Creator"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Commission" ADD CONSTRAINT "Commission_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "OrderItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIGeneration" ADD CONSTRAINT "AIGeneration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Address" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Color" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Size" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FabricWeight" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PrintArea" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DesignProject" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DesignDraft" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ArtworkAsset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DesignPreview" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Payment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Creator" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Collection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CollectionDesign" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GroupDrop" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DropParticipant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Commission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PricingRule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AIGeneration" ENABLE ROW LEVEL SECURITY;
COMMIT;
