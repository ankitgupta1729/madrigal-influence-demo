/* c4.js -- C4 Endo -> GI/Hep partnership explorer.
   Network, hubs, gaps and suggestions are read from the Python output (all 54 threshold combinations precomputed);
   the three "calculator" panels recompute the handbook formulas live. */
window.LAB = window.LAB || {};
LAB.c4 = async function (opts = {}) {
  const L = LAB, $ = L.$;
  let D;
  try { D = await L.load('c4'); } catch (e) { return L.fail('c4-net', e); }
  const docs = Object.fromEntries(D.doctors.map(d => [d.hcp_npi, d]));
  const metros = [...new Set(D.doctors.map(d => d.metro))];
  const st = {metro: metros[0], step: 5, alpha: D.meta.defaults.alpha, weak: D.meta.defaults.weak, min: D.meta.defaults.min, plan: 1, sel: null};
  const nm = n => (docs[n] ? docs[n].full_name : n);
  const g = () => D.grid[`${st.alpha}|${st.weak}|${st.min}|${st.plan}`];
  const egKey = Object.fromEntries(D.endo_gi.map(e => [e.endo + '|' + e.gi, e]));

  // ---------------------------------------------------------------- controls
  if ($('c4-ctl')) {
    $('c4-ctl').innerHTML = '<div class="ctl">' +
      '<label>Metro<select id="c4-metro">' + metros.map(m => '<option>' + L.esc(m) + '</option>').join('') + '</select></label>' +
      '<label>Disparity α<select id="c4-alpha">' + D.meta.grid.alpha.map(v => '<option value="' + v + '"' + (v === st.alpha ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label>' +
      '<label>Weak tie below<select id="c4-weak">' + D.meta.grid.weak_tie_below.map(v => '<option value="' + v + '"' + (v === st.weak ? ' selected' : '') + '>' + v + ' shared patients</option>').join('') + '</select></label>' +
      '<label>Minimum relevant patients<select id="c4-min">' + D.meta.grid.min_relevant_patients.map(v => '<option value="' + v + '"' + (v === st.min ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label>' +
      '<label>Plan rules (C4-01)<select id="c4-plan"><option value="1">applied</option><option value="0">not applied</option></select></label></div>' +
      '<div id="c4-steps" class="ctl"></div>';
    const steps = [[1, '1 · Subnetwork'], [2, '2 · Backbone'], [3, '3 · Hubs'], [4, '4 · Gaps'], [5, '5 · Suggestions']];
    L.seg('c4-steps', steps, st.step, v => { st.step = +v; draw(); });
    $('c4-metro').addEventListener('change', e => { st.metro = e.target.value; st.sel = null; draw(); });
    $('c4-alpha').addEventListener('change', e => { st.alpha = +e.target.value; draw(); });
    $('c4-weak').addEventListener('change', e => { st.weak = +e.target.value; draw(); });
    $('c4-min').addEventListener('change', e => { st.min = +e.target.value; draw(); });
    $('c4-plan').addEventListener('change', e => { st.plan = +e.target.value; draw(); });
  }

  const statusOf = n => g().status[n];
  const stepText = {
    1: 'Step 1 · Subnetwork. Every line is a pair of doctors who shared at least one MASH-relevant patient in the 12-month window. Thick amber-to-teal lines are endo ↔ GI/Hep links (the C4 subnetwork); thin grey lines go through primary-care and other doctors, kept only as "shared contacts" for step 5.',
    2: 'Step 2 · Backbone. The disparity filter keeps an endo ↔ GI/Hep link only if it is much stronger than chance for at least one of the two doctors (α below the threshold). Faded lines were dropped as possible noise.',
    3: 'Step 3 · Hubs. GI/Hep circles are sized by HITS authority on the backbone: big = receives patients from strong endo senders. The number is the hub rank (average of the in-strength, PageRank, eigenvector and authority ranks).',
    4: 'Step 4 · Gaps. Endos are coloured by status: partnered (green), weak tie (amber: strongest GI/Hep link below the weak-tie threshold), isolate (red: no GI/Hep link at all), low volume (grey: too few relevant patients to judge).',
    5: 'Step 5 · Suggestions. Dashed pink lines are INFERRED candidate partners for gap endos (top 3 by score, after distance, shared-contact and plan-rule filters). They are suggestions for review, never observed partnerships.'};

  // ---------------------------------------------------------------- network drawing
  function drawNet() {
    const svg = $('c4-svg'); if (!svg) return;
    const W = Math.max(640, svg.clientWidth || 900);
    const inM = D.doctors.filter(d => d.metro === st.metro);
    const order = {partnered: 0, weak: 1, isolate: 2, low_volume: 3};
    const hubRank = Object.fromEntries(g().hubs.map(h => [h.hcp_npi, h]));
    const endos = inM.filter(d => d.group === 'ENDO').sort((a, b) => (order[statusOf(a.hcp_npi)] - order[statusOf(b.hcp_npi)]) || a.full_name.localeCompare(b.full_name));
    const gis = inM.filter(d => d.group === 'GIHEP').sort((a, b) => ((hubRank[a.hcp_npi]?.hub_rank ?? 999) - (hubRank[b.hcp_npi]?.hub_rank ?? 999)) || a.full_name.localeCompare(b.full_name));
    const oth = inM.filter(d => d.group === 'OTHER').sort((a, b) => a.full_name.localeCompare(b.full_name));
    const rows = Math.max(endos.length, gis.length, oth.length), H = 70 + rows * 30;
    const pos = {};
    const col = (arr, x, sp) => arr.forEach((d, i) => (pos[d.hcp_npi] = [x, 52 + i * sp]));
    col(endos, W * 0.16, (H - 70) / Math.max(1, endos.length));
    col(oth, W * 0.5, (H - 70) / Math.max(1, oth.length));
    col(gis, W * 0.84, (H - 70) / Math.max(1, gis.length));
    const bb = new Set(g().backbone.map(([e, gg]) => e + '|' + gg));
    const curve = (a, b) => { const [x1, y1] = pos[a], [x2, y2] = pos[b], mx = (x1 + x2) / 2; return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`; };
    let s = '<g font-size="12" fill="currentColor" font-weight="700" opacity=".7"><text x="' + W * 0.16 + '" y="22" text-anchor="middle">Endocrinologists</text><text x="' + W * 0.5 + '" y="22" text-anchor="middle">Primary care / other (shared contacts)</text><text x="' + W * 0.84 + '" y="22" text-anchor="middle">GI / Hepatology</text></g>';
    // context links (only step 1 and 5 show them clearly)
    const ctx = D.links.filter(l => pos[l.hcp_a] && pos[l.hcp_b]);
    for (const l of ctx) {
      const ga = docs[l.hcp_a].group, gb = docs[l.hcp_b].group;
      if (ga === 'OTHER' || gb === 'OTHER') {
        if (ga === 'OTHER' && gb === 'OTHER') continue;
        s += '<path d="' + curve(l.hcp_a, l.hcp_b) + '" fill="none" stroke="currentColor" stroke-width="' + Math.min(3, 0.5 + l.shared / 6) + '" opacity="' + (st.step === 1 || st.step === 5 ? 0.14 : 0.05) + '"/>';
      }
    }
    // endo-gi links
    for (const e of D.endo_gi) {
      if (!pos[e.endo] || !pos[e.gi]) continue;
      const kept = bb.has(e.endo + '|' + e.gi);
      const op = st.step === 1 ? 0.75 : kept ? 0.9 : 0.1;
      const sel = st.sel && (st.sel === e.endo || st.sel === e.gi);
      s += '<path d="' + curve(e.endo, e.gi) + '" fill="none" stroke="url(#c4grad)" stroke-width="' + (1 + Math.sqrt(e.shared) * 1.3) + '" opacity="' + (sel ? 1 : op) + '"><title>' + L.esc(nm(e.endo) + ' ↔ ' + nm(e.gi) + ': ' + e.shared + ' shared patients' + (kept ? ' (backbone)' : '')) + '</title></path>';
    }
    // suggestions
    if (st.step === 5) for (const c of g().candidates) {
      if (!pos[c.endo_npi] || !pos[c.gi_npi]) continue;
      s += '<path d="' + curve(c.endo_npi, c.gi_npi) + '" fill="none" stroke="#ff2e7e" stroke-width="' + (c.rank === 1 ? 2.6 : 1.6) + '" stroke-dasharray="6 5" opacity="' + (st.sel && st.sel !== c.endo_npi && st.sel !== c.gi_npi ? 0.2 : 0.95) + '"><title>' + L.esc('Suggested #' + c.rank + ': ' + nm(c.endo_npi) + ' → ' + nm(c.gi_npi) + ' (score ' + c.score.toFixed(2) + ')') + '</title></path>';
    }
    const colS = {partnered: 'var(--ok)', weak: 'var(--warn)', isolate: 'var(--bad)', low_volume: 'var(--pcp)'};
    const node = (d, r, fill, label, anchor, dx) => {
      const [x, y] = pos[d.hcp_npi];
      return '<g class="nd" data-n="' + d.hcp_npi + '" tabindex="0" role="button" aria-label="' + L.esc(d.full_name) + '" style="cursor:pointer">' +
        (st.sel === d.hcp_npi ? '<circle cx="' + x + '" cy="' + y + '" r="' + (r + 5) + '" fill="none" stroke="#ff2e7e" stroke-width="2"/>' : '') +
        '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '" stroke="var(--paper)" stroke-width="1.5"/>' +
        '<text x="' + (x + dx) + '" y="' + (y + 4) + '" font-size="11.5" text-anchor="' + anchor + '" fill="currentColor">' + L.esc(label) + '</text></g>';
    };
    for (const d of endos) s += node(d, 7, st.step >= 4 ? colS[statusOf(d.hcp_npi)] : 'var(--endo)', d.full_name.replace('Dr. ', ''), 'end', -12);
    for (const d of oth) s += node(d, 4.5, 'var(--pcp)', d.full_name.replace('Dr. ', ''), 'middle', 0).replace(/y="(\d+(\.\d+)?)" font-size="11.5" text-anchor="middle"/, (m, y) => 'y="' + (+y + 13) + '" font-size="10" text-anchor="middle" opacity=".6"');
    for (const d of gis) {
      const h = hubRank[d.hcp_npi];
      const r = st.step >= 3 && h ? 6 + 26 * Math.sqrt(h.authority) : 7;
      s += node(d, r, 'var(--gi)', d.full_name.replace('Dr. ', '') + (st.step >= 3 && h ? '  #' + h.hub_rank : ''), 'start', r + 6);
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = '<defs><linearGradient id="c4grad" x1="0" x2="1"><stop offset="0" stop-color="var(--endo)"/><stop offset="1" stop-color="var(--gi)"/></linearGradient></defs>' + s;
    svg.querySelectorAll('.nd').forEach(n => {
      const pick = () => { st.sel = n.dataset.n; draw(); };
      n.addEventListener('click', pick);
      n.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    });
  }

  // ---------------------------------------------------------------- side detail
  function drawDetail() {
    const el = $('c4-detail'); if (!el) return;
    const n = st.sel;
    if (!n) { el.innerHTML = '<p class="small">Click any doctor in the network to see their links, the disparity-filter arithmetic, their status and (for gap endos) the scored partner suggestions.</p>'; return; }
    const d = docs[n], bb = new Set(g().backbone.map(([e, gg]) => e + '|' + gg));
    let h = '<h3 style="margin-top:0">' + L.esc(d.full_name) + '</h3><p class="small">' + L.esc(d.madrigal_specialty + ' · ' + d.metro + ' · primary HCO ' + (d.primary_hco || 'none') + ' · community ' + d.community) + '</p>';
    if (d.group === 'ENDO') {
      const ls = D.endo_gi.filter(e => e.endo === n).sort((a, b) => b.shared - a.shared);
      h += '<p>Status: ' + L.pill(statusOf(n)) + ' · ' + d.relevant + ' MASH-relevant patients in the window.</p>';
      h += ls.length ? L.table([{k: 'gi', h: 'GI/Hep doctor', f: v => L.esc(nm(v))}, {k: 'shared', h: 'Shared', n: 1}, {k: 'p_endo', h: 'Share p', n: 1, f: v => L.num(v, 3)},
        {k: 'alpha_endo', h: 'α (endo side)', n: 1, f: v => v == null ? 'only link' : L.num(v, 3)}, {k: 'alpha_gi', h: 'α (GI side)', n: 1, f: v => v == null ? 'only link' : L.num(v, 3)},
        {k: 'gi', h: 'Backbone?', f: v => bb.has(n + '|' + v) ? L.pill('kept', 'single') : L.pill('dropped', 'low')}], ls) : '<p>No GI/Hep link at all in the window.</p>';
      const cs = g().candidates.filter(c => c.endo_npi === n);
      if (cs.length) {
        h += '<h4>Suggested partners (inferred)</h4>' + cs.map(c => '<div class="card" style="margin:8px 0"><b>#' + c.rank + ' ' + L.esc(nm(c.gi_npi)) + '</b> <span class="small">' + L.esc(docs[c.gi_npi].madrigal_specialty) + '</span> · score <b>' + c.score.toFixed(3) + '</b> ' + L.pill(c.confidence) +
          L.bars([['Adamic–Adar', c.c_adamic_adar, 'c3'], ['Jaccard', c.c_jaccard, 'c5'], ['Same HCO', c.c_same_hco, 'c1'], ['Same community', c.c_same_community, 'c2'], ['Closeness', c.c_distance, 'c4']].map(([l, v, k]) => ({label: l, value: v, cls: k, text: v.toFixed(3)})), 0.35) +
          '<p class="small">' + L.esc(c.evidence) + ' · Jaccard ' + c.jaccard.toFixed(3) + ' · Adamic–Adar ' + c.adamic_adar.toFixed(3) + ' · plan coverage ' + L.pct(c.plan_coverage, 0) + (c.plan_note ? ' (' + L.esc(c.plan_note) + ')' : '') + '</p></div>').join('');
      } else if (['weak', 'isolate'].includes(statusOf(n))) h += '<p class="warn">No candidate passed the filters (distance, shared contacts, plan rules). This endo goes on the manual-review list.</p>';
      const mix = D.plan_mix.filter(m => m.hcp_npi === n);
      if (mix.length) h += '<p class="small">Plan mix: ' + mix.map(m => L.esc(m.payer_plan) + ' ' + L.pct(m.share, 0)).join(' · ') + '</p>';
    } else if (d.group === 'GIHEP') {
      const hr = g().hubs.find(x => x.hcp_npi === n);
      h += hr ? '<p>Hub rank <b>#' + hr.hub_rank + '</b> · in-strength ' + hr.in_strength + ' patients from ' + hr.endos_linked + ' endo(s) · PageRank ' + hr.pagerank.toFixed(4) + ' · eigenvector ' + hr.eigenvector.toFixed(4) + ' · authority ' + hr.authority.toFixed(4) + '</p>' : '<p>Not a hub: no backbone link at these thresholds.</p>';
      const ls = D.endo_gi.filter(e => e.gi === n).sort((a, b) => b.shared - a.shared);
      h += L.table([{k: 'endo', h: 'Endo', f: v => L.esc(nm(v))}, {k: 'shared', h: 'Shared', n: 1}, {k: 'endo_first', h: 'Endo saw first', n: 1}, {k: 'first_seen', h: 'First'}, {k: 'last_seen', h: 'Last'}], ls);
    } else {
      const ls = D.links.filter(l => l.hcp_a === n || l.hcp_b === n).map(l => ({o: l.hcp_a === n ? l.hcp_b : l.hcp_a, shared: l.shared})).sort((a, b) => b.shared - a.shared);
      h += '<p>Shared contact for link prediction: linked to ' + ls.length + ' doctors (Adamic–Adar weight 1/ln(' + ls.length + ') = ' + (ls.length > 1 ? (1 / Math.log(ls.length)).toFixed(3) : '–') + ').</p>';
    }
    el.innerHTML = h;
  }

  function drawTables() {
    const G = g();
    const st_ = Object.values(G.status).reduce((a, v) => ((a[v] = (a[v] || 0) + 1), a), {});
    if ($('c4-kpis')) $('c4-kpis').innerHTML = [['Endo ↔ GI/Hep links', D.endo_gi.length], ['Backbone links', G.backbone.length], ['Partner hubs', G.hubs.length], ['Partnered endos', st_.partnered || 0], ['Weak ties', st_.weak || 0], ['Isolates', st_.isolate || 0], ['Low volume', st_.low_volume || 0], ['Suggestions', G.candidates.length]].map(([a, b]) => '<div class="kpi"><b>' + L.num(b) + '</b><span>' + L.esc(a) + '</span></div>').join('');
    if ($('c4-step-text')) $('c4-step-text').textContent = stepText[st.step];
    if ($('c4-hubs')) $('c4-hubs').innerHTML = L.table([{k: 'hub_rank', h: '#', n: 1}, {k: 'hcp_npi', h: 'GI/Hep doctor', f: v => L.esc(nm(v) + ' · ' + docs[v].madrigal_specialty + ' · ' + docs[v].metro)}, {k: 'in_strength', h: 'Patients in', n: 1}, {k: 'endos_linked', h: 'Endos', n: 1}, {k: 'pagerank', h: 'PageRank', n: 1, f: v => v.toFixed(4)}, {k: 'eigenvector', h: 'Eigenvector', n: 1, f: v => v.toFixed(4)}, {k: 'authority', h: 'Authority', n: 1, f: v => v.toFixed(4)}], G.hubs);
    if ($('c4-gaps')) {
      const gaps = Object.entries(G.status).filter(([, v]) => v === 'weak' || v === 'isolate').map(([n, v]) => {
        const best = D.endo_gi.filter(e => e.endo === n).sort((a, b) => b.shared - a.shared)[0];
        const c1 = G.candidates.find(c => c.endo_npi === n && c.rank === 1);
        return {n, status: v, rel: docs[n].relevant, best: best ? best.shared : 0, top: c1 ? nm(c1.gi_npi) + ' (' + c1.score.toFixed(2) + ', ' + c1.confidence + ')' : 'none: manual review', nc: G.candidates.filter(c => c.endo_npi === n).length};
      }).sort((a, b) => a.status.localeCompare(b.status) || b.rel - a.rel);
      $('c4-gaps').innerHTML = L.table([{k: 'n', h: 'Endocrinologist', f: v => L.esc(nm(v) + ' · ' + docs[v].metro)}, {k: 'status', h: 'Status', f: v => L.pill(v)}, {k: 'rel', h: 'Relevant patients', n: 1}, {k: 'best', h: 'Strongest GI link', n: 1}, {k: 'nc', h: 'Suggestions', n: 1}, {k: 'top', h: 'Top suggestion'}], gaps);
    }
  }
  function draw() { drawNet(); drawDetail(); drawTables(); }
  const svg = $('c4-svg');
  if (svg) { const ro = new ResizeObserver(() => drawNet()); ro.observe(svg); }
  draw();

  // ---------------------------------------------------------------- static result tables
  if ($('c4-sens')) $('c4-sens').innerHTML = L.table([{k: 'alpha', h: 'α', n: 1}, {k: 'weak_tie_below', h: 'Weak below', n: 1}, {k: 'min_relevant_patients', h: 'Min patients', n: 1}, {k: 'backbone_links', h: 'Backbone', n: 1}, {k: 'hubs', h: 'Hubs', n: 1}, {k: 'partnered', h: 'Partnered', n: 1}, {k: 'weak', h: 'Weak', n: 1}, {k: 'isolates', h: 'Isolates', n: 1}, {k: 'suggestions', h: 'Suggestions', n: 1}], D.sensitivity);
  if ($('c4-backtest')) $('c4-backtest').innerHTML = L.table([{k: 'score', h: 'Score used to rank pairs'}, {k: 'auc', h: 'AUC', n: 1, f: v => v.toFixed(3)}, {k: 'precision_at_3', h: 'Precision@3', n: 1, f: v => v == null ? '–' : L.pct(v)}, {k: 'random_rate', h: 'Random rate', n: 1, f: v => L.pct(v)}], D.backtest) +
    L.bars(D.backtest.map(b => ({label: b.score, value: b.auc, cls: b.score.startsWith('C4') ? 'c3' : 'c1', text: b.auc.toFixed(3)})), 1);
  if ($('c4-mt')) { const m = D.multiple_testing[0]; $('c4-mt').innerHTML = L.bars([{label: 'Links kept', value: m.links_kept, cls: 'c3'}, {label: 'Expected by luck alone', value: m.expected_false_keeps_if_all_noise, cls: 'c4', text: L.num(m.expected_false_keeps_if_all_noise, 1)}]) + '<p class="small">' + L.num(m.disparity_tests) + ' one-sided disparity tests at α = ' + m.alpha + '.</p>'; }
  if ($('c4-rules')) $('c4-rules').innerHTML = L.table([{k: 'plan', h: 'Plan'}, {k: 'region', h: 'Region'}, {k: 'requirement', h: 'Specialist requirement'}, {k: 'test_acceptance', h: 'Test acceptance'}, {k: 'effective_from', h: 'From'}, {k: 'effective_to', h: 'To'}, {k: 'in_force', h: 'In force on as-of date', f: v => v ? L.pill('yes', 'single') : L.pill('no', 'low')}], D.plan_rules);
  if ($('c4-checks')) $('c4-checks').innerHTML = L.table([{k: 'check', h: 'Check'}, {k: 'result', h: 'Result', f: v => L.pill(v)}, {k: 'detail', h: 'Detail'}], D.checks);

  // ---------------------------------------------------------------- calculators (live)
  if ($('c4-calc-disp')) {
    const el = $('c4-calc-disp');
    el.innerHTML = '<div class="ctl"><label>Shared patients with each GI/Hep doctor (comma separated)<input id="c4-disp-in" type="text" value="20, 3, 2, 1" style="min-width:16em"></label><label>α threshold<input id="c4-disp-a" type="number" step="0.01" min="0.001" max="0.5" value="0.05"></label></div><div id="c4-disp-out"></div>';
    const run = () => {
      const w = $('c4-disp-in').value.split(/[ ,;]+/).map(Number).filter(x => x > 0), a = +$('c4-disp-a').value || 0.05;
      const s = w.reduce((x, y) => x + y, 0), k = w.length;
      $('c4-disp-out').innerHTML = k ? '<p>k = ' + k + ' links, ' + s + ' shared patients in total.</p>' + L.table([{k: 'i', h: 'Link'}, {k: 'w', h: 'Shared', n: 1}, {k: 'p', h: 'p = shared ÷ ' + s, n: 1, f: v => v.toFixed(3)}, {k: 'al', h: 'α = (1 − p)^' + (k - 1), n: 1, f: v => v == null ? 'only link' : v.toFixed(3)}, {k: 'keep', h: 'Keep?', f: v => v == null ? L.pill('other side decides', 'low') : v ? L.pill('keep', 'single') : L.pill('drop', 'weak')}],
        w.map((x, i) => { const p = x / s, al = k > 1 ? (1 - p) ** (k - 1) : null; return {i: 'G' + (i + 1), w: x, p, al, keep: al == null ? null : al < a}; })) : '<p>Type at least one number.</p>';
    };
    el.addEventListener('input', run); run();
  }
  if ($('c4-calc-hits')) {
    const E = [['E1', 'G1', 20], ['E2', 'G1', 8], ['E2', 'G2', 6], ['E3', 'G1', 5], ['E3', 'G3', 4], ['E4', 'G2', 3], ['E1', 'G2', 2]];
    const en = ['E1', 'E2', 'E3', 'E4'], gn = ['G1', 'G2', 'G3'];
    let h = Object.fromEntries(en.map(e => [e, 0.25])), rows = [];
    for (let it = 1; it <= 30; it++) {
      const a = Object.fromEntries(gn.map(x => [x, 0])); E.forEach(([e, x, w]) => (a[x] += w * h[e]));
      const sa = gn.reduce((s, x) => s + a[x], 0); gn.forEach(x => (a[x] /= sa));
      const hh = Object.fromEntries(en.map(x => [x, 0])); E.forEach(([e, x, w]) => (hh[e] += w * a[x]));
      const sh = en.reduce((s, x) => s + hh[x], 0); en.forEach(x => (hh[x] /= sh));
      h = hh; if (it <= 4 || it === 30) rows.push({it: it === 30 ? '30 (settled)' : it, ...Object.fromEntries(gn.map(x => [x, a[x]])), ...Object.fromEntries(en.map(x => ['h' + x, h[x]]))});
    }
    $('c4-calc-hits').innerHTML = L.table([{k: 'it', h: 'Round'}].concat(gn.map(x => ({k: x, h: 'auth ' + x, n: 1, f: v => v.toFixed(3)}))).concat(en.map(x => ({k: 'h' + x, h: 'hub ' + x, n: 1, f: v => v.toFixed(3)}))), rows, '');
  }
  if ($('c4-calc-lp')) {
    const N = {E5: ['P1', 'P2', 'P3'], G1: ['P1', 'P2', 'P4'], G2: ['P3', 'X1'], G3: ['P2']}, deg = {P1: 3, P2: 3, P3: 2};
    const rows = ['G1', 'G2', 'G3'].map(gk => {
      const cn = N.E5.filter(x => N[gk].includes(x)), un = new Set([...N.E5, ...N[gk]]);
      return {g: gk, cn: cn.map(x => x + ' (' + deg[x] + ' links)').join(', '), j: cn.length + '/' + un.size + ' = ' + (cn.length / un.size).toFixed(2), aa: cn.map(x => '1/ln' + deg[x]).join(' + ') + ' = ' + cn.reduce((s, x) => s + 1 / Math.log(deg[x]), 0).toFixed(2)};
    });
    $('c4-calc-lp').innerHTML = L.table([{k: 'g', h: 'Candidate'}, {k: 'cn', h: 'Shared contacts'}, {k: 'j', h: 'Jaccard'}, {k: 'aa', h: 'Adamic–Adar'}], rows);
  }
  return D;
};
