import express, { type Express } from 'express';
import type { Request, Response } from 'express';
import cors from 'cors';
import authHandler from './auth/index.js';
import couriersHandler from './couriers/index.js';
import dashboardHandler from './dashboard/index.js';
import expensesHandler from './expenses/index.js';
import giftCardsHandler from './gift-cards/index.js';
import jobsHandler from './jobs/index.js';
import reimbursementsHandler from './reimbursements/index.js';
import servicePaymentsHandler from './service-payments/index.js';
import settingsHandler from './settings/index.js';
import storesHandler from './stores/index.js';

const app: Express = express();

app.use(cors());
app.use(express.json());

// Helper function to wrap handlers
function wrapHandler(handler: any) {
  return async (req: Request, res: Response) => {
    try {
      // Parse query parameters
      const query: Record<string, string> = {};
      if (req.url.includes('?')) {
        const queryString = req.url.split('?')[1];
        new URLSearchParams(queryString).forEach((value, key) => {
          query[key] = value;
        });
      }

      const mockReq = {
        method: req.method,
        url: req.url,
        query,
        body: req.body,
        headers: req.headers,
        cookies: req.cookies || {},
      };

      const mockRes = {
        status: (code: number) => {
          res.status(code);
          return {
            json: (data: any) => {
              res.json(data);
            },
          };
        },
        setHeader: (name: string, value: string) => {
          res.setHeader(name, value);
        },
      };

      await handler(mockReq, mockRes);
    } catch (error: any) {
      console.error('API Error:', error);
      res.status(500).json({ error: error.message || 'Internal server error' });
    }
  };
}

// Register routes
app.all('/api/auth', wrapHandler(authHandler));
app.all('/api/couriers', wrapHandler(couriersHandler));
app.all('/api/dashboard', wrapHandler(dashboardHandler));
app.all('/api/expenses', wrapHandler(expensesHandler));
app.all('/api/gift-cards', wrapHandler(giftCardsHandler));
app.all('/api/jobs', wrapHandler(jobsHandler));
app.all('/api/reimbursements', wrapHandler(reimbursementsHandler));
app.all('/api/service-payments', wrapHandler(servicePaymentsHandler));
app.all('/api/settings', wrapHandler(settingsHandler));
app.all('/api/stores', wrapHandler(storesHandler));

export default app;


