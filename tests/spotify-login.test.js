import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { logIn, saveKeys } from '../app/connect-spotify.js';

const given = (reply) => async (address) => { // a pretend browser: goes to Spotify and comes straight back
  const url = new URL(address), back = new URL(url.searchParams.get('redirect_uri'));
  for (const [name, value] of Object.entries(reply(url.searchParams.get('state')))) back.searchParams.set(name, value);
  await fetch(back);
};
const token = async (url, options) => { token.asked = [url, options]; return Response.json({ refresh_token: 'new-token' }); };

test('logs in and gets a lasting token', async () => {
  const refresh = await logIn({ id: 'id', secret: 'secret', port: 0, open: given((state) => ({ code: 'abc', state })), fetch: token });
  assert.equal(refresh, 'new-token');
  assert.equal(token.asked[1].headers.Authorization, `Basic ${Buffer.from('id:secret').toString('base64')}`);
  assert.match(String(token.asked[1].body), /code=abc/);
});
test('ignores a reply that did not come from this login, and reports a refusal', async () => {
  await assert.rejects(logIn({ id: 'id', secret: 's', port: 0, open: given(() => ({ code: 'abc', state: 'forged' })), fetch: token }), /did not come from this login/);
  await assert.rejects(logIn({ id: 'id', secret: 's', port: 0, open: given((state) => ({ error: 'access_denied', state })), fetch: token }), /access_denied/);
});
test('saves the keys for this user only, and keeps the rest of the file', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'spindle-')), '.env');
  writeFileSync(file, '# mine\nOTHER=1\nSPOTIFY_REFRESH_TOKEN=old\n');
  saveKeys(file, { SPOTIFY_REFRESH_TOKEN: 'new', SPOTIFY_CLIENT_ID: 'id' });
  assert.equal(readFileSync(file, 'utf8'), '# mine\nOTHER=1\nSPOTIFY_REFRESH_TOKEN=new\nSPOTIFY_CLIENT_ID=id\n');
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600);
});
