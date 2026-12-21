// Approved GERC MYT control-period norms and station-wise fixed charges (GSECL Case 2418/2024).
// Source: GERC tariff order dated 31 Mar 2025, Tables 5.3, 5.5, 5.7, 5.9, 5.11 and 5.83-5.87.
const GERC_YEARS = ['2025-26', '2026-27', '2027-28', '2028-29', '2029-30'];
const GERC_METRICS = [
  ['fixed', 'Net fixed charges', '₹ Cr'], ['paf', 'Normative PAF', '%'], ['plf', 'Normative PLF', '%'],
  ['apc', 'Auxiliary consumption (APC)', '%'], ['shr', 'Station heat rate (SHR)', 'kcal/kWh'], ['sfoc', 'Secondary fuel oil (SFOC)', 'ml/kWh']
];
// [station, PAF, PLF, APC, SHR, SFOC, annual net fixed charges]; dash means the Commission did not approve/determine it.
const GERC_ROWS = [
  ['Ukai TPS (Units 3–5)', 80, [50,55,58,60,60], 9, 2572, 1, [433.15,606.17,656.51,662.42,681.43]],
  ['Gandhinagar TPS (Units 3–4)', 85, [55,56,57,58,59], 9, 2545, 1.5, [396.16,465.97,495.29,623.67,673.90]],
  ['Gandhinagar TPS Unit 5', 85, [70,70,70,70,70], 9.5, 2460, 3.5, [99.72,110.74,200.31,159.52,105.16]],
  ['Wanakbori TPS (Units 1–6)', 85, [55,55,55,55,55], 9, 2556, 1, [665.87,820.05,994.62,1116.62,1367.21]],
  ['Wanakbori TPS Unit 7', 85, [70,70,70,70,70], 9.5, 2460, 3.5, [89.59,111.20,116.32,145.19,200.33]],
  ['Sikka Extension (Units 3–4)', 85, [45,45,45,45,45], 9, 2398, 1, [551.11,546.27,585.88,551.03,550.26]],
  ['KLTPS Unit 3', 72, [65,65,65,65,65], 12, 3231, 3, [212.85,220.35,229.69,238.93,253.57]],
  ['KLTPS Unit 4', 72, [5,5,5,5,5], 12, 3000, 3, [78.37,78.57,79.37,80.26,81.12]],
  ['BLTPS', 85, [48,50,52,54,54], 11, 2623, 1, [518.75,510.87,504.35,501.30,506.35]],
  ['Dhuvaran CCPP Unit 1', null, [null,null,null,null,null], null, null, null, [null,null,null,null,null]],
  ['Dhuvaran CCPP Unit 2', 85, [20,20,20,20,20], 3, 2138, null, [111.01,122.35,106.32,80.86,82.61]],
  ['Dhuvaran CCPP Unit 3', 85, [20,20,20,20,20], 3, 1850, null, [242.75,238.55,234.42,198.95,197.23]],
  ['Utran Extension', 85, [20,20,20,20,20], 3, 1850, null, [258.92,257.96,259.00,262.33,241.68]],
  ['Ukai TPS Unit 6', 85, [70,71,73,74,75], 6, 2385, 1, [406.19,337.19,418.44,454.99,451.97]],
  ['Wanakbori TPS Unit 8', 85, [82,83,84,85,86], 5.25, 2248, 0.5, [713.92,702.29,744.13,765.03,751.56]],
  ['Ukai Hydro', 80, [30,30,30,30,30], 0.6, null, null, [40.48,41.60,42.26,43.05,44.01]],
  ['Kadana Hydro', 80, [20,20,20,20,20], 1, null, null, [75.84,76.95,78.17,79.42,280.42]]
];
const GERC_TOTALS = {fixed:[4894.67,5247.08,5745.08,5963.57,6468.81]};
const GERC = {year: 1, metric: 'fixed', filter: ''};
const gercVal = (r, key, yi) => key === 'fixed' ? r[6][yi] : key === 'plf' ? r[2][yi] : r[{paf:1,apc:3,shr:4,sfoc:5}[key]];
const gercFmt = (v, metric) => v === null || v === undefined ? '—' : metric === 'fixed' ? '₹' + Number(v).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}) : Number(v).toLocaleString('en-IN',{maximumFractionDigits:2}) + (['paf','plf','apc'].includes(metric) ? '%' : '');
function wGerc() {
  const yi = GERC.year, metric = GERC_METRICS.find(x => x[0] === GERC.metric) || GERC_METRICS[0], rows = GERC_ROWS.filter(r => !GERC.filter || r[0].toLowerCase().includes(GERC.filter.toLowerCase()));
  const yearOptions = GERC_YEARS.map((y,i)=>`<option value="${i}" ${i===yi?'selected':''}>FY ${y}</option>`).join('');
  return `<div class="card" style="width:100%;max-width:100%;box-sizing:border-box"><div style="display:flex;justify-content:space-between;gap:12px;align-items:start;flex-wrap:wrap"><div><h2 style="margin:0">GERC approved targets</h2><div class="vals" style="margin-top:4px">MYT control period · FY 2025–26 to FY 2029–30</div></div><select class="search" data-gerc="year" style="margin:0;width:auto;min-width:135px">${yearOptions}</select></div>
    <div style="display:flex;gap:7px;overflow-x:auto;padding:12px 0 4px">${GERC_METRICS.map(x=>`<button class="chip ${GERC.metric===x[0]?'on':''}" data-gerc="metric" data-val="${x[0]}" style="white-space:nowrap">${esc(x[1])}</button>`).join('')}</div>
    <div class="tstats" style="grid-template-columns:repeat(auto-fit,minmax(145px,1fr));margin:8px 0 12px"><div><span>${esc(metric[1])} · FY ${GERC_YEARS[yi]}</span><b class="num">${metric[0]==='fixed'?'₹':''}${metric[0]==='fixed'?fmt(GERC_TOTALS.fixed[yi],2):'Station targets'}</b><small>${metric[0]==='fixed'?'Net fixed charges · all stations':'Commission approved values'}</small></div><div><span>Stations covered</span><b class="num">17</b><small>Thermal, gas and hydro</small></div></div>
    <input class="search" data-gerc="filter" type="search" placeholder="Find a station" value="${esc(GERC.filter)}" style="margin:0 0 10px">
    <div style="overflow-x:auto"><table class="gt num"><thead><tr><th style="text-align:left">Station / unit</th><th>${esc(metric[1])}${metric[0]==='fixed'?' (₹ Cr)':''}</th></tr></thead><tbody>${rows.map(r=>`<tr><td style="text-align:left">${esc(r[0])}</td><td>${gercFmt(gercVal(r,metric[0],yi),metric[0])}</td></tr>`).join('')}${!rows.length?'<tr><td colspan="2">No station matches</td></tr>':''}</tbody>${metric[0]==='fixed'?`<tfoot><tr class="tot"><td style="text-align:left"><b>GSECL total (net fixed charges)</b></td><td><b>${gercFmt(GERC_TOTALS.fixed[yi],'fixed')}</b></td></tr></tfoot>`:''}</table></div>
    <div class="note-src" style="margin-top:10px">Source: GERC Tariff Order, GSECL Case 2418/2024, dated 31 March 2025. Approved norms: Tables 5.3 (PAF), 5.5 (PLF), 5.7 (APC), 5.9 (SHR), 5.11 (SFOC). Fixed charges: Tables 5.83–5.87. “—” means not approved / not determined for that station and metric.</div></div>`;
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-gerc="metric"]');if(!b)return;GERC.metric=b.dataset.val;conRender();});
document.addEventListener('change',e=>{if(e.target.dataset.gerc==='year'){GERC.year=Number(e.target.value)||0;conRender();}});
document.addEventListener('input',e=>{if(e.target.dataset.gerc==='filter'){GERC.filter=e.target.value;const y=GERC.year,m=GERC.metric;conRender();const f=document.querySelector('[data-gerc="filter"]');if(f){f.focus();f.setSelectionRange(f.value.length,f.value.length);}GERC.year=y;GERC.metric=m;}});
