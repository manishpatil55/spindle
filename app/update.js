// Replaces the single-file app with the newest one from GitHub.
import { createHash } from 'node:crypto';
import { readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

export const REPO = 'manishpatil55/spindle';
/** What each release calls its files. A .sha256 file goes with every one. */
export const FILES = { 'win32-x64': 'spindle.exe', 'win32-arm64': 'spindle.exe', 'linux-x64': 'spindle-linux-x64', 'linux-arm64': 'spindle-linux-arm64' };

/** Whether version `one` came after `other`: '1.10.0' is newer than '1.9'. */
export function newer(one, other) {
  const [a, b] = [one, other].map((version) => version.replace(/^v/, '').split('.').map(Number));
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return false;
}

/** What to say when something else looks after this copy, or null when it is ours to replace. */
function keeper({ packed, execPath, script }) {
  if (packed) return /[\\/]winget[\\/]/i.test(execPath) ? 'This copy came from winget. Update it with: winget upgrade ManishPatil.Spindle' : null;
  return script.includes('/Cellar/') ? 'This copy came from Homebrew. Update it with: brew upgrade spindle' : 'This copy runs from its source. Update it with: git pull';
}

/**
 * Answers with what to tell the person, and throws an Error with a plain message if it fails.
 * `packed` is whether this is the single-file app, whose own path is `execPath`.
 */
export async function update({ version, packed, execPath = process.execPath, platform = process.platform, arch = process.arch, script = import.meta.url, fetch: get = fetch, rename = renameSync }) {
  const advice = keeper({ packed, execPath, script });
  if (advice) return advice;
  const name = FILES[`${platform}-${arch}`];
  if (!name) throw new Error(`There is no single-file app for ${platform} on ${arch}.`);
  const load = async (address, minutes) => {
    const answer = await get(address, { signal: AbortSignal.timeout(minutes * 60_000) }).catch((error) => { throw new Error(`Could not reach GitHub: ${error.message}`); });
    if (!answer.ok) throw new Error(`GitHub answered ${answer.status} for ${address}`);
    return answer;
  };

  const { tag_name: tag } = await (await load(`https://api.github.com/repos/${REPO}/releases/latest`, 1)).json();
  if (!/^v?\d+(\.\d+)*$/.test(tag)) throw new Error('Could not tell which version is the newest.');
  const latest = tag.replace(/^v/, '');
  tidy(execPath);
  if (!newer(latest, version)) return `Spindle ${version} is the newest version.`;

  const address = `https://github.com/${REPO}/releases/download/${tag}/${name}`;
  const right = /^[0-9a-f]{64}(?=\s|$)/i.exec(await (await load(`${address}.sha256`, 1)).text())?.[0].toLowerCase();
  const data = Buffer.from(await (await load(address, 15)).arrayBuffer());
  if (!right || createHash('sha256').update(data).digest('hex') !== right) throw new Error('The download is damaged or was changed on the way, so nothing was updated. Try again.');

  // A running program cannot be overwritten on Windows, but it can be moved aside.
  const fresh = `${execPath}.new`, old = `${execPath}.old-${Date.now()}`;
  try {
    writeFileSync(fresh, data, { mode: 0o755 });
    rename(execPath, old);
    try { rename(fresh, execPath); } catch (error) { rename(old, execPath); throw error; }
  } catch (error) {
    rmSync(fresh, { force: true });
    throw new Error(`Could not replace ${execPath}, so the old version is still there: ${error.message}`);
  }
  tidy(execPath);
  return `Updated from ${version} to ${latest}. To use it now: spindle stop, then spindle`;
}

/** Removes what earlier updates left. Windows keeps a program until it stops, so some may stay. */
function tidy(execPath) {
  const folder = dirname(execPath);
  let names = [];
  try { names = readdirSync(folder); } catch { /* nothing to tidy */ }
  for (const name of names) {
    if (name.startsWith(`${basename(execPath)}.old-`)) try { rmSync(join(folder, name), { force: true }); } catch { /* still running */ }
  }
}
