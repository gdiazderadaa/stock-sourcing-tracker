# Project Guide

## Important Guidelines

**After any code change, verify the build passes:**
```bash
npm run build
```
This ensures there are no TypeScript compilation errors before proceeding with further changes.

## Vercel Deployment

The project uses individual Vercel serverless functions for each API endpoint:

**Architecture:**
- Individual TypeScript files in `api/` directory (e.g., `api/auth.ts`, `api/dashboard.ts`)
- Each file exports a default handler function
- Vercel compiles TypeScript automatically and deploys each file as a serverless function
- Shared utilities in `api-lib/` directory

**Build Process:**
1. `npx prisma generate` - Regenerates Prisma Client (required for Vercel)
2. TypeScript compilation with `tsc -b`
3. Frontend build with Vite

**Vercel Configuration:**
- Build command: `npx prisma generate && npm run build`
- Output directory: `dist`
- Vercel auto-detects TypeScript files in `api/` as serverless functions
- `prisma generate` in build command ensures Prisma Client is regenerated despite Vercel's dependency caching

**API Routes:**
1. `/api/auth` - Authentication (login and logout via query params)
2. `/api/couriers` - Courier management
3. `/api/dashboard` - Dashboard metrics
4. `/api/expenses` - Expense management (GET/PUT via query params for individual expenses)
5. `/api/gift-cards` - Gift card management
6. `/api/jobs` - Job management (GET/PUT/DELETE via query params for individual jobs)
7. `/api/reimbursements` - Reimbursement management
8. `/api/service-payments` - Service payment management
9. `/api/settings` - Settings management
10. `/api/stores` - Store management

## Development

To run the application locally, you need to run both the API server and the frontend client:

### Terminal 1 - API Server
```bash
npm run dev
```
This starts the API server at http://localhost:3001

### Terminal 2 - Frontend Client
```bash
npm run dev:client
```
This starts the Vite dev server at http://localhost:5173 with proxy to the API

The Vite config proxies all `/api` requests to the API server at localhost:3001.

## Authentication

The application uses a simplified authentication system suitable for single-user applications:

- Login endpoint (`/api/auth`) validates credentials against the database and returns a token
- Token is stored in localStorage
- All API requests include the token in the Authorization header
- Authentication check (`/api/auth?action=check`) verifies a token is present
- Session validation in API routes uses a simple token check (no database session storage)

The User model exists in the database for credential validation, but sessions are not stored.

## Build Verification

Before deploying to Vercel, always run the build command locally to catch TypeScript errors:

```bash
npm run build
```

This command:
1. Runs TypeScript compilation with strict type checking (`tsc -b`)
2. Builds the production bundle with Vite (`vite build`)
3. Outputs to the `dist` directory

## Testing the Build Locally

To preview the production build locally:
```bash
npm run build
npm run preview
```

## Common Build Issues

The project uses strict TypeScript configuration with `verbatimModuleSyntax` enabled. When importing types, use:
- `import type { TypeName } from './types'` for type-only imports
- Separate type imports from value imports on different lines if needed

Example:
```typescript
import type { Job, Store } from '../types';
import type { Courier, Settings } from '../types';
import { ArrowLeft, Save } from 'lucide-react';
```

## Vercel Configuration

The `vercel.json` file configures:
- Build command: `npm run build`
- Output directory: `dist`
- Single serverless function at `api/index.js` (consolidated Express app)
- Runtime: nodejs20.x

### API Routes

All API routes are handled by the single Express app in `api/app.ts`:
1. `/api/auth` - Authentication (login and logout via query params)
2. `/api/couriers` - Courier management
3. `/api/dashboard` - Dashboard metrics
4. `/api/expenses` - Expense management (GET/PUT via query params for individual expenses)
5. `/api/gift-cards` - Gift card management
6. `/api/jobs` - Job management (GET/PUT/DELETE via query params for individual jobs)
7. `/api/reimbursements` - Reimbursement management
8. `/api/service-payments` - Service payment management
9. `/api/settings` - Settings management
10. `/api/stores` - Store management

The local build command matches the Vercel build command exactly, ensuring that any build error caught locally will also be caught in Vercel.
