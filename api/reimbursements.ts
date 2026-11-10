import { prisma } from '../api-lib/prisma.js';
import { getSessionFromRequest } from '../api-lib/auth.js';
import { z } from 'zod';

const reimbursementSchema = z.object({
  totalAmount: z.number().positive(),
  paymentDate: z.string(),
  paymentMethod: z.string().optional(),
  reference: z.string().optional(),
  notes: z.string().optional(),
  allocations: z.array(z.object({
    expenseId: z.string(),
    allocatedAmount: z.number().positive(),
  })),
});

export default async function handler(req: any, res: any) {
  const user = await getSessionFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method === 'GET') {
    try {
      const { startDate, endDate } = req.query;

      let reimbursements;

      if (startDate || endDate) {
        const dateFilter: any = {};
        if (startDate || endDate) {
          dateFilter.purchaseDate = {};
          if (startDate) dateFilter.purchaseDate.gte = new Date(startDate);
          if (endDate) dateFilter.purchaseDate.lte = new Date(endDate);
        }

        reimbursements = await prisma.reimbursement.findMany({
          where: {
            allocations: {
              some: {
                expense: {
                  job: dateFilter,
                },
              },
            },
          },
          include: {
            allocations: {
              include: {
                expense: {
                  include: {
                    job: true,
                  },
                },
              },
            },
          },
          orderBy: { paymentDate: 'desc' },
        });
      } else {
        reimbursements = await prisma.reimbursement.findMany({
          include: {
            allocations: {
              include: {
                expense: {
                  include: {
                    job: true,
                  },
                },
              },
            },
          },
          orderBy: { paymentDate: 'desc' },
        });
      }

      return res.status(200).json(reimbursements);
    } catch (error) {
      console.error('Get reimbursements error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const validated = reimbursementSchema.parse(req.body);

      // Validate allocations don't exceed expense amounts
      const expenseIds = validated.allocations.map(a => a.expenseId);
      const expenses = await prisma.expense.findMany({
        where: { id: { in: expenseIds } },
        include: {
          reimbursementAllocations: true,
        },
      });

      const expenseMap = new Map(expenses.map((e: any) => [e.id, e]));

      for (const allocation of validated.allocations) {
        const expense = expenseMap.get(allocation.expenseId);
        if (!expense) {
          return res.status(404).json({ error: `Expense ${allocation.expenseId} not found` });
        }

        const alreadyReimbursed = expense.reimbursementAllocations.reduce(
          (sum: number, a: any) => sum + Number(a.allocatedAmount),
          0
        );

        const outstanding = Number((expense as any).amount) - alreadyReimbursed;

        if (allocation.allocatedAmount > outstanding) {
          return res.status(400).json({ error: `Allocation for expense ${allocation.expenseId} exceeds outstanding amount` });
        }
      }

      // Validate total allocations match reimbursement amount
      const totalAllocated = validated.allocations.reduce(
        (sum, a) => sum + a.allocatedAmount,
        0
      );

      if (Math.abs(totalAllocated - validated.totalAmount) > 0.01) {
        return res.status(400).json({ error: 'Total allocations must match reimbursement amount' });
      }

      // Create reimbursement with allocations in a transaction
      const reimbursement = await prisma.$transaction(async (tx: any) => {
        const newReimbursement = await tx.reimbursement.create({
          data: {
            totalAmount: validated.totalAmount,
            paymentDate: new Date(validated.paymentDate),
            paymentMethod: validated.paymentMethod,
            reference: validated.reference,
            notes: validated.notes,
          },
        });

        await tx.reimbursementAllocation.createMany({
          data: validated.allocations.map(a => ({
            reimbursementId: newReimbursement.id,
            expenseId: a.expenseId,
            allocatedAmount: a.allocatedAmount,
          })),
        });

        // Update expense reimbursement statuses
        for (const allocation of validated.allocations) {
          const expense = expenseMap.get(allocation.expenseId);
          if (expense) {
            const alreadyReimbursed = expense.reimbursementAllocations.reduce(
              (sum: number, a: any) => sum + Number(a.allocatedAmount),
              0
            );

            const totalReimbursed = alreadyReimbursed + allocation.allocatedAmount;
            const expenseAmount = Number((expense as any).amount);

            let newStatus = 'PENDING';
            if (totalReimbursed >= expenseAmount - 0.01) {
              newStatus = 'FULLY_REIMBURSED';
            } else if (totalReimbursed > 0) {
              newStatus = 'PARTIALLY_REIMBURSED';
            }

            await tx.expense.update({
              where: { id: allocation.expenseId },
              data: { reimbursementStatus: newStatus as any },
            });
          }
        }

        return newReimbursement;
      });

      return res.status(201).json(reimbursement);
    } catch (error) {
      console.error('Create reimbursement error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Validation error', details: error.issues });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
