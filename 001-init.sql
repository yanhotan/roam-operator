CREATE TABLE "Product" (
    "sku" TEXT NOT NULL PRIMARY KEY,
    "region" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "allowance" TEXT NOT NULL,
    "days" INTEGER NOT NULL,
    "usd" INTEGER NOT NULL
);
CREATE TABLE "Offer" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "channel" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "override" INTEGER,
    CONSTRAINT "Offer_sku_fkey" FOREIGN KEY ("sku") REFERENCES "Product" ("sku") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "PricePush" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "offerId" INTEGER NOT NULL,
    "sen" INTEGER NOT NULL,
    "payload" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PricePush_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "Sale" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "channel" TEXT NOT NULL,
    "external" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "fx" INTEGER NOT NULL,
    "settlement" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "Line" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "saleId" INTEGER NOT NULL,
    "offerId" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "price" INTEGER NOT NULL,
    "cost" INTEGER NOT NULL,
    CONSTRAINT "Line_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Line_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "Offer" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "Unit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lineId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "providerRef" TEXT,
    "lpa" TEXT,
    CONSTRAINT "Unit_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "Line" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "Delivery" (
    "unitId" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Delivery_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE TABLE "Refund" (
    "unitId" TEXT NOT NULL PRIMARY KEY,
    "buyerSen" INTEGER NOT NULL,
    "creditUsd" INTEGER,
    "reason" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Refund_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Product_region_kind_allowance_days_key" ON "Product"("region", "kind", "allowance", "days");
CREATE UNIQUE INDEX "Offer_channel_sku_key" ON "Offer"("channel", "sku");
CREATE UNIQUE INDEX "Sale_channel_external_key" ON "Sale"("channel", "external");
CREATE INDEX "Line_saleId_idx" ON "Line"("saleId");
CREATE UNIQUE INDEX "Unit_providerRef_key" ON "Unit"("providerRef");
CREATE INDEX "Unit_state_idx" ON "Unit"("state");
CREATE UNIQUE INDEX "Unit_lineId_position_key" ON "Unit"("lineId", "position");
