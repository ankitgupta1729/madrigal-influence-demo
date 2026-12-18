/* lab.js -- small shared helpers for the task explorers (no libraries).
   Everything shown comes from the JSON the Python pipeline exported; the browser only displays it, except the
   clearly marked "calculator" panels, which recompute the handbook formulas live (and are tested against Python). */
window.LAB = window.LAB || {};
{
  const L = window.LAB;
  L.esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  L.$ = id => document.getElementById(id);
  L.num = (v, d = 0) => v == null || Number.isNaN(v) ? '–' : Number(v).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
  L.pct = (v, d = 1) => v == null || Number.isNaN(v) ? '–' : (100 * v).toFixed(d) + '%';
  L.p = v => v == null || Number.isNaN(v) ? '–' : (v < 0.001 ? '< 0.001' : Number(v).toFixed(3));
  L.load = async name => {
    if (window.LAB_DATA && window.LAB_DATA[name]) return window.LAB_DATA[name];
    const base = document.documentElement.dataset.data || '../renewal-lab/data/';
    const r = await fetch(base + name + '.json');
    if (!r.ok) throw new Error('could not load ' + name + ' (' + r.status + ')');
    return r.json();
  };
  /* table: cols = [{k, h, f?, n?}] ; f(value,row) returns HTML (must escape itself), default escapes text */
  L.table = (cols, rows, cls = 'stack') => '<div class="xs"><table class="' + cls + '"><thead><tr>' +
    cols.map(c => '<th' + (c.n ? ' class="n"' : '') + '>' + L.esc(c.h) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(r => '<tr>' + cols.map(c => '<td' + (c.n ? ' class="n"' : '') + '>' +
      (c.f ? c.f(r[c.k], r) : L.esc(r[c.k])) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  /* horizontal bar rows: items = [{label, value, cls?, text?}] */
  L.bars = (items, max) => {
    const m = max || Math.max(1e-9, ...items.map(i => i.value));
    return '<div class="bars">' + items.map(i => '<div class="row"><span>' + L.esc(i.label) +
      '</span><div class="track"><div class="seg ' + (i.cls || 'c1') + '" style="width:' +
      Math.max(0, Math.min(100, 100 * i.value / m)).toFixed(2) + '%"></div></div><span class="v">' +
      L.esc(i.text ?? L.num(i.value)) + '</span></div>').join('') + '</div>';
  };
  L.pill = (t, k) => '<span class="pill ' + ({single: 'p-ok', partnered: 'p-ok', PASS: 'p-ok', multi: 'p-me', isolate: 'p-bad',
    weak: 'p-warn', unaffiliated: 'p-n', low_volume: 'p-n', FAIL: 'p-bad', high: 'p-ok', medium: 'p-warn', low: 'p-n',
    handoff: 'p-me', stay: 'p-ok', unknown: 'p-n', dropped_window: 'p-warn'}[k || t] || 'p-n') + '">' + L.esc(t) + '</span>';
  /* line chart drawn at the SVG's own width; series = [{name, color, pts:[[x,y]...], step?:bool, band?:[[x,lo,hi]]}] */
  L.lines = (svg, series, o = {}) => {
    const draw = () => {
      const W = Math.max(300, svg.clientWidth || 600), H = o.h || 260, m = {l: 46, r: 14, t: 12, b: 36};
      const xs = series.flatMap(s => s.pts.map(p => p[0])), ys = series.flatMap(s => s.pts.map(p => p[1]).concat((s.band || []).map(b => b[2])));
      const x0 = o.x0 ?? Math.min(...xs), x1 = o.x1 ?? Math.max(...xs), y0 = o.y0 ?? 0, y1 = o.y1 ?? Math.max(1e-9, ...ys);
      const X = v => m.l + (W - m.l - m.r) * (v - x0) / ((x1 - x0) || 1), Y = v => H - m.b - (H - m.t - m.b) * (v - y0) / ((y1 - y0) || 1);
      const tick = (a, b, n) => Array.from({length: n + 1}, (_, i) => a + (b - a) * i / n);
      let g = '<g font-size="11" fill="currentColor" opacity=".75">' +
        tick(y0, y1, 4).map(v => '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="currentColor" opacity=".15"/><text x="' + (m.l - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + L.esc(o.fy ? o.fy(v) : L.num(v, 1)) + '</text>').join('') +
        tick(x0, x1, Math.min(6, Math.round(x1 - x0) || 1)).map((v, i, a) => '<text x="' + X(v) + '" y="' + (H - m.b + 16) + '" text-anchor="' + (i === 0 ? 'start' : i === a.length - 1 ? 'end' : 'middle') + '">' + L.esc(o.fx ? o.fx(v) : L.num(v)) + '</text>').join('') +
        '<text x="' + ((m.l + W - m.r) / 2) + '" y="' + (H - 4) + '" text-anchor="middle">' + L.esc(o.xl || '') + '</text></g>';
      for (const s of series) {
        if (s.band && s.band.length) {
          const up = s.band.map(b => X(b[0]) + ',' + Y(b[2])).join(' '), dn = s.band.slice().reverse().map(b => X(b[0]) + ',' + Y(b[1])).join(' ');
          g += '<polygon points="' + up + ' ' + dn + '" fill="' + s.color + '" opacity=".15"/>';
        }
        let d = '';
        s.pts.forEach((p, i) => {
          if (i === 0) d += 'M' + X(p[0]) + ',' + Y(p[1]);
          else d += s.step ? 'H' + X(p[0]) + 'V' + Y(p[1]) : 'L' + X(p[0]) + ',' + Y(p[1]);
        });
        g += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2.4"/>';
        const last = s.pts[s.pts.length - 1];
        if (last && s.name) g += '<text x="' + Math.min(W - m.r - 4, X(last[0]) + 4) + '" y="' + (Y(last[1]) - 6) + '" font-size="12" font-weight="700" fill="' + s.color + '" text-anchor="end">' + L.esc(s.name) + '</text>';
      }
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.innerHTML = g;
    };
    if (svg._ro) svg._ro.disconnect();
    svg._ro = new ResizeObserver(draw);
    svg._ro.observe(svg);
    draw();
  };
  L.copyButtons = () => {
    document.querySelectorAll('pre[data-copy]').forEach(pre => {
      if (pre.previousElementSibling && pre.previousElementSibling.classList.contains('copy')) return;
      const b = document.createElement('button');
      b.className = 'copy'; b.type = 'button'; b.textContent = 'Copy';
      b.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(pre.innerText); b.textContent = 'Copied'; }
        catch (e) { b.textContent = 'Select the text to copy'; }
        setTimeout(() => (b.textContent = 'Copy'), 1800);
      });
      pre.before(b);
    });
  };
  L.fail = (id, e) => { const el = L.$(id); if (el) el.innerHTML = '<p class="warn">This panel could not load its data: ' + L.esc(e.message) + '</p>'; };
  L.seg = (id, opts, cur, onPick) => {
    const el = L.$(id);
    el.innerHTML = '<div class="seg-btns" role="group">' + opts.map(o => '<button type="button" data-v="' + L.esc(o[0]) + '" class="' + (String(o[0]) === String(cur) ? 'on' : '') + '">' + L.esc(o[1]) + '</button>').join('') + '</div>';
    el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      onPick(b.dataset.v);
    }));
  };
}
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; const t = c.closest('table'); const h = t.tHead && t.tHead.rows[0]; c.dataset.l = h && h.cells[i] ? h.cells[i].textContent : ''; } }).observe(document, {childList: true, subtree: true});
