import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Files } from '../app/files.js';
import { sharing } from '../app/sharing.js';

const song = { state: 'playing', title: 'Night Bus', artist: 'The Late Shift', app: 'spotify', art: '/api/cover/1', progress: 0, duration: 200_000 };
function open({ files = new Files(mkdtempSync(join(tmpdir(), 'spindle-'))), removes = true, now = song, recent = [], stop } = {}) {
  let changed;
  const made = [], player = { now: async () => now, recent: async () => recent, cover: async () => null, on: (listener) => (changed = listener) };
  const make = ({ secret }) => { const one = { secret, told: [], problem: null, tell: (what) => one.told.push(what), stop: async () => { one.stopped = true; await stop?.(); if (!removes) one.problem = { code: 'not_removed', fix: 'Later.' }; return removes; } }; made.push(one); return one; };
  return { files, made, change: (kind) => changed(kind), share: sharing({ player, files, address: 'https://example.com', make }) };
}
const settle = () => new Promise((done) => setTimeout(done, 5));

test('sends nothing until it is turned on', async () => {
  const { share, made, change } = open();
  share.begin(); change('now'); await settle();
  assert.equal(made.length, 0);
  assert.equal(share.status().on, false);
});
test('can be turned on, off and on again, with the same address', async () => {
  const { share, made, change } = open(), { id } = share.status();
  await share.turn(true); change('now'); change('sound'); await settle();
  assert.equal(made[0].told.length, 2);
  await share.turn(false); change('now'); await settle();
  assert.equal(made[0].told.length, 2);
  await share.turn(true); await settle();
  assert.equal(made[1].told.length, 1);
  assert.equal(share.status().id, id);
});
test('stays on after a restart, and keeps its address', async () => {
  const { share, files } = open();
  await share.turn(true);
  const later = open({ files });
  later.share.begin(); await settle();
  assert.equal(later.made[0].told.length, 1);
  assert.equal(later.share.status().id, share.status().id);
});
test('says so when the songs could not be removed', async () => {
  const { share } = open({ removes: false });
  await share.turn(true); await share.turn(false);
  assert.equal(share.status().on, false);
  assert.equal(share.status().problem.code, 'not_removed');
});
test('never tells the page its secret', async () => {
  const { share, files } = open();
  await share.turn(true);
  const { secret } = files.load('share.json');
  assert.ok(secret.length > 30);
  assert.ok(!JSON.stringify(share.status()).includes(secret));
});
test('songs from before it was turned on stay private', async () => {
  const before = { ...song, state: 'last', title: 'Before', playedAt: Date.now() - 60_000 }, since = { ...before, title: 'Since', playedAt: Date.now() + 60_000 };
  const { share, made } = open({ now: before, recent: [since, before] });
  await share.turn(true); await settle();
  const [{ now, recent }] = made[0].told;
  assert.deepEqual([now, recent.map(({ title }) => title)], [{ state: 'off' }, ['Since']]);
});
test('a slow goodbye cannot take away what is shared next', async () => {
  let left;
  const { share, made } = open({ stop: () => new Promise((done) => (left = done)) });
  await share.turn(true); await settle();
  const off = share.turn(false); await settle();
  await share.turn(true); await settle();
  assert.equal(made.length, 1); // still leaving
  left(); await off; await settle();
  assert.equal(made.length, 2);
  assert.equal(made[1].told.length, 1);
});
