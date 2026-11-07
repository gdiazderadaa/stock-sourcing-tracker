# Project Guide

## Build Verification

Before deploying to Vercel, always run the build command locally to catch TypeScript errors:

```bash
npm run build
```

This command:
1. Runs TypeScript compilation with strict type checking (`tsc -b`)
2. Builds the production bundle with Vite (`vite build`)
3. Outputs to the `dist` directory

## Development

Start the development server:
```bash
npm run dev
```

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
- SPA routing with rewrites for API routes
- Consolidated API routes to stay within Hobby plan limits (max 12 serverless functions)

### Serverless Functions (10 total, within Hobby limit)

The following Vercel serverless functions are deployed:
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

### Route Consolidation

To stay within the 12-function Hobby limit, routes are consolidated:
- `/api/auth/login` and `/api/auth/logout` → handled by `/api/auth` (logout via `?action=logout`)
- `/api/jobs/:id` → handled by `/api/jobs?id=:id`
- `/api/expenses/:id` → handled by `/api/expenses?id=:id`
- Helper library files moved from `api/lib/` to `api-lib/` to avoid being detected as functions

The local build command matches the Vercel build command exactly, ensuring that any build error caught locally will also be caught in Vercel.
