import { prisma } from '../api-lib/prisma.js';
import { getSessionFromRequest } from '../api-lib/auth.js';
import { z } from 'zod';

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
  trackingNumber: z.string().optional(),
  shippingCost: z.number().optional(),
  shippingPaidBy: z.enum(['AGENT', 'RESELLER']).optional(),
  shippingIncident: z.boolean().default(false),
  shippingIncidentNotes: z.string().optional(),
  shipmentNotes: z.string().optional(),
  status: z.enum(['PURCHASED', 'PREPARING', 'READY_TO_SHIP', 'SHIPPED', 'COMPLETED']).default('PURCHASED'),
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
  trackingNumber: z.string().optional(),
  shippingCost: z.number().optional(),
  shippingPaidBy: z.enum(['AGENT', 'RESELLER']).optional(),
  shippingIncident: z.boolean().optional(),
  shippingIncidentNotes: z.string().optional(),
  shipmentNotes: z.string().optional(),
  status: z.enum(['PURCHASED', 'PREPARING', 'READY_TO_SHIP', 'SHIPPED', 'COMPLETED']).optional(),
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
        return res.status(200).json(job);
      } catch (error) {
        console.error('Get job error:', error);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }

    if (req.method === 'PUT') {
      try {
        const validated = jobUpdateSchema.parse(req.body);

        const updateData: any = { ...validated };
        if (validated.purchaseDate) updateData.purchaseDate = new Date(validated.purchaseDate);
        if (validated.preparationDate !== undefined) updateData.preparationDate = validated.preparationDate ? new Date(validated.preparationDate) : null;
        if (validated.shipmentDate !== undefined) updateData.shipmentDate = validated.shipmentDate ? new Date(validated.shipmentDate) : null;

        const job = await prisma.$transaction(async (tx: any) => {
          const updatedJob = await tx.job.update({
            where: { id },
            data: updateData,
            include: {
              store: true,
              courier: true,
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
                  reimbursementStatus: 'PENDING',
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
          if (validated.shippingPaidBy === 'AGENT' && validated.shippingCost) {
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
                  amount: validated.shippingCost,
                  paidBy: 'AGENT',
                  paymentDate,
                  reimbursementStatus: 'PENDING',
                },
              });
            } else {
              await tx.expense.create({
                data: {
                  jobId: id,
                  expenseType: 'SHIPPING',
                  amount: validated.shippingCost,
                  paidBy: 'AGENT',
                  paymentDate,
                  reimbursementStatus: 'PENDING',
                },
              });
            }
          }

          return updatedJob;
        });

        return res.status(200).json(job);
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

        return {
          ...job,
          totalServicePayments,
          totalReimbursements,
        };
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
            ...validated,
            purchaseDate: new Date(validated.purchaseDate),
            preparationDate: validated.preparationDate ? new Date(validated.preparationDate) : null,
            shipmentDate: validated.shipmentDate ? new Date(validated.shipmentDate) : null,
            jobReference,
          },
          include: {
            store: true,
            courier: true,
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
        if (validated.shippingPaidBy === 'AGENT' && validated.shippingCost) {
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

      return res.status(201).json(job);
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
