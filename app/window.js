// A widget in a window of its own, on systems where Spindle has no desktop program: Edge, Chrome and
// their relatives can show one address without tabs or an address bar, and remember where it was.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, posix, win32 } from 'node:path';
import { themes } from '../src/draw.js';

const WINDOWS = ['Microsoft\\Edge\\Application\\msedge.exe', 'Google\\Chrome\\Application\\chrome.exe', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'];
const LINUX = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'brave-browser', 'microsoft-edge', 'microsoft-edge-stable'];
const start = (command, words) => spawn(command, words, { stdio: 'ignore', detached: true }).on('error', console.error).unref();

/** Gives a function that opens a desktop widget, or null when no browser here can. */
export function opener({ platform, env, folder, home, exists = existsSync, run = start }) {
  let places = [];
  if (platform === 'win32') places = WINDOWS.flatMap((path) => ['ProgramFiles(x86)', 'ProgramFiles', 'LOCALAPPDATA'].filter((name) => env[name]).map((name) => win32.join(env[name], path)));
  if (platform === 'linux') places = LINUX.flatMap((name) => (env.PATH || '').split(':').filter(Boolean).map((path) => posix.join(path, name)));
  const browser = places.find((path) => exists(path));
  if (!browser) return null;
  return ({ id, look, scale }) => {
    const [w, h] = themes[new URLSearchParams(look).get('theme')].size;
    run(browser, [`--app=${home}/widget/?${look}&window=${id}`, `--window-size=${Math.round(w * scale)},${Math.round(h * scale)}`, `--user-data-dir=${join(folder, 'window')}`, '--no-first-run', '--no-default-browser-check']);
  };
}
