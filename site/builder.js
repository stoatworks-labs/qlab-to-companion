// Commands in, OSC messages and AppleScript out. No DOM in this file, so
// tests/builder.test.mjs can run it under Node.
var TYPES = {
  'press':        { label: 'Press and release', loc: true },
  'hold':         { label: 'Hold, then release', loc: true },
  'down':         { label: 'Press down and keep held', loc: true },
  'up':           { label: 'Release', loc: true },
  'rotate-left':  { label: 'Rotate left', loc: true, modernOnly: true },
  'rotate-right': { label: 'Rotate right', loc: true, modernOnly: true },
  'step':         { label: 'Set step', loc: true, modernOnly: true },
  'text':         { label: 'Set button text', loc: true },
  'color':        { label: 'Set text colour', loc: true },
  'bgcolor':      { label: 'Set background colour', loc: true },
  'variable':     { label: 'Set custom variable', modernOnly: true },
  'rescan':       { label: 'Rescan USB surfaces' },
  'raw':          { label: 'Custom OSC message' }
};

function num(v, d) { var n = Number(v); return isFinite(n) && v !== '' && v !== null ? n : d; }
function int(v, d) { return Math.round(num(v, d)); }
function oscString(s) { return '"' + String(s).replace(/"/g, '”') + '"'; }
function rgb(hex) {
  var m = /^#?([0-9a-f]{6})$/i.exec(hex || '') || [0, '000000'];
  var n = parseInt(m[1], 16);
  return ((n >> 16) & 255) + ' ' + ((n >> 8) & 255) + ' ' + (n & 255);
}

// One command -> one or two cues: {name, msg, pre, cont, warn}
function expand(c, s) {
  var legacy = s.api === 'legacy', t = c.type, T = TYPES[t];
  var p = int(c.page, 1), r = int(c.row, 0), col = int(c.col, 0);
  var where = p + '/' + r + '/' + col, warn = '';
  var base = '/location/' + where;
  var bank = r * 8 + col + 1;
  if (legacy && T.loc && !T.modernOnly) {
    if (col > 7 || r > 3) warn = 'Companion 2 only has an 8 × 4 grid. This button is outside it.';
    where = p + '.' + bank;
  }
  if (legacy && T.modernOnly) warn = 'Companion 2 has no OSC path for this. The Companion 3 path is used.';
  var pre = Math.max(0, num(c.prewait, 0));
  function one(auto, msg, extra) {
    var o = { name: c.name || 'Companion: ' + auto, msg: msg, pre: pre, cont: false, warn: warn };
    for (var k in extra) o[k] = extra[k];
    return o;
  }
  var L = function (verb) { return '/' + verb + '/bank/' + p + '/' + bank; };
  switch (t) {
    case 'press': return [one('press ' + where, legacy ? L('press') : base + '/press')];
    case 'down':  return [one('down ' + where, legacy ? L('press') + ' 1' : base + '/down')];
    case 'up':    return [one('release ' + where, legacy ? L('press') + ' 0' : base + '/up')];
    case 'hold': {
      var secs = Math.max(0, num(c.hold, 0.5));
      var a = one('hold ' + where, legacy ? L('press') + ' 1' : base + '/down', { cont: true });
      var b = one('release ' + where, legacy ? L('press') + ' 0' : base + '/up', { pre: secs });
      if (c.name) { a.name = c.name + ' (down)'; b.name = c.name + ' (release)'; }
      return [a, b];
    }
    case 'rotate-left':
    case 'rotate-right': return [one(t.replace('-', ' ') + ' ' + where, base + '/' + t)];
    case 'step': return [one('step ' + int(c.step, 1) + ' on ' + where, base + '/step ' + int(c.step, 1))];
    case 'text': {
      var txt = String(c.text == null ? '' : c.text);
      if (txt.indexOf('"') >= 0 && !warn) warn = 'Straight double quotes are sent as ” because QLab uses them to mark the text.';
      return [one('text ' + where + ' → ' + txt, (legacy ? '/style/text/' + p + '/' + bank : base + '/style/text') + ' ' + oscString(txt))];
    }
    case 'color':
    case 'bgcolor': {
      var hex = c.hex || '#000000';
      var label = (t === 'color' ? 'text colour ' : 'background ') + where + ' → ' + hex;
      return [one(label, (legacy ? '/style/' + t + '/' + p + '/' + bank : base + '/style/' + t) + ' ' + rgb(hex))];
    }
    case 'variable': {
      var name = String(c.varName || '').trim(), val = String(c.value == null ? '' : c.value);
      if (!/^[A-Za-z0-9_-]+$/.test(name)) warn = 'Enter the variable name as it appears in Companion: letters, digits, _ and - only.';
      var arg = /^-?\d+(\.\d+)?$/.test(val.trim()) ? val.trim() : oscString(val);
      return [one('$(custom:' + (name || '?') + ') = ' + val, '/custom-variable/' + (name || 'name') + '/value ' + arg)];
    }
    case 'rescan': return [one('rescan surfaces', legacy ? '/rescan' : '/surfaces/rescan', { warn: '' })];
    case 'raw': {
      var raw = String(c.raw || '').trim();
      return [one(raw || 'custom message', raw, { warn: raw.charAt(0) === '/' ? '' : 'An OSC message starts with a slash, for example /location/1/0/0/press.' })];
    }
  }
  return [];
}

function buildCues(state) {
  var s = state.settings, out = [], n = int(s.start, 1);
  state.commands.forEach(function (c) {
    expand(c, s).forEach(function (q) {
      q.number = s.numbering ? String(s.prefix || '') + n++ : '';
      out.push(q);
    });
  });
  return out;
}

function asString(v) { return '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'; }
function asReal(v) { var x = Math.round(v * 1000) / 1000; return String(x); }

function buildScript(state) {
  var s = state.settings, cues = buildCues(state).filter(function (q) { return q.msg; });
  var v4 = String(s.qlab) === '4', patch = Math.max(1, int(s.patch, 1));
  var mode = { timeline: v4 ? 'fire_all' : 'timeline', enter: v4 ? 'fire_first_enter_group' : 'start_first_and_enter', first: v4 ? 'fire_first_go_to_next_cue' : 'start_first' }[s.groupMode] || 'timeline';
  var L = [];
  L.push('-- Creates ' + cues.length + ' Network cue' + (cues.length === 1 ? '' : 's') + ' that send OSC to Companion.');
  L.push('-- Needs network patch ' + patch + ' pointed at Companion (UDP port 12321)' + (v4 ? '.' : ', patch type "OSC message".'));
  L.push('tell application id "com.figure53.QLab.' + (v4 ? '4' : '5') + '" to tell front workspace');
  L.push('\t-- {cue name, OSC message, pre-wait, cue number, auto-continue}');
  L.push('\tset cueSpecs to {}');
  cues.forEach(function (q) {
    L.push('\tset end of cueSpecs to {' + [asString(q.name), asString(q.msg), asReal(q.pre), asString(q.number), q.cont ? 'true' : 'false'].join(', ') + '}');
  });
  L.push('');
  if (s.group) {
    L.push('\tmake type "Group"');
    L.push('\tset groupCue to last item of (selected as list)');
    L.push('\tset q name of groupCue to ' + asString(s.groupName || 'Companion'));
    L.push('\tset mode of groupCue to ' + mode);
    L.push('');
  }
  L.push('\trepeat with spec in cueSpecs');
  L.push('\t\tmake type "Network"');
  L.push('\t\tset newCue to last item of (selected as list)');
  if (v4) {
    L.push('\t\tset patch of newCue to ' + patch);
    L.push('\t\tset osc message type of newCue to custom');
    L.push('\t\tset custom message of newCue to (item 2 of spec)');
  } else {
    L.push('\t\tset network patch number of newCue to ' + patch);
    L.push('\t\tset custom string of newCue to (item 2 of spec)');
  }
  L.push('\t\tset q name of newCue to (item 1 of spec)');
  L.push('\t\tif (item 3 of spec) > 0 then set pre wait of newCue to (item 3 of spec)');
  L.push('\t\tif (item 4 of spec) is not "" then set q number of newCue to (item 4 of spec)');
  L.push('\t\tif (item 5 of spec) then set continue mode of newCue to auto_continue');
  if (s.color) L.push('\t\tset q color of newCue to ' + asString(s.color));
  if (s.group) L.push('\t\tmove cue id (uniqueID of newCue) of parent of newCue to end of groupCue');
  L.push('\tend repeat');
  L.push('end tell');
  return L.join('\n');
}

function defaultState() {
  return {
    settings: { qlab: '5', api: 'modern', patch: 1, color: '', group: true, groupName: 'Companion', groupMode: 'timeline',
                numbering: false, prefix: 'C', start: 1, page: 1, cols: 8, rows: 4, pick: 'press' },
    commands: [
      { id: 'c1', type: 'press', page: 1, row: 0, col: 0 },
      { id: 'c2', type: 'hold', page: 1, row: 0, col: 1, hold: 0.5 },
      { id: 'c3', type: 'text', page: 1, row: 1, col: 0, text: 'STANDBY' },
      { id: 'c4', type: 'bgcolor', page: 1, row: 1, col: 0, hex: '#c21f1f' },
      { id: 'c5', type: 'variable', varName: 'act', value: '2' }
    ]
  };
}
if (typeof module !== 'undefined') module.exports = { buildScript: buildScript, buildCues: buildCues, defaultState: defaultState, TYPES: TYPES };
