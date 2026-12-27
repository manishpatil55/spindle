// Logs the owner in to Spotify, for a website that keeps working when their computer is off.
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

export const PORT = 8888; // Spotify wants to know the address in advance, and no longer takes "localhost"
const SCOPES = 'user-read-currently-playing user-read-recently-played user-top-read';

/** Sends the owner to Spotify, waits for them to come back, and gives the refresh token. */
export async function logIn({ id, secret, open, port = PORT, fetch: get = fetch }) {
  const state = randomBytes(16).toString('base64url');
  let answer;
  const back = new Promise((resolve) => (answer = resolve));
  const server = createServer((incoming, outgoing) => {
    const url = new URL(incoming.url, 'http://127.0.0.1');
    if (url.pathname !== '/callback') return outgoing.writeHead(404).end();
    outgoing.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }).end('<title>Spindle</title><p>Done here. Go back to the terminal.');
    answer(url.searchParams);
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  try {
    const redirect = `http://127.0.0.1:${server.address().port}/callback`;
    open(`https://accounts.spotify.com/authorize?${new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: redirect, scope: SCOPES, state })}`);
    const reply = await back;
    if (reply.get('state') !== state) throw new Error('That reply did not come from this login, so it was ignored. Run this again.');
    if (!reply.get('code')) throw new Error(`Spotify did not give access: ${reply.get('error') || 'no reason given'}`);
    const response = await get('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
      body: new URLSearchParams({ grant_type: 'authorization_code', code: reply.get('code'), redirect_uri: redirect }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = await response.json().catch(() => ({}));
    if (!data.refresh_token) throw new Error(`Spotify refused the login: ${data.error_description || data.error || response.status}`);
    return data.refresh_token;
  } finally {
    server.close();
  }
}

export function loadKeys(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(readFileSync(file, 'utf8').split('\n').filter((line) => /^\w+=/.test(line)).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim().replace(/^(["'])(.*)\1$/, '$2')]));
}

/** Updates these names in the file and leaves every other line alone. */
export function saveKeys(file, values) {
  const left = { ...values }, lines = existsSync(file) ? readFileSync(file, 'utf8').replace(/\n$/, '').split('\n') : [];
  const kept = lines.map((line) => {
    const name = line.split('=')[0];
    if (!Object.hasOwn(left, name)) return line;
    const value = left[name];
    delete left[name];
    return `${name}=${value}`;
  });
  writeFileSync(file, `${[...kept, ...Object.entries(left).map(([name, value]) => `${name}=${value}`)].join('\n')}\n`, { mode: 0o600 });
  chmodSync(file, 0o600);
}
