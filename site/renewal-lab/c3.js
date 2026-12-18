/* c3.js -- C3 device-placement explorer. The weight sliders re-run the same engine as renewal/c3.py in the browser
   (z-scores -> composite -> greedy pick on uncovered demand with a community cap); the browser test checks that at the
   default weights it reproduces the Python picks exactly. */
window.LAB = window.LAB || {};
LAB.c3engine = function (D, w) {
  const F = ['demand', 'reach', 'conversion', 'overlap', 'access'];
  const el = D.sites.filter(s => s.eligible);
  const z = f => { const v = el.map(s => s[f]), m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); return v.map(x => sd > 0 ? (x - m) / sd : 0); };
  const Z = Object.fromEntries(F.map(f => [f, z(f)]));
  const rows = el.map((s, i) => { const r = {hco_id: s.hco_id, community: s.community}; F.forEach(f => { r['z_' + f] = Z[f][i]; r['c_' + f] = w[f] * Z[f][i]; }); r.composite = F.reduce((a, f) => a + r['c_' + f], 0); return r; });
  const dem = Object.fromEntries(D.areas.map(a => [a.area_id, a.tests || 0]));
  const mu = el.reduce((a, s) => a + s.demand, 0) / el.length, sd0 = Math.sqrt(el.reduce((a, s) => a + (s.demand - mu) ** 2, 0) / el.length) || 1;
  const other = rows.map(r => F.filter(f => f !== 'demand').reduce((a, f) => a + r['c_' + f], 0));
  const covered = new Set(), picks = [], perC = {}, remaining = new Set(el.map(s => s.hco_id));
  const unc = h => (D.catchments[h] || []).filter(a => !covered.has(a)).reduce((s, a) => s + (dem[a] || 0), 0);
  const idn = h => (/^\D(\d+)$/.test(h) ? -parseInt(h.slice(1), 10) : 0);
  for (let r = 1; r <= D.meta.n_pick; r++) {
    let best = null;
    el.forEach((s, i) => {
      const h = s.hco_id;
      if (!remaining.has(h) || (perC[s.community] || 0) >= D.meta.max_per_community) return;
      const u = unc(h);
      if (u < (D.meta.min_new_demand ?? 0)) return;
      const sc = w.demand * (u - mu) / sd0 + other[i];
      const k = [sc, u, idn(h)];
      if (!best || k[0] > best.k[0] || (k[0] === best.k[0] && (k[1] > best.k[1] || (k[1] === best.k[1] && k[2] > best.k[2])))) best = {k, h, u, sc, c: s.community};
    });
    if (!best) break;
    picks.push({round: r, hco_id: best.h, uncovered_demand_added: best.u, score_at_pick: best.sc, community: best.c});
    remaining.delete(best.h); perC[best.c] = (perC[best.c] || 0) + 1; (D.catchments[best.h] || []).forEach(a => covered.add(a));
  }
  const fin = el.map((s, i) => ({h: s.hco_id, u: unc(s.hco_id), sc: w.demand * (unc(s.hco_id) - mu) / sd0 + other[i]})).filter(x => remaining.has(x.h))
    .sort((a, b) => b.sc - a.sc || (a.h < b.h ? 1 : a.h > b.h ? -1 : 0));
  const bench = fin.slice(0, D.meta.n_bench).map((x, i) => ({bench_rank: i + 1, hco_id: x.h, uncovered_demand: x.u, score_after_picks: x.sc}));
  return {rows: rows.sort((a, b) => b.composite - a.composite), picks, bench, covered: [...covered].reduce((s, a) => s + (dem[a] || 0), 0)};
};
LAB.c3 = async function () {
  const L = LAB, $ = L.$;
  let D;
  try { D = await L.load('c3'); } catch (e) { return L.fail('c3-map', e); }
  const F = ['demand', 'reach', 'conversion', 'overlap', 'access'], FN = {demand: 'Testing demand', reach: 'Network reach', conversion: 'Treatment conversion', overlap: 'Overlap with existing devices', access: 'Plan access'};
  const site = Object.fromEntries(D.sites.map(s => [s.hco_id, s]));
  const metros = [...new Set(D.sites.map(s => s.metro))];
  let W = {...D.meta.weights}, res = LAB.c3engine(D, W), metro = metros[0];

  function drawMap() {
    const svg = $('c3-svg'); if (!svg) return;
    const ss = D.sites.filter(s => s.metro === metro), as = D.areas.filter(a => a.metro === metro);
    const lat = ss.map(s => s.lat).concat(as.map(a => a.latitude)), lon = ss.map(s => s.lon).concat(as.map(a => a.longitude));
    const la0 = Math.min(...lat) - 0.06, la1 = Math.max(...lat) + 0.06, lo0 = Math.min(...lon) - 0.08, lo1 = Math.max(...lon) + 0.08;
    const kx = Math.cos((la0 + la1) / 2 * Math.PI / 180), Wd = 900, Ht = Math.round(Wd * (la1 - la0) / ((lo1 - lo0) * kx));
    const X = v => 20 + (Wd - 40) * (v - lo0) / (lo1 - lo0), Y = v => 20 + (Ht - 40) * (la1 - v) / (la1 - la0);
    const pxPerKm = (Wd - 40) / ((lo1 - lo0) * 111 * kx);
    const pk = Object.fromEntries(res.picks.map(p => [p.hco_id, p.round])), bn = Object.fromEntries(res.bench.map(b => [b.hco_id, b.bench_rank]));
    const mxd = Math.max(1, ...as.map(a => a.tests));
    let s = '';
    for (const p of res.picks) { const x = site[p.hco_id]; if (x.metro === metro) s += '<circle cx="' + X(x.lon) + '" cy="' + Y(x.lat) + '" r="' + (D.meta.catchment_km * pxPerKm) + '" fill="#ff2e7e" opacity=".07" stroke="#ff2e7e" stroke-dasharray="4 4"/>'; }
    for (const x of ss.filter(q => q.has_device)) s += '<circle cx="' + X(x.lon) + '" cy="' + Y(x.lat) + '" r="' + (D.meta.catchment_km * pxPerKm) + '" fill="#0b7f74" opacity=".07" stroke="#0b7f74" stroke-dasharray="2 4"/>';
    for (const a of as) s += '<circle cx="' + X(a.longitude) + '" cy="' + Y(a.latitude) + '" r="' + (3 + 16 * Math.sqrt(a.tests / mxd)) + '" fill="#1d6b8a" opacity=".35"><title>' + L.esc('Area ' + a.area_id + ': ' + a.tests + ' liver tests in the demand window') + '</title></circle>';
    for (const x of ss) {
      const cx = X(x.lon), cy = Y(x.lat);
      let mark;
      if (x.has_device) mark = '<rect x="' + (cx - 11) + '" y="' + (cy - 11) + '" width="22" height="22" rx="4" fill="#0b7f74"/>';
      else if (pk[x.hco_id]) mark = '<circle cx="' + cx + '" cy="' + cy + '" r="16" fill="#ff2e7e"/><text x="' + cx + '" y="' + (cy + 6) + '" text-anchor="middle" font-size="16" font-weight="700" fill="#fff">' + pk[x.hco_id] + '</text>';
      else if (bn[x.hco_id]) mark = '<circle cx="' + cx + '" cy="' + cy + '" r="12" fill="none" stroke="#a35d00" stroke-width="4"/>';
      else if (x.eligible) mark = '<circle cx="' + cx + '" cy="' + cy + '" r="9" fill="none" stroke="currentColor" stroke-width="2.5"/>';
      else mark = '<path d="M' + (cx - 5) + ',' + (cy - 5) + 'L' + (cx + 5) + ',' + (cy + 5) + 'M' + (cx + 5) + ',' + (cy - 5) + 'L' + (cx - 5) + ',' + (cy + 5) + '" stroke="currentColor" stroke-width="2" opacity=".5"/>';
      s += '<g><title>' + L.esc(x.hco_id + ' ' + x.hco_name + (x.eligible ? '' : ' (not eligible: ' + x.ineligible_reason + ')')) + '</title>' + mark + '<text x="' + (cx + 19) + '" y="' + (cy + 6) + '" font-size="17" font-weight="600" fill="currentColor">' + L.esc(x.hco_id) + '</text></g>';
    }
    svg.setAttribute('viewBox', '0 0 ' + Wd + ' ' + Ht);
    svg.innerHTML = s;
  }
  function drawRank() {
    if ($('c3-picks')) $('c3-picks').innerHTML = L.table([{k: 'round', h: 'Pick', n: 1}, {k: 'hco_id', h: 'Site', f: v => L.esc(v + ' · ' + site[v].hco_name + ' · ' + site[v].metro)}, {k: 'uncovered_demand_added', h: 'New demand covered', n: 1, f: v => L.num(v)}, {k: 'score_at_pick', h: 'Score when picked', n: 1, f: v => v.toFixed(2)}, {k: 'community', h: 'Community', n: 1}], res.picks) +
      '<h4>Bench (next best, used when a site declines)</h4>' + L.table([{k: 'bench_rank', h: '#', n: 1}, {k: 'hco_id', h: 'Site', f: v => L.esc(v + ' · ' + site[v].hco_name)}, {k: 'uncovered_demand', h: 'Demand still uncovered', n: 1, f: v => L.num(v)}, {k: 'score_after_picks', h: 'Score after the picks', n: 1, f: v => v.toFixed(2)}], res.bench) +
      '<p class="small">Demand covered by this cycle\'s picks: ' + L.num(res.covered) + ' tests.</p>';
    if ($('c3-rank')) {
      const mx = Math.max(...res.rows.map(r => F.reduce((a, f) => a + Math.abs(r['c_' + f]), 0)));
      const cl = {demand: 'c1', reach: 'c2', conversion: 'c6', overlap: 'c3', access: 'c5'};
      $('c3-rank').innerHTML = '<p class="small">Each bar shows the five factor contributions (weight × z-score). Bars right of the line raise the score, bars left of it lower it. Colours: ' + F.map(f => '<span class="pill" style="background:transparent;border:1px solid var(--line)"><i class="' + cl[f] + '" style="display:inline-block;width:10px;height:10px;border-radius:2px"></i> ' + FN[f] + '</span>').join(' ') + '</p>' +
        res.rows.map(r => { const pos = F.filter(f => r['c_' + f] > 0), neg = F.filter(f => r['c_' + f] < 0);
          return '<div class="bars"><div class="row"><span>' + L.esc(r.hco_id + ' · ' + site[r.hco_id].hco_name.split(' ').slice(0, 2).join(' ')) + '</span><div style="display:grid;grid-template-columns:1fr 1fr;height:22px"><div style="display:flex;justify-content:flex-end;background:var(--hl);border-radius:6px 0 0 6px">' + neg.map(f => '<div class="seg ' + cl[f] + '" style="width:' + (100 * -r['c_' + f] / mx).toFixed(1) + '%"></div>').join('') + '</div><div style="display:flex;background:var(--hl);border-radius:0 6px 6px 0;border-left:2px solid currentColor">' + pos.map(f => '<div class="seg ' + cl[f] + '" style="width:' + (100 * r['c_' + f] / mx).toFixed(1) + '%"></div>').join('') + '</div></div><span class="v">' + (r.composite >= 0 ? '+' : '') + r.composite.toFixed(2) + '</span></div></div>'; }).join('');
    }
    drawMap();
  }
  if ($('c3-ctl')) {
    $('c3-ctl').innerHTML = '<div class="ctl"><label>Metro<select id="c3-metro">' + metros.map(m => '<option>' + L.esc(m) + '</option>').join('') + '</select></label></div>';
    $('c3-metro').addEventListener('change', e => { metro = e.target.value; drawMap(); });
  }
  if ($('c3-weights')) {
    $('c3-weights').innerHTML = '<div class="ctl">' + F.map(f => '<label>' + FN[f] + ' <output id="c3-wo-' + f + '"></output><input id="c3-w-' + f + '" type="range" min="' + (f === 'overlap' ? -0.5 : 0) + '" max="' + (f === 'overlap' ? 0 : 0.6) + '" step="0.05" value="' + W[f] + '"></label>').join('') + '<button type="button" id="c3-reset">Reset to proposed weights</button></div>';
    const upd = () => { F.forEach(f => { W[f] = +$('c3-w-' + f).value; $('c3-wo-' + f).textContent = (W[f] >= 0 ? '' : '−') + Math.abs(W[f]).toFixed(2); }); res = LAB.c3engine(D, W); drawRank(); };
    $('c3-weights').addEventListener('input', upd);
    $('c3-reset').addEventListener('click', () => { F.forEach(f => ($('c3-w-' + f).value = D.meta.weights[f])); upd(); });
    upd();
  } else drawRank();
  if ($('c3-factors')) $('c3-factors').innerHTML = L.table([{k: 'hco_id', h: 'HCO', f: (v, r) => L.esc(v + ' · ' + r.hco_name)}, {k: 'eligible', h: 'Eligible', f: (v, r) => v ? L.pill('yes', 'single') : L.pill(r.ineligible_reason, 'low')}, {k: 'demand', h: 'Demand', n: 1, f: v => L.num(v)}, {k: 'reach', h: 'Reach (z)', n: 1, f: v => v == null ? '–' : v.toFixed(2)}, {k: 'conversion', h: 'Conversion', n: 1, f: (v, r) => L.pct(v) + ' (n=' + r.conversion_patients + ')'}, {k: 'overlap', h: 'Overlap', n: 1, f: v => v.toFixed(2)}, {k: 'access', h: 'Access', n: 1, f: v => L.pct(v, 0)}, {k: 'community', h: 'Comm.', n: 1}], D.sites);
  if ($('c3-stab')) $('c3-stab').innerHTML = L.bars(D.stability.map(s => ({label: s.hco_id + ' · ' + site[s.hco_id].hco_name.split(' ').slice(0, 2).join(' '), value: s.pick_probability, cls: s.picked_in_base ? 'c3' : 'c4', text: L.pct(s.pick_probability, 0)})), 1);
  if ($('c3-sens')) $('c3-sens').innerHTML = L.table([{k: 'changed_factor', h: 'Weight raised by 0.10', f: v => L.esc(FN[v])}, {k: 'picks', h: 'Picks'}, {k: 'same_as_base', h: 'Same as proposed', n: 1, f: (v, r) => v + ' of ' + r.of}, {k: 'spearman_vs_base', h: 'Spearman ρ vs proposed ranking', n: 1, f: v => v.toFixed(2)}], D.weight_sensitivity);
  if ($('c3-swap')) $('c3-swap').innerHTML = D.swap.length ? L.table([{k: 'remove', h: 'Remove'}, {k: 'add', h: 'Add'}, {k: 'coverage_gain', h: 'Extra demand covered', n: 1}], D.swap) : '<p>No single swap of a pick for a bench site would cover more demand: the greedy result passes the swap check.</p>';
  if ($('c3-log')) $('c3-log').innerHTML = L.table([{k: 'cycle', h: 'Cycle', n: 1}, {k: 'engine_rank', h: 'Engine rank', n: 1}, {k: 'hco_id', h: 'Site'}, {k: 'score_vintage', h: 'Score vintage'}, {k: 'decision', h: 'Decision'}, {k: 'reason', h: 'Reason'}, {k: 'decided_by', h: 'Decided by'}], D.decision_log);
  if ($('c3-checks')) $('c3-checks').innerHTML = L.table([{k: 'check', h: 'Check'}, {k: 'result', h: 'Result', f: v => L.pill(v)}, {k: 'detail', h: 'Detail'}], D.checks);
  if ($('c3-kpis')) { const s = D.summary; $('c3-kpis').innerHTML = [['HCOs considered', s.hcos], ['Eligible sites', s.eligible], ['Picks this cycle', s.picks.length], ['Bench', s.bench.length], ['Demand covered', L.pct(s.demand_covered / s.demand_total, 0)]].map(([a, b]) => '<div class="kpi"><b>' + L.esc(typeof b === 'number' ? L.num(b) : b) + '</b><span>' + L.esc(a) + '</span></div>').join(''); }
  // toy calculators (handbook numbers)
  if ($('c3-toy-z')) {
    const T = [['S1', 120, .30, 12, .10, 70], ['S2', 80, .45, 18, .05, 85], ['S3', 150, .20, 10, .60, 60], ['S4', 60, .10, 8, 0, 90], ['S5', 100, .35, 15, .20, 75]];
    const toy = {sites: T.map(t => ({hco_id: t[0], eligible: true, community: 1, demand: t[1], reach: t[2], conversion: t[3], overlap: t[4], access: t[5]})), areas: [], catchments: {}, meta: {n_pick: 0, n_bench: 0, max_per_community: 9}};
    const r = LAB.c3engine(toy, D.meta.weights).rows;
    $('c3-toy-z').innerHTML = L.table([{k: 'hco_id', h: 'Site'}].concat(F.map(f => ({k: 'z_' + f, h: 'z ' + f, n: 1, f: v => (v >= 0 ? '+' : '') + v.toFixed(2)}))).concat([{k: 'composite', h: 'Composite', n: 1, f: v => '<b>' + (v >= 0 ? '+' : '') + v.toFixed(2) + '</b>'}]), r, '');
  }
  if ($('c3-toy-g')) {
    const V = {A: 40, B: 30, C: 20, D: 35, E: 25, F: 15}, S = {S1: 'ABC', S2: 'CD', S3: 'ABE', S4: 'DEF'};
    const val = set => [...set].reduce((s, a) => s + V[a], 0);
    const cov = new Set(), picks = [];
    for (let k = 0; k < 2; k++) { const best = Object.keys(S).filter(s => !picks.includes(s)).map(s => [s, val([...S[s]].filter(a => !cov.has(a)))]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]; picks.push(best[0] + ' (+' + best[1] + ')'); [...S[best[0]]].forEach(a => cov.add(a)); }
    let opt = null; const ks = Object.keys(S); for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const v = val(new Set([...S[ks[i]], ...S[ks[j]]])); if (!opt || v > opt[1]) opt = [ks[i] + ' + ' + ks[j], v]; }
    $('c3-toy-g').innerHTML = '<p>Greedy picks <b>' + picks.join(' then ') + '</b> = ' + val(cov) + '. Best possible pair: <b>' + opt[0] + '</b> = ' + opt[1] + '. Greedy is fast and always reaches at least about 63% of the best; the swap check catches cases like this.</p>';
  }
  return D;
};
