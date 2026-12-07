// Runs the same builder.js the page loads. `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { buildCues, buildScript, defaultState, TYPES } = createRequire(import.meta.url)('../site/builder.js');

const state = (commands, settings = {}) => {
  const s = defaultState();
  Object.assign(s.settings, settings);
  s.commands = commands;
  return s;
};
const msgs = (commands, settings) => buildCues(state(commands, settings)).map((q) => q.msg);
const at = { page: 2, row: 1, col: 3 };

test('Companion 3 paths, as listed by the OSC listener in Companion 5.1', () => {
  assert.deepEqual(msgs([
    { type: 'press', ...at }, { type: 'down', ...at }, { type: 'up', ...at },
    { type: 'rotate-left', ...at }, { type: 'rotate-right', ...at },
    { type: 'step', ...at, step: 3 },
    { type: 'text', ...at, text: 'ON AIR' },
    { type: 'color', ...at, hex: '#ffffff' },
    { type: 'bgcolor', ...at, hex: '#c21f1f' },
    { type: 'variable', varName: 'act', value: '2' },
    { type: 'variable', varName: 'scene', value: 'Act Two' },
    { type: 'rescan' },
    { type: 'raw', raw: '/custom/thing 1' },
  ]), [
    '/location/2/1/3/press', '/location/2/1/3/down', '/location/2/1/3/up',
    '/location/2/1/3/rotate-left', '/location/2/1/3/rotate-right',
    '/location/2/1/3/step 3',
    '/location/2/1/3/style/text "ON AIR"',
    '/location/2/1/3/style/color 255 255 255',
    '/location/2/1/3/style/bgcolor 194 31 31',
    '/custom-variable/act/value 2',
    '/custom-variable/scene/value "Act Two"',
    '/surfaces/rescan',
    '/custom/thing 1',
  ]);
});

test('Companion 2 paths number the buttons 1 to 32 across an 8 x 4 page', () => {
  assert.deepEqual(msgs([
    { type: 'press', ...at }, { type: 'down', ...at }, { type: 'up', ...at },
    { type: 'text', ...at, text: 'ON AIR' }, { type: 'bgcolor', ...at, hex: '#000000' }, { type: 'rescan' },
  ], { api: 'legacy' }), [
    '/press/bank/2/12', '/press/bank/2/12 1', '/press/bank/2/12 0',
    '/style/text/2/12 "ON AIR"', '/style/bgcolor/2/12 0 0 0', '/rescan',
  ]);
});

test('a hold is a down cue that auto-continues into a release with the hold as its pre-wait', () => {
  const [down, up] = buildCues(state([{ type: 'hold', ...at, hold: 1.5 }]));
  assert.equal(down.msg, '/location/2/1/3/down');
  assert.equal(down.cont, true);
  assert.equal(up.msg, '/location/2/1/3/up');
  assert.equal(up.pre, 1.5);
});

test('warnings: outside the Companion 2 grid, no Companion 2 path, bad variable name, quotes in text', () => {
  const warn = (c, s) => buildCues(state([c], s))[0].warn;
  assert.match(warn({ type: 'press', page: 1, row: 4, col: 0 }, { api: 'legacy' }), /8 × 4/);
  assert.match(warn({ type: 'step', ...at, step: 1 }, { api: 'legacy' }), /Companion 2 has no OSC path/);
  assert.match(warn({ type: 'variable', varName: 'my var', value: '1' }), /variable name/);
  assert.match(warn({ type: 'text', ...at, text: 'say "hi"' }), /double quotes/);
  assert.equal(warn({ type: 'press', ...at }), '');
});

test('numbering counts cues, not commands', () => {
  const cues = buildCues(state([{ type: 'hold', ...at }, { type: 'press', ...at }], { numbering: true, prefix: 'C', start: 10 }));
  assert.deepEqual(cues.map((q) => q.number), ['C10', 'C11', 'C12']);
});

test('the script uses the QLab 5 terms, and the QLab 4 ones when asked', () => {
  const five = buildScript(state([{ type: 'press', ...at }], { patch: 3 }));
  assert.match(five, /application id "com\.figure53\.QLab\.5"/);
  assert.match(five, /set network patch number of newCue to 3/);
  assert.match(five, /set custom string of newCue to/);
  assert.match(five, /set mode of groupCue to timeline/);
  const four = buildScript(state([{ type: 'press', ...at }], { qlab: '4' }));
  assert.match(four, /application id "com\.figure53\.QLab\.4"/);
  assert.match(four, /set osc message type of newCue to custom/);
  assert.match(four, /set custom message of newCue to/);
  assert.match(four, /set mode of groupCue to fire_all/);
});

test('names and messages survive AppleScript quoting', () => {
  const script = buildScript(state([{ type: 'text', ...at, text: 'a\\b', name: 'The "big" one' }]));
  assert.ok(script.includes('"The \\"big\\" one"'));
  assert.ok(script.includes('style/text \\"a\\\\b\\"'));
});

test('every action type makes at least one cue', () => {
  for (const type of Object.keys(TYPES)) {
    assert.ok(buildCues(state([{ type, ...at, raw: '/x', varName: 'v' }])).length >= 1, type);
  }
});

// Compiles against QLab's own scripting dictionary, so a renamed property fails
// here rather than in front of an operator. Compiling does not launch QLab.
const hasQLab5 = process.platform === 'darwin' && existsSync('/Applications/QLab.app') &&
  spawnSync('defaults', ['read', '/Applications/QLab.app/Contents/Info', 'CFBundleIdentifier']).stdout.toString().trim() === 'com.figure53.QLab.5';
test('the QLab 5 script compiles against the installed QLab', { skip: !hasQLab5 && 'needs macOS with QLab 5 in /Applications' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'q2c-'));
  const s = defaultState();
  s.commands = Object.keys(TYPES).map((type) => ({ type, ...at, raw: '/x', varName: 'v', text: 'T' }));
  for (const groupMode of ['timeline', 'enter', 'first']) {
    Object.assign(s.settings, { groupMode, numbering: true, color: 'red' });
    writeFileSync(join(dir, 'in.applescript'), buildScript(s));
    execFileSync('osacompile', ['-o', join(dir, 'out.scpt'), join(dir, 'in.applescript')]);
  }
});
