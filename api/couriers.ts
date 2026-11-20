import { prisma } from '../api-lib/prisma.js';
import { getSessionFromRequest } from '../api-lib/auth.js';
import { z } from 'zod';

const courierSchema = z.object({
  name: z.string().min(1),
  provider: z.enum(['ROYAL_MAIL', 'EVRI', 'OTHER']).default('OTHER'),
  active: z.boolean().default(true),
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
      const couriers = await prisma.courier.findMany({
        where: { active: true },
        orderBy: { name: 'asc' },
      });

      return res.status(200).json(couriers);
    } catch (error) {
      console.error('Get couriers error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const validated = courierSchema.parse(req.body);

      const courier = await prisma.courier.create({
        data: validated,
      });

      return res.status(201).json(courier);
    } catch (error) {
      console.error('Create courier error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Validation error', details: error.issues });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'PUT') {
    try {
      const { id } = req.query;
      if (!id || typeof id !== 'string') {
        return res.status(400).json({ error: 'Courier ID is required' });
      }

      const validated = courierSchema.parse(req.body);

      const courier = await prisma.courier.update({
        where: { id },
        data: validated,
      });

      return res.status(200).json(courier);
    } catch (error) {
      console.error('Update courier error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Validation error', details: error.issues });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const { id } = req.query;
      if (!id || typeof id !== 'string') {
        return res.status(400).json({ error: 'Courier ID is required' });
      }

      await prisma.courier.update({
        where: { id },
        data: { active: false },
      });

      return res.status(200).json({ success: true });
    } catch (error) {
      console.error('Delete courier error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
