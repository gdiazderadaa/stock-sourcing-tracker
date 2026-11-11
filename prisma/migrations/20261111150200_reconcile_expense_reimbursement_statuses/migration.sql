UPDATE "Expense" AS expense
SET "reimbursementStatus" = CASE
  WHEN expense."paidBy" <> 'AGENT' THEN 'NOT_REQUIRED'::"ReimbursementStatus"
  WHEN COALESCE((
    SELECT SUM(allocation."allocatedAmount")
    FROM "ReimbursementAllocation" AS allocation
    WHERE allocation."expenseId" = expense."id"
  ), 0) >= expense."amount" - 0.01 THEN 'FULLY_REIMBURSED'::"ReimbursementStatus"
  WHEN COALESCE((
    SELECT SUM(allocation."allocatedAmount")
    FROM "ReimbursementAllocation" AS allocation
    WHERE allocation."expenseId" = expense."id"
  ), 0) > 0 THEN 'PARTIALLY_REIMBURSED'::"ReimbursementStatus"
  ELSE 'PENDING'::"ReimbursementStatus"
END;
