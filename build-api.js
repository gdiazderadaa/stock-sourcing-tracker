import { build } from 'esbuild';
import { copyFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';

const outDir = 'dist/api';

// Create output directory
if (!existsSync(outDir)) {
  mkdirSync(outDir, { recursive: true });
}

// Build api/index.ts
try {
  await build({
    entryPoints: ['api/index.ts'],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    outfile: join(outDir, 'index.js'),
    external: ['@prisma/client', 'pg', 'postgres'],
    logLevel: 'info',
  });
  console.log('API built successfully');
} catch (error) {
  console.error('Build failed:', error);
  process.exit(1);
}
