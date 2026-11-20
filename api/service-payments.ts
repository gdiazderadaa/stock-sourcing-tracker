import { prisma } from '../api-lib/prisma.js';
import { getSessionFromRequest } from '../api-lib/auth.js';
import { z } from 'zod';

const servicePaymentSchema = z.object({
  jobId: z.string(),
  amount: z.number().positive(),
  paymentDate: z.string(),
  notes: z.string().optional(),
});

export default async function handler(req: any, res: any) {
  const user = await getSessionFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method !== 'GET' && user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  if (req.method === 'GET') {
    try {
      const { startDate, endDate } = req.query;

      const dateFilter: any = {};
      if (startDate || endDate) {
        dateFilter.job = {};
        dateFilter.job.purchaseDate = {};
        if (startDate) dateFilter.job.purchaseDate.gte = new Date(startDate);
        if (endDate) dateFilter.job.purchaseDate.lte = new Date(endDate);
      }

      const servicePayments = await prisma.servicePayment.findMany({
        where: dateFilter,
        include: {
          job: {
            include: {
              store: true,
            },
          },
        },
        orderBy: { paymentDate: 'desc' },
      });

      const projected = user.role === 'viewer'
        ? servicePayments.map((payment: any) => ({
            ...payment,
            job: payment.job
              ? {
                  id: payment.job.id,
                  jobReference: payment.job.jobReference,
                  store: payment.job.store
                    ? { id: payment.job.store.id, name: payment.job.store.name }
                    : undefined,
                }
              : undefined,
          }))
        : servicePayments;

      return res.status(200).json(projected);
    } catch (error) {
      console.error('Get service payments error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const validated = servicePaymentSchema.parse(req.body);

      const payment = await prisma.servicePayment.create({
        data: {
          ...validated,
          paymentDate: new Date(validated.paymentDate),
        },
        include: {
          job: true,
        },
      });

      return res.status(201).json(payment);
    } catch (error) {
      console.error('Create service payment error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Validation error', details: error.issues });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
