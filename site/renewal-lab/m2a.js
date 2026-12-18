/* m2a.js -- M2a HCP pathway funnel explorer (results from Python; the Kaplan-Meier calculator runs live). */
window.LAB = window.LAB || {};
LAB.m2a = async function () {
  const L = LAB, $ = L.$;
  let D;
  try { D = await L.load('m2a'); } catch (e) { return L.fail('m2a-funnel', e); }
  const SN = {T: 'Tested', D: 'Diagnosed', Tx: 'Treated', R: 'Rezdiffra'}, cls = {T: 'c1', D: 'c2', Tx: 'c5', R: 'c3'};

  const funnel = (counts, title) => {
    const ks = ['T', 'D', 'Tx', 'R'];
    let worst = null;
    const items = ks.map((k, i) => {
      const prev = i ? counts[ks[i - 1]] : null, conv = prev ? counts[k] / prev : null;
      if (i && prev && (worst == null || conv < worst.c)) worst = {k, c: conv, from: ks[i - 1]};
      return {label: SN[k], value: counts[k], cls: cls[k], text: L.num(counts[k]) + (conv != null ? ' · ' + L.pct(conv, 0) : '')};
    });
    return '<h4>' + L.esc(title) + '</h4>' + L.bars(items) + (worst ? '<p class="small">Biggest drop: ' + SN[worst.from] + ' → ' + SN[worst.k] + ' (' + L.pct(worst.c, 0) + ' move on). Percentages are stage-to-stage, all patients, not yet adjusted for follow-up time (see conversion below).</p>' : '');
  };
  if ($('m2a-funnel')) {
    $('m2a-funnel').innerHTML = '<div class="ctl"><label>Doctor<select id="m2a-doc"><option value="">All doctors</option>' +
      D.doctors.map(d => '<option value="' + L.esc(d.hcp_npi) + '">' + L.esc(d.name + ' · ' + d.specialty) + '</option>').join('') + '</select></label></div><div id="m2a-funnel-out"></div>';
    const show = () => {
      const v = $('m2a-doc').value;
      if (!v) return ($('m2a-funnel-out').innerHTML = funnel(D.funnel, 'All patients in the synthetic world'));
      const d = D.doctors.find(x => x.hcp_npi === v);
      $('m2a-funnel-out').innerHTML = funnel({T: d.tested, D: d.diagnosed, Tx: d.treated, R: d.rezdiffra}, d.name + ': patients entering each stage WITH this doctor') +
        '<p class="small">A patient counts for the doctor on that stage\'s first event, so one doctor\'s "diagnosed" can exceed their "tested" (they diagnose patients someone else tested).</p>';
    };
    $('m2a-doc').addEventListener('change', show); show();
  }
  if ($('m2a-conv')) {
    $('m2a-conv').innerHTML = '<div id="m2a-win" class="ctl"></div><div id="m2a-conv-out"></div>';
    const show = w => {
      const rows = D.conversion.filter(r => r.window_days === +w);
      $('m2a-conv-out').innerHTML = L.table([{k: 'from_stage', h: 'Step', f: (v, r) => L.esc(SN[v] + ' → ' + SN[r.to_stage])}, {k: 'observed_patients', h: 'Observed patients', n: 1, f: v => L.num(v)}, {k: 'converted', h: 'Moved on', n: 1, f: v => L.num(v)}, {k: 'rate', h: 'Rate', n: 1, f: v => L.pct(v)}, {k: 'ci95_low', h: '95% CI (Wilson)', n: 1, f: (v, r) => L.pct(v) + ' – ' + L.pct(r.ci95_high)}, {k: 'naive_rate_all_patients', h: 'Naive rate (all patients)', n: 1, f: v => L.pct(v)}], rows) +
        '<div class="bars">' + rows.map(r => '<div class="row"><span>' + SN[r.from_stage] + ' → ' + SN[r.to_stage] + '</span><div class="track" style="position:relative"><div class="seg c2" style="width:' + (100 * r.rate).toFixed(1) + '%"></div><div style="position:absolute;left:' + (100 * r.ci95_low).toFixed(1) + '%;width:' + (100 * (r.ci95_high - r.ci95_low)).toFixed(2) + '%;top:10px;height:6px;background:#ff2e7e;border-radius:3px"></div></div><span class="v">' + L.pct(r.rate) + '</span></div>').join('') + '</div><p class="small">Blue bar = rate; pink band = 95% confidence interval. "Observed" = only patients whose first stage was at least ' + w + ' days before the data end, so everyone had the full window to move on.</p>';
    };
    L.seg('m2a-win', D.meta.windows.map(w => [w, 'Within ' + w + ' days']), D.meta.windows[0], show); show(D.meta.windows[0]);
  }
  if ($('m2a-km')) {
    const keys = Object.keys(D.km);
    $('m2a-km').innerHTML = '<div id="m2a-km-pick" class="ctl"></div><figure><svg id="m2a-km-svg" class="svgbox" role="img" aria-label="Kaplan-Meier curve: share of patients who reached the next stage by each day"></svg><figcaption id="m2a-km-cap"></figcaption></figure>';
    const show = k => {
      const rows = D.km[k], pts = [[0, 0]].concat(rows.filter(r => r.day <= 540).map(r => [r.day, r.reached]));
      L.lines($('m2a-km-svg'), [{name: k, color: '#ff2e7e', pts, step: true}], {xl: 'days since the earlier stage', y1: Math.max(0.1, Math.min(1, pts[pts.length - 1][1] * 1.15)), fy: v => L.pct(v, 0)});
      const at = d => { const r = rows.filter(x => x.day <= d).pop(); return r ? r.reached : 0; };
      $('m2a-km-cap').textContent = k + ': ' + L.pct(at(90)) + ' by day 90, ' + L.pct(at(180)) + ' by day 180, counting patients still waiting at the data end as censored (not as failures). ' + L.num(rows[0].at_risk) + ' patients.';
    };
    L.seg('m2a-km-pick', keys.map(k => [k, k.replace('Tx', 'Treated').replace('T→', 'Tested→').replace('D→', 'Diagnosed→').replace('→D', '→Diagnosed').replace('→R', '→Rezdiffra')]), keys[0], show); show(keys[0]);
  }
  if ($('m2a-km-calc')) {
    const el = $('m2a-km-calc');
    el.innerHTML = '<div class="ctl"><label>Days from test to diagnosis; add + for "still waiting" (censored)<input id="m2a-kmi" type="text" style="min-width:22em" value="20, 35, 35+, 50, 60+, 80, 90+, 120, 150+, 180+"></label></div><div class="two"><div id="m2a-kmt"></div><figure><svg id="m2a-kms" class="svgbox" role="img" aria-label="Kaplan-Meier versus naive count"></svg><figcaption>Pink = Kaplan–Meier; grey = the naive count (events ÷ all patients).</figcaption></figure></div>';
    const run = () => {
      const items = $('m2a-kmi').value.split(/[ ,;]+/).filter(Boolean).map(s => ({t: parseFloat(s), e: s.trim().endsWith('+') ? 0 : 1})).filter(x => x.t >= 0);
      if (!items.length) return;
      const times = [...new Set(items.map(x => x.t))].sort((a, b) => a - b);
      let atRisk = items.length, surv = 1;
      const rows = [], pts = [[0, 0]], naive = [[0, 0]];
      let evSoFar = 0;
      for (const t of times) {
        const here = items.filter(x => x.t === t), ev = here.filter(x => x.e).length, ce = here.length - ev;
        if (ev) surv *= 1 - ev / atRisk;
        evSoFar += ev;
        if (ev || ce) rows.push({t, n: atRisk, ev, ce, s: surv});
        pts.push([t, 1 - surv]); naive.push([t, evSoFar / items.length]);
        atRisk -= ev + ce;
      }
      $('m2a-kmt').innerHTML = L.table([{k: 't', h: 'Day', n: 1}, {k: 'n', h: 'Still watched', n: 1}, {k: 'ev', h: 'Diagnosed', n: 1}, {k: 'ce', h: 'Censored', n: 1}, {k: 's', h: 'Not-yet share', n: 1, f: v => v.toFixed(3)}, {k: 's', h: 'Diagnosed by now', n: 1, f: v => L.pct(1 - v, 0)}], rows, '');
      L.lines($('m2a-kms'), [{name: 'Kaplan–Meier', color: '#ff2e7e', pts, step: true}, {name: 'naive', color: '#7a8f99', pts: naive, step: true}], {xl: 'days since tested', y1: 1, fy: v => L.pct(v, 0), h: 230});
    };
    $('m2a-kmi').addEventListener('input', run); run();
  }
  if ($('m2a-mat')) {
    const cols = ['#ff2e7e', '#1d6b8a', '#3aa0c4', '#b06ad8', '#7a8f99'];
    const gs = [...new Set(D.maturity.map(r => r.group))];
    $('m2a-mat').innerHTML = '<figure><svg id="m2a-mat-svg" class="svgbox" role="img" aria-label="Average cumulative Rezdiffra starts among each doctor\'s tested patients, by months since their first tested patient, for five PageRank groups"></svg><figcaption>Group 1 = the 20% most central doctors in the phase-1 network (PageRank); group 5 = the least central. Descriptive only: no claim that centrality causes faster uptake.</figcaption></figure>';
    L.lines($('m2a-mat-svg'), gs.map((gg, i) => ({name: 'group ' + gg, color: cols[i % cols.length], pts: D.maturity.filter(r => r.group === gg).map(r => [r.months_since_first_test, r.mean_cum_rezdiffra])})), {xl: 'months since the doctor\'s first tested patient', fy: v => v.toFixed(1)});
  }
  if ($('m2a-bands')) $('m2a-bands').innerHTML = L.table([{k: 'group', h: 'PageRank group', n: 1}, {k: 'month', h: 'Month', n: 1}, {k: 'doctors', h: 'Doctors observed', n: 1}, {k: 'mean', h: 'Mean cumulative starts', n: 1, f: v => L.num(v, 2)}, {k: 'ci95_low', h: 'Bootstrap 95% interval', n: 1, f: (v, r) => L.num(v, 2) + ' – ' + L.num(r.ci95_high, 2)}], D.bands);
  if ($('m2a-monthly')) {
    $('m2a-monthly').innerHTML = '<figure><svg id="m2a-mon-svg" class="svgbox" role="img" aria-label="Patients entering each stage per month"></svg><figcaption>Patients entering each stage per calendar month (all doctors).</figcaption></figure>';
    const ms = D.monthly.map(r => r.month), idx = m => ms.indexOf(m);
    L.lines($('m2a-mon-svg'), [['tested', 'Tested', '#1d6b8a'], ['diagnosed', 'Diagnosed', '#3aa0c4'], ['treated', 'Treated', '#b06ad8'], ['rezdiffra', 'Rezdiffra', '#ff2e7e']].map(([k, n, c]) => ({name: n, color: c, pts: D.monthly.map(r => [idx(r.month), r[k]])})), {fx: v => ms[Math.round(v)] || '', xl: 'month'});
  }
  if ($('m2a-tests')) $('m2a-tests').innerHTML = L.table([{k: 'test', h: 'Test'}, {k: 'question', h: 'Question'}, {k: 'statistic', h: 'Statistic', n: 1, f: v => L.num(v, 3)}, {k: 'p_value', h: 'p-value', n: 1, f: v => L.p(v)}, {k: 'note', h: 'Detail'}], D.tests);
  if ($('m2a-defs')) $('m2a-defs').innerHTML = L.table([{k: 'stage', h: 'Stage'}, {k: 'stage_name', h: 'Name'}, {k: 'code_type', h: 'Code type'}, {k: 'code', h: 'Code'}, {k: 'rule', h: 'Rule'}, {k: 'version', h: 'Version'}], D.definitions);
  if ($('m2a-recon')) $('m2a-recon').innerHTML = L.table([{k: 'step', h: 'Step'}, {k: 'rows', h: 'Rows', n: 1, f: v => L.num(v)}], D.reconciliation);
  if ($('m2a-checks')) $('m2a-checks').innerHTML = L.table([{k: 'check', h: 'Check'}, {k: 'result', h: 'Result', f: v => L.pill(v)}, {k: 'detail', h: 'Detail'}], D.checks);
  if ($('m2a-kpis')) { const s = D.summary; $('m2a-kpis').innerHTML = [['Patients with an episode', s.patients], ['Excluded (liver codes)', s.excluded_by_code], ['Excluded (under 18)', s.excluded_under_age], ['Reached Rezdiffra', s.reached_R]].map(([a, b]) => '<div class="kpi"><b>' + L.num(b) + '</b><span>' + L.esc(a) + '</span></div>').join(''); }
  return D;
};
