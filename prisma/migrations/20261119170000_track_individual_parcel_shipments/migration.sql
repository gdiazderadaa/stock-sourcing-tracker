ALTER TABLE "Parcel"
ADD COLUMN "shippedAt" TIMESTAMP(3);

UPDATE "Parcel" AS parcel
SET "shippedAt" = COALESCE(job."shipmentDate", parcel."updatedAt")
FROM "Job" AS job
WHERE parcel."jobId" = job."id"
  AND job."status" IN ('SHIPPED', 'COMPLETED');
