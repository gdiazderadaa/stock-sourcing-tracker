# Stock Sourcing Tracker

A lightweight, responsive web application for managing stock sourcing jobs for a sneaker reseller. Built with React, TypeScript, Vite, Tailwind CSS, and PostgreSQL via Prisma.

## Features

- **Job Management**: Create, track, and manage sourcing jobs from purchase to completion
- **Shipment Workflow**: Register shipments for one or more boxes at a time from the job detail page; each box keeps its own tracking number, optional cost, and send date. The job is marked partially shipped until every declared box is registered, then shipped
- **Financial Tracking**: Separate tracking of purchase expenses, shipping expenses, and service fees
- **Reimbursement System**: Record reimbursements with flexible allocations across multiple jobs
- **Dashboard**: Overview of metrics, recent activity, and items requiring attention
- **Mobile-First Design**: Responsive layout with sidebar navigation on desktop and bottom navigation on mobile
- **Authentication**: Role-based login (`admin` and read-only `viewer`/reseller) using environment credentials and a signed bearer token

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite
- **Styling**: Tailwind CSS
- **Backend**: Vercel Serverless Functions (API routes)
- **Database**: PostgreSQL (hosted on Aiven)
- **ORM**: Prisma
- **Validation**: Zod
- **Icons**: Lucide React

## Project Structure

```
├── api/                    # Individual Vercel API handlers
├── api-lib/                # Shared API utilities and Prisma client
├── prisma/
│   ├── schema.prisma       # Database schema
│   ├── migrations/         # Active, versioned migrations
│   └── seed.ts             # Database seeding script
├── src/
│   ├── components/        # React components
│   ├── lib/              # Frontend utilities
│   ├── pages/            # Page components
│   └── types/            # TypeScript types
└── public/               # Static assets
```

## Prerequisites

- Node.js 18+ and npm
- PostgreSQL database (Aiven recommended)
- Vercel account (for deployment)

## Environment Variables

Create a `.env` file in the project root:

```env
DATABASE_URL=postgresql://user:password@host:port/database?sslmode=require
APP_URL=http://localhost:5173
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=your-secure-password
RESELLER_EMAIL=reseller@example.com
RESELLER_PASSWORD=your-secure-password
AUTH_SECRET=your-random-secret
```

`DATABASE_URL` must be set to the intended database. In this workspace, the local `.env` points to the shared application database; do not use it for migration development.

`ADMIN_EMAIL`/`ADMIN_PASSWORD` and `RESELLER_EMAIL`/`RESELLER_PASSWORD` are checked by `/api/auth`, which assigns the `admin` or `viewer` role. `AUTH_SECRET` signs the bearer token (HMAC-SHA256, 30-day expiry); if unset it falls back to `ADMIN_PASSWORD`. The auth flow does not use Prisma `User`/`Session` tables.

The `viewer` role is read-only: all write endpoints return 403, and job payloads are projected server-side to hide internal financial fields (`purchaseAmount`, `agreedServiceFee`, `paidBy`, gift cards). Viewers keep access to tracking/shipping data, job stats, and actionable amounts (outstanding service fees and reimbursement balances). The Financial and Settings pages are admin-only.

## Aiven PostgreSQL Setup

### 1. Create Aiven Account

1. Sign up at [Aiven](https://aiven.io/)
2. Create a new project
3. Create a PostgreSQL service

### 2. Get Connection Details

From your Aiven PostgreSQL service:
- Go to the "Connection Information" tab
- Copy the connection URI in the format:
  ```
  postgresql://avnadmin:password@host:port/defaultdb?sslmode=require
  ```

### 3. Update Environment Variables

Add the connection string to your `.env` file as `DATABASE_URL`.

### 4. Configure Connection Pooling

The Prisma client is configured to reuse connections in serverless environments. The connection string from Aiven already includes connection pooling support.

## Local Development Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Set Up Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Edit `.env` with your actual values, especially the `DATABASE_URL` from Aiven.

### 3. Generate Prisma Client

```bash
npm run prisma:generate
```

### 4. Run Database Migrations

For a new or isolated database, apply the active baseline:

```bash
npx prisma migrate deploy
```

Do not run `prisma migrate dev` or `prisma db push` against the shared application database. The local `.env` may point to that database; use a dedicated development database when authoring migrations. See [Database Migration Workflow](#database-migration-workflow).

### 5. Seed the Database

```bash
npm run prisma:seed
```

This creates:
- Default settings
- Sample stores and couriers

### 6. Start Development Server

```bash
npm run dev
```

The application will be available at `http://localhost:5173`.

### 7. (Optional) Run API Server

The API routes are designed for Vercel serverless functions. For local development, you can use `vercel dev`:

```bash
npm install -g vercel
vercel dev
```

This will run both the frontend and API routes locally.

## Database Schema Overview

### Core Tables

- **settings**: Application-wide settings (default service fee, currency)
- **stores**: Preferred retail stores
- **couriers**: Preferred couriers with a provider (`ROYAL_MAIL`, `EVRI`, or `OTHER`)
- **jobs**: Main sourcing records and shipment-level details
- **parcels**: One row per box, with its shipment registration date, optional tracking number, tracking status, and optional shipping cost
- **expenses**: Purchase and shipping expenses
- **gift_cards**: Gift card funding details
- **service_payments**: Service fee payments received
- **reimbursements**: Reimbursement transactions
- **reimbursement_allocations**: Links reimbursements to expenses

### Key Relationships

- Each job has one store and optionally one courier; that courier applies to all of the job's parcels
- Each parcel belongs to one job and represents one box; admins can delete an individual box registration from the job's Shipping Details, which recalculates shipment status and shipping totals
- Parcel shipping costs are optional; the job's shipping total is calculated from known parcel costs and can be partial
- Tracking links open the Royal Mail or Evri website when the courier provider or courier name identifies that carrier; carrier statuses are not synchronized automatically
- Job statuses move from purchased to preparing to partially shipped, then shipped, then completed. A shipment registration can cover any number of the declared boxes; the job becomes partially shipped when some boxes are sent and shipped once every declared box is registered. Shipment date, courier, and notes are shared by all boxes, while tracking numbers, costs, and send dates belong to each box.
- When the agent pays for shipping (`shippingPaidBy = AGENT`), the SHIPPING expense is created or updated automatically as the sum of the registered parcel costs; parcels without a cost (e.g. prepaid labels) are excluded. The same applies to purchase expenses when `purchasePaidBy = AGENT`.
- If the automatic expense no longer applies (cost drops to zero or the payer is no longer the agent), it is deleted automatically as long as it has no reimbursement allocations. Expenses can also be deleted manually from the job detail page under the same condition: an expense that has received any reimbursement allocation cannot be deleted.
- Each job can have multiple expenses (purchase and shipping)
- Each job can have multiple gift cards
- Each job can have multiple service payments
- Each reimbursement can allocate to multiple expenses
- Each expense can receive allocations from multiple reimbursements
- Reimbursement status is derived from the expense's allocated reimbursement amounts; the allocations are the source of truth.

## Vercel Deployment

### 1. Prepare for Deployment

#### Build the Application

```bash
npm run build
```

This creates the `dist/` folder with the production build.

#### Generate Prisma Client for Production

```bash
npm run prisma:generate
```

### 2. Set Up Vercel Project

1. Install Vercel CLI (if not already installed):
   ```bash
   npm install -g vercel
   ```

2. Login to Vercel:
   ```bash
   vercel login
   ```

3. Initialize the project:
   ```bash
   vercel
   ```

Follow the prompts to set up your project.

### 3. Configure Environment Variables in Vercel

Add the following environment variables in your Vercel project settings:

- `DATABASE_URL`: Your Aiven PostgreSQL connection string
- `APP_URL`: Your production URL (e.g., `https://your-app.vercel.app`)
- `ADMIN_EMAIL`: Admin email
- `ADMIN_PASSWORD`: Admin password
- `RESELLER_EMAIL`: Reseller (viewer) email
- `RESELLER_PASSWORD`: Reseller (viewer) password
- `AUTH_SECRET`: Secret used to sign session tokens

### 4. Deploy to Vercel

```bash
vercel --prod
```

### 5. Run Database Migrations in Production

Migrations are not run by serverless functions or automatically by the Vercel build. After reviewing and backing up the target database, run from a controlled environment with its production `DATABASE_URL` explicitly verified:

```bash
npx prisma migrate deploy
```

Then verify the migration history:

```bash
npx prisma migrate status
```

### 6. Seed Production Database

After migration, seed the database with initial data:

```bash
DATABASE_URL="your-production-url" npm run prisma:seed
```

### 7. Verify Deployment

1. Visit your Vercel URL
2. Log in with the admin credentials
3. Verify all features work correctly

## Important Notes

### API Routes

The API routes in the `api/` directory are designed for Vercel serverless functions. They use the standard Vercel function signature `(req, res)` rather than Next.js style. When running locally with `vercel dev`, these will be automatically handled as serverless functions.

### Testing Locally with API Routes

To test the full application locally including API routes:

1. Install Vercel CLI: `npm install -g vercel`
2. Run: `vercel dev`
3. The application will be available at `http://localhost:3000`

For frontend-only development (without API routes), you can use:
```bash
npm run dev
```

Note: This will only serve the frontend. API routes will not work without `vercel dev`.

## Database Migration Workflow

The active baseline is `prisma/migrations/20261111150000_baseline/migration.sql`. It represents the current schema for new databases and is already marked as applied on the existing application database. Do not edit or rerun this baseline for later changes.

For each schema change:

1. Update `prisma/schema.prisma`.
2. Point `DATABASE_URL` to a dedicated development database, not the shared application database.
3. Create and test the migration:
   ```bash
   npx prisma migrate dev --name your-migration-name
   ```
4. Commit the generated migration SQL with the schema and application changes.
5. Back up the production database, verify its `DATABASE_URL`, and apply pending migrations:
   ```bash
   npx prisma migrate deploy
   ```
6. Confirm with `npx prisma migrate status`.

Never use `prisma db push` against the shared application database after adopting this workflow. The existing database has already been baselined; do not mark the baseline applied a second time.

## Troubleshooting

### Database Connection Issues

- Ensure `DATABASE_URL` includes `?sslmode=require` for Aiven
- Check that your Aiven service allows connections from your IP
- Verify the database credentials are correct

### Authentication Issues

- Confirm `ADMIN_EMAIL`/`ADMIN_PASSWORD` (or `RESELLER_EMAIL`/`RESELLER_PASSWORD` for the viewer account) match the deployment environment
- Tokens are HMAC-signed with `AUTH_SECRET` and expire after 30 days; changing the secret invalidates all sessions
- The client stores a bearer token in local storage; authentication is not backed by database sessions

### Build Errors

- Ensure all dependencies are installed: `npm install`
- Run TypeScript check: `npx tsc --noEmit`
- Clear Vite cache: `rm -rf node_modules/.vite`

### Vercel Deployment Issues

- Check environment variables are set in Vercel dashboard
- Verify the build command: `tsc -b && vite build`
- Check Vercel function logs for API errors

## Development Workflow

### Adding New Features

1. Update database schema in `prisma/schema.prisma`
2. Follow the [Database Migration Workflow](#database-migration-workflow) to create and apply the migration safely.
3. Update TypeScript types in `src/types/index.ts`
4. Create API routes in `api/`
5. Create/update frontend components in `src/`
6. Test locally
7. Review both `README.md` and `AGENTS.md`; update them in the same change if behavior, architecture, schema, configuration, commands, workflows, deployment, or conventions changed.
8. Deploy the application after the reviewed database migration is applied

### Viewing Database

Use Prisma Studio to view and edit your database:

```bash
npm run prisma:studio
```

## Security Considerations

- Never commit `.env` files or secrets to version control
- Session tokens are HMAC-signed and expire after 30 days, but they are not persisted or revocable server-side
- Enable SSL for all database connections
- Keep dependencies updated: `npm audit fix`
- Review Vercel security headers if needed

## Third-Party Components and Attribution

Stock Sourcing Tracker is an independently developed project. It uses third-party
open-source libraries and tools, including:

- React and React DOM
- React Router
- TypeScript
- Vite
- Tailwind CSS
- Prisma and Prisma Client
- Zod
- Lucide React
- bcrypt
- Express
- PostgreSQL

These projects are maintained by their respective authors and are not owned by
Stock Sourcing Tracker. Each third-party component remains subject to its own
licence, copyright notices, trademarks, and terms. The applicable licence
information is available from the respective project and package distributions.

References and links to Aiven, Vercel, Prisma, React, and Vite documentation are
provided for technical reference. Their names and trademarks belong to their
respective owners. Mention of a product or service does not imply affiliation
with or endorsement by its provider.

Any third-party assets included in this repository should retain their original
notices and attribution where required by their applicable licences.

## License

The original Stock Sourcing Tracker project code is licensed under the MIT
License. See the [LICENSE](LICENSE) file for the licence text. Third-party
components and assets are excluded from this grant and remain under their
respective licences.

## Support

For issues related to:
- **Aiven**: [Aiven Support](https://aiven.io/support)
- **Vercel**: [Vercel Documentation](https://vercel.com/docs)
- **Prisma**: [Prisma Documentation](https://www.prisma.io/docs)
- **React/Vite**: [React Docs](https://react.dev), [Vite Docs](https://vite.dev)
