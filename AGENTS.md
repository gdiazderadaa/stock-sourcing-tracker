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

The local build command matches the Vercel build command exactly, ensuring that any build error caught locally will also be caught in Vercel.
