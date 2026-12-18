/* m3a.js -- M3a HCO patient-flow explorer. The BR-05 calculator applies the six rules live (same rules as
   renewal/m3a.py; the browser test checks they agree for every synthetic doctor). Everything else is Python output. */
window.LAB = window.LAB || {};
LAB.br05 = function (claims, ref, p) {
  const key = h => { const m = /^([A-Za-z]*)(\d+)$/.exec(h); return m ? [m[1], +m[2]] : [h, 0]; };
  const cmp = (a, b) => { const x = key(a), y = key(b); return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1]; };
  const n = Object.values(claims).reduce((s, v) => s + v, 0);
  const r = {primary: '', category: '', shared: false, missing: false, uncertain: false, reason: '', s1: null, s2: null, n};
  if (n < p.min_claims) {
    if (ref) Object.assign(r, {primary: ref, category: 'single', uncertain: true, reason: 'Rule 1: ' + n + ' usable claims (< ' + p.min_claims + '), reference parent used'});
    else Object.assign(r, {category: 'unaffiliated', missing: true, reason: 'Rule 1: ' + n + ' usable claims and no reference parent'});
    return r;
  }
  const sh = Object.entries(claims).filter(([, v]) => v > 0).map(([h, v]) => [h, v / n]).sort((a, b) => b[1] - a[1] || cmp(a[0], b[0]));
  const top = sh[0][1], tied = sh.filter(x => x[1] === top).map(x => x[0]);
  r.primary = tied.length > 1 ? (tied.includes(ref) ? ref : tied.slice().sort(cmp)[0]) : tied[0];
  r.s1 = top; r.s2 = sh.length > 1 ? sh[1][1] : 0;
  const gap = r.s1 - r.s2;
  if (r.s2 >= p.multi_second || gap < p.near_tie_gap) {
    Object.assign(r, {category: 'multi', shared: true, reason: r.s2 >= p.multi_second ? 'Rule 3: second share >= 25%' : 'Rule 4: near-tie'});
    if (tied.length > 1) r.reason += '; Rule 6: exact tie';
  } else if (r.s1 >= p.single_top) Object.assign(r, {category: 'single', reason: 'Rule 2'});
  else Object.assign(r, {category: 'single', uncertain: true, reason: 'Rule 5: catch-all (no clear majority)'});
  if (ref && r.primary !== ref) { r.uncertain = true; r.reason += '; differs from reference parent ' + ref; }
  return r;
};
LAB.m3a = async function () {
  const L = LAB, $ = L.$;
  let D;
  try { D = await L.load('m3a'); } catch (e) { return L.fail('m3a-graph', e); }
  const P = D.meta, hco = Object.fromEntries(D.hcos.map(h => [h.hco_id, h]));
  const sc = Object.fromEntries(D.scores.map(s => [s.hco_id, s]));

  if ($('m3a-calc')) {
    const el = $('m3a-calc'), hs = ['H1', 'H2', 'H3', 'H4'];
    const presets = {Rao: [7, 0, 2, 1, 'H1'], Khan: [0, 5, 4, 1, 'H3'], Chen: [5, 5, 0, 0, 'H2'], Patel: [0, 0, 0, 2, 'H4'], 'Doctor W': [35, 22, 22, 21, 'H1'], 'Doctor Z': [50, 20, 20, 10, 'H1']};
    el.innerHTML = '<div class="ctl">' + hs.map((h, i) => '<label>Claims at ' + h + '<input id="m3a-c' + i + '" type="number" min="0" step="1" value="' + presets.Rao[i] + '" style="width:6em"></label>').join('') +
      '<label>Reference parent<select id="m3a-ref"><option value="">none</option>' + hs.map(h => '<option>' + h + '</option>').join('') + '</select></label></div><div id="m3a-pre" class="ctl"></div><div id="m3a-calc-out"></div>';
    $('m3a-ref').value = 'H1';
    L.seg('m3a-pre', Object.keys(presets).map(k => [k, k]), 'Rao', k => { presets[k].slice(0, 4).forEach((v, i) => ($('m3a-c' + i).value = v)); $('m3a-ref').value = presets[k][4]; run(); });
    const run = () => {
      const c = Object.fromEntries(hs.map((h, i) => [h, Math.max(0, +$('m3a-c' + i).value || 0)]));
      const r = LAB.br05(c, $('m3a-ref').value, P), n = r.n;
      const segs = hs.filter(h => c[h] > 0).map((h, i) => '<div class="seg ' + ['c1', 'c2', 'c5', 'c4'][hs.indexOf(h)] + '" style="width:' + (100 * c[h] / Math.max(1, n)).toFixed(1) + '%">' + h + ' ' + (n ? Math.round(100 * c[h] / n) : 0) + '%</div>').join('');
      $('m3a-calc-out').innerHTML = '<div class="bars"><div class="row"><span>Claim shares</span><div class="track">' + segs + '</div><span class="v">' + n + ' claims</span></div></div>' +
        '<table><tbody><tr><td>Primary HCO</td><td><b>' + L.esc(r.primary || '–') + '</b></td></tr><tr><td>Category</td><td>' + L.pill(r.category) + '</td></tr><tr><td>Flags</td><td>' + (['shared', 'missing', 'uncertain'].filter(f => r[f]).map(f => L.pill(f, f === 'shared' ? 'multi' : 'weak')).join(' ') || 'none') + '</td></tr><tr><td>Why</td><td>' + L.esc(r.reason) + (r.s1 != null ? ' · top ' + L.pct(r.s1) + ', second ' + L.pct(r.s2) + ', gap ' + ((r.s1 - r.s2) * 100).toFixed(1) + ' points' : '') + '</td></tr></tbody></table>';
    };
    el.addEventListener('input', run); run();
  }
  if ($('m3a-map')) {
    const cats = ['all', 'single', 'multi', 'unaffiliated', 'flagged'];
    $('m3a-map').innerHTML = '<div id="m3a-mapf" class="ctl"></div><div id="m3a-map-out"></div>';
    const show = c => {
      const rows = D.map.filter(r => c === 'all' || r.category === c || (c === 'flagged' && (r.shared || r.missing || r.uncertain)));
      $('m3a-map-out').innerHTML = '<p class="small">' + rows.length + ' doctors.</p>' + L.table([{k: 'name', h: 'Doctor', f: (v, r) => L.esc(v + ' · ' + r.specialty)}, {k: 'n_claims', h: 'Claims', n: 1}, {k: 'primary_hco', h: 'Primary'}, {k: 'share_1', h: 'Top / 2nd', n: 1, f: (v, r) => v == null ? '–' : L.pct(v, 0) + ' / ' + L.pct(r.share_2, 0)}, {k: 'category', h: 'Category', f: v => L.pill(v)}, {k: 'reason', h: 'Why', f: (v, r) => L.esc(v) + (r.status !== 'Active' ? ' · <b>inactive</b>' : '')}], rows);
    };
    L.seg('m3a-mapf', cats.map(c => [c, c]), 'all', show); show('all');
  }
  if ($('m3a-graph')) {
    $('m3a-graph').innerHTML = '<div class="ctl"><label>Stage pair<select id="m3a-sp"><option value="">all stage pairs</option>' + Object.keys(D.pair_flows).map(k => '<option>' + L.esc(k) + '</option>').join('') + '</select></label><label>Show arrows with at least<select id="m3a-min"><option>3</option><option selected>6</option><option>10</option><option>15</option></select></label></div>' +
      '<div class="two" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr)"><figure class="card xs" style="margin:0"><svg id="m3a-svg" class="svgbox" style="min-width:560px" role="img" aria-label="Hospitals as circles sized by PageRank, grouped by Leiden community, with arrows for patient handoffs"></svg><figcaption>Circle size = PageRank (self-loops removed); shading = Leiden community; arrow width = handoffs; "keeps x%" = retention. Click a hospital for its personalised PageRank.</figcaption></figure><aside class="card" id="m3a-ppr" aria-live="polite"></aside></div>';
    const W = 900, H = 560, comms = [...new Set(D.scores.map(s => s.community))].sort();
    const centres = comms.map((c, i) => [W * (0.2 + 0.6 * (comms.length === 1 ? 0.5 : i / (comms.length - 1))), H * (i % 2 ? 0.62 : 0.4)]);
    const pos = {};
    comms.forEach((c, ci) => { const ms = D.scores.filter(s => s.community === c).sort((a, b) => b.pagerank - a.pagerank); ms.forEach((s, j) => { const a = 2 * Math.PI * j / ms.length - Math.PI / 2, rr = ms.length > 1 ? 120 : 0; pos[s.hco_id] = [centres[ci][0] + rr * Math.cos(a), centres[ci][1] + rr * 0.85 * Math.sin(a)]; }); });
    let sel = null;
    const draw = () => {
      const sp = $('m3a-sp').value, mn = +$('m3a-min').value;
      let edges;
      if (sp) edges = D.pair_flows[sp].filter(e => e.from_hco !== e.to_hco && pos[e.from_hco] && pos[e.to_hco]).map(e => [e.from_hco, e.to_hco, e.n]);
      else { edges = []; D.matrix.hcos.forEach((a, i) => D.matrix.hcos.forEach((b, j) => { if (a !== b && D.matrix.cells[i][j] > 0) edges.push([a, b, D.matrix.cells[i][j]]); })); }
      edges = edges.filter(e => e[2] >= mn);
      const fills = ['#1d6b8a', '#ff2e7e', '#0f7a4a', '#b06ad8', '#a35d00'];
      let s = '<defs><marker id="m3ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L10,5L0,10z" fill="currentColor"/></marker></defs>';
      comms.forEach((c, ci) => (s += '<ellipse cx="' + centres[ci][0] + '" cy="' + centres[ci][1] + '" rx="185" ry="160" fill="' + fills[ci % 5] + '" opacity=".08"/><text x="' + centres[ci][0] + '" y="' + (centres[ci][1] - 168) + '" text-anchor="middle" font-size="12" fill="currentColor" opacity=".7">community ' + c + '</text>'));
      const rad = h => 8 + 70 * Math.sqrt(sc[h].pagerank);
      for (const [a, b, w] of edges) {
        const [x1, y1] = pos[a], [x2, y2] = pos[b], dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ra = rad(a), rb = rad(b);
        const sx = x1 + dx * ra / len - dy * 6 / len, sy = y1 + dy * ra / len + dx * 6 / len, ex = x2 - dx * (rb + 4) / len - dy * 6 / len, ey = y2 - dy * (rb + 4) / len + dx * 6 / len;
        const cross = sc[a].community !== sc[b].community;
        s += '<line x1="' + sx + '" y1="' + sy + '" x2="' + ex + '" y2="' + ey + '" stroke="' + (cross ? '#b06ad8' : 'currentColor') + '" stroke-width="' + Math.min(9, 0.6 + w / 6) + '" opacity="' + (sel && sel !== a && sel !== b ? 0.12 : 0.55) + '" marker-end="url(#m3ar)"><title>' + L.esc(a + ' → ' + b + ': ' + w + ' handoffs') + '</title></line>';
      }
      for (const h of Object.keys(pos)) {
        const [x, y] = pos[h], r = rad(h), s_ = sc[h];
        s += '<g class="hn" data-h="' + h + '" tabindex="0" role="button" aria-label="' + L.esc(h + ' ' + hco[h].hco_name) + '" style="cursor:pointer"><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fills[(comms.indexOf(s_.community)) % 5] + '" stroke="' + (sel === h ? '#ff2e7e' : 'var(--paper)') + '" stroke-width="' + (sel === h ? 3 : 1.5) + '"/>' +
          '<text x="' + x + '" y="' + (y + 4) + '" text-anchor="middle" font-size="12" font-weight="700" fill="#fff">' + h + '</text><text x="' + x + '" y="' + (y + r + 13) + '" text-anchor="middle" font-size="10.5" fill="currentColor">keeps ' + (s_.retention == null ? '–' : Math.round(100 * s_.retention) + '%') + '</text></g>';
      }
      const svg = $('m3a-svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = s;
      svg.querySelectorAll('.hn').forEach(n => { const pick = () => { sel = n.dataset.h; draw(); ppr(); }; n.addEventListener('click', pick); n.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }); });
    };
    const ppr = () => {
      if (!sel) { $('m3a-ppr').innerHTML = '<p class="small">Click a hospital: its personalised PageRank shows where patients who start there tend to end up (used by C3 for "network reach").</p>'; return; }
      const rows = D.ppr.filter(r => r.source_hco === sel).sort((a, b) => b.ppr - a.ppr).slice(0, 8);
      const s_ = sc[sel];
      $('m3a-ppr').innerHTML = '<h3 style="margin-top:0">' + L.esc(sel + ' · ' + hco[sel].hco_name) + '</h3><p class="small">In ' + L.num(s_.in_strength) + ' · out ' + L.num(s_.out_strength) + ' · stays ' + L.num(s_.stays) + ' · PageRank ' + s_.pagerank.toFixed(3) + ' · betweenness ' + L.num(s_.betweenness, 1) + ' · HHI of leavers ' + L.num(s_.hhi_outflow, 2) + '</p><h4>Personalised PageRank from ' + sel + '</h4>' + L.bars(rows.map(r => ({label: r.target_hco + ' ' + hco[r.target_hco].hco_name.split(' ').slice(0, 2).join(' '), value: r.ppr, cls: r.target_hco === sel ? 'c4' : 'c3', text: r.ppr.toFixed(3)})));
    };
    $('m3a-sp').addEventListener('change', draw); $('m3a-min').addEventListener('change', draw);
    draw(); ppr();
  }
  if ($('m3a-matrix')) {
    const hs = D.matrix.hcos, mx = Math.max(...D.matrix.cells.flat());
    $('m3a-matrix').innerHTML = '<div class="xs"><table style="font-size:12px;min-width:760px"><thead><tr><th>from ↓ / to →</th>' + hs.map(h => '<th class="n">' + h + '</th>').join('') + '</tr></thead><tbody>' +
      D.matrix.cells.map((row, i) => '<tr><th>' + hs[i] + '</th>' + row.map((v, j) => '<td class="n" style="background:' + (v ? (i === j ? 'color-mix(in srgb,#a35d00 ' + Math.round(10 + 60 * v / mx) + '%,transparent)' : 'color-mix(in srgb,#ff2e7e ' + Math.round(10 + 70 * v / mx) + '%,transparent)') : 'transparent') + '">' + (v || '') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div><p class="small">Orange diagonal = stays (next stage at the same HCO); pink = handoffs. Row = patients leaving, column = patients arriving.</p>';
  }
  if ($('m3a-scores')) $('m3a-scores').innerHTML = L.table([{k: 'hco_id', h: 'HCO', f: (v, r) => L.esc(v + ' · ' + r.hco_name)}, {k: 'in_strength', h: 'In', n: 1}, {k: 'out_strength', h: 'Out', n: 1}, {k: 'retention', h: 'Retention', n: 1, f: v => L.pct(v, 0)}, {k: 'hhi_outflow', h: 'HHI out', n: 1, f: v => L.num(v, 2)}, {k: 'pagerank', h: 'PageRank', n: 1, f: v => v.toFixed(3)}, {k: 'betweenness', h: 'Betweenness', n: 1, f: v => L.num(v, 1)}, {k: 'community', h: 'Community', n: 1}], D.scores.slice().sort((a, b) => b.pagerank - a.pagerank));
  if ($('m3a-sens')) $('m3a-sens').innerHTML = L.table([{k: 'window_days', h: 'Window (days)', n: 1}, {k: 'handoff', h: 'Handoffs', n: 1}, {k: 'stay', h: 'Stays', n: 1}, {k: 'unknown', h: 'Unknown', n: 1}, {k: 'dropped_window', h: 'Outside window', n: 1}], D.window_sensitivity);
  if ($('m3a-cat')) $('m3a-cat').innerHTML = L.table([{k: 'category', h: 'Doctor category at that stage'}, {k: 'T', h: 'Tested', n: 1}, {k: 'D', h: 'Diagnosed', n: 1}, {k: 'Tx', h: 'Treated', n: 1}, {k: 'R', h: 'Rezdiffra', n: 1}], D.funnel_by_category);
  if ($('m3a-stab')) $('m3a-stab').innerHTML = L.bars(D.rank_stability.map(r => ({label: r.hco_id + ' (rank ' + r.pagerank_rank + ')', value: r.rank_p95, cls: 'c2', text: r.rank_p05 + '–' + r.rank_p95})), D.scores.length);
  if ($('m3a-tests')) $('m3a-tests').innerHTML = L.table([{k: 'test', h: 'Test'}, {k: 'question', h: 'Question'}, {k: 'statistic', h: 'Statistic', n: 1, f: v => L.num(v, 3)}, {k: 'p_value', h: 'p-value', n: 1, f: v => L.p(v)}, {k: 'note', h: 'Detail'}], D.tests);
  if ($('m3a-recon')) $('m3a-recon').innerHTML = L.table([{k: 'step', h: 'Step'}, {k: 'rows', h: 'Rows', n: 1, f: v => L.num(v)}], D.reconciliation);
  if ($('m3a-checks')) $('m3a-checks').innerHTML = L.table([{k: 'check', h: 'Check'}, {k: 'result', h: 'Result', f: v => L.pill(v)}, {k: 'detail', h: 'Detail'}], D.checks);
  if ($('m3a-kpis')) { const c = D.summary.categories, k = D.summary.kinds; $('m3a-kpis').innerHTML = [['Doctors mapped', D.summary.doctors], ['single', c.single || 0], ['multi (shared flag)', c.multi || 0], ['unaffiliated', c.unaffiliated || 0], ['Handoffs', k.handoff || 0], ['Stays', k.stay || 0], ['Communities', D.summary.communities], ['Reference match', L.pct(D.summary.reference_match_rate, 0)]].map(([a, b]) => '<div class="kpi"><b>' + L.esc(typeof b === 'number' ? L.num(b) : b) + '</b><span>' + L.esc(a) + '</span></div>').join(''); }
  return D;
};
