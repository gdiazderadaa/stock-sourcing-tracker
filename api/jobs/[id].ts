import { prisma } from '../lib/prisma';
import { getSessionFromRequest } from '../lib/auth';
import { z } from 'zod';

const jobUpdateSchema = z.object({
  purchaseDate: z.string().optional(),
  storeId: z.string().optional(),
  storeLocation: z.string().optional(),
  pairsCount: z.number().int().positive().optional(),
  purchaseIncident: z.boolean().optional(),
  purchaseIncidentNotes: z.string().optional(),
  preparationDate: z.string().optional(),
  boxesCount: z.number().int().positive().optional(),
  shipmentDate: z.string().optional(),
  courierId: z.string().optional(),
  trackingNumber: z.string().optional(),
  shippingCost: z.number().optional(),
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

  if (req.method === 'GET') {
    try {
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
          reimbursementAllocations: {
            include: {
              reimbursement: true,
            },
          },
        },
      });

      if (!job) {
        return res.status(404).json({ error: 'Job not found' });
      }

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

      const job = await prisma.job.update({
        where: { id },
        data: updateData,
        include: {
          store: true,
          courier: true,
        },
      });

      return res.status(200).json(job);
    } catch (error) {
      console.error('Update job error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Validation error', details: error.errors });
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
