import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formula, nextVersion } from '../tools/release.js';

test('writes a Homebrew formula for a version', () => {
  const text = formula('1.4.0', 'a'.repeat(64));
  assert.match(text, /url "https:\/\/github\.com\/manishpatil55\/spindle\/archive\/refs\/tags\/v1\.4\.0\.tar\.gz"/);
  assert.match(text, /sha256 "a{64}"/);
  assert.doesNotMatch(text, /@\w+@/);
  assert.throws(() => formula('1.4.0', 'short'));
});
test('works out the next version, and only goes up', () => {
  assert.equal(nextVersion('1.4.9', 'patch'), '1.4.10');
  assert.equal(nextVersion('1.4.9', 'minor'), '1.5.0');
  assert.equal(nextVersion('1.4.9', 'major'), '2.0.0');
  assert.equal(nextVersion('1.4.9', '1.10.0'), '1.10.0');
  for (const wrong of ['1.4.9', '1.4.8', '0.9.9', 'v2', '2.0', '', undefined]) assert.throws(() => nextVersion('1.4.9', wrong), wrong);
});
