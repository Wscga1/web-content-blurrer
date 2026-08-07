import { execFileSync } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';

const projectRoot = resolve(import.meta.dirname, '..');
const release = resolve(projectRoot, 'release');
const archive = resolve(release, 'web-content-blurrer-1.0.0.zip');
await mkdir(release, { recursive: true });
await rm(archive, { force: true });
execFileSync('zip', ['-qr', archive, '.'], { cwd: resolve(projectRoot, 'dist') });
console.log(archive);
