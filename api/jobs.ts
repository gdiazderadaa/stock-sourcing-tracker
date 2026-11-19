import { prisma } from '../api-lib/prisma.js';
import { getSessionFromRequest } from '../api-lib/auth.js';
import { z } from 'zod';

const parcelSchema = z.object({
  boxNumber: z.number().int().positive(),
  trackingNumber: z.string().optional(),
  shippingCost: z.number().min(0).optional(),
});

const parcelShipmentSchema = z.object({
  boxNumber: z.number().int().positive(),
  trackingNumber: z.string().optional(),
  shippingCost: z.number().min(0).nullable().optional(),
});

const getParcelTotal = (parcels: Array<z.infer<typeof parcelSchema>>) => {
  const pricedParcels = parcels.filter((parcel) => parcel.shippingCost !== undefined);
  return pricedParcels.length > 0
    ? pricedParcels.reduce((total, parcel) => total + (parcel.shippingCost || 0), 0)
    : undefined;
};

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
  parcels: z.array(parcelSchema).optional(),
  shippingPaidBy: z.enum(['AGENT', 'RESELLER']).optional(),
  shippingIncident: z.boolean().default(false),
  shippingIncidentNotes: z.string().optional(),
  shipmentNotes: z.string().optional(),
  status: z.enum(['PURCHASED', 'PREPARING', 'SHIPPED', 'COMPLETED']).default('PURCHASED'),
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
  parcels: z.array(parcelSchema).optional(),
  shippingPaidBy: z.enum(['AGENT', 'RESELLER']).optional(),
  shippingIncident: z.boolean().optional(),
  shippingIncidentNotes: z.string().optional(),
  shipmentNotes: z.string().optional(),
  status: z.enum(['PURCHASED', 'PREPARING', 'SHIPPED', 'COMPLETED']).optional(),
  agreedServiceFee: z.number().optional(),
  generalNotes: z.string().optional(),
});

export default async function handler(req: any, res: any) {
  const user = await getSessionFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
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
        return res.status(200).json(withExpenseReimbursementStatuses(withShippingSummary(job)));
      } catch (error) {
        console.error('Get job error:', error);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }

    if (req.method === 'PUT') {
      try {
        if (req.body?.parcelShipment !== undefined) {
          const shipment = parcelShipmentSchema.parse(req.body.parcelShipment);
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
            if (!currentJob.courierId || !currentJob.shipmentDate) {
              return { error: 'Set the shipment date and courier before registering boxes' };
            }
            if (shipment.boxNumber > expectedBoxes) {
              return { error: 'Box number exceeds the job box count' };
            }

            const existingParcel = await tx.parcel.findUnique({
              where: { jobId_boxNumber: { jobId: id, boxNumber: shipment.boxNumber } },
            });
            const trackingNumber = shipment.trackingNumber === undefined
              ? existingParcel?.trackingNumber ?? null
              : shipment.trackingNumber.trim() || null;
            const parcelData = {
              trackingNumber,
              shippingCost: shipment.shippingCost === undefined
                ? existingParcel?.shippingCost ?? null
                : shipment.shippingCost,
              shippedAt: existingParcel?.shippedAt ?? new Date(),
              ...(existingParcel?.trackingNumber !== trackingNumber
                ? { trackingStatus: null, trackingUpdatedAt: null }
                : {}),
            };

            if (existingParcel) {
              await tx.parcel.update({ where: { id: existingParcel.id }, data: parcelData });
            } else {
              await tx.parcel.create({
                data: { jobId: id, boxNumber: shipment.boxNumber, ...parcelData },
              });
            }

            const parcels = await tx.parcel.findMany({
              where: { jobId: id },
              orderBy: { boxNumber: 'asc' },
            });
            const allBoxesShipped = expectedBoxes > 0
              && parcels.length === expectedBoxes
              && Array.from({ length: expectedBoxes }, (_, index) =>
                parcels.find((parcel: any) => parcel.boxNumber === index + 1)?.shippedAt,
              ).every(Boolean);
            const pricedParcels = parcels.filter((parcel: any) => parcel.shippingCost !== null);
            const parcelTotal = pricedParcels.reduce(
              (total: number, parcel: any) => total + Number(parcel.shippingCost),
              0,
            );
            const status = allBoxesShipped
              ? currentJob.status === 'COMPLETED' ? 'COMPLETED' : 'SHIPPED'
              : currentJob.status === 'SHIPPED' || currentJob.status === 'COMPLETED'
                ? 'PREPARING'
                : currentJob.status;
            const shipmentDate = currentJob.shipmentDate ?? new Date();

            if (
              currentJob.shippingPaidBy === 'AGENT'
              && expectedBoxes > 0
              && pricedParcels.length === expectedBoxes
              && parcelTotal > 0
            ) {
              const existingShippingExpense = await tx.expense.findFirst({
                where: { jobId: id, expenseType: 'SHIPPING' },
              });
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
            }

            const updatedJob = await tx.job.update({
              where: { id },
              data: {
                status,
                shipmentDate,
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

        const { parcels, ...jobFields } = validated;
        const updateData: any = { ...jobFields };
        if (validated.purchaseDate) updateData.purchaseDate = new Date(validated.purchaseDate);
        if (validated.preparationDate !== undefined) updateData.preparationDate = validated.preparationDate ? new Date(validated.preparationDate) : null;
        if (validated.shipmentDate !== undefined) updateData.shipmentDate = validated.shipmentDate ? new Date(validated.shipmentDate) : null;

        const job = await prisma.$transaction(async (tx: any) => {
          let parcelTotal: number | undefined;
          let allParcelCostsKnown = false;
          const currentJob = await tx.job.findUnique({
            where: { id },
            select: { boxesCount: true, status: true },
          });
          if (!currentJob) return null;

          if (parcels !== undefined) {
            const existingParcels = await tx.parcel.findMany({ where: { jobId: id } });
            const existingByBox = new Map(existingParcels.map((parcel: any) => [parcel.boxNumber, parcel]));
            const boxNumbers = parcels.map((parcel) => parcel.boxNumber);
            await tx.parcel.deleteMany({
              where: { jobId: id, boxNumber: { notIn: boxNumbers.length ? boxNumbers : [-1] } },
            });

            for (const parcel of parcels) {
              const existing: any = existingByBox.get(parcel.boxNumber);
              const trackingNumber = parcel.trackingNumber?.trim() || null;
              const shippingCost = parcel.shippingCost ?? null;
              if (existing) {
                const trackingChanged = existing.trackingNumber !== trackingNumber;
                await tx.parcel.update({
                  where: { id: existing.id },
                  data: {
                    trackingNumber,
                    shippingCost,
                    ...(trackingChanged ? { trackingStatus: null, trackingUpdatedAt: null } : {}),
                  },
                });
              } else {
                await tx.parcel.create({
                  data: { jobId: id, boxNumber: parcel.boxNumber, trackingNumber, shippingCost },
                });
              }
            }

            parcelTotal = getParcelTotal(parcels);
            allParcelCostsKnown = parcels.length > 0 && parcels.every((parcel) => parcel.shippingCost !== undefined);
            if (parcelTotal !== undefined) updateData.shippingCost = parcelTotal;
          }

          const updatedParcels = await tx.parcel.findMany({
            where: { jobId: id },
            orderBy: { boxNumber: 'asc' },
          });
          const expectedBoxes = updateData.boxesCount ?? currentJob.boxesCount ?? Math.max(
            0,
            ...updatedParcels.map((parcel: any) => parcel.boxNumber),
          );
          const allBoxesShipped = expectedBoxes > 0
            && updatedParcels.length === expectedBoxes
            && Array.from({ length: expectedBoxes }, (_, index) =>
              updatedParcels.find((parcel: any) => parcel.boxNumber === index + 1)?.shippedAt,
            ).every(Boolean);
          const requestedStatus = updateData.status ?? currentJob.status;
          if (!allBoxesShipped && (requestedStatus === 'SHIPPED' || requestedStatus === 'COMPLETED')) {
            updateData.status = currentJob.status === 'SHIPPED' || currentJob.status === 'COMPLETED'
              ? 'PREPARING'
              : currentJob.status;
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

          // Check if we need to create or update purchase expense
          if (validated.purchasePaidBy === 'AGENT' && validated.purchaseAmount) {
            const existingPurchaseExpense = await tx.expense.findFirst({
              where: {
                jobId: id,
                expenseType: 'PURCHASE',
              },
            });

            const paymentDate = validated.purchaseDate
              ? new Date(validated.purchaseDate)
              : existingPurchaseExpense?.paymentDate
              ? new Date(existingPurchaseExpense.paymentDate)
              : new Date();

            if (existingPurchaseExpense) {
              await tx.expense.update({
                where: { id: existingPurchaseExpense.id },
                data: {
                  amount: validated.purchaseAmount,
                  paidBy: 'AGENT',
                  paymentDate,
                },
              });
            } else {
              await tx.expense.create({
                data: {
                  jobId: id,
                  expenseType: 'PURCHASE',
                  amount: validated.purchaseAmount,
                  paidBy: 'AGENT',
                  paymentDate,
                  reimbursementStatus: 'PENDING',
                },
              });
            }
          }

          // Check if we need to create or update shipping expense
          if (validated.shippingPaidBy === 'AGENT' && allParcelCostsKnown && parcelTotal !== undefined && parcelTotal > 0) {
            const existingShippingExpense = await tx.expense.findFirst({
              where: {
                jobId: id,
                expenseType: 'SHIPPING',
              },
            });

            const paymentDate = validated.shipmentDate
              ? new Date(validated.shipmentDate)
              : existingShippingExpense?.paymentDate
              ? new Date(existingShippingExpense.paymentDate)
              : new Date();

            if (existingShippingExpense) {
              await tx.expense.update({
                where: { id: existingShippingExpense.id },
                data: {
                  amount: parcelTotal,
                  paidBy: 'AGENT',
                  paymentDate,
                },
              });
            } else {
              await tx.expense.create({
                data: {
                  jobId: id,
                  expenseType: 'SHIPPING',
                  amount: parcelTotal,
                  paidBy: 'AGENT',
                  paymentDate,
                  reimbursementStatus: 'PENDING',
                },
              });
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

      return res.status(200).json(jobsWithStatus);
    } catch (error) {
      console.error('Get jobs error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const validated = jobSchema.parse(req.body);
      const { parcels: submittedParcels, ...jobFields } = validated;
      const parcels: Array<z.infer<typeof parcelSchema>> = submittedParcels ?? Array.from(
        { length: validated.boxesCount || 0 },
        (_, index) => ({ boxNumber: index + 1 }),
      );
      if (validated.status === 'SHIPPED' || validated.status === 'COMPLETED') {
        return res.status(400).json({ error: 'Register each box shipment before marking the job as shipped' });
      }
      const parcelTotal = getParcelTotal(parcels);
      const allParcelCostsKnown = parcels.length > 0 && parcels.every((parcel) => parcel.shippingCost !== undefined);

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
            shippingCost: parcelTotal ?? validated.shippingCost,
            parcels: {
              create: parcels.map((parcel) => ({
                boxNumber: parcel.boxNumber,
                trackingNumber: parcel.trackingNumber?.trim() || null,
                shippingCost: parcel.shippingCost ?? null,
              })),
            },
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
        if (validated.shippingPaidBy === 'AGENT' && allParcelCostsKnown && parcelTotal !== undefined && parcelTotal > 0) {
          await tx.expense.create({
            data: {
              jobId: newJob.id,
              expenseType: 'SHIPPING',
              amount: parcelTotal,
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
