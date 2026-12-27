// What the app remembers, in the usual place for this system. Only this user can read it.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const PLACES = {
  darwin: () => join(homedir(), 'Library', 'Application Support', 'Spindle'),
  win32: () => join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'Spindle'),
  other: () => join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'spindle'),
};

export class Files {
  constructor(folder = process.env.SPINDLE_HOME || (PLACES[process.platform] || PLACES.other)()) { this.folder = folder; }

  path(name) { return join(this.folder, name); }

  read(name) {
    try { return readFileSync(this.path(name)); } catch { return null; }
  }

  load(name, otherwise) {
    try { return JSON.parse(this.read(name)) ?? otherwise; } catch { return otherwise; }
  }

  /** Written whole or not at all, so that a crash cannot leave half a file. */
  save(name, value) {
    const path = this.path(name), data = Buffer.isBuffer(value) ? value : JSON.stringify(value, null, 1);
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    writeFileSync(`${path}.new`, data, { mode: 0o600 });
    renameSync(`${path}.new`, path);
  }
}
