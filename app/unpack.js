// Programs like PowerShell can only run a script that is a real file. In the single-file app the
// scripts are packed inside, so they are written next to what the app remembers.
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { asset } from '../src/assets.js';
import { Files } from './files.js';

/** The path of a script such as 'app/windows/reader.ps1', along with everything in its folder. */
export function scriptPath(name, files = new Files()) {
  const packed = globalThis.SPINDLE_ASSETS;
  if (!packed) return fileURLToPath(new URL(`../${name}`, import.meta.url));
  if (!Object.hasOwn(packed, name)) throw new Error(`${name} is not in this build.`);
  for (const each of Object.keys(packed)) {
    if (dirname(each) === dirname(name) && !files.read(each)?.equals(asset(each))) files.save(each, asset(each));
  }
  return files.path(name);
}
