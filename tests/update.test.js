import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { newer, update } from '../app/update.js';

const NEW = Buffer.from('the new program');
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** GitHub with one release, and a folder with an installed app. */
function open({ tag = 'v1.10.0', name = 'spindle.exe', hash = sha256(NEW) } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'spindle-')), execPath = join(folder, 'spindle.exe'), asked = [];
  writeFileSync(execPath, 'the old program');
  const files = { [name]: NEW, [`${name}.sha256`]: `${hash}  ${name}\n` };
  const fetch = async (address) => {
    asked.push(address);
    if (address === 'https://api.github.com/repos/manishpatil55/spindle/releases/latest') return Response.json({ tag_name: tag });
    const file = address.replace(`https://github.com/manishpatil55/spindle/releases/download/${tag}/`, '');
    return Object.hasOwn(files, file) ? new Response(files[file]) : new Response('', { status: 404 });
  };
  return {
    asked, execPath, names: () => readdirSync(folder), program: () => readFileSync(execPath, 'utf8'), close: () => rmSync(folder, { recursive: true, force: true }),
    go: (over) => update({ version: '1.9.0', platform: 'win32', arch: 'x64', packed: true, execPath, fetch, ...over }),
  };
}

test('knows which version is newer', () => {
  assert.ok(newer('1.10.0', '1.9.3') && newer('v2.0', '1.9.3') && newer('1.0.1', '1.0'));
  assert.ok(!newer('1.0.0', '1.0') && !newer('1.9.3', '1.10.0'));
});

test('swaps in a newer version', async () => {
  const at = open();
  try {
    assert.match(await at.go(), /1\.9\.0 to 1\.10\.0/);
    assert.equal(at.program(), 'the new program');
    assert.deepEqual(at.names(), ['spindle.exe']);
    if (process.platform !== 'win32') assert.equal(statSync(at.execPath).mode & 0o111, 0o111);
  } finally { at.close(); }
});
test('each system gets its own file', async () => {
  const at = open({ name: 'spindle-linux-arm64' });
  try {
    await at.go({ platform: 'linux', arch: 'arm64' });
    assert.equal(at.program(), 'the new program');
    await assert.rejects(at.go({ platform: 'freebsd' }), /no single-file app/);
  } finally { at.close(); }
});

test('downloads nothing when there is nothing newer', async () => {
  const at = open({ tag: 'v1.9.0' });
  try {
    assert.match(await at.go(), /is the newest/);
    assert.equal(at.asked.length, 1);
  } finally { at.close(); }
});

test('a wrong or missing hash changes nothing', async () => {
  for (const hash of [sha256('something else'), 'not found', '']) {
    const at = open({ hash });
    try {
      await assert.rejects(at.go(), /damaged/);
      assert.equal(at.program(), 'the old program');
      assert.deepEqual(at.names(), ['spindle.exe']);
    } finally { at.close(); }
  }
});
test('a swap that fails halfway is undone', async () => {
  const at = open();
  try {
    const rename = (from, to) => { if (from.endsWith('.new')) throw new Error('in use'); renameSync(from, to); };
    await assert.rejects(at.go({ rename }), /old version is still there: in use/);
    assert.equal(at.program(), 'the old program');
    assert.deepEqual(at.names(), ['spindle.exe']);
  } finally { at.close(); }
});
test('an odd answer from GitHub is not followed', async () => {
  const at = open({ tag: '../../someone/else' });
  try { await assert.rejects(at.go(), /newest/); } finally { at.close(); }
  const offline = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(update({ version: '1.0.0', packed: true, platform: 'win32', arch: 'x64', execPath: '/nowhere/spindle.exe', fetch: offline }), /Could not reach GitHub/);
});

test('leaves copies that something else installed alone', async () => {
  const never = () => assert.fail('nothing should be downloaded');
  const ask = (over) => update({ version: '1.0.0', packed: false, platform: 'darwin', execPath: '/opt/homebrew/Cellar/node/26.0.0/bin/node', fetch: never, ...over });
  assert.match(await ask({ script: 'file:///opt/homebrew/Cellar/spindle/1.0.0/libexec/app/update.js' }), /brew upgrade spindle/);
  assert.match(await ask({ script: 'file:///Users/ada/spindle/app/update.js' }), /git pull/);
  assert.match(await ask({ packed: true, platform: 'win32', execPath: 'C:\\Users\\Ada\\AppData\\Local\\Microsoft\\WinGet\\Packages\\ManishPatil.Spindle_x\\spindle.exe' }), /winget upgrade/);
});
