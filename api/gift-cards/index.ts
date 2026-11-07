import { prisma } from '../../api-lib/prisma.js';
import { getSessionFromRequest } from '../../api-lib/auth.js';
import { z } from 'zod';

const giftCardSchema = z.object({
  jobId: z.string(),
  amountReceived: z.number().positive(),
  amountUsed: z.number().positive(),
  receivedDate: z.string(),
  notes: z.string().optional(),
});

export default async function handler(req: any, res: any) {
  const user = await getSessionFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method === 'POST') {
    try {
      const validated = giftCardSchema.parse(req.body);

      const giftCard = await prisma.giftCard.create({
        data: {
          ...validated,
          receivedDate: new Date(validated.receivedDate),
        },
        include: {
          job: true,
        },
      });

      return res.status(201).json(giftCard);
    } catch (error) {
      console.error('Create gift card error:', error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: 'Validation error', details: error.issues });
      }
      return res.status(500).json({ error: 'Internal server error' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
