import { prisma } from '../api-lib/prisma.js';
import { getSessionFromRequest } from '../api-lib/auth.js';
import { z } from 'zod';

const expenseSchema = z.object({
  jobId: z.string(),
  expenseType: z.enum(['PURCHASE', 'SHIPPING']),
  amount: z.number().positive(),
  paidBy: z.enum(['AGENT', 'RESELLER']),
  paymentDate: z.string().optional(),
  reimbursementStatus: z.enum(['NOT_REQUIRED', 'PENDING', 'PARTIALLY_REIMBURSED', 'FULLY_REIMBURSED']).default('NOT_REQUIRED'),
});

const expenseUpdateSchema = z.object({
  amount: z.number().positive().optional(),
  paidBy: z.enum(['AGENT', 'RESELLER']).optional(),
  paymentDate: z.string().optional(),
  reimbursementStatus: z.enum(['NOT_REQUIRED', 'PENDING', 'PARTIALLY_REIMBURSED', 'FULLY_REIMBURSED']).optional(),
});

export default async function handler(req: any, res: any) {
  const user = await getSessionFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const { id } = req.query;

  // Handle individual expense operations if id is provided
  if (id) {
    if (req.method === 'PUT') {
      try {
        const validated = expenseUpdateSchema.parse(req.body);

        const updateData: any = { ...validated };
        if (validated.paymentDate !== undefined) {
          updateData.paymentDate = validated.paymentDate ? new Date(validated.paymentDate) : null;
        }

        const expense = await prisma.expense.update({
          where: { id },
          data: updateData,
          include: {
            job: true,
          },
        });

        return res.status(200).json(expense);
      } catch (error) {
        console.error('Update expense error:', error);
        if (error instanceof z.ZodError) {
          return res.status(400).json({ error: 'Validation error', details: error.issues });
        }
        return res.status(500).json({ error: 'Internal server error' });
      }
    }

    if (req.method === 'DELETE') {
      try {
        const expense = await prisma.expense.findUnique({
          where: { id },
          include: { reimbursementAllocations: true },
        });

        if (!expense) {
          return res.status(404).json({ error: 'Expense not found' });
        }

        if (expense.reimbursementAllocations.length > 0) {
          return res.status(409).json({ error: 'Cannot delete an expense that has been reimbursed' });
        }

        await prisma.expense.delete({ where: { id } });

        return res.status(200).json({ success: true });
      } catch (error) {
        console.error('Delete expense error:', error);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }

    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Handle create operation
  if (req.method === 'POST') {
    try {
      const validated = expenseSchema.parse(req.body);

      const expense = await prisma.expense.create({
        data: {
          ...validated,
          paymentDate: validated.paymentDate ? new Date(validated.paymentDate) : null,
        },
        include: {
          job: true,
        },
      });

      return res.status(201).json(expense);
    } catch (error) {
      console.error('Create expense error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Validation error', details: error.issues });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
