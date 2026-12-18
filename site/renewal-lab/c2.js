/* c2.js -- C2 Velacur testing-network explorer (Python output; the normaliser and peer-exposure calculators run live). */
window.LAB = window.LAB || {};
LAB.normalise = function (t) {
  const AB = {ctr: 'center', st: 'street', rd: 'road', pkwy: 'parkway', dr: 'drive', clin: 'clinic', inst: 'institute', med: 'medical', hosp: 'hospital', blvd: 'boulevard', ave: 'avenue', assoc: 'associates', univ: 'university'};
  let s = t.toLowerCase().replace(/\b([a-z])\.(?=[a-z]\.)/g, '$1').replace(/[^a-z0-9 ]/g, ' ');
  return s.split(/\s+/).filter(Boolean).map(w => AB[w] || w).join(' ');
};
LAB.c2 = async function () {
  const L = LAB, $ = L.$;
  let D;
  try { D = await L.load('c2'); } catch (e) { return L.fail('c2-res', e); }
  if ($('c2-kpis')) { const s = D.summary; $('c2-kpis').innerHTML = [['Device tests', s.tests], ['Device sites', s.sites], ['Matched to an HCO', s.sites_matched], ['Unknown test type', s.unknown_type_tests], ['Overall capture rate', L.pct(s.overall_capture_rate, 0)]].map(([a, b]) => '<div class="kpi"><b>' + L.esc(typeof b === 'number' ? L.num(b) : b) + '</b><span>' + L.esc(a) + '</span></div>').join(''); }
  if ($('c2-res')) $('c2-res').innerHTML = L.table([{k: 'device_id', h: 'Device'}, {k: 'site_name', h: 'Feed says', f: (v, r) => L.esc(v + ', ' + r.site_address)}, {k: 'normalised', h: 'After normalising'}, {k: 'best_hco', h: 'Best HCO match', f: v => L.esc(v + ' · ' + (D.hco_names[v] || ''))}, {k: 'name_score', h: 'Name', n: 1}, {k: 'address_score', h: 'Address', n: 1}, {k: 'combined', h: 'Combined', n: 1}, {k: 'method', h: 'Decision', f: (v, r) => L.pill(v, r.hco_id ? 'single' : 'weak')}], D.resolution);
  if ($('c2-norm')) {
    $('c2-norm').innerHTML = '<div class="ctl"><label>Type a site as a device might spell it<input id="c2-ni" type="text" value="Pine Valley G.I., 300 Pine Valley Pkwy" style="min-width:22em"></label></div><p>Normalised: <code id="c2-no"></code></p>';
    const run = () => ($('c2-no').textContent = LAB.normalise($('c2-ni').value)); $('c2-ni').addEventListener('input', run); run();
  }
  if ($('c2-types')) {
    $('c2-types').innerHTML = L.bars(D.types.map(t => ({label: t.test_type + ' (' + t.category.replace(' (flag for BR-06)', '') + ')', value: t.tests, cls: t.category.startsWith('NIT') ? 'c1' : t.category.startsWith('Blood') ? 'c2' : 'c3'})));
  }
  if ($('c2-capture')) {
    $('c2-capture').innerHTML = '<div class="bars">' + D.site_stats.map(r => '<div class="row"><span>' + L.esc(r.device_id + (r.hco_id ? ' · ' + r.hco_id : ' · no HCO')) + '</span><div class="track" style="position:relative"><div class="seg c1" style="width:' + (100 * r.capture_rate).toFixed(1) + '%"></div><div style="position:absolute;left:' + (100 * r.capture_ci95_low).toFixed(1) + '%;width:' + (100 * (r.capture_ci95_high - r.capture_ci95_low)).toFixed(2) + '%;top:10px;height:6px;background:#ff2e7e;border-radius:3px"></div></div><span class="v">' + L.pct(r.capture_rate, 0) + '</span></div>').join('') + '</div><p class="small">Capture rate = elastography tests visible in claims ÷ tests the device recorded, by site and month. Pink band = 95% Wilson interval. A low rate means claims alone undercount that site (for example where local plans do not pay for the test), which is why C3 uses device volumes for demand.</p>' +
      '<figure><svg id="c2-cap-svg" class="svgbox" role="img" aria-label="Monthly capture rate by device site"></svg><figcaption>Monthly capture rate per site.</figcaption></figure>';
    const months = [...new Set(D.capture.map(r => r.month))].sort(), cols = ['#1d6b8a', '#ff2e7e', '#3aa0c4', '#b06ad8', '#0f7a4a', '#7a8f99'];
    const devs = [...new Set(D.capture.map(r => r.device_id))].filter(d => D.capture.some(r => r.device_id === d && r.hco_id));
    L.lines($('c2-cap-svg'), devs.map((d, i) => ({name: d, color: cols[i % 6], pts: D.capture.filter(r => r.device_id === d).map(r => [months.indexOf(r.month), r.capture_rate])})), {y1: 1.2, fy: v => L.pct(v, 0), fx: v => months[Math.round(v)] || '', xl: 'month'});
  }
  if ($('c2-lag')) {
    $('c2-lag').innerHTML = L.table([{k: 'device_id', h: 'Site'}, {k: 'tests_full_window', h: 'Tests (months with full 180-day follow-up)', n: 1}, {k: 'starts_180d', h: 'Rezdiffra starts at linked doctors', n: 1}, {k: 'starts_180d_per100', h: 'Per 100 tests', n: 1, f: v => L.num(v, 1)}, {k: 'starts_per100_ci95_low', h: '95% interval (exact Poisson)', n: 1, f: (v, r) => L.num(v, 1) + ' – ' + L.num(r.starts_per100_ci95_high, 1)}], D.site_stats) +
      '<p class="small">Wording matters: these are aggregate associations, "Rezdiffra starts per 100 tests at the doctors who order on this device", not "x% of tested patients started". Because linked doctors also start patients who were never tested on this device, the number can exceed 100: compare sites with each other, not with 100.</p>';
  }
  if ($('c2-nr')) {
    const mx = Math.max(...D.new_repeat.map(r => r.testers));
    $('c2-nr').innerHTML = '<div class="bars">' + D.new_repeat.map(r => '<div class="row"><span>' + r.month + '</span><div class="track"><div class="seg c3" style="width:' + (100 * r.new_testers / mx).toFixed(1) + '%">' + (r.new_testers || '') + '</div><div class="seg c1" style="width:' + (100 * r.repeat_testers / mx).toFixed(1) + '%">' + (r.repeat_testers || '') + '</div></div><span class="v">' + r.testers + '</span></div>').join('') + '</div><p class="small">Pink = new testers (first month they ordered a device test); blue = repeat testers. A growing blue share means doctors keep using the test after trying it.</p>';
  }
  if ($('c2-cent')) $('c2-cent').innerHTML = L.table([{k: 'group', h: 'Doctors'}, {k: 'doctors', h: 'Count', n: 1}, {k: 'median_pagerank', h: 'Median PageRank', n: 1, f: v => v.toFixed(4)}, {k: 'median_eigenvector', h: 'Median eigenvector', n: 1, f: v => v.toFixed(4)}], D.centrality);
  if ($('c2-exp')) {
    const peers = [['A', 10], ['B', 5], ['C', 1], ['D', 1], ['E', 1]];
    $('c2-exp').innerHTML = '<p class="small">Dr. X has five network peers; the number is how many patients they share with X. Tick the peers who already test.</p><div class="ctl">' + peers.map(([p, w], i) => '<label><span>Peer ' + p + ' (' + w + ' shared)</span><input id="c2-p' + i + '" type="checkbox"' + (i < 2 ? ' checked' : '') + ' style="width:24px;height:24px"></label>').join('') + '</div><p id="c2-exp-out"></p>';
    const run = () => { const on = peers.filter((_, i) => $('c2-p' + i).checked), tw = peers.reduce((s, p) => s + p[1], 0), w = on.reduce((s, p) => s + p[1], 0); $('c2-exp-out').innerHTML = 'Exposure = ' + on.length + '/5 = <b>' + L.pct(on.length / 5, 0) + '</b> · weighted by shared patients = ' + w + '/' + tw + ' = <b>' + L.pct(w / tw, 0) + '</b>'; };
    $('c2-exp').addEventListener('change', run); run();
  }
  if ($('c2-exp-res')) $('c2-exp-res').innerHTML = L.table([{k: 'exposed', h: 'Peer exposure', f: v => v ? 'high (≥ median)' : 'low (< median)'}, {k: 'doctor_months', h: 'Doctor-months at risk', n: 1}, {k: 'starts', h: 'Started testing', n: 1}, {k: 'start_rate_per_100_doctor_months', h: 'Starts per 100 doctor-months', n: 1, f: v => L.num(v, 1)}], D.exposure);
  if ($('c2-tests')) $('c2-tests').innerHTML = L.table([{k: 'test', h: 'Test'}, {k: 'question', h: 'Question'}, {k: 'statistic', h: 'Statistic', n: 1, f: v => L.num(v, 3)}, {k: 'p_value', h: 'p-value', n: 1, f: v => L.p(v)}, {k: 'note', h: 'Detail'}], D.tests);
  if ($('c2-checks')) $('c2-checks').innerHTML = L.table([{k: 'check', h: 'Check'}, {k: 'result', h: 'Result', f: v => L.pill(v)}, {k: 'detail', h: 'Detail'}], D.checks);
  return D;
};
