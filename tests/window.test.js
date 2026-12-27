import assert from 'node:assert/strict';
import { test } from 'node:test';
import { opener } from '../app/window.js';

const one = { id: 'ab12', look: 'theme=vinyl&mode=dark', scale: 1.5 };
const open = (platform, there, env = {}) => { const ran = []; const show = opener({ platform, env, folder: '/data', home: 'http://127.0.0.1:7833', exists: (path) => there.includes(path), run: (...words) => ran.push(words) }); return { show, ran }; };

test('opens a window of its own in Edge on Windows', () => {
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const { show, ran } = open('win32', [edge], { 'ProgramFiles(x86)': 'C:\\Program Files (x86)' });
  show(one);
  assert.equal(ran[0][0], edge);
  assert.ok(ran[0][1].includes('--app=http://127.0.0.1:7833/widget/?theme=vinyl&mode=dark&window=ab12'));
  assert.ok(ran[0][1].includes('--window-size=810,330'));
  assert.ok(ran[0][1].some((word) => /^--user-data-dir=.*data.window$/.test(word)));
});
test('uses whichever browser there is on Linux', () => {
  const { show, ran } = open('linux', ['/usr/bin/chromium'], { PATH: '/bin:/usr/bin' });
  show(one);
  assert.equal(ran[0][0], '/usr/bin/chromium');
});
test('is nothing where no browser can do it, and on a Mac, which has better', () => {
  assert.equal(open('linux', [], { PATH: '/usr/bin' }).show, null);
  assert.equal(open('win32', [], {}).show, null);
  assert.equal(open('darwin', ['/usr/bin/chromium'], { PATH: '/usr/bin' }).show, null);
});
