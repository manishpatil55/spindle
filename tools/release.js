// Makes a new version: npm run release -- patch   (or minor, major, or a number such as 1.2.0)
// It runs the tests, tags and pushes the version, which makes GitHub build the Windows and Linux
// files, and then points Homebrew at it. It needs a repository called homebrew-tap.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const OWNER = 'https://github.com/manishpatil55', ROOT = fileURLToPath(new URL('..', import.meta.url));
const source = (version) => `${OWNER}/spindle/archive/refs/tags/v${version}.tar.gz`;

export function formula(version, sha256, url = source(version)) {
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error('That is not a SHA-256.');
  return readFileSync(new URL('./spindle.rb', import.meta.url), 'utf8').replace('@url@', url).replace('@sha256@', sha256);
}

export function nextVersion(now, step) {
  const parts = now.split('.').map(Number), place = ['major', 'minor', 'patch'].indexOf(step);
  if (place >= 0) return parts.map((n, i) => (i < place ? n : i === place ? n + 1 : 0)).join('.');
  if (!/^\d+\.\d+\.\d+$/.test(step ?? '')) throw new Error('Say patch, minor, major, or a number such as 1.2.0');
  const wanted = step.split('.').map(Number), first = wanted.findIndex((n, i) => n !== parts[i]);
  if (first < 0 || wanted[first] < parts[first]) throw new Error(`${step} is not newer than ${now}`);
  return step;
}

async function release(step) {
  const run = (command, words, cwd = ROOT) => execFileSync(command, words, { cwd, stdio: ['inherit', 'inherit', 'inherit'] });
  const ask = (command, words) => execFileSync(command, words, { cwd: ROOT, encoding: 'utf8' }).trim();
  if (ask('git', ['status', '--porcelain'])) throw new Error('Commit your changes first.');
  if (ask('git', ['branch', '--show-current']) !== 'main') throw new Error('Releases are made from main.');
  const published = ask('git', ['tag', '--list', 'v*']) !== '', { version } = JSON.parse(readFileSync(join(ROOT, 'package.json')));
  const next = !published && !step ? version : nextVersion(version, step); // the first one is whatever package.json says

  ask('git', ['ls-remote', `${OWNER}/homebrew-tap.git`]); // without it the release would stop half-way
  run('npm', ['test']);
  if (next !== version) {
    run('npm', ['version', next, '--no-git-tag-version']);
    run('git', ['commit', '-am', `Spindle ${next}`]);
  }
  run('git', ['tag', `v${next}`]);
  run('git', ['push', 'origin', 'main', `v${next}`]);

  const answer = await fetch(source(next));
  if (!answer.ok) throw new Error(`GitHub does not have v${next} yet (${answer.status}).`);
  const sha256 = createHash('sha256').update(Buffer.from(await answer.arrayBuffer())).digest('hex'), tap = mkdtempSync(join(tmpdir(), 'spindle-tap-'));
  try {
    run('git', ['clone', '--depth', '1', `${OWNER}/homebrew-tap.git`, tap]);
    mkdirSync(join(tap, 'Formula'), { recursive: true });
    writeFileSync(join(tap, 'Formula', 'spindle.rb'), formula(next, sha256));
    run('git', ['add', 'Formula/spindle.rb'], tap);
    run('git', ['commit', '-m', `spindle ${next}`], tap);
    run('git', ['push', 'origin', 'HEAD'], tap);
  } finally {
    rmSync(tap, { recursive: true, force: true });
  }
  console.log(`Spindle ${next} is out. Everyone gets it with: brew upgrade spindle`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await release(process.argv[2]).catch((error) => { console.error(error.message); process.exit(1); });
