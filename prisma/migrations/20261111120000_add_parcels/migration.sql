CREATE TYPE "CourierProvider" AS ENUM ('ROYAL_MAIL', 'EVRI', 'OTHER');

ALTER TABLE "Courier" ADD COLUMN "provider" "CourierProvider" NOT NULL DEFAULT 'OTHER';

UPDATE "Courier"
SET "provider" = 'ROYAL_MAIL'
WHERE LOWER("name") IN ('royal mail', 'royalmail');

UPDATE "Courier"
SET "provider" = 'EVRI'
WHERE LOWER("name") = 'evri';

CREATE TABLE "Parcel" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "boxNumber" INTEGER NOT NULL,
    "trackingNumber" TEXT,
    "shippingCost" DECIMAL(10,2),
    "trackingStatus" TEXT,
    "trackingUpdatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Parcel_pkey" PRIMARY KEY ("id")
);

INSERT INTO "Parcel" ("id", "jobId", "boxNumber", "trackingNumber", "createdAt", "updatedAt")
SELECT
    'parcel_' || gen_random_uuid()::text,
    job."id",
    box."boxNumber",
    CASE WHEN box."boxNumber" = 1 THEN job."trackingNumber" ELSE NULL END,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "Job" AS job
CROSS JOIN LATERAL generate_series(
    1,
    GREATEST(COALESCE(job."boxesCount", CASE WHEN job."trackingNumber" IS NOT NULL THEN 1 ELSE 0 END), 0)
) AS box("boxNumber");

CREATE UNIQUE INDEX "Parcel_jobId_boxNumber_key" ON "Parcel"("jobId", "boxNumber");
CREATE INDEX "Parcel_jobId_idx" ON "Parcel"("jobId");

ALTER TABLE "Parcel"
ADD CONSTRAINT "Parcel_jobId_fkey"
FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Job" DROP COLUMN "trackingNumber";