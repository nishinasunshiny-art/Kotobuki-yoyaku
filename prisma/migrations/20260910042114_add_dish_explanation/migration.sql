-- CreateEnum
CREATE TYPE "DishExplanation" AS ENUM ('NEEDED', 'NOT_NEEDED');

-- AlterTable
ALTER TABLE "reservations" ADD COLUMN     "dishExplanation" "DishExplanation";
