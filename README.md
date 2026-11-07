# Stock Sourcing Tracker

A lightweight, responsive web application for managing stock sourcing jobs for a sneaker reseller. Built with React, TypeScript, Vite, Tailwind CSS, and PostgreSQL via Prisma.

## Features

- **Job Management**: Create, track, and manage sourcing jobs from purchase to completion
- **Financial Tracking**: Separate tracking of purchase expenses, shipping expenses, and service fees
- **Reimbursement System**: Record reimbursements with flexible allocations across multiple jobs
- **Dashboard**: Overview of metrics, recent activity, and items requiring attention
- **Mobile-First Design**: Responsive layout with sidebar navigation on desktop and bottom navigation on mobile
- **Secure Authentication**: Session-based authentication for single-user access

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
stock-sourcing-tracker/
├── api/                    # Serverless API routes
│   ├── auth/              # Authentication endpoints
│   ├── jobs/              # Job CRUD operations
│   ├── expenses/          # Expense management
│   ├── reimbursements/    # Reimbursement transactions
│   ├── settings/          # Application settings
│   └── lib/               # Shared backend utilities
├── prisma/
│   ├── schema.prisma      # Database schema
│   └── seed.ts            # Database seeding script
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
AUTH_SECRET=your-secret-key-here
APP_URL=http://localhost:5173
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=your-secure-password
```

### Environment Variable Descriptions

- `DATABASE_URL`: PostgreSQL connection string with SSL enabled (required for Aiven)
- `AUTH_SECRET`: Secret key for session token generation (use a strong random string)
- `APP_URL`: Application URL (update for production)
- `ADMIN_EMAIL`: Email for the admin user (created during seeding)
- `ADMIN_PASSWORD`: Password for the admin user (created during seeding)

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

```bash
npm run prisma:migrate
```

This will create the database schema based on `prisma/schema.prisma`.

### 5. Seed the Database

```bash
npm run prisma:seed
```

This creates:
- Default admin user (email/password from env vars)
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

- **users**: Single admin user
- **sessions**: Session management for authentication
- **settings**: Application-wide settings (default service fee, currency)
- **stores**: Preferred retail stores
- **couriers**: Preferred shipping couriers
- **jobs**: Main sourcing job records
- **expenses**: Purchase and shipping expenses
- **gift_cards**: Gift card funding details
- **service_payments**: Service fee payments received
- **reimbursements**: Reimbursement transactions
- **reimbursement_allocations**: Links reimbursements to expenses

### Key Relationships

- Each job has one store and optionally one courier
- Each job can have multiple expenses (purchase and shipping)
- Each job can have multiple gift cards
- Each job can have multiple service payments
- Each reimbursement can allocate to multiple expenses
- Each expense can receive allocations from multiple reimbursements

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
- `AUTH_SECRET`: Your auth secret key
- `APP_URL`: Your production URL (e.g., `https://your-app.vercel.app`)
- `ADMIN_EMAIL`: Admin email
- `ADMIN_PASSWORD`: Admin password

### 4. Deploy to Vercel

```bash
vercel --prod
```

### 5. Run Database Migrations in Production

Since serverless functions cannot run migrations on startup, you need to run migrations manually:

#### Option A: Using Vercel CLI

```bash
vercel env pull .env
npx prisma migrate deploy
```

#### Option B: Using Prisma Migrate Directly

Set the `DATABASE_URL` environment variable and run:

```bash
DATABASE_URL="your-production-url" npx prisma migrate deploy
```

#### Option C: Using Vercel Postgres (Alternative)

If you prefer using Vercel's managed PostgreSQL instead of Aiven:

1. Create a Vercel Postgres database
2. Add the `POSTGRES_URL` environment variable from Vercel
3. Update `prisma/schema.prisma` to use the Vercel connection
4. Run migrations as above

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

## Production Database Migration Workflow

When you need to update the database schema:

1. **Update `prisma/schema.prisma`** with your changes
2. **Create a migration locally**:
   ```bash
   npm run prisma:migrate -- --name your-migration-name
   ```
3. **Test the migration** locally with your development database
4. **Deploy the application code** to Vercel
5. **Run the migration in production**:
   ```bash
   DATABASE_URL="your-production-url" npx prisma migrate deploy
   ```

**Important**: Always test migrations locally before running in production.

## Troubleshooting

### Database Connection Issues

- Ensure `DATABASE_URL` includes `?sslmode=require` for Aiven
- Check that your Aiven service allows connections from your IP
- Verify the database credentials are correct

### Authentication Issues

- Clear your browser cookies if session issues occur
- Verify `AUTH_SECRET` is set consistently across environments
- Check that session cookies are being set (HTTP-only, secure in production)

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
2. Create migration: `npm run prisma:migrate`
3. Update TypeScript types in `src/types/index.ts`
4. Create API routes in `api/`
5. Create/update frontend components in `src/`
6. Test locally
7. Deploy and run migrations in production

### Viewing Database

Use Prisma Studio to view and edit your database:

```bash
npm run prisma:studio
```

## Security Considerations

- Never commit `.env` files or secrets to version control
- Use strong, unique `AUTH_SECRET` values
- Enable SSL for all database connections
- Keep dependencies updated: `npm audit fix`
- Review Vercel security headers if needed

## License

This project is for personal use only.

## Support

For issues related to:
- **Aiven**: [Aiven Support](https://aiven.io/support)
- **Vercel**: [Vercel Documentation](https://vercel.com/docs)
- **Prisma**: [Prisma Documentation](https://www.prisma.io/docs)
- **React/Vite**: [React Docs](https://react.dev), [Vite Docs](https://vite.dev)
