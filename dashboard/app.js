// Token Launch Radar — the page. Reads window.RADAR (written beside this
// page's folder by the radar program) and renders the ranked board, the
// filters, a detail view per protocol and the set-aside list of protocols
// whose token already trades. No network, no framework.

(function () {
  'use strict';
  var R = window.RADAR;
  var rows = R.rows;
  var bySlug = {};
  rows.forEach(function (r) { bySlug[r.slug] = r; });

  var state = { sort: 'rank', dir: 1, category: '', chain: '', watch: false, query: '' };

  function el(id) { return document.getElementById(id); }
  function compact(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + n;
  }
  function full(n) { return '$' + n.toLocaleString('en-US'); }
  function pct(v) {
    if (v === null || v === undefined) return '<span class="muted">n/a</span>';
    var cls = v >= 0 ? 'pos' : 'neg';
    return '<span class="' + cls + '">' + (v >= 0 ? '+' : '') + v.toFixed(1) + '%</span>';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---- header stats ------------------------------------------------------
  (function stats() {
    var top = rows[0];
    var wl = rows.filter(function (r) { return r.watchlist; }).length;
    var items = [
      [String(R.counts.protocols), 'protocols in the snapshot'],
      [String(R.counts.pre_token), 'record no token — ranked here'],
      [String(wl) + ' / ' + R.counts.watchlist, 'watchlist protocols covered'],
      [compact(top.implied_value_usd), 'top implied value: ' + top.name],
    ];
    el('stats').innerHTML = items.map(function (it) {
      return '<div class="stat"><b>' + esc(it[0]) + '</b><span>' + esc(it[1]) + '</span></div>';
    }).join('');
  })();

  // ---- filter options ----------------------------------------------------
  (function options() {
    var cats = {}, chains = {};
    rows.forEach(function (r) {
      if (r.category) cats[r.category] = true;
      r.chains.forEach(function (c) { chains[c] = true; });
    });
    el('f-category').innerHTML = '<option value="">All categories</option>' + Object.keys(cats).sort().map(function (c) {
      return '<option>' + esc(c) + '</option>';
    }).join('');
    el('f-chain').innerHTML = '<option value="">All chains</option>' + Object.keys(chains).sort().map(function (c) {
      return '<option>' + esc(c) + '</option>';
    }).join('');
  })();

  function visible() {
    var q = state.query.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (state.category && r.category !== state.category) return false;
      if (state.chain && r.chains.indexOf(state.chain) === -1) return false;
      if (state.watch && !r.watchlist) return false;
      if (q && r.name.toLowerCase().indexOf(q) === -1 && r.slug.indexOf(q) === -1) return false;
      return true;
    });
    var key = state.sort, dir = state.dir;
    var val = {
      rank: function (r) { return r.rank; },
      tvl: function (r) { return r.tvl_usd; },
      chg: function (r) { return r.change_7d === null ? -Infinity : r.change_7d; },
      implied: function (r) { return r.implied_value_usd; },
    }[key];
    out.sort(function (a, b) { return (val(a) - val(b)) * dir || a.rank - b.rank; });
    return out;
  }

  function renderBoard() {
    var list = visible();
    el('row-count').textContent = list.length + ' of ' + rows.length + ' protocols';
    el('board-empty').hidden = list.length > 0;
    el('board-body').innerHTML = list.map(function (r) {
      var chains = r.chains.slice(0, 2).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '');
      return '<tr tabindex="0" data-slug="' + esc(r.slug) + '">' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td><span class="name">' + esc(r.name) + '</span><span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td class="chains">' + esc(chains) + '</td>' +
        '<td class="num">' + compact(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num implied">' + compact(r.implied_value_usd) + '</td>' +
        '<td>' + (r.watchlist ? '<span class="wl">Watchlist</span>' : '') + '</td></tr>';
    }).join('');
    document.querySelectorAll('#board-body tr').forEach(function (tr) {
      function open() { location.hash = tr.getAttribute('data-slug'); }
      tr.addEventListener('click', open);
      tr.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') open(); });
    });
  }

  // ---- set-aside list ------------------------------------------------------
  el('live-body').innerHTML = R.live.map(function (p) {
    return '<tr><td><span class="name">' + esc(p.name) + '</span></td>' +
      '<td>' + esc(p.symbol) + '</td><td>' + esc(p.category || '—') + '</td>' +
      '<td class="num">' + compact(p.mcap_usd) + '</td><td class="num">' + compact(p.tvl_usd) + '</td></tr>';
  }).join('');

  // ---- detail view ---------------------------------------------------------
  function factorRow(label, mult, note) {
    var width = Math.max(3, Math.min(100, (mult / 1.4) * 100));
    return '<div class="factor"><span>' + esc(label) + '</span>' +
      '<span class="bar' + (mult < 0.5 ? ' low' : '') + '"><i style="width:' + width.toFixed(0) + '%"></i></span>' +
      '<span class="val">x' + mult.toFixed(2) + '</span></div>' +
      (note ? '<p class="note" style="margin:0 0 10px;color:var(--muted);font-size:13px">' + esc(note) + '</p>' : '');
  }

  function renderDetail(r) {
    var f = r.factors;
    var age = f.age_recorded
      ? f.age_days + ' days (tracked since ' + r.listed_at + ')'
      : 'unrecorded — treated as 300 days';
    var stats = [
      [full(r.implied_value_usd), 'implied value (model)'],
      [compact(r.tvl_usd), 'total value locked'],
      [r.change_7d === null ? 'n/a' : (r.change_7d >= 0 ? '+' : '') + r.change_7d.toFixed(1) + '%', 'TVL change, 7 days'],
      [String(r.rank) + ' of ' + rows.length, 'rank on this board'],
      [age, 'time with no token recorded'],
      [r.watchlist ? 'Yes — above the $50M floor' : 'No — found below the floor', 'on the house watchlist'],
    ];
    el('detail-view').innerHTML =
      '<button class="back" id="back">&larr; Back to the board</button>' +
      '<div class="detail-head"><h2>' + esc(r.name) + '</h2>' +
      (r.watchlist ? '<span class="wl">Watchlist</span>' : '') +
      '<span class="rankline">#' + r.rank + ' · ' + esc(r.category || 'Unclassified') + ' · ' + esc(r.slug) + '</span></div>' +
      '<div class="detail-grid">' + stats.map(function (s) {
        return '<div class="dstat"><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span></div>';
      }).join('') + '</div>' +
      '<p>Chains: ' + esc(r.chains.join(', ')) + '</p>' +
      '<div class="detail-cols"><div>' +
      '<h3>Why this rank</h3><ul class="why">' + r.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' +
      '<h3>The factors</h3>' +
      factorRow('Size base', 1, 'Base from the size curve: ' + full(Math.round(f.base)) + ' before multipliers.') +
      factorRow('Category prior', f.category_mult) +
      factorRow('Momentum (7d)', f.momentum_mult) +
      factorRow('Seasoning (age)', f.age_mult) +
      factorRow('Chain breadth', f.breadth_mult) +
      '</div><div>' +
      '<h3>How to farm it</h3><ol class="steps">' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '</div></div>';
    el('back').addEventListener('click', function () { location.hash = ''; });
    window.scrollTo(0, 0);
  }

  function route() {
    var slug = location.hash.replace(/^#/, '');
    var r = slug ? bySlug[slug] : undefined;
    el('board-view').hidden = !!r;
    el('detail-view').hidden = !r;
    if (r) renderDetail(r);
  }

  // ---- controls ------------------------------------------------------------
  el('f-category').addEventListener('change', function (e) { state.category = e.target.value; renderBoard(); });
  el('f-chain').addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); });
  el('f-watch').addEventListener('change', function (e) { state.watch = e.target.checked; renderBoard(); });
  el('f-query').addEventListener('input', function (e) { state.query = e.target.value; renderBoard(); });
  document.querySelectorAll('#board th button[data-sort]').forEach(function (b) {
    b.addEventListener('click', function () {
      var key = b.getAttribute('data-sort');
      if (state.sort === key) { state.dir = -state.dir; }
      else { state.sort = key; state.dir = key === 'rank' ? 1 : -1; }
      document.querySelectorAll('#board th button').forEach(function (x) { x.classList.remove('sorted', 'asc'); });
      b.classList.add(state.dir === -1 ? 'sorted' : 'asc');
      renderBoard();
    });
  });

  window.addEventListener('hashchange', route);
  renderBoard();
  route();
})();
