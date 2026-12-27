// Files the engine carries with it: fonts and sample covers. The Windows app is one file, so its
// build puts them in globalThis.SPINDLE_ASSETS; everywhere else they are read from disk.
import { readFileSync } from 'node:fs';

export function asset(path) {
  const packed = globalThis.SPINDLE_ASSETS?.[path];
  return packed ? Buffer.from(packed, 'base64') : readFileSync(new URL(`../${path}`, import.meta.url));
}
