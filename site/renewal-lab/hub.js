/* hub.js -- the renewal tasks hub: the synthetic world in numbers and the checks of every task. */
window.LAB = window.LAB || {};
LAB.hub = async function () {
  const L = LAB, $ = L.$;
  let D;
  try { D = await L.load('world'); } catch (e) { return L.fail('hub-world', e); }
  $('hub-world').innerHTML = [['Hospitals / clinics', D.hcos], ['Doctors', D.doctors], ['Patients (invented)', D.patients], ['Claims', D.claims], ['Velacur device tests', D.device_tests], ['ZIP-like areas', D.areas]].map(([a, b]) => '<div class="kpi"><b>' + L.num(b) + '</b><span>' + L.esc(a) + '</span></div>').join('');
  const names = {m2a: 'M2a funnel', m3a: 'M3a HCO flow', c2: 'C2 testing', c4: 'C4 partnerships', c3: 'C3 placement'};
  $('hub-checks').innerHTML = L.bars(Object.entries(D.checks).map(([t, [p, n]]) => ({label: names[t], value: p, cls: p === n ? 'c6' : 'c3', text: p + ' / ' + n + ' checks'})), Math.max(...Object.values(D.checks).map(x => x[1])));
  $('hub-meta').textContent = 'Snapshot ' + D.as_of_date + ' · run ' + D.run_id + ' · metros: ' + D.metros.join(', ');
  return D;
};
