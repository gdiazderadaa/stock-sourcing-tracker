import { prisma } from '../../api-lib/prisma.js';
import { getSessionFromRequest } from '../../api-lib/auth.js';
import { z } from 'zod';

const storeSchema = z.object({
  name: z.string().min(1),
  location: z.string().optional(),
  active: z.boolean().default(true),
});

export default async function handler(req: any, res: any) {
  const user = await getSessionFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method === 'GET') {
    try {
      const stores = await prisma.store.findMany({
        where: { active: true },
        orderBy: { name: 'asc' },
      });

      return res.status(200).json(stores);
    } catch (error) {
      console.error('Get stores error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'POST') {
    try {
      const validated = storeSchema.parse(req.body);

      const store = await prisma.store.create({
        data: validated,
      });

      return res.status(201).json(store);
    } catch (error) {
      console.error('Create store error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Validation error', details: error.issues });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
