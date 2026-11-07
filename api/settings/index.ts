import { prisma } from '../../api-lib/prisma.js';
import { getSessionFromRequest } from '../../api-lib/auth.js';
import { z } from 'zod';

const settingsSchema = z.object({
  defaultServiceFee: z.number().positive(),
  currency: z.string().default('GBP'),
});

export default async function handler(req: any, res: any) {
  const user = await getSessionFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method === 'GET') {
    try {
      let settings = await prisma.settings.findFirst();

      if (!settings) {
        settings = await prisma.settings.create({
          data: {
            defaultServiceFee: 10,
            currency: 'GBP',
          },
        });
      }

      return res.status(200).json(settings);
    } catch (error) {
      console.error('Get settings error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  if (req.method === 'PUT') {
    try {
      const validated = settingsSchema.parse(req.body);

      let settings = await prisma.settings.findFirst();

      if (settings) {
        settings = await prisma.settings.update({
          where: { id: settings.id },
          data: validated,
        });
      } else {
        settings = await prisma.settings.create({
          data: validated,
        });
      }

      return res.status(200).json(settings);
    } catch (error) {
      console.error('Update settings error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Validation error', details: error.issues });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
