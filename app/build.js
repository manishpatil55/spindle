// Makes the app into a single file that needs nothing installed:
//   node app/build.js bun-windows-x64 dist/spindle.exe
// Any system can build for any other. Run `npm ci` first.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUN = '1.4.5';
export const TARGETS = ['bun-windows-x64', 'bun-linux-x64', 'bun-linux-arm64', 'bun-darwin-arm64']; // the last one is for trying a build on a Mac
const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Every file the app needs, in base64, by its path in the repository. */
export function pack(root = ROOT) {
  const inside = (folder, like) => readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    if (entry.name.startsWith('.')) return [];
    return entry.isDirectory() ? inside(path, like) : like.test(entry.name) ? [path] : [];
  });
  const paths = ['package.json', ...inside('src/fonts', /\.ttf$/), ...inside('src/covers', /\.png$/), ...inside('public', /./), 'app/windows/reader.ps1', ...inside('app/linux', /\.js$/)];
  return Object.fromEntries(paths.map((path) => [path, readFileSync(join(root, path)).toString('base64')]));
}

export function build(target, outfile) {
  if (!TARGETS.includes(target)) throw new Error(`Choose one of ${TARGETS.join(', ')}`);
  mkdirSync(join(ROOT, 'node_modules'), { recursive: true });
  // In here because bun wants everything on one drive, and git ignores it.
  const work = mkdtempSync(join(ROOT, 'node_modules', '.spindle-'));
  try {
    const cli = JSON.stringify(join(ROOT, 'app', 'cli.js').replaceAll('\\', '/'));
    writeFileSync(join(work, 'assets.js'), `globalThis.SPINDLE_ASSETS = ${JSON.stringify(pack())};\n`);
    writeFileSync(join(work, 'entry.js'), `import './assets.js';\nimport ${cli};\n`);
    mkdirSync(dirname(resolve(outfile)), { recursive: true });
    // An icon and a title would need the build to run on Windows, and hiding the console would
    // hide what `spindle now` says. The .env and bunfig of whatever folder it runs in are not ours.
    npx(`bun@${BUN}`, 'build', '--compile', `--target=${target}`, '--no-compile-autoload-dotenv', '--no-compile-autoload-bunfig', `--outfile=${resolve(outfile)}`, join(work, 'entry.js'));
  } finally { rmSync(work, { recursive: true, force: true }); }
}

/** Runs npx without a shell. On Windows npx is a batch file, which needs one, so run what is in it. */
function npx(...args) {
  const script = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npx-cli.js');
  const [command, ...first] = existsSync(script) ? [process.execPath, script] : ['npx'];
  execFileSync(command, [...first, '--yes', ...args], { stdio: 'inherit', cwd: ROOT });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [target, outfile] = process.argv.slice(2);
  if (!target || !outfile) {
    console.error(`node app/build.js <target> <outfile>\nTargets: ${TARGETS.join(', ')}`);
    process.exit(1);
  }
  build(target, outfile);
}
