import { prisma } from '../lib/prisma';
import { getSessionFromRequest } from '../lib/auth';
import { z } from 'zod';

const expenseSchema = z.object({
  jobId: z.string(),
  expenseType: z.enum(['PURCHASE', 'SHIPPING']),
  amount: z.number().positive(),
  paidBy: z.enum(['AGENT', 'RESELLER', 'GIFT_CARD']),
  paymentDate: z.string().optional(),
  reimbursementStatus: z.enum(['NOT_REQUIRED', 'PENDING', 'PARTIALLY_REIMBURSED', 'FULLY_REIMBURSED']).default('NOT_REQUIRED'),
});

export default async function handler(req: any, res: any) {
  const user = await getSessionFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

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
        return res.status(400).json({ error: 'Validation error', details: error.errors });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
