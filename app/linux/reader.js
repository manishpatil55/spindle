// Tells the app what this computer is playing, whichever player it comes from. Run with node.
// See docs/how-it-works.md for what it writes.
import { execFile } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { promisify } from 'node:util';
import { shrink } from '../../src/picture.js';
import { busctl, changed, line, pick, playerctl, whereIs } from './mpris.js';

const EVERY = 2000, PATIENCE = 4000, BIGGEST = 1_000_000;
const run = promisify(execFile);
const ask = async (tool, args) => (await run(tool, args, { timeout: PATIENCE, maxBuffer: 8_000_000 })).stdout;
const say = (words) => process.stdout.write(`${words}\n`);

const titles = new Map(); // what each player calls itself
const tools = {
  async busctl() {
    const names = busctl.readNames(await ask('busctl', busctl.names));
    const players = await Promise.all(names.map(async (name) => {
      try { // it may have quit since
        if (!titles.has(name)) titles.set(name, await ask('busctl', busctl.title(name)).then(busctl.readTitle, () => ''));
        return busctl.readPlayer(name, await ask('busctl', busctl.about(name)), titles.get(name));
      } catch { return null; }
    }));
    return players.filter(Boolean);
  },
  async playerctl() {
    try { return playerctl.readPlayers(await ask('playerctl', playerctl.about)); } catch (error) {
      if (error.code === 1) return []; // no players
      throw error;
    }
  },
};

async function findTool() {
  for (const [name, players] of Object.entries(tools)) {
    try { await players(); return name; } catch { /* try the next one */ }
  }
  return null;
}

/** The cover in base64, if it is a JPEG or PNG of a sensible size. */
async function fetchCover(art) {
  const { file, web } = whereIs(art) || {};
  let data;
  if (file) {
    const about = await stat(file);
    if (!about.isFile() || about.size > BIGGEST) return null;
    data = await readFile(file);
  } else if (web) {
    const answer = await fetch(web, { signal: AbortSignal.timeout(PATIENCE) });
    if (!answer.ok) return null;
    const parts = [];
    let size = 0;
    for await (const part of answer.body) {
      if ((size += part.length) > BIGGEST) return null;
      parts.push(part);
    }
    data = Buffer.concat(parts);
  }
  const known = data && data.length <= BIGGEST && ['ffd8ff', '89504e47'].some((start) => data.toString('hex', 0, 4).startsWith(start));
  return known ? shrink(data).toString('base64') : null;
}

const cover = { of: '', data: null, tries: 0 };
function coverFor({ title, artist, album, art }) {
  const of = [title, artist, album, art].join('\n');
  if (cover.of !== of) Object.assign(cover, { of, data: null, tries: 0, busy: false });
  if (art && !cover.data && !cover.busy && cover.tries < 5) {
    cover.tries++;
    cover.busy = true;
    fetchCover(art).catch(() => null).then((data) => {
      if (cover.of !== of) return;
      Object.assign(cover, { data, busy: false });
      if (data) look();
    });
  }
  return cover.data;
}

let tool, said, shown, timer, looking = false, again = false;
async function look() {
  if (looking) { again = true; return; }
  looking = true;
  clearTimeout(timer);
  try {
    const player = pick(await tools[tool](), shown);
    const moment = player && { ...player, at: Date.now(), cover: coverFor(player) };
    shown = player?.name;
    if (said === undefined || changed(said, moment)) {
      say(line(moment));
      said = moment;
    }
  } catch (error) { console.error(`reader: ${error.message}`); }
  looking = false;
  timer = setTimeout(look, again ? 0 : EVERY);
  again = false;
}

process.stdin.on('end', () => process.exit(0)).resume(); // the app is gone

tool = await findTool();
if (tool) look();
else {
  say(JSON.stringify({ state: 'off', error: 'Install playerctl to show what is playing.' }));
  process.exit(0);
}
