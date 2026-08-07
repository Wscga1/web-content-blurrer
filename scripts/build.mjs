import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';

const projectRoot = resolve(import.meta.dirname, '..');
const dist = resolve(projectRoot, 'dist');
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

async function bundleScript(entry, fileName, format, name) {
  await build({
    configFile: false,
    build: {
      outDir: dist,
      emptyOutDir: false,
      minify: 'esbuild',
      sourcemap: false,
      lib: { entry: resolve(projectRoot, entry), formats: [format], name, fileName: () => fileName },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
}

await bundleScript('src/content/content.ts', 'content.js', 'iife', 'WebContentBlurrer');
await bundleScript('src/background/service-worker.ts', 'service-worker.js', 'iife', 'WebContentBlurrerWorker');

await build({
  configFile: false,
  root: resolve(projectRoot, 'src'),
  build: {
    outDir: dist,
    emptyOutDir: false,
    minify: 'esbuild',
    rollupOptions: {
      input: {
        popup: resolve(projectRoot, 'src/popup.html'),
        options: resolve(projectRoot, 'src/options.html'),
        onboarding: resolve(projectRoot, 'src/onboarding.html'),
      },
    },
  },
});

await cp(resolve(projectRoot, 'src/content/content.css'), resolve(dist, 'content.css'));
await cp(resolve(projectRoot, 'public'), dist, { recursive: true });
const manifest = JSON.parse(await readFile(resolve(projectRoot, 'src/manifest.json'), 'utf8'));
manifest.version = JSON.parse(await readFile(resolve(projectRoot, 'package.json'), 'utf8')).version;
await writeFile(resolve(dist, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
