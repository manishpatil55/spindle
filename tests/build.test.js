import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { build, pack } from '../app/build.js';
import { Files } from '../app/files.js';
import { scriptPath } from '../app/unpack.js';
import { manifests } from '../app/windows/winget.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));

test('packs everything the app reads', () => {
  const packed = pack(), names = Object.keys(packed);
  for (const name of ['package.json', 'public/index.html', 'app/windows/reader.ps1', 'app/linux/reader.js', 'app/linux/mpris.js']) assert.ok(names.includes(name), name);
  assert.ok(names.some((name) => /^src\/fonts\/.+\.ttf$/.test(name)) && names.some((name) => /^src\/covers\/.+\.png$/.test(name)));
  assert.ok(!names.some((name) => name.includes('\\') || name.includes('/.')));
  assert.deepEqual(Buffer.from(packed['package.json'], 'base64'), read('package.json'));
});
test('refuses unknown targets', () => assert.throws(() => build('bun-amiga', 'x'), /bun-windows-x64/));

test('scripts are real files, from source and from the single file', () => {
  assert.ok(existsSync(scriptPath('app/windows/reader.ps1')));
  const folder = mkdtempSync(join(tmpdir(), 'spindle-')), files = new Files(folder), script = 'app/linux/reader.js';
  globalThis.SPINDLE_ASSETS = pack();
  try {
    const path = scriptPath(script, files);
    assert.ok(path.startsWith(folder) && existsSync(join(path, '..', 'mpris.js')));
    writeFileSync(path, 'left by an older version');
    assert.deepEqual(readFileSync(scriptPath(script, files)), read(script));
    assert.throws(() => scriptPath('app/linux/other.js', files), /not in this build/);
  } finally {
    delete globalThis.SPINDLE_ASSETS;
    rmSync(folder, { recursive: true, force: true });
  }
});

// Windows PowerShell reads a file without a byte order mark in the local code page, and
// `irm | iex` chokes on one with it.
test('the PowerShell scripts are plain ASCII', () => {
  for (const name of ['reader', 'install']) assert.ok(read(`app/windows/${name}.ps1`).every((byte) => byte < 128), name);
});

test('fills in the winget manifests', () => {
  const made = manifests('1.2.0', 'ab'.repeat(32)), all = Object.values(made).join('\n');
  assert.deepEqual(Object.keys(made).sort(), ['ManishPatil.Spindle.installer.yaml', 'ManishPatil.Spindle.locale.en-US.yaml', 'ManishPatil.Spindle.yaml']);
  assert.match(all, /InstallerUrl: \S+\/v1\.2\.0\/spindle\.exe\r?\n\s+InstallerSha256: "(AB){32}"/);
  assert.ok(!/\{\w+\}/.test(all));
  assert.throws(() => manifests('latest', 'ab'.repeat(32)));
  assert.throws(() => manifests('1.2.0', 'ab'));
});
