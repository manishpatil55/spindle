// Fills in the winget manifests for a release, ready for a pull request to microsoft/winget-pkgs:
//   node app/windows/winget.js 1.2.0 dist/spindle.exe dist/winget
// In place of the exe, its SHA-256 will do.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATES = fileURLToPath(new URL('./winget/', import.meta.url));

/** The manifests as {file name: text}. */
export function manifests(version, sha256) {
  if (!/^\d+(\.\d+){1,3}$/.test(version)) throw new Error(`${version} is not a version such as 1.2.0`);
  if (!/^[0-9a-f]{64}$/i.test(sha256)) throw new Error('That is not a SHA-256.');
  const fill = (text) => text.replaceAll('{version}', version).replaceAll('{sha256}', sha256.toUpperCase());
  return Object.fromEntries(readdirSync(TEMPLATES).filter((name) => name.endsWith('.yaml')).map((name) => [name, fill(readFileSync(join(TEMPLATES, name), 'utf8'))]));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [version, source, folder] = process.argv.slice(2);
  if (!folder) {
    console.error('node app/windows/winget.js <version> <spindle.exe or its SHA-256> <folder>');
    process.exit(1);
  }
  const sha256 = /^[0-9a-f]{64}$/i.test(source) ? source : createHash('sha256').update(readFileSync(source)).digest('hex');
  const out = join(folder, 'manifests', 'm', 'ManishPatil', 'Spindle', version);
  mkdirSync(out, { recursive: true });
  for (const [name, text] of Object.entries(manifests(version, sha256))) writeFileSync(join(out, name), text);
  console.log(out);
}
