import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../app/cli.js', import.meta.url)), home = mkdtempSync(join(tmpdir(), 'spindle-')), port = 20_000 + (process.pid % 20_000);
const reader = join(fileURLToPath(new URL('.', import.meta.url)), 'fake-reader.js');
const env = { ...process.env, SPINDLE_HOME: home, SPINDLE_PORT: port, SPINDLE_READER: reader, SPINDLE_QUIET: '1', NO_COLOR: '1' };
const spindle = (...words) => new Promise((done) => execFile(process.execPath, [CLI, ...words], { env, timeout: 15_000 }, (error, out, err) => done({ code: error?.code ?? 0, out, err })));

test('starts in the background, says what is playing, and stops', async () => {
  assert.match((await spindle('now')).err, /not running/);
  const started = await spindle();
  assert.equal(started.code, 0, started.err);
  assert.match(started.out, new RegExp(`http://127\\.0\\.0\\.1:${port}`));
  assert.match((await spindle()).out, /already running/);
  assert.match((await spindle('now')).out, /Night Bus[\s\S]*The Late Shift/);
  assert.match((await spindle('desk', 'candle')).out, /candle|desktop/i);
  assert.equal((await spindle('desk', 'nope')).code, 1);
  assert.match((await spindle('stop')).out, /Stopped/);
  await new Promise((done) => setTimeout(done, 200));
  assert.match((await spindle('stop')).out, /not running/);
});
test('explains itself', async () => {
  assert.match((await spindle('help')).out, /spindle stop/);
  assert.match((await spindle('version')).out, /^\d+\.\d+\.\d+\n$/);
  const wrong = await spindle('dance');
  assert.equal(wrong.code, 1);
  assert.match(wrong.err, /spindle help/);
});
test('takes over from an older version, so that an upgrade is really used', async () => {
  const old = createServer((incoming, outgoing) => {
    outgoing.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' });
    outgoing.end(incoming.url === '/api/app' ? '{"version":"0.0.1"}' : '{}');
    if (incoming.url === '/api/quit') old.close();
  });
  await new Promise((done) => old.listen(port, '127.0.0.1', done));
  assert.match((await spindle()).out, /is running at/);
  assert.match((await spindle('now')).out, /Night Bus/);
  await spindle('stop');
});
