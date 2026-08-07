import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';

const projectRoot = resolve(import.meta.dirname, '..');
const release = resolve(projectRoot, 'release');
const { version } = JSON.parse(await readFile(resolve(projectRoot, 'package.json'), 'utf8'));
const archive = resolve(release, `web-content-blurrer-${version}.zip`);
await mkdir(release, { recursive: true });
await rm(archive, { force: true });
execFileSync('zip', ['-qr', archive, '.'], { cwd: resolve(projectRoot, 'dist') });
console.log(archive);
