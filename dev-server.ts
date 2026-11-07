import 'dotenv/config';
import { createServer } from 'http';
import { pathToFileURL } from 'node:url';

const port = process.env.API_PORT || 3001;

const apiRoutes = [
  '/auth',
  '/couriers',
  '/dashboard',
  '/expenses',
  '/gift-cards',
  '/jobs',
  '/reimbursements',
  '/service-payments',
  '/settings',
  '/stores',
];

const handlers: Record<string, any> = {};

async function loadHandlers() {
  for (const route of apiRoutes) {
    const modulePath = pathToFileURL(`./api${route}/index.ts`).href;
    console.log(`Loading route: ${route}`);
    handlers[route] = (await import(modulePath)).default;
    console.log(`Handler loaded for: ${route}`);
  }
}

loadHandlers().then(() => {
  const server = createServer(async (req, res) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);

    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      res.writeHead(200);
      res.end();
      return;
    }

    // Parse body for POST/PUT requests
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });

    req.on('end', async () => {
      try {
        const url = new URL(req.url || '', `http://localhost:${port}`);
        const pathname = url.pathname;

        // Find matching route
        for (const route of apiRoutes) {
          if (pathname === `/api${route}` || pathname.startsWith(`/api${route}?`)) {
            const handler = handlers[route];
            if (handler) {
              const parsedBody = body ? JSON.parse(body) : {};
              const query: Record<string, string> = {};
              url.searchParams.forEach((value, key) => {
                query[key] = value;
              });

              const mockReq = {
                method: req.method,
                url: pathname,
                query,
                body: parsedBody,
                headers: req.headers,
                cookies: {},
              };

              const mockRes = {
                status: (code: number) => {
                  res.writeHead(code, { 'Content-Type': 'application/json' });
                  return {
                    json: (data: any) => {
                      res.end(JSON.stringify(data));
                    },
                  };
                },
                setHeader: (name: string, value: string) => {
                  res.setHeader(name, value);
                },
              };

              await handler(mockReq, mockRes);
              return;
            }
          }
        }

        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not found' }));
      } catch (error: any) {
        console.error('Error:', error);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: error.message || 'Internal server error' }));
      }
    });
  });

  server.listen(port, () => {
    console.log(`\n🚀 API Server running at http://localhost:${port}\n`);
  });

  // Keep the process alive
  process.on('SIGINT', () => {
    console.log('\nShutting down server...');
    server.close(() => {
      process.exit(0);
    });
  });

  setInterval(() => {}, 1000);
}).catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
