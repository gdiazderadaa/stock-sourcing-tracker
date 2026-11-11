CREATE TYPE "JobStatus_new" AS ENUM ('PURCHASED', 'PREPARING', 'SHIPPED', 'COMPLETED');

ALTER TABLE "jobs" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "jobs"
  ALTER COLUMN "status" TYPE "JobStatus_new"
  USING (
    CASE
      WHEN "status"::text = 'READY_TO_SHIP' THEN 'PREPARING'
      ELSE "status"::text
    END
  )::"JobStatus_new";
ALTER TABLE "jobs" ALTER COLUMN "status" SET DEFAULT 'PURCHASED';

DROP TYPE "JobStatus";
ALTER TYPE "JobStatus_new" RENAME TO "JobStatus";
