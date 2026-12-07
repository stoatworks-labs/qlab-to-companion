// The page: settings, the button grid, the command list and the output pane.
// Everything that decides what gets sent lives in builder.js.
(function () {
  var KEY = 'qlab-companion-builder.v1';
  var state = defaultState();
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && saved.settings && Array.isArray(saved.commands)) {
      for (var k in saved.settings) state.settings[k] = saved.settings[k];
      state.commands = saved.commands.filter(function (c) { return c && TYPES[c.type]; });
    }
  } catch (e) {}
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); };
  var uid = function () { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  // ---- Settings ----
  var pick = $('g-act');
  Object.keys(TYPES).forEach(function (t) { if (TYPES[t].loc) pick.add(new Option(TYPES[t].label, t)); });
  document.querySelectorAll('[data-s]').forEach(function (el) {
    var key = el.dataset.s;
    if (el.type === 'checkbox') el.checked = !!state.settings[key]; else el.value = state.settings[key];
    el.addEventListener('input', function () {
      state.settings[key] = el.type === 'checkbox' ? el.checked : el.value;
      if (key === 'api' || key === 'page' || key === 'cols' || key === 'rows') { renderGrid(); }
      if (key === 'api') renderList(); else refresh();
    });
  });

  // ---- Grid ----
  function renderGrid() {
    var s = state.settings, cols = Math.min(16, Math.max(1, int(s.cols, 8))), rows = Math.min(12, Math.max(1, int(s.rows, 4))), page = int(s.page, 1);
    var g = $('grid'), html = '';
    g.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(44px, 1fr))';
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var n = state.commands.filter(function (x) { return TYPES[x.type].loc && int(x.page, 1) === page && int(x.row, 0) === r && int(x.col, 0) === c; }).length;
      html += '<button type="button" data-r="' + r + '" data-c="' + c + '" class="' + (n ? 'used' : '') + '" aria-label="Add row ' + r + ', column ' + c + '">' + r + '/' + c + (n ? '<span class="n">' + n + '</span>' : '') + '</button>';
    }
    g.innerHTML = html;
  }
  $('grid').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    state.commands.push(fresh(state.settings.pick, { page: int(state.settings.page, 1), row: +b.dataset.r, col: +b.dataset.c }));
    renderList(); renderGrid();
  });
  function fresh(type, over) {
    var c = { id: uid(), type: type, page: int(state.settings.page, 1), row: 0, col: 0, hold: 0.5, step: 1, text: '', hex: '#c21f1f', varName: '', value: '', raw: '' };
    for (var k in over) c[k] = over[k];
    return c;
  }

  // ---- Command list ----
  function field(c, f, label, attrs, val) {
    return '<label class="f" for="' + c.id + '-' + f + '">' + label + '<input id="' + c.id + '-' + f + '" data-f="' + f + '" ' + attrs + ' value="' + esc(val) + '"></label>';
  }
  function rowHTML(c, i, total) {
    var T = TYPES[c.type], h = '<div class="fields">';
    h += '<label class="f" for="' + c.id + '-type">Action<select id="' + c.id + '-type" data-f="type">' +
      Object.keys(TYPES).map(function (t) { return '<option value="' + t + '"' + (t === c.type ? ' selected' : '') + '>' + TYPES[t].label + '</option>'; }).join('') + '</select></label>';
    if (T.loc) {
      h += field(c, 'page', 'Page', 'type="number" min="1"', c.page == null ? 1 : c.page);
      h += field(c, 'row', 'Row', 'type="number" min="0"', c.row == null ? 0 : c.row);
      h += field(c, 'col', 'Column', 'type="number" min="0"', c.col == null ? 0 : c.col);
    }
    if (c.type === 'hold') h += field(c, 'hold', 'Hold (seconds)', 'type="number" min="0" step="0.1"', c.hold == null ? 0.5 : c.hold);
    if (c.type === 'step') h += field(c, 'step', 'Step', 'type="number" min="1"', c.step == null ? 1 : c.step);
    if (c.type === 'text') h += field(c, 'text', 'Text', 'type="text" class="w-m"', c.text);
    if (c.type === 'color' || c.type === 'bgcolor') h += field(c, 'hex', 'Colour', 'type="color"', c.hex || '#000000');
    if (c.type === 'variable') { h += field(c, 'varName', 'Variable name', 'type="text" class="w-m" placeholder="my_variable"', c.varName); h += field(c, 'value', 'Value', 'type="text" class="w-m"', c.value); }
    if (c.type === 'raw') h += field(c, 'raw', 'OSC message', 'type="text" class="w-l" placeholder="/location/1/0/0/press"', c.raw);
    h += field(c, 'name', 'Cue name (optional)', 'type="text" class="w-m"', c.name);
    h += field(c, 'prewait', 'Pre-wait (seconds)', 'type="number" min="0" step="0.1"', c.prewait || 0);
    h += '</div><div class="cmd-foot"><div class="msgs"></div><div class="tools">' +
      '<button type="button" class="icon" data-a="up" aria-label="Move up"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
      '<button type="button" class="icon" data-a="down" aria-label="Move down"' + (i === total - 1 ? ' disabled' : '') + '>↓</button>' +
      '<button type="button" data-a="dup">Duplicate</button><button type="button" data-a="del">Remove</button></div></div>';
    return '<li class="cmd" data-id="' + c.id + '">' + h + '</li>';
  }
  function renderList() {
    var el = $('cmds');
    el.innerHTML = state.commands.length
      ? state.commands.map(function (c, i) { return rowHTML(c, i, state.commands.length); }).join('')
      : '<li class="empty">No cues yet. Click a button in the grid, or choose Add command.</li>';
    refresh();
  }
  function refresh() {
    var s = state.settings, n = 0;
    state.commands.forEach(function (c) {
      var li = document.querySelector('li.cmd[data-id="' + c.id + '"]'); if (!li) return;
      var qs = expand(c, s), warn = '';
      li.querySelector('.msgs').innerHTML = qs.map(function (q) {
        n++; if (q.warn) warn = q.warn;
        return '<code><span class="idx">' + n + '</span>' + esc(q.msg || '(empty)') + '</code>';
      }).join('') + (warn ? '<span class="warn">' + esc(warn) + '</span>' : '');
      li.classList.toggle('has-warn', !!warn);
      var nameEl = li.querySelector('[data-f="name"]');
      if (nameEl) nameEl.placeholder = expand({ __proto__: c, name: '' }, s)[0].name.replace(/ \(down\)$/, '');
    });
    var cues = buildCues(state).filter(function (q) { return q.msg; });
    $('count').textContent = cues.length + (cues.length === 1 ? ' cue' : ' cues');
    $('out').innerHTML = esc(buildScript(state)).split('\n').map(function (l) { return /^\s*--/.test(l) ? '<span class="c">' + l + '</span>' : l; }).join('\n');
    $('copy').disabled = !cues.length;
    var patch = Math.max(1, int(s.patch, 1));
    $('how-patch').innerHTML = String(s.qlab) === '4'
      ? 'In QLab, open Settings → Network and point patch ' + patch + ' at the Companion computer, port <code>12321</code>.'
      : 'In QLab, open Settings → Network and set patch ' + patch + ' to type <code>OSC message</code>, with the Companion computer as destination and port <code>12321</code>. Use <code>localhost</code> if Companion runs on the same Mac.';
    $('status').textContent = '';
    save();
  }
  $('cmds').addEventListener('input', function (e) {
    var el = e.target, li = el.closest('li.cmd'); if (!li || !el.dataset.f) return;
    var c = state.commands.find(function (x) { return x.id === li.dataset.id; }); if (!c) return;
    c[el.dataset.f] = el.value;
    if (el.dataset.f === 'type') renderList(); else refresh();
    if (/^(type|page|row|col)$/.test(el.dataset.f)) renderGrid();
  });
  $('cmds').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-a]'); if (!b) return;
    var id = b.closest('li.cmd').dataset.id, i = state.commands.findIndex(function (x) { return x.id === id; }), a = b.dataset.a, list = state.commands;
    if (a === 'del') list.splice(i, 1);
    if (a === 'dup') { var copy = JSON.parse(JSON.stringify(list[i])); copy.id = uid(); list.splice(i + 1, 0, copy); }
    if (a === 'up' && i > 0) list.splice(i - 1, 0, list.splice(i, 1)[0]);
    if (a === 'down' && i < list.length - 1) list.splice(i + 1, 0, list.splice(i, 1)[0]);
    renderList(); renderGrid();
  });
  $('add').addEventListener('click', function () {
    var last = state.commands[state.commands.length - 1];
    var over = last && TYPES[last.type].loc ? { page: last.page, row: last.row, col: int(last.col, 0) + 1 } : {};
    state.commands.push(fresh('press', over)); renderList(); renderGrid();
  });
  $('clear').addEventListener('click', function () { state.commands = []; renderList(); renderGrid(); });
  $('copy').addEventListener('click', function () {
    var text = buildScript(state), st = $('status');
    function fallback() {
      var r = document.createRange(); r.selectNodeContents($('out'));
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      st.textContent = 'The script is selected. Press ⌘C to copy it.';
    }
    try { navigator.clipboard.writeText(text).then(function () { st.textContent = 'Script copied. Paste it into Script Editor or a QLab Script cue.'; }, fallback); }
    catch (e) { fallback(); }
  });

  renderGrid(); renderList();
})();
