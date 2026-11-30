// Generation › Stations: energy (MU) of every station and unit by day, with PLF on actual generation, run hours and starts.
// From the service's unit_mu (unit readings; a telemetry break is bridged, hours without readings are shown as not covered).
// Uses $, esc, fmt, csvBtn, vzBars, vzStack, vzKpis, conCall, conSaved.
const EN = {days: 1, data: null, busy: false, err: '', open: '', at: 0, from: '', to: ''};
const enIso = n => new Date(Date.now() + 5.5 * 36e5 + n * 864e5).toISOString().slice(0, 10);
const EN_R = [[1, 'Today'], [-1, 'Yesterday'], [7, '7 days'], [30, '30 days'], [0, 'Month'], [-2, 'FY']];
function enRange() {
  const t = enIso(0);
  if (EN.days === 1) return [t, t]; if (EN.days === -1) return [enIso(-1), enIso(-1)]; if (EN.days === 0) return [t.slice(0, 8) + '01', t];
  if (EN.days === -2) { const y = +t.slice(0, 4); return [(+t.slice(5, 7) >= 4 ? y : y - 1) + '-04-01', t]; }
  if (EN.days === 'c') return [EN.from || enIso(-6), EN.to || t];
  return [enIso(1 - EN.days), t];
}
async function enLoad(force) {
  if (EN.busy || typeof conCall !== 'function' || (typeof hasConnect === 'function' && !hasConnect())) return;
  const [from, to] = enRange(), key = 'umu_' + from + '_' + to, s = conSaved(key);
  if (s) { EN.data = s.data; EN.at = Date.now() - s.age * 6e4; enDraw(); if (!force && s.age < 10) return; } else { EN.data = null; enDraw(); }
  EN.busy = true; enDraw();
  const r = await conCall('unit_mu', {from, to});
  EN.busy = false; EN.err = r.ok ? '' : /unknown action/i.test(r.error) ? 'Energy by unit comes with the updated GSECL Connect script (new Code.gs).' : r.error;
  if (key !== 'umu_' + enRange().join('_')) return enLoad();
  if (r.ok) { EN.data = r.data; EN.at = Date.now(); try { Connect.cacheSet(key, JSON.stringify(r.data)); } catch (e) { /* large */ } }
  enDraw();
}
function enSum(d, key) { const o = {mu: 0, h: 0, peak: 0, run: 0, starts: 0, br: 0}; d.days.forEach(x => { const u = x.u[key]; if (u) { o.mu += u[0]; o.h += u[1]; o.peak = Math.max(o.peak, u[2]); o.run += u[3]; o.starts += u[4]; o.br += u[5]; } }); return o; }
function enDraw() {
  const box = $('umuBox'); if (!box) return;
  const d = EN.data, chips = `<div class="chips">${EN_R.map(([k, l]) => `<button class="chip ${EN.days === k ? 'on' : ''}" data-en="${k}">${l}</button>`).join('')}<button class="chip ${EN.days === 'c' ? 'on' : ''}" data-en="c">Dates…</button></div>
    ${EN.days === 'c' ? `<div class="chips"><input type="date" class="search" style="width:auto;margin:0" id="enF" value="${enRange()[0]}" max="${enIso(0)}"><input type="date" class="search" style="width:auto;margin:0" id="enT" value="${enRange()[1]}" max="${enIso(0)}"></div>` : ''}`;
  const head = `<div class="card"><h2>Energy generated (MU) <span class="more muted" style="font-weight:500;font-size:11.5px">${EN.busy ? 'reading…' : 'unit and station wise'}</span></h2>${chips}`;
  if (!d || !d.days.length) { box.innerHTML = head + `<div class="empty">${esc(EN.err || (EN.busy || !d ? 'Reading the energy…' : 'No readings in this period yet.'))}</div></div>`; return; }
  const keys = Object.keys(d.meta), n = d.days.reduce((t, x) => t + (x.n || 1), 0), has0 = d.days.some(x => x.d === d.today || d.monthly && x.d === d.today.slice(0, 7));
  const H = Math.max(0.01, n * 24 - (has0 ? 24 - d.now_h : 0));
  const st = d.stations.map(([name, fuel]) => {
    const us = keys.filter(k => d.meta[k][0] === name).map(k => Object.assign({k, label: d.meta[k][1], mw: d.meta[k][2]}, enSum(d, k))), s = enSum(d, 'S:' + name), mu = us.reduce((t, u) => t + u.mu, 0), mw = us.reduce((t, u) => t + u.mw, 0);
    return {name, fuel, us, mu, mw, sldc: s, cov: us.length ? Math.min(100, us.reduce((t, u) => t + u.h, 0) / us.length / H * 100) : 0};
  }), tot = st.reduce((t, s) => t + s.mu, 0), mw = st.reduce((t, s) => t + s.mw, 0), sld = st.reduce((t, s) => t + s.sldc.mu, 0), hc = st.reduce((t, s) => t + s.us.reduce((a, u) => a + u.mw * u.h, 0), 0);
  const plf = (mu, cap, h) => (cap && h ? mu * 1000 / (cap * h) * 100 : null), pc = v => (v === null ? '—' : fmt(v, 1) + '%'), cov = Math.min(100, hc / (mw * H) * 100);
  const top = st.flatMap(s => s.us.map(u => ({k: s.name.replace(/ (TPS|GBPS)$/, '') + ' ' + u.label, v: u.mu, u}))).filter(x => x.v > 0.0005).sort((a, b) => b.v - a.v);
  const rows = st.flatMap(s => s.us.map(u => [s.name, u.label, u.mw, +u.mu.toFixed(3), plf(u.mu, u.mw, u.h) === null ? null : +plf(u.mu, u.mw, u.h).toFixed(1), +u.peak.toFixed(0), +u.run.toFixed(1), u.starts, +u.h.toFixed(1), u.br]));
  box.innerHTML = head + vzKpis([{k: 'GSECL', v: fmt(tot, 2), sub: 'MU by unit readings'}, {k: 'PLF (actual generation)', v: pc(hc ? tot * 1e5 / hc : null), sub: 'of the hours covered'}, {k: 'By SLDC stations', v: fmt(sld, 2), sub: 'MU, as a check'},
      {k: 'Readings cover', v: fmt(cov, 0) + '%', sub: cov < 98 ? 'the MU above is of these hours only' : 'of the period'}], 2)
    + st.map(s => `<details class="en-s" data-ens="${esc(s.name)}" ${EN.open === s.name ? 'open' : ''}><summary><b>${esc(s.name)}</b><span class="num"><b>${fmt(s.mu, 3)}</b> MU</span><small>PLF ${pc(plf(s.mu, s.mw, H * s.cov / 100))} · SLDC ${fmt(s.sldc.mu, 3)} MU${s.cov < 98 ? ' · ' + fmt(s.cov, 0) + '% covered' : ''}</small></summary>
      <div style="overflow-x:auto"><table class="gt num"><tr><th>Unit</th><th>MU</th><th>PLF</th><th>Peak MW</th><th>Run h</th><th>Starts</th><th>Covered</th></tr>${s.us.map(u => `<tr><td>${esc(u.label)}</td><td><b>${fmt(u.mu, 3)}</b></td><td>${pc(plf(u.mu, u.mw, u.h))}</td><td>${fmt(u.peak)}</td><td>${fmt(u.run, 1)}</td><td>${fmt(u.starts)}</td><td>${fmt(Math.min(100, u.h / H * 100), 0)}%${u.br ? '*' : ''}</td></tr>`).join('')}</table></div>
      ${d.days.length > 1 ? vzBars(d.days.slice(-31).map(x => ({k: x.d, v: s.us.reduce((t, u) => t + ((x.u[u.k] || [0])[0]), 0)})).map(x => ({...x, label: fmt(x.v, 3) + ' MU'}))) : ''}</details>`).join('')
    + (top.length ? `<h2 style="margin-top:12px">Units by energy</h2>` + vzBars(top.slice(0, 12).map(x => ({k: x.k, v: x.v, label: fmt(x.v, 3) + ' MU', note: 'PLF ' + pc(plf(x.u.mu, x.u.mw, x.u.h))}))) : '')
    + `<div style="margin-top:8px">${csvBtn('enCsv', 'GSECL_energy_' + d.from + '_' + d.to, ['Station', 'Unit', 'MW', 'MU', 'PLF %', 'Peak MW', 'Run hours', 'Starts', 'Hours covered', 'Bridged min'], rows)}</div>
    <div class="note-src">Gross energy from the live readings, not the meters. PLF here is on actual generation; the statement's PLF is on SLDC's schedule. * a telemetry break was bridged. Finished days are worked out again for 4 days, so late readings are taken in.${EN.err ? ' ' + esc(EN.err) : ''}</div></div>`;
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-en]'); if (!b) return; const k = b.dataset.en; EN.days = k === 'c' ? 'c' : +k; enLoad(); });
document.addEventListener('change', e => { if (e.target.id === 'enF' || e.target.id === 'enT') { EN.from = $('enF').value; EN.to = $('enT').value; if (EN.from && EN.to && EN.from <= EN.to) enLoad(); } });
document.addEventListener('toggle', e => { const s = e.target && e.target.dataset && e.target.dataset.ens; if (s) { if (e.target.open) EN.open = s; else if (EN.open === s) EN.open = ''; } }, true);
setInterval(() => { const v = $('v-stations'); if (v && v.classList.contains('on') && document.visibilityState === 'visible' && Date.now() - (EN.tried || 0) > (EN.data ? 600e3 : 60e3)) { EN.tried = Date.now(); enLoad(); } }, 1500);
