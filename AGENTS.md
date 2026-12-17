# Project Guide

## Important Guidelines

**After any code change, verify the build passes:**
```bash
npm run build
```
This ensures there are no TypeScript compilation errors before proceeding with further changes.

**Keep project documentation current with every change:**
- Before finishing any implementation task, review both `README.md` and `AGENTS.md`.
- When a change affects behavior, architecture, data models, configuration, commands, workflows, deployment, or conventions, update both documents in the same task so they remain consistent.
- If a document is unaffected, leave it unchanged only after confirming it is still accurate; do not defer needed documentation to a later task.
- `AGENTS.md` is the authoritative guidance for coding agents; `README.md` is the contributor and operator guide. Avoid conflicting or duplicated instructions.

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
4. `/api/expenses` - Expense management (PUT/DELETE via query params for individual expenses)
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

The application uses environment-based credentials with two roles and HMAC-signed bearer tokens:

- `/api/auth` validates against `ADMIN_EMAIL`/`ADMIN_PASSWORD` (role `admin`) or `RESELLER_EMAIL`/`RESELLER_PASSWORD` (role `viewer`) and returns a signed token.
- Tokens are `base64url(payload).hmac-sha256` signed with `AUTH_SECRET` (falls back to `ADMIN_PASSWORD`), carry `{ email, role, exp }`, and expire after 30 days. See `api-lib/auth.ts`.
- `getSessionFromRequest` verifies the signature and returns `{ email, role }`; `requireAdmin` returns 401/403 for non-admin callers.
- The `viewer` (reseller) role is read-only: every non-GET endpoint rejects viewers with 403, and job/dashboard GET payloads are projected to hide internal financial fields (`purchaseAmount`, `agreedServiceFee`, `paidBy`, gift cards). Viewers still see tracking/shipping data, job stats, and actionable amounts (`outstandingServiceFee`, `outstandingReimbursements`, expense `outstandingAmount`, reimbursement statuses). Financial and Settings pages are admin-only in the UI (`AdminRoute` in `App.tsx`).
- Token is stored in localStorage and sent in the Authorization header. Authentication is not backed by database sessions; there are no `User`/`Session` models in the Prisma schema.

## Data Model

- `Job` is the sourcing record and shipment aggregate; `courierId` belongs to the job and is shared by every box in that shipment.
- `Parcel` represents one box and belongs to one `Job`. It owns that box's shipment registration date (`shippedAt`), optional `trackingNumber`, optional `shippingCost`, and tracking status fields.
- Keep courier/provider data on `Job`/`Courier`; do not duplicate it on `Parcel`.
- The shipment total is derived from parcel costs by the jobs API. Costs are optional; a total based on only some known costs is marked partial.
- The current UI links Royal Mail and Evri tracking numbers to the carrier websites when either the courier provider or courier name identifies that carrier. It does not poll either carrier API or synchronize tracking status automatically.
- Job statuses move from purchased to preparing to partially shipped, then shipped, then completed. Shipments are registered in batches from the job detail page (`shipmentRegistration` on `PUT /api/jobs`): the client sends a list of boxes (optionally with `boxNumber`; otherwise the server assigns the lowest unshipped box numbers up to `boxesCount`) with tracking number, optional cost, and optional `shippedAt` send date. The job becomes `PARTIALLY_SHIPPED` when some declared boxes are sent and `SHIPPED` once every box has `shippedAt`. `PARTIALLY_SHIPPED`/`SHIPPED` cannot be set manually through the job form.
- The SHIPPING expense is auto-created/updated as the sum of parcel `shippingCost` values (parcels without a cost, e.g. prepaid labels, are excluded) whenever `shippingPaidBy` resolves to `AGENT`; PURCHASE expenses work the same way via `purchasePaidBy`. When the resolved amount is zero or the payer is no longer `AGENT`, the auto-managed expense is deleted instead — but only if it has no `reimbursementAllocations`.
- Expenses can be deleted via `DELETE /api/expenses?id=`, but only when they have no reimbursement allocations; reimbursed expenses return 409 to protect reimbursement history. Reimbursement records themselves are still created manually when money is received.
- Parcel rows are created through shipment registration and can be deleted individually by admins via `DELETE /api/jobs?id=&parcelId=`; deletion recalculates job shipment status and shipping totals/auto-managed shipping expense. Block deletion with HTTP 409 if reducing the shipping expense would make its amount lower than already allocated reimbursements. The job create/update payloads do not accept a `parcels` array.
- Reimbursement allocations are the source of truth for expense reimbursement status. When displaying status, derive it from the allocated total rather than trusting a potentially stale stored status.

## Database Change Workflow

- The active baseline is `prisma/migrations/20261111150000_baseline/migration.sql`. It describes the current schema for new databases and is already marked applied on the existing application database.
- Do not edit or rerun the baseline for later schema changes. Create a new migration and commit its SQL with the schema change.
- The local `.env` currently points to the shared application database. Never run `prisma migrate dev` or `prisma db push` against that URL; use a dedicated development database for migration authoring and testing.
- After reviewing and testing a migration, back up the target database and apply pending migrations with `npx prisma migrate deploy` from a controlled environment whose `DATABASE_URL` is explicitly verified.
- Verify with `npx prisma migrate status`. Vercel builds generate Prisma Client but do not apply migrations automatically.
- The old initial SQL is archived under `prisma/migration-archive/` and is not an active migration.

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

`vercel.json` builds the frontend to `dist`. API handlers are separate TypeScript files in `api/`; shared server utilities live in `api-lib/`. The Vercel build generates Prisma Client and runs `npm run build`; database migrations are a separate, controlled deployment step.

`vercel.json` includes a catch-all rewrite (`/(.*)` → `/index.html`) so client-side routes such as `/jobs/:id` work on direct loads and refreshes. The rewrite applies after filesystem checks, so `/api/*` serverless functions are unaffected. Keep this rewrite in place if the SPA routing strategy changes.
