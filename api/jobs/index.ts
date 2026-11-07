import { prisma } from '../lib/prisma';
import { getSessionFromRequest } from '../lib/auth';
import { z } from 'zod';

const jobSchema = z.object({
  purchaseDate: z.string(),
  storeId: z.string(),
  storeLocation: z.string().optional(),
  pairsCount: z.number().int().positive(),
  purchaseIncident: z.boolean().default(false),
  purchaseIncidentNotes: z.string().optional(),
  preparationDate: z.string().optional(),
  boxesCount: z.number().int().positive().optional(),
  shipmentDate: z.string().optional(),
  courierId: z.string().optional(),
  trackingNumber: z.string().optional(),
  shippingCost: z.number().optional(),
  shippingIncident: z.boolean().default(false),
  shippingIncidentNotes: z.string().optional(),
  shipmentNotes: z.string().optional(),
  status: z.enum(['PURCHASED', 'PREPARING', 'READY_TO_SHIP', 'SHIPPED', 'COMPLETED']).default('PURCHASED'),
  agreedServiceFee: z.number(),
  generalNotes: z.string().optional(),
});

export default async function handler(req: any, res: any) {
  const user = await getSessionFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method === 'GET') {
    try {
      const { status, search, startDate, endDate } = req.query;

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

      const jobs = await prisma.job.findMany({
        where,
        include: {
          store: true,
          courier: true,
          expenses: true,
          giftCards: true,
          servicePayments: true,
        },
        orderBy: { purchaseDate: 'desc' },
      });

      return res.status(200).json(jobs);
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

      const job = await prisma.job.create({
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

      return res.status(201).json(job);
    } catch (error) {
      console.error('Create job error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Validation error', details: error.errors });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
