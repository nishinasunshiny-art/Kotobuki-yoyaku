-- AlterTable
ALTER TABLE "customers" ADD COLUMN     "phoneKey" TEXT;

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "visitNumber" INTEGER;

-- CreateIndex
CREATE INDEX "customers_phoneKey_idx" ON "customers"("phoneKey");
