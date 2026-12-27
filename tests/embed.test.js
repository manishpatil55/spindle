import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changed, describe, link, query, room, wait } from '../public/embed.js';

const get = (attributes) => (name) => (Object.hasOwn(attributes, name) ? attributes[name] : null);
const song = (over = {}) => ({ state: 'playing', title: 'Night Bus', artist: 'The Late Shift', art: null, progress_ms: 50_000, duration_ms: 200_000, at: 1_000_000, ...over });

test('attributes become an address, and cannot add to it', () => {
  assert.equal(String(query(get({}), true)), '');
  assert.equal(String(query(get({ theme: 'vinyl', from: 'abc', border: 'fff', background: 'none' }), true)), 'theme=vinyl&background_color=none&border_color=fff&from=abc');
  assert.equal(String(query(get({ from: 'a&format=health#x' }), true)), 'from=a%26format%3Dhealth%23x');
});
test('the mode can follow the visitor', () => {
  const mode = (value, dark) => query(get({ mode: value }), dark).get('mode');
  assert.deepEqual([mode('auto', true), mode('auto', false), mode('light', true), mode('dark', false), mode('odd', false)], [null, 'light', 'light', null, null]);
});
test('says the song in words', () => {
  assert.equal(describe(song()), 'Now playing: Night Bus by The Late Shift');
  assert.equal(describe(song({ state: 'last', artist: null })), 'Last played: Night Bus');
  for (const now of [null, {}, { state: 'off' }, { state: 'constructor', title: 'x' }]) assert.equal(describe(now), 'Nothing playing');
});
test('a new picture only when something happened', () => {
  assert.ok(changed(null, song()));
  assert.ok(!changed(song(), song({ at: 1_015_000, progress_ms: 65_000 })));
  assert.ok(!changed(song(), song({ at: 1_015_000, progress_ms: 60_000 }))); // an answer 5 seconds old
  assert.ok(changed(song(), song({ at: 1_015_000, progress_ms: 150_000 }))); // a seek
  assert.ok(changed(song(), song({ at: 1_015_000, progress_ms: 2000 }))); // the same song again
  assert.ok(changed(song(), song({ state: 'paused' })) && changed(song(), song({ title: 'Next' })) && changed(song(), song({ art: 'x' })));
  assert.ok(!changed(song({ state: 'last' }), song({ state: 'last', at: 9_000_000 })));
});
test('asks every 15 seconds, sooner when the song is due to end', () => {
  assert.equal(wait(song()), 15_000);
  assert.equal(wait(song({ progress_ms: 195_000 })), 6500);
  assert.equal(wait(song({ progress_ms: 199_999 })), 2000);
  assert.equal(wait(song({ progress_ms: 200_000 })), 5000);
  for (const now of [null, song({ duration_ms: 0 }), song({ state: 'paused', progress_ms: 199_000 })]) assert.equal(wait(now), 15_000);
});
test('links only to web pages', () => {
  assert.equal(link('https://open.spotify.com/track/1'), 'https://open.spotify.com/track/1');
  for (const url of ['javascript:alert(1)', 'http://a.test', ' https://a.test', '//a.test', '', null, undefined]) assert.equal(link(url), null);
});
test('keeps the shape of the theme at any width', () => {
  assert.deepEqual(room([540, 220], null), [540, 220]);
  assert.deepEqual(room([540, 220], '270'), [270, 110]);
  for (const width of ['0', '-5', '50%', 'wide', '99999']) assert.deepEqual(room([540, 220], width), [540, 220]);
});
