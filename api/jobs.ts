import { prisma } from '../api-lib/prisma.js';
import { getSessionFromRequest } from '../api-lib/auth.js';
import { z } from 'zod';

const shipmentBoxSchema = z.object({
  boxNumber: z.number().int().positive().optional(),
  trackingNumber: z.string().optional(),
  shippingCost: z.number().min(0).nullable().optional(),
  shippedAt: z.string().optional(),
});

const shipmentRegistrationSchema = z.object({
  shipmentDate: z.string().optional(),
  courierId: z.string().optional(),
  shippingPaidBy: z.enum(['AGENT', 'RESELLER']).optional(),
  boxes: z.array(shipmentBoxSchema).min(1),
});

const withShippingSummary = (job: any) => {
  const parcels = job.parcels || [];
  const expectedBoxes = job.boxesCount ?? Math.max(
    0,
    ...parcels.map((parcel: any) => parcel.boxNumber),
  );
  const pricedParcels = parcels.filter((parcel: any) => parcel.shippingCost !== null);
  const parcelTotal = pricedParcels.reduce(
    (total: number, parcel: any) => total + Number(parcel.shippingCost),
    0,
  );

  return {
    ...job,
    shippingCost: pricedParcels.length > 0 ? parcelTotal : job.shippingCost,
    shippingCostIsPartial: pricedParcels.length > 0 && pricedParcels.length < expectedBoxes,
    pricedBoxesCount: pricedParcels.length,
    shippedBoxesCount: parcels.filter((parcel: any) => parcel.shippedAt).length,
    expectedBoxes,
  };
};

const getExpenseReimbursementStatus = (expense: any) => {
  if (expense.paidBy !== 'AGENT') return 'NOT_REQUIRED';

  const reimbursed = (expense.reimbursementAllocations || []).reduce(
    (total: number, allocation: any) => total + Number(allocation.allocatedAmount),
    0,
  );
  const outstanding = Number(expense.amount) - reimbursed;

  if (outstanding <= 0.01) return 'FULLY_REIMBURSED';
  if (reimbursed > 0) return 'PARTIALLY_REIMBURSED';
  return 'PENDING';
};

const withExpenseReimbursementStatuses = (job: any) => ({
  ...job,
  expenses: job.expenses?.map((expense: any) => ({
    ...expense,
    reimbursementStatus: getExpenseReimbursementStatus(expense),
  })),
});

// Viewer (reseller) projection: hides internal financial fields
// (purchase amount, service fee, paidBy, gift cards) but keeps
// shipping/tracking data and the amounts that require action
// (outstanding service fee and reimbursement balances).
const toViewerJob = (job: any) => {
  const {
    giftCards: _giftCards,
    purchaseAmount: _purchaseAmount,
    purchasePaidBy: _purchasePaidBy,
    agreedServiceFee,
    shippingPaidBy: _shippingPaidBy,
    ...rest
  } = job;

  const servicePayments = (job.servicePayments || []).map((payment: any) => ({
    id: payment.id,
    jobId: payment.jobId,
    amount: payment.amount,
    paymentDate: payment.paymentDate,
    notes: payment.notes,
    createdAt: payment.createdAt,
  }));
  const totalServicePayments = servicePayments.reduce(
    (sum: number, payment: any) => sum + Number(payment.amount),
    0,
  );

  const expenses = (job.expenses || []).map((expense: any) => {
    const reimbursed = (expense.reimbursementAllocations || []).reduce(
      (total: number, allocation: any) => total + Number(allocation.allocatedAmount),
      0,
    );
    return {
      id: expense.id,
      jobId: expense.jobId,
      expenseType: expense.expenseType,
      amount: expense.amount,
      paymentDate: expense.paymentDate,
      createdAt: expense.createdAt,
      updatedAt: expense.updatedAt,
      reimbursementStatus: getExpenseReimbursementStatus(expense),
      outstandingAmount: Math.max(0, Number(expense.amount) - reimbursed),
    };
  });

  const totalReimbursements = (job.expenses || [])
    .filter((expense: any) => expense.paidBy === 'AGENT')
    .reduce(
      (total: number, expense: any) =>
        total +
        (expense.reimbursementAllocations || []).reduce(
          (sum: number, allocation: any) => sum + Number(allocation.allocatedAmount),
          0,
        ),
      0,
    );

  return {
    ...rest,
    expenses,
    servicePayments,
    giftCards: [],
    totalServicePayments,
    totalReimbursements,
    outstandingServiceFee: Number(agreedServiceFee ?? 0) - totalServicePayments,
  };
};

const jobSchema = z.object({
  purchaseDate: z.string(),
  storeId: z.string(),
  pairsCount: z.number().int().positive(),
  purchaseAmount: z.number().optional(),
  purchasePaidBy: z.enum(['AGENT', 'RESELLER']).optional(),
  purchaseIncident: z.boolean().default(false),
  purchaseIncidentNotes: z.string().optional(),
  preparationDate: z.string().optional(),
  boxesCount: z.number().int().positive().optional(),
  shipmentDate: z.string().optional(),
  courierId: z.string().optional(),
  shippingCost: z.number().optional(),
  shippingPaidBy: z.enum(['AGENT', 'RESELLER']).optional(),
  shippingIncident: z.boolean().default(false),
  shippingIncidentNotes: z.string().optional(),
  shipmentNotes: z.string().optional(),
  status: z.enum(['PURCHASED', 'PREPARING', 'PARTIALLY_SHIPPED', 'SHIPPED', 'COMPLETED']).default('PURCHASED'),
  agreedServiceFee: z.number(),
  generalNotes: z.string().optional(),
});

const jobUpdateSchema = z.object({
  purchaseDate: z.string().optional(),
  storeId: z.string().optional(),
  pairsCount: z.number().int().positive().optional(),
  purchaseAmount: z.number().optional(),
  purchasePaidBy: z.enum(['AGENT', 'RESELLER']).optional(),
  purchaseIncident: z.boolean().optional(),
  purchaseIncidentNotes: z.string().optional(),
  preparationDate: z.string().optional(),
  boxesCount: z.number().int().positive().optional(),
  shipmentDate: z.string().optional(),
  courierId: z.string().optional(),
  shippingCost: z.number().optional(),
  shippingPaidBy: z.enum(['AGENT', 'RESELLER']).optional(),
  shippingIncident: z.boolean().optional(),
  shippingIncidentNotes: z.string().optional(),
  shipmentNotes: z.string().optional(),
  status: z.enum(['PURCHASED', 'PREPARING', 'PARTIALLY_SHIPPED', 'SHIPPED', 'COMPLETED']).optional(),
  agreedServiceFee: z.number().optional(),
  generalNotes: z.string().optional(),
});

export default async function handler(req: any, res: any) {
  const user = await getSessionFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method !== 'GET' && user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const { id } = req.query;

  // Handle individual job operations if id is provided
  if (id) {
    if (req.method === 'GET') {
      try {
        console.log('GET /api/jobs - Fetching job with id:', id);
        const job = await prisma.job.findUnique({
          where: { id },
          include: {
            store: true,
            courier: true,
            parcels: { orderBy: { boxNumber: 'asc' } },
            expenses: {
              include: {
                reimbursementAllocations: {
                  include: {
                    reimbursement: true,
                  },
                },
              },
            },
            giftCards: true,
            servicePayments: true,
          },
        });

        if (!job) {
          return res.status(404).json({ error: 'Job not found' });
        }

        console.log('GET /api/jobs - Job found:', job.jobReference);
        const result = withExpenseReimbursementStatuses(withShippingSummary(job));
        return res.status(200).json(user.role === 'viewer' ? toViewerJob(result) : result);
      } catch (error) {
        console.error('Get job error:', error);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }

    if (req.method === 'PUT') {
      try {
        if (req.body?.shipmentRegistration !== undefined) {
          const registration = shipmentRegistrationSchema.parse(req.body.shipmentRegistration);
          const result = await prisma.$transaction(async (tx: any) => {
            const currentJob = await tx.job.findUnique({
              where: { id },
              include: { parcels: true },
            });
            if (!currentJob) return { error: 'Job not found' };

            const expectedBoxes = currentJob.boxesCount ?? Math.max(
              0,
              ...currentJob.parcels.map((parcel: any) => parcel.boxNumber),
            );
            if (!expectedBoxes) {
              return { error: 'Set the number of boxes in the preparation details before registering shipments' };
            }

            const shipmentDate = registration.shipmentDate
              ? new Date(registration.shipmentDate)
              : currentJob.shipmentDate ?? new Date();
            const courierId = registration.courierId ?? currentJob.courierId;
            if (!courierId) {
              return { error: 'Set the courier before registering shipments' };
            }

            const existingByBox = new Map<number, any>(
              currentJob.parcels.map((parcel: any) => [parcel.boxNumber, parcel] as [number, any]),
            );
            const usedBoxNumbers = new Set<number>();
            const nextFreeBoxNumber = () => {
              for (let boxNumber = 1; boxNumber <= expectedBoxes; boxNumber += 1) {
                if (usedBoxNumbers.has(boxNumber)) continue;
                const parcel = existingByBox.get(boxNumber);
                if (!parcel || !parcel.shippedAt) return boxNumber;
              }
              return null;
            };

            for (const box of registration.boxes) {
              let boxNumber: number;
              if (box.boxNumber !== undefined) {
                if (box.boxNumber > expectedBoxes) {
                  return { error: 'Box number exceeds the job box count' };
                }
                if (usedBoxNumbers.has(box.boxNumber)) {
                  return { error: 'Duplicate box number in shipment registration' };
                }
                boxNumber = box.boxNumber;
              } else {
                const freeBoxNumber = nextFreeBoxNumber();
                if (freeBoxNumber === null) {
                  return { error: 'All declared boxes are already registered as sent' };
                }
                boxNumber = freeBoxNumber;
              }
              usedBoxNumbers.add(boxNumber);

              const existingParcel: any = existingByBox.get(boxNumber);
              const trackingNumber = box.trackingNumber === undefined
                ? existingParcel?.trackingNumber ?? null
                : box.trackingNumber.trim() || null;
              const shippingCost = box.shippingCost === undefined
                ? existingParcel?.shippingCost ?? null
                : box.shippingCost;
              const shippedAt = box.shippedAt
                ? new Date(box.shippedAt)
                : existingParcel?.shippedAt ?? shipmentDate;
              const parcelData = {
                trackingNumber,
                shippingCost,
                shippedAt,
                ...(existingParcel?.trackingNumber !== trackingNumber
                  ? { trackingStatus: null, trackingUpdatedAt: null }
                  : {}),
              };

              if (existingParcel) {
                await tx.parcel.update({ where: { id: existingParcel.id }, data: parcelData });
              } else {
                await tx.parcel.create({
                  data: { jobId: id, boxNumber, ...parcelData },
                });
              }
            }

            const parcels = await tx.parcel.findMany({
              where: { jobId: id },
              orderBy: { boxNumber: 'asc' },
            });
            const shippedCount = parcels.filter((parcel: any) => parcel.shippedAt).length;
            const allBoxesShipped = expectedBoxes > 0
              && Array.from({ length: expectedBoxes }, (_, index) => index + 1)
                .every((boxNumber) => parcels.find((parcel: any) => parcel.boxNumber === boxNumber)?.shippedAt);
            const pricedParcels = parcels.filter((parcel: any) => parcel.shippingCost !== null);
            const parcelTotal = pricedParcels.reduce(
              (total: number, parcel: any) => total + Number(parcel.shippingCost),
              0,
            );
            const status = allBoxesShipped
              ? currentJob.status === 'COMPLETED' ? 'COMPLETED' : 'SHIPPED'
              : shippedCount > 0
                ? currentJob.status === 'COMPLETED' ? 'COMPLETED' : 'PARTIALLY_SHIPPED'
                : ['SHIPPED', 'PARTIALLY_SHIPPED', 'COMPLETED'].includes(currentJob.status)
                  ? 'PREPARING'
                  : currentJob.status;
            const shippingPaidBy = registration.shippingPaidBy ?? currentJob.shippingPaidBy;

            const existingShippingExpense = await tx.expense.findFirst({
              where: { jobId: id, expenseType: 'SHIPPING' },
              include: { reimbursementAllocations: true },
            });
            if (shippingPaidBy === 'AGENT' && parcelTotal > 0) {
              const expenseData = {
                amount: parcelTotal,
                paidBy: 'AGENT',
                paymentDate: shipmentDate,
              };
              if (existingShippingExpense) {
                await tx.expense.update({ where: { id: existingShippingExpense.id }, data: expenseData });
              } else {
                await tx.expense.create({
                  data: {
                    jobId: id,
                    expenseType: 'SHIPPING',
                    ...expenseData,
                    reimbursementStatus: 'PENDING',
                  },
                });
              }
            } else if (
              existingShippingExpense &&
              existingShippingExpense.paidBy === 'AGENT' &&
              existingShippingExpense.reimbursementAllocations.length === 0
            ) {
              await tx.expense.delete({ where: { id: existingShippingExpense.id } });
            }

            const updatedJob = await tx.job.update({
              where: { id },
              data: {
                status,
                shipmentDate,
                courierId,
                ...(registration.shippingPaidBy ? { shippingPaidBy: registration.shippingPaidBy } : {}),
                ...(pricedParcels.length ? { shippingCost: parcelTotal } : {}),
              },
              include: {
                store: true,
                courier: true,
                parcels: { orderBy: { boxNumber: 'asc' } },
                expenses: {
                  include: {
                    reimbursementAllocations: {
                      include: { reimbursement: true },
                    },
                  },
                },
                giftCards: true,
                servicePayments: true,
              },
            });

            return { job: updatedJob };
          });

          if (result.error === 'Job not found') {
            return res.status(404).json({ error: result.error });
          }
          if (result.error) {
            return res.status(400).json({ error: result.error });
          }
          return res.status(200).json(withExpenseReimbursementStatuses(withShippingSummary(result.job)));
        }

        const validated = jobUpdateSchema.parse(req.body);

        const updateData: any = { ...validated };
        if (validated.purchaseDate) updateData.purchaseDate = new Date(validated.purchaseDate);
        if (validated.preparationDate !== undefined) updateData.preparationDate = validated.preparationDate ? new Date(validated.preparationDate) : null;
        if (validated.shipmentDate !== undefined) updateData.shipmentDate = validated.shipmentDate ? new Date(validated.shipmentDate) : null;

        const job = await prisma.$transaction(async (tx: any) => {
          const currentJob = await tx.job.findUnique({
            where: { id },
            select: {
              boxesCount: true,
              status: true,
              purchaseAmount: true,
              purchasePaidBy: true,
              shippingCost: true,
              shippingPaidBy: true,
            },
          });
          if (!currentJob) return null;

          const updatedParcels = await tx.parcel.findMany({
            where: { jobId: id },
            orderBy: { boxNumber: 'asc' },
          });
          const expectedBoxes = updateData.boxesCount ?? currentJob.boxesCount ?? Math.max(
            0,
            ...updatedParcels.map((parcel: any) => parcel.boxNumber),
          );
          const allBoxesShipped = expectedBoxes > 0
            && Array.from({ length: expectedBoxes }, (_, index) => index + 1)
              .every((boxNumber) => updatedParcels.find((parcel: any) => parcel.boxNumber === boxNumber)?.shippedAt);
          if (updateData.status && ['SHIPPED', 'PARTIALLY_SHIPPED', 'COMPLETED'].includes(updateData.status) && !allBoxesShipped) {
            updateData.status = currentJob.status;
          }

          const updatedJob = await tx.job.update({
            where: { id },
            data: updateData,
            include: {
              store: true,
              courier: true,
              parcels: { orderBy: { boxNumber: 'asc' } },
              expenses: {
                include: {
                  reimbursementAllocations: {
                    include: { reimbursement: true },
                  },
                },
              },
              giftCards: true,
              servicePayments: true,
            },
          });

          // Check if we need to create, update, or remove the purchase expense
          const purchaseFieldsTouched = validated.purchasePaidBy !== undefined || validated.purchaseAmount !== undefined;
          if (purchaseFieldsTouched) {
            const purchasePaidBy = validated.purchasePaidBy ?? currentJob.purchasePaidBy;
            const purchaseAmount = validated.purchaseAmount ?? Number(currentJob.purchaseAmount ?? 0);
            const existingPurchaseExpense = await tx.expense.findFirst({
              where: {
                jobId: id,
                expenseType: 'PURCHASE',
              },
              include: { reimbursementAllocations: true },
            });

            if (purchasePaidBy === 'AGENT' && purchaseAmount > 0) {
              const paymentDate = validated.purchaseDate
                ? new Date(validated.purchaseDate)
                : existingPurchaseExpense?.paymentDate
                ? new Date(existingPurchaseExpense.paymentDate)
                : new Date();

              if (existingPurchaseExpense) {
                await tx.expense.update({
                  where: { id: existingPurchaseExpense.id },
                  data: {
                    amount: purchaseAmount,
                    paidBy: 'AGENT',
                    paymentDate,
                  },
                });
              } else {
                await tx.expense.create({
                  data: {
                    jobId: id,
                    expenseType: 'PURCHASE',
                    amount: purchaseAmount,
                    paidBy: 'AGENT',
                    paymentDate,
                    reimbursementStatus: 'PENDING',
                  },
                });
              }
            } else if (
              existingPurchaseExpense &&
              existingPurchaseExpense.paidBy === 'AGENT' &&
              existingPurchaseExpense.reimbursementAllocations.length === 0
            ) {
              await tx.expense.delete({ where: { id: existingPurchaseExpense.id } });
            }
          }

          // Check if we need to create, update, or remove the shipping expense
          const pricedParcels = updatedParcels.filter((parcel: any) => parcel.shippingCost !== null);
          const parcelTotal = pricedParcels.length > 0
            ? pricedParcels.reduce((total: number, parcel: any) => total + Number(parcel.shippingCost), 0)
            : undefined;
          const shippingPaidBy = validated.shippingPaidBy ?? currentJob.shippingPaidBy;
          const shippingAmount = parcelTotal ?? validated.shippingCost ?? Number(currentJob.shippingCost ?? 0);
          const shippingFieldsTouched = validated.shippingPaidBy !== undefined || validated.shippingCost !== undefined;
          if (shippingFieldsTouched) {
            const existingShippingExpense = await tx.expense.findFirst({
              where: {
                jobId: id,
                expenseType: 'SHIPPING',
              },
              include: { reimbursementAllocations: true },
            });

            if (shippingPaidBy === 'AGENT' && shippingAmount > 0) {
              const paymentDate = validated.shipmentDate
                ? new Date(validated.shipmentDate)
                : existingShippingExpense?.paymentDate
                ? new Date(existingShippingExpense.paymentDate)
                : new Date();

              if (existingShippingExpense) {
                await tx.expense.update({
                  where: { id: existingShippingExpense.id },
                  data: {
                    amount: shippingAmount,
                    paidBy: 'AGENT',
                    paymentDate,
                  },
                });
              } else {
                await tx.expense.create({
                  data: {
                    jobId: id,
                    expenseType: 'SHIPPING',
                    amount: shippingAmount,
                    paidBy: 'AGENT',
                    paymentDate,
                    reimbursementStatus: 'PENDING',
                  },
                });
              }
            } else if (
              existingShippingExpense &&
              existingShippingExpense.paidBy === 'AGENT' &&
              existingShippingExpense.reimbursementAllocations.length === 0
            ) {
              await tx.expense.delete({ where: { id: existingShippingExpense.id } });
            }
          }

          return updatedJob;
        });

        if (!job) {
          return res.status(404).json({ error: 'Job not found' });
        }
        return res.status(200).json(withExpenseReimbursementStatuses(withShippingSummary(job)));
      } catch (error) {
        console.error('Update job error:', error);
        if (error instanceof z.ZodError) {
          return res.status(400).json({ error: 'Validation error', details: error.issues });
        }
        return res.status(500).json({ error: 'Internal server error' });
      }
    }

    if (req.method === 'DELETE') {
      const { parcelId } = req.query;
      if (parcelId) {
        try {
          const result = await prisma.$transaction(async (tx: any) => {
            const currentJob = await tx.job.findUnique({
              where: { id },
              include: {
                parcels: true,
                expenses: { where: { expenseType: 'SHIPPING' }, include: { reimbursementAllocations: true } },
              },
            });
            if (!currentJob) return { error: 'Job not found' };
            const parcel = currentJob.parcels.find((item: any) => item.id === parcelId);
            if (!parcel) return { error: 'Box not found' };

            const remainingParcels = currentJob.parcels.filter((item: any) => item.id !== parcelId);
            const pricedParcels = remainingParcels.filter((item: any) => item.shippingCost !== null);
            const shippingTotal = pricedParcels.reduce(
              (total: number, item: any) => total + Number(item.shippingCost),
              0,
            );
            const shippingExpense = currentJob.expenses[0];
            const allocatedShipping = (shippingExpense?.reimbursementAllocations || []).reduce(
              (total: number, allocation: any) => total + Number(allocation.allocatedAmount),
              0,
            );

            if (
              shippingExpense?.paidBy === 'AGENT' &&
              allocatedShipping > (pricedParcels.length > 0 ? shippingTotal : 0) + 0.01
            ) {
              return { error: 'This box cannot be deleted because the remaining shipping cost is lower than the amount already reimbursed. Adjust the reimbursement first.' };
            }

            await tx.parcel.delete({ where: { id: parcelId } });

            const shippedCount = remainingParcels.filter((item: any) => item.shippedAt).length;
            const expectedBoxes = currentJob.boxesCount ?? Math.max(
              0,
              ...remainingParcels.map((item: any) => item.boxNumber),
            );
            const allBoxesShipped = expectedBoxes > 0
              && Array.from({ length: expectedBoxes }, (_, index) => index + 1)
                .every((boxNumber) => remainingParcels.find((item: any) => item.boxNumber === boxNumber)?.shippedAt);
            const status = currentJob.status === 'COMPLETED'
              ? 'COMPLETED'
              : allBoxesShipped
                ? 'SHIPPED'
                : shippedCount > 0
                  ? 'PARTIALLY_SHIPPED'
                  : ['SHIPPED', 'PARTIALLY_SHIPPED'].includes(currentJob.status)
                    ? 'PREPARING'
                    : currentJob.status;

            if (shippingExpense?.paidBy === 'AGENT') {
              if (pricedParcels.length > 0 && shippingTotal > 0) {
                await tx.expense.update({
                  where: { id: shippingExpense.id },
                  data: { amount: shippingTotal },
                });
              } else if (shippingExpense.reimbursementAllocations.length === 0) {
                await tx.expense.delete({ where: { id: shippingExpense.id } });
              }
            }

            const updatedJob = await tx.job.update({
              where: { id },
              data: {
                status,
                shippingCost: pricedParcels.length > 0 ? shippingTotal : null,
              },
              include: {
                store: true,
                courier: true,
                parcels: { orderBy: { boxNumber: 'asc' } },
                expenses: {
                  include: {
                    reimbursementAllocations: {
                      include: { reimbursement: true },
                    },
                  },
                },
                giftCards: true,
                servicePayments: true,
              },
            });
            return { job: updatedJob };
          });

          if (result.error === 'Job not found') return res.status(404).json({ error: result.error });
          if (result.error === 'Box not found') return res.status(404).json({ error: result.error });
          if (result.error) return res.status(409).json({ error: result.error });
          return res.status(200).json(withExpenseReimbursementStatuses(withShippingSummary(result.job)));
        } catch (error) {
          console.error('Delete parcel error:', error);
          return res.status(500).json({ error: 'Internal server error' });
        }
      }

      try {
        await prisma.job.delete({
          where: { id },
        });

        return res.status(200).json({ success: true });
      } catch (error) {
        console.error('Delete job error:', error);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }

    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Handle list and create operations
  if (req.method === 'GET') {
    try {
      const { status, search, startDate, endDate, courierId, minPurchaseAmount, maxPurchaseAmount, minServiceFee, maxServiceFee, hasIncidents } = req.query;

      const where: any = {};

      if (status) {
        where.status = status;
      }

      if (search) {
        where.OR = [
          { jobReference: { contains: search, mode: 'insensitive' } },
          { store: { name: { contains: search, mode: 'insensitive' } } },
        ];
      }

      if (startDate || endDate) {
        where.purchaseDate = {};
        if (startDate) where.purchaseDate.gte = new Date(startDate);
        if (endDate) where.purchaseDate.lte = new Date(endDate);
      }

      if (courierId) {
        where.courierId = courierId;
      }

      if (minPurchaseAmount || maxPurchaseAmount) {
        where.purchaseAmount = {};
        if (minPurchaseAmount) where.purchaseAmount.gte = Number(minPurchaseAmount);
        if (maxPurchaseAmount) where.purchaseAmount.lte = Number(maxPurchaseAmount);
      }

      if (minServiceFee || maxServiceFee) {
        where.agreedServiceFee = {};
        if (minServiceFee) where.agreedServiceFee.gte = Number(minServiceFee);
        if (maxServiceFee) where.agreedServiceFee.lte = Number(maxServiceFee);
      }

      if (hasIncidents === 'true') {
        where.OR = [
          { purchaseIncident: true },
          { shippingIncident: true },
        ];
      }

      const jobs = await prisma.job.findMany({
        where,
        include: {
          store: true,
          courier: true,
          parcels: { orderBy: { boxNumber: 'asc' } },
          expenses: {
            include: {
              reimbursementAllocations: true,
            },
          },
          giftCards: true,
          servicePayments: true,
        },
        orderBy: { purchaseDate: 'desc' },
      });

      // Calculate payment and reimbursement amounts for each job
      const jobsWithStatus = jobs.map((job: any) => {
        // Calculate total service payments received
        const totalServicePayments = job.servicePayments ? job.servicePayments.reduce((sum: number, sp: any) => sum + Number(sp.amount), 0) : 0;

        // Calculate total reimbursements received
        const agentExpenses = job.expenses ? job.expenses.filter((e: any) => e.paidBy === 'AGENT') : [];
        let totalReimbursements = 0;
        if (agentExpenses.length > 0) {
          agentExpenses.forEach((expense: any) => {
            if (expense.reimbursementAllocations && expense.reimbursementAllocations.length > 0) {
              expense.reimbursementAllocations.forEach((allocation: any) => {
                totalReimbursements += Number(allocation.allocatedAmount);
              });
            }
          });
        }

        return withExpenseReimbursementStatuses({
          ...withShippingSummary(job),
          totalServicePayments,
          totalReimbursements,
        });
      });

      const output = user.role === 'viewer' ? jobsWithStatus.map(toViewerJob) : jobsWithStatus;
      return res.status(200).json(output);
    } catch (error) {
      console.error('Get jobs error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const validated = jobSchema.parse(req.body);
      const jobFields = validated;
      if (['SHIPPED', 'PARTIALLY_SHIPPED', 'COMPLETED'].includes(validated.status)) {
        return res.status(400).json({ error: 'Register each box shipment before marking the job as shipped' });
      }

      // Generate job reference
      const lastJob = await prisma.job.findFirst({
        orderBy: { jobReference: 'desc' },
      });

      let nextNumber = 1;
      if (lastJob) {
        const match = lastJob.jobReference.match(/JOB-(\d+)/);
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }

      const jobReference = `JOB-${String(nextNumber).padStart(4, '0')}`;

      const job = await prisma.$transaction(async (tx: any) => {
        const newJob = await tx.job.create({
          data: {
            ...jobFields,
            purchaseDate: new Date(validated.purchaseDate),
            preparationDate: validated.preparationDate ? new Date(validated.preparationDate) : null,
            shipmentDate: validated.shipmentDate ? new Date(validated.shipmentDate) : null,
            jobReference,
          },
          include: {
            store: true,
            courier: true,
            parcels: { orderBy: { boxNumber: 'asc' } },
          },
        });

        // Auto-create expense for purchase if paid by AGENT
        if (validated.purchasePaidBy === 'AGENT' && validated.purchaseAmount) {
          await tx.expense.create({
            data: {
              jobId: newJob.id,
              expenseType: 'PURCHASE',
              amount: validated.purchaseAmount,
              paidBy: 'AGENT',
              paymentDate: new Date(validated.purchaseDate),
              reimbursementStatus: 'PENDING',
            },
          });
        }

        // Auto-create expense for shipping if paid by AGENT
        if (validated.shippingPaidBy === 'AGENT' && validated.shippingCost && validated.shippingCost > 0) {
          await tx.expense.create({
            data: {
              jobId: newJob.id,
              expenseType: 'SHIPPING',
              amount: validated.shippingCost,
              paidBy: 'AGENT',
              paymentDate: validated.shipmentDate ? new Date(validated.shipmentDate) : new Date(),
              reimbursementStatus: 'PENDING',
            },
          });
        }

        return newJob;
      });

      return res.status(201).json(withShippingSummary(job));
    } catch (error) {
      console.error('Create job error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Validation error', details: error.issues });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
