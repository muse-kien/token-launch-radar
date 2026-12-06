// Launch Radar — renders window.RADAR (board, filters, detail, set-aside, audit). No network. Hash routes: #/detail/<slug>, #/filter/watchlist.

(function () {
  'use strict';

  function el(id) { return document.getElementById(id); }
  function finite(n) { return typeof n === 'number' && Number.isFinite(n); }
  function compact(n) {
    if (!finite(n)) return '—';
    var sign = n < 0 ? '-' : '';
    var a = Math.abs(n);
    if (a >= 1e9) return sign + '$' + (a / 1e9).toFixed(2) + 'B';
    if (a >= 999500) return sign + '$' + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e6) return sign + '$' + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return sign + '$' + (a / 1e3).toFixed(0) + 'K';
    if (a >= 999.5) return sign + '$1K';
    return sign + '$' + a.toFixed(0);
  }
  function full(n) {
    if (!finite(n)) return '—';
    return (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
  }
  function pct(v) {
    if (v === null || v === undefined || !Number.isFinite(v)) return '<span class="muted">n/a</span>';
    var cls = v >= 0 ? 'pos' : 'neg';
    return '<span class="' + cls + '">' + (v >= 0 ? '+' : '') + v.toFixed(1) + '%</span>';
  }
  function netFmt(n) {
    if (!finite(n)) return '—';
    return (n < 0 ? '-$' : '+$') + Math.abs(n).toFixed(2);
  }
  // Bootstrap rank range '#lo–#hi' (v8.2); '—' when data.js predates it.
  function rankRange(r) {
    if (!finite(r.rankLo) || !finite(r.rankHi)) return '—';
    return '#' + Math.round(r.rankLo) + '–#' + Math.round(r.rankHi);
  }
  function verdictLabel(r) {
    if (r.low_capital_efficiency) return 'Low Capital Efficiency / Skip for Small Size';
    if (DISCLOSED_LIMITATIONS[r.slug]) return 'Farm* (mechanical; disclosed limitation)';
    return 'Clears gas below $25k';
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // Test hooks for the pure formatters.
  window.RADAR_TEST_HOOKS = { compact: compact, full: full, pct: pct, esc: esc, netFmt: netFmt };

  function showDataError() {
    var note = 'data.js could not be loaded. Run “node main.ts” to generate it from the snapshot, then reload.';
    var stats = el('stats');
    if (stats) stats.innerHTML = '<div class="stat"><b>Data unavailable</b><span>' + esc(note) + '</span></div>';
    var strip = el('integrity');
    if (strip) strip.innerHTML = '';
    var empty = el('board-empty');
    if (empty) { empty.hidden = false; empty.textContent = note; }
    var count = el('row-count');
    if (count) count.textContent = '';
    var body = el('board-body');
    if (body) body.innerHTML = '';
    var liveBody = el('live-body');
    if (liveBody) liveBody.innerHTML = '';
    var excludedBody = el('excluded-body');
    if (excludedBody) excludedBody.innerHTML = '';
  }

  var R = window.RADAR;
  if (window.RADAR_LOAD_FAILED || !R || !Array.isArray(R.rows) ||
      !R.counts || typeof R.counts !== 'object') {
    showDataError();
    return;
  }
  var rows = R.rows;
  var live = Array.isArray(R.live) ? R.live : [];
  var tokWatch = Array.isArray(R.tokenizedWatchlist) ? R.tokenizedWatchlist : [];
  var audit = R.audit || null;
  var bySlug = Object.create(null);
  rows.forEach(function (r) { bySlug[r.slug] = r; });

  // Known-limitation rows (display only: no slug here influences any score).
  var DISCLOSED_LIMITATIONS = {
    'usdd': 'its parent ecosystem TRON already has TRX, and the protocol is itself a live stablecoin',
    'bittensor-dtao': 'its parent ecosystem Bittensor already has TAO',
  };

  var state = { sort: 'rank', category: '', chain: '', watch: false, hideLow: false, query: '' };

  (function stats() {
    if (rows.length === 0) {
      el('stats').innerHTML = '<div class="stat"><b>No data available</b><span>the snapshot ranked no protocols</span></div>';
      return;
    }
    var top = rows[0];
    var wl = rows.filter(function (r) { return r.watchlist; }).length;
    var items = [
      [String(R.counts.protocols), 'protocols in the snapshot'],
      [String(rows.length), 'ranked on this board'],
      [String(wl) + ' / ' + R.counts.watchlist, 'watchlist protocols covered'],
      [compact(top.implied_value_usd), 'top Peer-Median Implied EV: ' + top.name],
    ];
    el('stats').innerHTML = items.map(function (it) {
      return '<div class="stat"><b>' + esc(it[0]) + '</b><span>' + esc(it[1]) + '</span></div>';
    }).join('');
  })();

  (function options() {
    var cats = {}, chains = {};
    rows.forEach(function (r) {
      if (r.category) cats[r.category] = true;
      r.chains.forEach(function (c) { chains[c] = true; });
    });
    el('cat').innerHTML = '<option value="">All categories</option>' + Object.keys(cats).sort().map(function (c) {
      return '<option>' + esc(c) + '</option>';
    }).join('');
    el('chain').innerHTML = '<option value="">All chains</option>' + Object.keys(chains).sort().map(function (c) {
      return '<option>' + esc(c) + '</option>';
    }).join('');
  })();

  function visible() {
    var q = state.query.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (state.category && r.category !== state.category) return false;
      if (state.chain && r.chains.indexOf(state.chain) === -1) return false;
      if (state.watch && !r.watchlist) return false;
      if (state.hideLow && r.low_capital_efficiency) return false;
      if (q && r.name.toLowerCase().indexOf(q) === -1 && r.slug.indexOf(q) === -1) return false;
      return true;
    });
    var val = {
      rank: function (r) { return r.rank; },
      tvl: function (r) { return r.tvl_usd; },
      change: function (r) { return r.change_7d === null ? -Infinity : r.change_7d; },
      p: function (r) { return r.p_launch; },
      mcap: function (r) { return r.implied_mcap_usd; },
    }[state.sort] || function (r) { return r.rank; };
    var dir = state.sort === 'rank' ? 1 : -1;
    out.sort(function (a, b) { return (val(a) - val(b)) * dir || a.rank - b.rank; });
    return out;
  }

  function renderBoard() {
    var list = visible();
    el('row-count').textContent = list.length + ' of ' + rows.length + ' protocols';
    if (rows.length === 0) {
      el('board-empty').textContent = 'No data available — the radar ranked no protocols from this snapshot.';
    }
    el('board-empty').hidden = list.length > 0;
    el('board-body').innerHTML = list.map(function (r) {
      var badges = (r.watchlist ? ' <span class="wl">Watchlist</span>' : '') +
        (r.coverageBadge ? ' <span class="coverage">' + esc(r.coverageBadge) + '</span>' : '') +
        (DISCLOSED_LIMITATIONS[r.slug] ? ' <span class="disclosed">Disclosed limitation</span>' : '') +
        (r.low_capital_efficiency ? ' <span class="low-eff">Skip for small size</span>' : '');
      return '<tr tabindex="0" data-slug="' + esc(r.slug) + '">' +
        '<td class="rank">' + esc(String(r.rank)) + '</td>' +
        '<td><span class="name">' + esc(r.name) + '</span>' + badges + '<span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td class="num">' + compact(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + (finite(r.p_launch) ? (r.p_launch * 100).toFixed(1) + '%' : '—') + '</td>' +
        '<td class="num">' + compact(r.implied_mcap_usd) + '</td>' +
        '<td class="num implied">' + compact(r.implied_value_usd) + '</td>' +
        '<td class="num">' + rankRange(r) + '</td>' +
        '<td class="num">' + (finite(r.farmer_yield_bps) ? r.farmer_yield_bps + ' bps' : '—') + '</td>' +
        '<td class="num">' + (r.break_even_capital_usd === -1 ? '—' : compact(r.break_even_capital_usd)) + '</td>' +
        '<td class="num">' + netFmt(r.net_usd_per_hr_10k) + ' / ' + netFmt(r.net_usd_per_hr_25k) + '</td></tr>';
    }).join('');
    document.querySelectorAll('#board-body tr').forEach(function (tr) {
      function open() { location.hash = '#/detail/' + tr.getAttribute('data-slug'); }
      tr.addEventListener('click', open);
      tr.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') open(); });
    });
  }

  el('tokenized-note').textContent = tokWatch.length === 0
    ? 'On this snapshot, 0 of the 40 watchlist protocols record a token — all 40 sit in the ranked board above. The table below is the tokenized peer set (largest by market cap).'
    : tokWatch.length + ' of the 40 watchlist protocols already record a token and are excluded from the ranked board above: ' +
      tokWatch.map(function (w) { return w.name + ' (' + w.reason + ')'; }).join('; ') + '.';
  el('live-body').innerHTML = live.map(function (p) {
    return '<tr><td><span class="name">' + esc(p.name) + '</span></td>' +
      '<td>' + esc(p.symbol) + '</td><td>' + esc(p.category || '—') + '</td>' +
      '<td class="num">' + compact(p.tvl_usd) + '</td><td class="num">' + compact(p.mcap_usd) + '</td></tr>';
  }).join('');

  // Set-aside buckets.
  var inherited = Array.isArray(R.inheritedToken) ? R.inheritedToken : [];
  var structural = Array.isArray(R.structuralNonLaunch) ? R.structuralNonLaunch : [];
  var excludedNote = el('excluded-note');
  if (excludedNote) {
    excludedNote.textContent = inherited.length + ' rows inherit an existing token from a tokenized parent brand in the same snapshot, and ' +
      structural.length + ' rows trip a structural test (a custodial/peg category, the brief\'s own exchange-name or wrapped/staked product-name tests, or the listed-parent brand list); neither group is ranked as a fresh launch. Watchlist rows are never set aside: the gate requires every watchlist protocol among the board\'s rows. ' +
      'Rows below are ranked by the P(launch) they would have carried.';
  }
  function excludedRow(p, bucket) {
    return '<tr><td><span class="name">' + esc(p.name) + '</span></td><td>' + bucket + '</td><td>' +
      esc(p.category || '—') + '</td><td class="num">' + compact(p.tvl_usd) + '</td><td class="num">' +
      (finite(p.p_launch) ? (p.p_launch * 100).toFixed(1) + '%' : '—') + '</td><td class="num">' +
      (finite(p.p_launch_cured) ? (p.p_launch_cured * 100).toFixed(1) + '%' : '—') + '</td><td>' + esc(p.reason) + '</td></tr>';
  }
  var excludedBody = el('excluded-body');
  if (excludedBody) {
    var pOf = function (p) { return finite(p.p_launch) ? p.p_launch : -1; };
    var excludedRows = inherited.map(function (p) { return { slug: p.slug, p: pOf(p), html: excludedRow(p, 'Inherited token') }; })
      .concat(structural.map(function (p) { return { slug: p.slug, p: pOf(p), html: excludedRow(p, 'Structural set-aside') }; }));
    excludedRows.sort(function (a, b) { return (b.p - a.p) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0); });
    excludedBody.innerHTML = excludedRows.map(function (r) { return r.html; }).join('');
  }

  (function integrityStrip() {
    var host = el('integrity');
    if (!host) return;
    var setAside = inherited.length + structural.length;
    var accounted = R.counts.live + rows.length + setAside;
    var nValPeers = audit && audit.valuation && finite(audit.valuation.nTrain) ? audit.valuation.nTrain : '—';
    var equation = R.counts.protocols + ' protocols in the snapshot = ' +
      R.counts.live + ' already tokenized (the peer record — ' + nValPeers + ' with market caps fit the valuation) + ' +
      rows.length + ' ranked on this board + ' + setAside + ' set aside (' +
      inherited.length + ' inherited-token, ' + structural.length +
      ' structural), each shown below with its reason';
    host.innerHTML = '<b>Accounting</b><span>' + esc(equation) + ' — ' +
      (accounted === R.counts.protocols
        ? accounted + ' of ' + R.counts.protocols + ' accounted for; nothing is silently dropped. This is an accounting check only: the parts sum to the snapshot total, which proves the accounting, not the classification.'
        : 'ACCOUNTING MISMATCH: the parts sum to ' + accounted + ', not ' + R.counts.protocols + '.') +
      '</span>';
  })();

  function termTable(terms, metric1, metric2) {
    return '<table><thead><tr><th>Term</th><th>Verdict</th><th>' + metric1 + '</th><th>' + metric2 + '</th><th>Why</th></tr></thead><tbody>' +
      terms.map(function (t) {
        return '<tr><td>' + esc(t.label) + '</td><td class="' + (t.kept ? 'kept' : 'rejected') + '">' +
          (t.kept ? 'Kept' : 'Rejected') + '</td><td class="num">' +
          (finite(t.test1) ? t.test1.toFixed(3) : '—') + ' <span class="muted">(base ' +
          (finite(t.test1Baseline) ? t.test1Baseline.toFixed(3) : '—') + ')</span></td><td class="num">' +
          (finite(t.test2) ? t.test2.toFixed(3) : '—') + ' <span class="muted">(base ' +
          (finite(t.test2Baseline) ? t.test2Baseline.toFixed(3) : '—') + ')</span></td><td>' +
          esc(t.reason) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  (function renderAudit() {
    var host = el('audit');
    if (!audit) { host.innerHTML = '<p>No audit data in this build.</p>'; return; }
    var v = audit.valuation, o = audit.odds, g = audit.integrity;
    var html = '<h3>Valuation — ridge on ln(mcap/TVL), ' + v.nTrain + ' tokenized peers with mcap &gt; 0 and TVL &gt; 0</h3>' +
      '<p>Intercept (mean ln(mcap/TVL)) ' + v.intercept.toFixed(3) + '. Held-out RMSE: stratified 5-fold ' +
      v.test1Rmse.toFixed(3) + ' vs intercept-only baseline ' + v.baselineTest1Rmse.toFixed(3) +
      '; temporal cohort holdout ' + v.test2Rmse.toFixed(3) + ' vs baseline ' + v.baselineTest2Rmse.toFixed(3) +
      '. Point estimate is the log-scale point estimate exp(ŷ) (the conditional median only if the log residuals are symmetric — see Calibration below); Duan smearing ' + v.duanSmearing.toFixed(2) +
      ' is a diagnostic only and leaves all ranks unchanged. 80% prediction interval from out-of-fold residuals: ' +
      v.pi80Lo.toFixed(2) + ' to +' + v.pi80Hi.toFixed(2) + ' log points.</p>' +
      termTable(v.terms, 'Test 1 RMSE', 'Test 2 RMSE') +
      (function calibrationHtml() {
        var parts = [];
        if (finite(v.impliedR2) || finite(v.oofMedianResidual) || finite(v.pi80Coverage)) {
          parts.push('<h3>Calibration &amp; residual diagnostics — Target 1</h3><p>Implied out-of-sample R² ' +
            (finite(v.impliedR2) ? (v.impliedR2 * 100).toFixed(1) + '%' : '—') +
            ' (1 − Test-1 RMSE² / baseline RMSE²). Out-of-fold median residual ' +
            (finite(v.oofMedianResidual) ? (v.oofMedianResidual >= 0 ? '+' : '') + v.oofMedianResidual.toFixed(2) : '—') +
            ' log points — the point estimate is the conditional median only if the log residuals are symmetric. ' +
            'Empirical 80% PI coverage out-of-fold ' +
            (finite(v.pi80Coverage) ? (v.pi80Coverage * 100).toFixed(1) + '%' : '—') + ' (target 80%).</p>');
        }
        if (Array.isArray(v.categoryResiduals) && v.categoryResiduals.length > 0) {
          parts.push('<table><thead><tr><th>Category</th><th class="num">n</th><th class="num">Median observed mcap/TVL</th><th class="num">Median predicted mcap/TVL</th><th class="num">OOF log-residual bias</th><th class="num">80% PI coverage</th></tr></thead><tbody>' +
            v.categoryResiduals.map(function (c) {
              return '<tr><td>' + esc(c.category) + '</td><td class="num">' + esc(String(c.n)) + '</td><td class="num">' +
                (finite(c.medianObservedMcapTvl) ? c.medianObservedMcapTvl.toFixed(3) : '—') + '</td><td class="num">' +
                (finite(c.medianPredictedMcapTvl) ? c.medianPredictedMcapTvl.toFixed(3) : '—') + '</td><td class="num">' +
                (finite(c.oofBias) ? (c.oofBias >= 0 ? '+' : '') + c.oofBias.toFixed(2) : '—') + '</td><td class="num">' +
                (finite(c.pi80Coverage) ? (c.pi80Coverage * 100).toFixed(0) + '%' : '—') + '</td></tr>';
            }).join('') + '</tbody></table>');
        }
        return parts.join('');
      })() +
      (function huberHtml() {
        var h = v.huber;
        if (!h || !finite(h.test1Rmse)) return '';
        var beta = v.coefficients[0] ? v.coefficients[0].coefficient : NaN;
        return '<h3>Huber comparison — Target 1</h3><p>Same ' + v.nTrain + ' peers, same gated term, fitted by Huber IRLS (k = ' + h.k.toFixed(3) + ') instead of ridge: β ' +
          h.coefficient.toFixed(3) + ' vs ridge ' + (finite(beta) ? beta.toFixed(3) : '—') + '; held-out RMSE ' +
          h.test1Rmse.toFixed(3) + ' / ' + h.test2Rmse.toFixed(3) + ' vs ridge ' + v.test1Rmse.toFixed(3) + ' / ' + v.test2Rmse.toFixed(3) +
          '. Headline stays ridge: Huber was not a gated candidate, so switching estimators on Test 2 alone would be cherry-picking.</p>';
      })() +
      '<h3>Token odds — L2 logistic on has_token, all ' + o.nTrain + ' protocols</h3>' +
      '<p>Base tokenization rate ' + (o.baseRate * 100).toFixed(1) + '%. Held-out log-loss: test 1 ' +
      o.test1LogLoss.toFixed(3) + ' (baseline ' + o.baselineTest1LogLoss.toFixed(3) + '), test 2 ' +
      o.test2LogLoss.toFixed(3) + ' (baseline ' + o.baselineTest2LogLoss.toFixed(3) + '). Brier: test 1 ' +
      o.test1Brier.toFixed(3) + ', test 2 ' + o.test2Brier.toFixed(3) +
      '. Out-of-fold calibration error (ECE) ' + (finite(o.ece) ? o.ece.toFixed(3) : '—') +
      ' (has_token propensity — the 12-month hazard derived from it has no launch outcomes to calibrate against). ' + (o.hazardUsed
        ? 'The age term survived with a positive slope (' + (o.ageSlope === null ? '—' : o.ageSlope.toFixed(2)) +
          '), so P(launch) is the UNCURED 12-month conditional hazard (plateau c = 1) under the stated stationarity assumption. ' +
          'P(launch) means the probability of launching within 365 days, given still tokenless, uncured (cure shown as sensitivity). ' +
          'The cure/plateau scaling (c = ' +
          (finite(o.curePlateau) ? o.curePlateau.toFixed(3) : '—') + ' from ' + o.curePlateauN +
          ' protocols older than 3 years) is OFF in the headline (it double-counts the never-launchers and fails the temporal-cohort gate). The cured hazard is shown only as a sensitivity column.'
        : 'The age term did not survive with a positive slope, so P(launch) is the calibrated peer-set propensity directly.') +
      '</p>' +
      (function fittedParamsHtml() {
        if (!finite(o.intercept) && !o.ageBetas) return '';
        var betas = o.ageBetas && finite(o.ageBetas.lnAge) && finite(o.ageBetas.lnAgeSq) && finite(o.ageBetas.missingAge)
          ? 'Age betas (standardized): ln(age) ' + (o.ageBetas.lnAge >= 0 ? '+' : '') + o.ageBetas.lnAge.toFixed(3) +
            ', ln(age)² ' + (o.ageBetas.lnAgeSq >= 0 ? '+' : '') + o.ageBetas.lnAgeSq.toFixed(3) +
            ', missing-age flag ' + (o.ageBetas.missingAge >= 0 ? '+' : '') + o.ageBetas.missingAge.toFixed(3) + '. '
          : '';
        return '<p>Fitted parameters: intercept ' + (finite(o.intercept) ? o.intercept.toFixed(3) : '—') + '. ' + betas +
          'Empirical-Bayes prior strength m = ' + (finite(o.ebPriorM) ? o.ebPriorM : '—') + ' (category and chain priors).</p>';
      })() +
      (o.cureCalibration && Array.isArray(o.cureCalibration.buckets)
        ? '<h3>Target 2 calibration — observed vs fitted, by age bucket (temporal holdout)</h3>' +
          '<table><thead><tr><th>Age bucket</th><th class="num">n</th><th class="num">Observed tokenized</th><th class="num">Uncured F(t)</th><th class="num">Cured c·F(t)</th></tr></thead><tbody>' +
          o.cureCalibration.buckets.map(function (b) {
            var span = b.ageHiDays === null ? (b.ageLoDays / 365) + 'y+' : (b.ageLoDays / 365) + '–' + (b.ageHiDays / 365) + 'y';
            return '<tr><td>' + esc(span) + '</td><td class="num">' + esc(String(b.n)) + '</td><td class="num">' +
              (b.observedRate * 100).toFixed(1) + '%</td><td class="num">' + (b.meanUncured * 100).toFixed(1) + '%</td><td class="num">' +
              (b.meanCure * 100).toFixed(1) + '%</td></tr>';
          }).join('') + '</tbody></table>' +
          '<p>Mean absolute error: cured ' + o.cureCalibration.maeCure.toFixed(3) + ' vs uncured ' + o.cureCalibration.maeUncured.toFixed(3) +
          ' — the cured curve sits below the observed rate in every age bucket, so the cure is OFF in the headline; the cured P is shown only as a sensitivity.</p>'
        : '<p>Cure calibration is not available on this snapshot.</p>') +
      (function aucHtml() {
        if (!finite(o.aucTest1) || !finite(o.aucTest2)) return '';
        return '<h3>Peer-odds discrimination — held-out ROC-AUC</h3><p>ROC-AUC of the out-of-fold propensity P(has_token) against has_token: ' +
          o.aucTest1.toFixed(3) + ' on Test 1 (n = ' + o.aucN1 + '), ' + o.aucTest2.toFixed(3) + ' on Test 2 (n = ' + o.aucN2 + ', dated rows only). ' +
          'The headline P(launch) score itself (the 12-month hazard) scores ' + (finite(o.aucHazardTest1) ? o.aucHazardTest1.toFixed(3) : '—') + ' / ' + (finite(o.aucHazardTest2) ? o.aucHazardTest2.toFixed(3) : '—') +
          ' — lower by construction: the hazard is a forward conditional probability, so older tokenized rows score low on it. Neither is launch prediction: the snapshot has no launch outcomes.</p>';
      })() +
      termTable(o.terms, 'Test 1 log-loss', 'Test 2 log-loss') +
      '<h3>Integrity checks</h3><ul class="checks">' +
      '<li>' + g.watchlistPreToken + ' / ' + g.snapshotWatchlist + ' watchlist protocols in the pre-token rank; ' +
      g.watchlistTokenized + ' watchlist protocols already tokenized (shown separately, never ranked above a pre-token row).</li>' +
      '<li>' + (Array.isArray(g.watchlistMissing) ? g.watchlistMissing.length : 0) + ' watchlist slugs missing from the snapshot' +
      (Array.isArray(g.watchlistMissing) && g.watchlistMissing.length > 0 ? ' (' + g.watchlistMissing.map(esc).join(', ') + ')' : '') +
      ' — a coverage failure, reported here, never silently skipped.</li>' +
      '<li>' + g.tokenizedInRank + ' tokenized rows inside the pre-token rank (must be 0).</li>' +
      '<li>' + (finite(g.structuralExcluded) ? g.structuralExcluded : 0) + ' non-watchlist rows set aside by a structural test — custodial/peg category, exchange product, derivative product name, or listed-parent brand (audited bucket, not ranked).</li>' +
      '<li>' + (finite(g.inheritedExcluded) ? g.inheritedExcluded : 0) + ' non-watchlist rows inherit an existing token from a tokenized parent brand in the same snapshot (audited bucket, not ranked).</li>' +
      '<li>Cure plateau c = ' + (finite(g.curePlateau) ? g.curePlateau.toFixed(3) : '—') + ' (sensitivity only — the headline P(launch) is uncured, because the cure fails the temporal-cohort gate); a null listed_at is imputed to the earliest recorded listing date' + (g.ageFloorDate ? ' (' + esc(g.ageFloorDate) + ')' : '') + ', never to the median age.</li>' +
      '<li>' + g.mcapAnomalies + ' snapshot rows with mcap_usd &gt; 0 but no token identifiers (anomalies, counted as tokenized).</li>' +
      '<li>' + g.nonFiniteOutputs + ' non-finite outputs (must be 0).</li>' +
      '<li>Fold splits deterministic (fixed seed 20261114); all preprocessing fitted inside each training fold.</li>' +
      '<li>Snapshot: ' + g.snapshotProtocols + ' protocols, sha256 ' + esc(g.snapshotSha256 || 'not recorded') + '.</li>' +
      '</ul>' +
      (function robustnessHtml() {
        var rb = audit.robustness;
        if (!rb || !rb.refit642 || !Array.isArray(rb.perturbations)) return '';
        var refit = rb.refit642;
        var moves = Array.isArray(refit.largestMoves) && refit.largestMoves.length > 0
          ? 'Largest rank moves: ' + refit.largestMoves.map(function (m) {
            return esc(m.name) + ' #' + m.fromRank + ' → #' + m.toRank;
          }).join('; ') + '. '
          : '';
        var mono = rb.hazardMonotonicity && finite(rb.hazardMonotonicity.minDeltaF)
          ? 'Hazard monotonicity: F(t+365) − F(t) is positive on ' +
            (rb.hazardMonotonicity.rowsChecked - rb.hazardMonotonicity.nonPositiveCount) + ' of ' +
            rb.hazardMonotonicity.rowsChecked + ' scored rows (smallest ΔF ' +
            rb.hazardMonotonicity.minDeltaF.toFixed(3) + '). '
          : '';
        return '<h3>Robustness — how much does the board move when the fitted choices move?</h3>' +
          '<p>Target 2 refit on the 642 eligible rows (416 tokenized + 226 ranked): base rate ' +
          (refit.baseRate * 100).toFixed(1) + '% (headline ' + (o.baseRate * 100).toFixed(1) + '%); keeps [' +
          (Array.isArray(refit.keptGroups) ? refit.keptGroups.join(', ') : '—') + ']; held-out log-loss ' +
          refit.test1LogLoss.toFixed(3) + ' / ' + refit.test2LogLoss.toFixed(3) + ' vs headline ' +
          refit.headlineTest1LogLoss.toFixed(3) + ' / ' + refit.headlineTest2LogLoss.toFixed(3) +
          '. Spearman ρ vs the headline board ' + refit.spearmanRho.toFixed(3) + '; top-15 overlap ' + refit.top15Overlap +
          '/15; top-50 overlap ' + refit.top50Overlap + '/50. ' + moves + mono + '</p>' +
          (function bootstrapHtml() {
            var boot = audit.bootstrap;
            if (!boot || !finite(boot.medianWidth)) return '';
            return '<p>Bootstrap rank ranges (' + boot.replicates + ' seeded resamples of both training sets, seed ' + boot.seed +
              '): median span ' + boot.medianWidth.toFixed(0) + ' ranks (mean ' + boot.meanWidth.toFixed(0) +
              '); the widest top-15 range spans ' + boot.top15MaxWidth + ' ranks, and ' + boot.top15WithinTop50 +
              ' of the top 15 stay inside the top 50 in every replicate. Exact ranks are fragile; the top set is fairly stable.</p>';
          })() +
          '<table><thead><tr><th>Perturbation</th><th class="num">Spearman ρ</th><th class="num">Top-15 overlap</th><th class="num">Top-50 overlap</th><th class="num">Median EV</th><th class="num">Farm rows</th></tr></thead><tbody>' +
          rb.perturbations.map(function (p) {
            return '<tr><td>' + esc(p.perturbation) + '</td><td class="num">' +
              (finite(p.spearmanRho) ? p.spearmanRho.toFixed(3) : '—') + '</td><td class="num">' +
              esc(String(p.top15Overlap)) + '/15</td><td class="num">' + esc(String(p.top50Overlap)) + '/50</td><td class="num">' +
              compact(p.medianEvUsd) + '</td><td class="num">' + esc(String(p.farmCount)) + '</td></tr>';
          }).join('') + '</tbody></table>' +
          '<p>Under Duan smearing, ' + rb.duanFlipCount + ' of the 30 Skip rows would flip to Farm ' +
          '(every Skip row with break-even ≤ $' + Math.round(rb.duanSkipThreshold).toLocaleString('en-US') +
          '); ranks cannot move under a uniform scale — Duan stays a diagnostic.</p>';
      })() +
      '<p>Honest limits, stated plainly: the snapshot has no launch outcomes, so no model here is trained on observed launches. ' +
      'Token odds are a cross-sectional peer propensity (or a stationary-hazard transform of it), subject to survivorship bias and cohort effects. ' +
      'Market-cap values are peer-implied medians with a wide 80% interval; the residual RMSE above 2 log points means a typical peer is mispriced by a typical factor of ~8× (e^2.09). ' +
      'The structural tests are hand-coded rules, never gated — a set-aside is not a claim a row will never launch. ' +
      'Two top-board rows carry a known limitation the snapshot cannot catch: USDD (its parent ecosystem TRON already has TRX; the protocol is itself a live stablecoin) and Bittensor dTAO (TAO). Both are house watchlist rows, so they stay ranked with a “Disclosed limitation” badge. ' +
      'Watchlist rows are exempt from both set-aside rules, so a watchlist row sitting high on the board is partly a coverage fact, not model validation — the count of watchlist rows in the top 50 is reported as coverage, never as evidence of quality. ' +
      'Farm yields assume a 5–10% user allocation of the implied market cap and are a proxy, not a promise.</p>';
    host.innerHTML = html;
  })();

  function termsTable(terms, unit) {
    if (!terms || terms.length === 0) return '<p>Intercept only — no fitted term survived the out-of-sample gates.</p>';
    return '<table class="terms"><thead><tr><th>Term</th><th class="num">Contribution (' + unit + ')</th></tr></thead><tbody>' +
      terms.map(function (t) {
        return '<tr><td>' + esc(t.label) + '</td><td class="num">' + (t.contribution >= 0 ? '+' : '') + t.contribution.toFixed(2) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  function renderDetail(r) {
    var age = r.listed_at ? 'tracked since ' + r.listed_at : 'unrecorded — age imputed to the earliest recorded listing date (pre-backfill floor)';
    var stats = [
      [full(r.implied_value_usd), 'Peer-Median Implied EV'],
      [(r.p_launch * 100).toFixed(1) + '%', 'P(launch) within 365 days, given still tokenless (uncured)'],
      [(finite(r.p_launch_cured) ? (r.p_launch_cured * 100).toFixed(1) + '%' : '—'), 'Cured P — sensitivity only'],
      [full(r.implied_mcap_usd), 'peer-implied market cap'],
      [full(r.implied_mcap_lo_usd) + ' – ' + full(r.implied_mcap_hi_usd), '80% prediction interval'],
      [compact(r.tvl_usd), 'total value locked'],
      [r.change_7d === null ? 'n/a' : (r.change_7d >= 0 ? '+' : '') + r.change_7d.toFixed(1) + '%', 'TVL change, 7 days'],
      [String(r.rank) + ' of ' + rows.length, 'rank on this board'],
      [rankRange(r), 'bootstrap rank range (25 seeded resamples of both training sets)'],
      [age, 'time with no token recorded'],
      [r.watchlist ? 'Yes — above the $50M floor' : 'No — found below the floor', 'on the house watchlist'],
      [verdictLabel(r), 'small-account verdict'],
      [r.break_even_capital_usd === -1 ? '—' : full(r.break_even_capital_usd), 'break-even capital'],
      [netFmt(r.net_usd_per_hr_10k), 'net value per operator hour at $10,000 of capital'],
      [netFmt(r.net_usd_per_hr_25k), 'net value per operator hour at $25,000 of capital'],
      [finite(r.annual_hours) ? r.annual_hours.toFixed(2) + ' h' : '—', 'operator hours per year (setup + 52 × weekly)'],
      [r.farmer_yield_bps + ' bps', 'implied farmer yield'],
    ];
    var peers = (r.peers || []).map(function (p) {
      return '<tr><td>' + esc(p.name) + '</td><td class="num">' + compact(p.mcap_usd) + '</td><td class="num">' + p.mcap_tvl.toFixed(3) + '</td></tr>';
    }).join('');
    el('detail').innerHTML =
      '<button class="back" id="back">&larr; Back to the board</button>' +
      '<div class="detail-head"><h2>' + esc(r.name) + '</h2>' +
      (r.watchlist ? '<span class="wl">Watchlist</span>' : '') +
      (r.coverageBadge ? '<span class="coverage">' + esc(r.coverageBadge) + '</span>' : '') +
      (r.low_capital_efficiency ? '<span class="low-eff">Skip for small size</span>' : '') +
      '<span class="rankline">#' + esc(String(r.rank)) + ' · ' + esc(r.category || 'Unclassified') + ' · ' + esc(r.slug) + '</span></div>' +
      (DISCLOSED_LIMITATIONS[r.slug]
        ? '<p class="limit-note">Known limitation, disclosed: ' + esc(DISCLOSED_LIMITATIONS[r.slug]) +
          ' — a fact the snapshot cannot catch. This row is a house watchlist row, so it stays ranked with the limitation disclosed here, in the footer and in the audit panel.</p>'
        : '') +
      '<div class="detail-grid">' + stats.map(function (s) {
        return '<div class="dstat"><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span></div>';
      }).join('') + '</div>' +
      '<p>Chains: ' + esc(r.chains.join(', ') || '—') + '</p>' +
      '<p class="decomp">P(launch) ' + (r.p_launch * 100).toFixed(1) + '% &times; peer-implied market cap ' +
      esc(full(r.implied_mcap_usd)) + ' = Peer-Median Implied EV ' + esc(full(r.implied_value_usd)) + '</p>' +
      '<div class="detail-cols"><div>' +
      '<h3>Why this rank</h3><ul class="why">' + r.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' +
      '<h3>Valuation terms (log points)</h3>' + termsTable(r.valuationTerms, 'log pts') +
      '<h3>Token-odds terms (log-odds points)</h3>' + termsTable(r.oddsTerms, 'log-odds') +
      '<h3>Nearest tokenized peers</h3><table class="terms"><thead><tr><th>Peer</th><th class="num">Market cap</th><th class="num">mcap / TVL</th></tr></thead><tbody>' +
      (peers || '<tr><td colspan="3">No tokenized peer with mcap &gt; 0 in this category.</td></tr>') + '</tbody></table>' +
      '</div><div>' +
      '<h3>How to farm it</h3><ol class="steps">' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '</div></div>';
    el('back').addEventListener('click', function () { location.hash = ''; });
    window.scrollTo(0, 0);
  }

  function route() {
    var hash = location.hash || '';
    var detail = hash.match(/^#\/detail\/(.+)$/);
    var slug = null;
    if (detail) { try { slug = decodeURIComponent(detail[1]); } catch (e) { slug = null; } }
    var r = slug ? bySlug[slug] : undefined;
    if (hash === '#/filter/watchlist') {
      state.watch = true;
      var w = el('watch-only');
      if (w) w.checked = true;
    }
    el('detail').hidden = !r;
    var boardView = el('board-view');
    if (boardView) boardView.hidden = !!r;
    if (r) renderDetail(r);
    else renderBoard();
  }

  el('cat').addEventListener('change', function (e) { state.category = e.target.value; renderBoard(); });
  el('chain').addEventListener('change', function (e) { state.chain = e.target.value; renderBoard(); });
  el('watch-only').addEventListener('change', function (e) { state.watch = e.target.checked; renderBoard(); });
  el('hide-low').addEventListener('change', function (e) { state.hideLow = e.target.checked; renderBoard(); });
  el('q').addEventListener('input', function (e) { state.query = e.target.value; renderBoard(); });
  el('sort').addEventListener('change', function (e) { state.sort = e.target.value; renderBoard(); });

  window.addEventListener('hashchange', route);
  renderBoard();
  route();
})();
