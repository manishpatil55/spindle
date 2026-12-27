#!/usr/bin/env node
// The spindle command.
import { execFile, spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { asset } from '../src/assets.js';
import { themes } from '../src/draw.js';
import { stamp } from '../src/sheet.js';
import { Files } from './files.js';
import { opener } from './window.js';

const PORT = Number(process.env.SPINDLE_PORT) || 7833, HOME = `http://127.0.0.1:${PORT}`;
const SITE = process.env.SPINDLE_SITE || 'https://spindle-widgets.vercel.app';
const VERSION = JSON.parse(asset('package.json')).version, MAC = process.platform === 'darwin', WINDOWS = process.platform === 'win32';
const files = new Files();

const HELP = `Spindle shows what you're playing, on your desktop, your website and your README.

  spindle                  start, and open the themes
  spindle stop             stop
  spindle now              what is playing
  spindle desk <theme>     put a widget on the desktop, such as: spindle desk candle
  spindle share on|off     let your README and website show your music
  spindle connect-spotify  show your Spotify from any device, here and on your own website
  spindle update           get the newest version
  spindle version

  ${Object.keys(themes).join(' ')}
`;

const call = async (path, value, patience = 5000) => {
  const answer = await fetch(HOME + path, { signal: AbortSignal.timeout(patience), ...(value && { method: 'POST', body: JSON.stringify(value) }) }).catch(() => null);
  return answer && { ok: answer.ok, data: answer.headers.get('content-type')?.includes('json') ? await answer.json() : await answer.text() };
};
/** What the running app says about itself, or null. */
const running = async () => { const answer = await call('/api/app'); return answer?.ok && answer.data.version ? answer.data : null; };
const need = async () => (await running()) || fail('Spindle is not running. Start it with: spindle');

function fail(words) {
  console.error(words);
  process.exit(1);
}

function show(address) {
  if (process.env.SPINDLE_QUIET) return;
  const [command, ...words] = MAC ? ['open', address] : WINDOWS ? ['rundll32', 'url.dll,FileProtocolHandler', address] : ['xdg-open', address];
  spawn(command, words, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

// ---- The app itself

/** Where the parts compiled for this Mac are. Homebrew makes them; from source, the first start does. */
async function built() {
  const folder = fileURLToPath(new URL('./mac/build/', import.meta.url));
  if (existsSync(join(folder, 'reader.dylib'))) return folder;
  console.log('Preparing Spindle for this Mac. This happens once.');
  await new Promise((resolve, reject) => execFile('/bin/bash', [fileURLToPath(new URL('./mac/build.sh', import.meta.url)), folder], (error, out, err) => (error ? reject(new Error(`Could not compile. Apple's command line tools are needed: xcode-select --install\n${err}`)) : resolve())));
  return folder;
}

async function run() {
  const [{ Player }, { serve }, { sharing }, { account: follow }] = await Promise.all([import('./player.js'), import('./server.js'), import('./sharing.js'), import('./account.js')]);
  const quiet = { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true };
  let reader, folder;
  if (process.env.SPINDLE_READER) reader = [process.execPath, process.env.SPINDLE_READER];
  else if (MAC) {
    folder = await built();
    reader = ['/usr/bin/perl', fileURLToPath(new URL('./mac/reader.pl', import.meta.url)), join(folder, 'reader.dylib')];
  } else {
    const { scriptPath } = await import('./unpack.js');
    reader = WINDOWS
      ? ['powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath('app/windows/reader.ps1'), '-Ears']
      : [process.execPath, ...(globalThis.SPINDLE_ASSETS ? ['read'] : [scriptPath('app/linux/reader.js')])];
  }
  const player = new Player({ files, start: () => spawn(reader[0], reader.slice(1), quiet) });

  const share = sharing({ player, files, address: SITE }), account = follow({ player, files, home: HOME });

  let desk, app;
  const stop = () => {
    app?.close();
    account.stop();
    player.close();
    setTimeout(() => { desk?.kill(); process.exit(0); }, 400);
  };
  const open = process.env.SPINDLE_QUIET ? null : opener({ platform: process.platform, env: process.env, folder: files.folder, home: HOME });
  const program = folder && join(folder, 'Spindle.app', 'Contents', 'MacOS', 'Spindle');
  app = await serve({ player, files, port: PORT, share, account, quit: stop, open: (one) => open?.(one), about: () => ({ version: VERSION, platform: process.platform, desk: Boolean(open || (program && existsSync(program))), ears: MAC || WINDOWS, problem: player.problem }) })
    .catch((error) => fail(error.code === 'EADDRINUSE' ? `Something else is using ${HOME}. Set SPINDLE_PORT to use another.` : error.message));
  player.open();
  if (program && existsSync(program)) desk = spawn(program, ['--port', String(PORT)], { stdio: 'ignore' }).on('error', console.error);
  share.begin();
  account.begin();
  process.on('SIGTERM', stop).on('SIGINT', stop);
  console.log(`Spindle is at ${HOME}`);
}

/** Starts the app on its own, so that closing the terminal does not stop it. */
async function start() {
  const old = await running();
  if (old && old.version !== VERSION) { // it was upgraded since it started
    await call('/api/quit', {});
    for (let tries = 0; tries < 40 && (await running()); tries++) await new Promise((done) => setTimeout(done, 100));
  } else if (old) {
    show(HOME);
    return console.log(`Spindle is already running at ${HOME}`);
  }
  if (MAC && !process.env.SPINDLE_READER) await built().catch((error) => fail(error.message));
  mkdirSync(files.folder, { recursive: true, mode: 0o700 });
  const log = openSync(files.path('spindle.log'), 'w', 0o600), self = globalThis.SPINDLE_ASSETS ? [] : [fileURLToPath(import.meta.url)];
  spawn(process.execPath, [...self, 'run'], { detached: true, stdio: ['ignore', log, log], windowsHide: true, cwd: files.folder }).unref();
  closeSync(log);
  for (let tries = 0; tries < 60; tries++) {
    await new Promise((done) => setTimeout(done, 150));
    if (!(await running())) continue;
    show(HOME);
    return console.log(`Spindle is running at ${HOME}\nPick a theme there. Stop it with: spindle stop`);
  }
  fail(`Spindle did not start. The reason is in ${files.path('spindle.log')}`);
}

// ---- The other commands

const commands = {
  start, run,
  async stop() {
    if (!(await running())) return console.log('Spindle is not running.');
    await call('/api/quit', {});
    console.log('Stopped.');
  },
  async now() {
    await need();
    const { data } = await call('/api/now-playing');
    if (!data.title) return console.log('Nothing is playing.');
    const colour = (code, words) => (process.stdout.isTTY && !process.env.NO_COLOR ? `\x1b[${code}m${words}\x1b[0m` : words), seconds = (data.progress_ms || 0) / 1000, long = (data.duration_ms || 0) / 1000, cells = 34, full = long ? Math.round((seconds / long) * cells) : 0;
    for (const [name, words] of [['title', colour(1, data.title)], ['artist', data.artist], ['album', data.album]]) if (words) console.log(`${name.padEnd(8)}${words}`);
    console.log(data.is_playing ? `${stamp(seconds)} ${colour(33, '█'.repeat(full))}${'░'.repeat(cells - full)} ${long ? stamp(long) : ''}` : { paused: `Paused at ${stamp(seconds)}`, last: 'Last played' }[data.state]);
  },
  async desk(theme = 'dynamic') {
    if (!Object.hasOwn(themes, theme)) fail(`There is no theme called ${theme}. These are: ${Object.keys(themes).join(' ')}`);
    const { desk } = await need();
    await call('/api/desk', { look: `theme=${theme}` });
    if (!desk) show(`${HOME}/widget/?theme=${theme}`);
    console.log(`${themes[theme].name} is on your desktop.`);
  },
  async share(want) {
    if (!['on', 'off'].includes(want)) fail('Say: spindle share on, or: spindle share off');
    await need();
    const answer = await call('/api/share', { on: want === 'on' }, 45_000), data = answer?.data; // taking songs down can need a few tries
    if (!answer?.ok) fail(data || 'Spindle did not answer.');
    console.log(data.on ? `Sharing is on. For your README:\n\n![What I'm listening to](${data.address}/api/spotify?from=${data.id}&theme=dynamic)` : `Sharing is off. ${data.problem ? data.problem.fix : 'What was shared is deleted.'}`);
  },
  async 'connect-spotify'() {
    const { loadKeys, logIn, PORT: port, saveKeys } = await import('./connect-spotify.js'), file = join(process.cwd(), '.env'), known = { ...loadKeys(file), ...process.env };
    const input = createInterface({ input: process.stdin, output: process.stdout });
    let { SPOTIFY_CLIENT_ID: name, SPOTIFY_SECRET_ID: secret } = known;
    if (!name || !secret) console.log(`From your app at https://developer.spotify.com/dashboard:\n  1. In Settings, add this Redirect URI and save: http://127.0.0.1:${port}/callback\n  2. Copy the Client ID and the Client secret here.`);
    name ||= (await input.question('Client ID: ')).trim();
    secret ||= (await input.question('Client secret: ')).trim();
    input.close();
    const refresh = await logIn({ id: name, secret, open: (address) => { console.log(`Opening Spotify. If nothing opens, visit:\n${address}`); show(address); } }).catch((error) => fail(error.message));
    saveKeys(file, { SPOTIFY_CLIENT_ID: name, SPOTIFY_SECRET_ID: secret, SPOTIFY_REFRESH_TOKEN: refresh, SPOTIFY_CONNECTED_ON: new Date().toISOString().slice(0, 10) });
    files.save('spotify.json', { id: name, secret, refresh });
    if (await running()) await call('/api/account', { reload: true }, 15_000);
    console.log(`Connected, for 6 months. Spindle now shows your Spotify from any device.\n\nFor your website too, copy the four lines in ${file}\ninto Vercel (Settings, Environment Variables), then redeploy.`);
    process.exit(0);
  },
  async update() {
    const { update } = await import('./update.js');
    console.log(await update({ version: VERSION, packed: Boolean(globalThis.SPINDLE_ASSETS) }).catch((error) => fail(error.message)));
  },
  read: () => import('./linux/reader.js'), // how the single Linux file starts its own reader
  version: () => console.log(VERSION),
  help: () => console.log(HELP),
};
Object.assign(commands, { '--version': commands.version, '-v': commands.version, '--help': commands.help, '-h': commands.help });

const [name = 'start', ...words] = process.argv.slice(2);
if (!Object.hasOwn(commands, name)) fail(`There is no command called ${name}. See: spindle help`);
await commands[name](...words);
