// Single-page management brief modeled on the supplied Morning Dashboard, using the same GSECL Connect APIs.
// Figures stay labeled by source/as-of date; no historic maximum is invented where the connected source has no history.
const MR = {date:'', busy:false, err:'', data:null, at:0};
const mrCacheKey=(date,key)=>`morning_unit_${date}_${key}`;
async function mrRead(action,params,key,date){
  const saved=conSaved(mrCacheKey(date,key));
  const timeout=new Promise(resolve=>setTimeout(()=>resolve({ok:false,data:null,error:'Timed out after 90 seconds'}),30000));
  const fresh=await Promise.race([conCall(action,params),timeout]).catch(e=>({ok:false,data:null,error:String(e?.message||e)}));
  if(fresh.ok){Connect.cacheSet(mrCacheKey(date,key),JSON.stringify(fresh.data));return fresh;}
  return saved?{ok:true,data:saved.data,stale:true,error:fresh.error}:fresh;
}
function mrIso(d=new Date()){const t=new Date(d.getTime()+330*60000);return t.toISOString().slice(0,10);}
function mrFyStart(iso){const y=Number(iso.slice(0,4)),m=Number(iso.slice(5,7));return `${m>=4?y:y-1}-04-01`;}
function mrPeriods(iso){return {day:[iso,iso],month:[iso.slice(0,8)+'01',iso],fy:[mrFyStart(iso),iso]};}
async function mrLoad(force=false){
  if(!MR.date){const d=new Date();d.setDate(d.getDate()-1);MR.date=mrIso(d);}
  if(MR.busy)return;
  MR.busy=true;MR.err='';conRender();
  try {
    const date=MR.date,p=mrPeriods(date);MR.data=MR.data||{};
    const keys=['day','fy','paf','coal','mu'];for(const k of keys){const c=conSaved(mrCacheKey(date,k));if(c&&!MR.data[k])MR.data[k]={ok:true,data:c.data,stale:true};}
    conRender();
    const calls=[['unit_mu',{from:p.day[0],to:p.day[1]}],['unit_mu',{from:p.fy[0],to:p.fy[1]}],['paf_report',{date}],['coal_data',{days:90}],['morning_mu',{date}]];
    const timeout=new Promise(resolve=>setTimeout(()=>resolve(null),90000));
    const batch=await Promise.race([conBatch(calls),timeout]).catch(e=>{throw e;});
    if(batch?.[2]?.ok) batch[2].data=await pafBridge(batch[2].data).catch(()=>batch[2].data);
    const res=keys.map((k,i)=>{
      const fresh=batch?.[i]||{ok:false,data:null,error:'Timed out after 90 seconds'};
      if(fresh.ok && fresh.data?.plf_basis!=='unit_mu'){
        if(k==='mu' && fresh.data) delete fresh.data.plf;
        if(k==='paf') [...(fresh.data?.rows||[]),...(fresh.data?.totals||[])].forEach(x=>{x.plf_daily=x.plf_mtd=x.plf_ytd=null;});
      }
      if(fresh.ok){Connect.cacheSet(mrCacheKey(date,k),JSON.stringify(fresh.data));return fresh;}
      const saved=conSaved(mrCacheKey(date,k));return saved?{ok:true,data:saved.data,stale:true,error:fresh.error}:fresh;
    });
    MR.at=Date.now();MR.data={day:res[0],fy:res[1],paf:res[2],coal:res[3],mu:res[4]};
    const bad=res.filter(r=>!r.ok).map(r=>r.error).filter(Boolean);MR.err=bad.length?'Some report sources did not respond: '+bad.join(' · '):'';
  } catch(e) { MR.err='Could not read the management report sources: '+String(e?.message||e); }
  finally { MR.busy=false; conRender(); }
}
const mrNum=(v,d=2)=>v===null||v===undefined||!Number.isFinite(Number(v))?'—':fmt(v,d);
const mrDateLabel=iso=>{const [y,m,d]=iso.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});};
function mrUnitAgg(r,from,to){
  if(!r?.ok||!r.data)return null;const d=r.data,fuelByStation=Object.fromEntries((d.stations||[]).map(x=>[x[0],x[1]])),out={Coal:0,Lignite:0,Gas:0,Hydro:0,total:0,hrs:0,expected:0},unitCount=Object.keys(d.meta||{}).length;
  (d.days||[]).forEach(x=>{const key=String(x.d),month=key.length===7,match=month?(key+'-31'>=from&&key+'-01'<=to):(key>=from&&key<=to);if(!match)return;const n=Number(x.n)||1;out.expected+=unitCount*24*n;Object.entries(x.u||{}).forEach(([u,a])=>{const meta=d.meta[u];if(!meta)return;const v=Number(a[0])||0,h=Number(a[1])||0,f=fuelByStation[meta[0]];if(f in out)out[f]+=v;out.total+=v;out.hrs+=h;});});
  out.capacity=Object.values(d.meta||{}).reduce((t,m)=>t+(Number(m[2])||0),0);out.coverage=out.expected?Math.min(100,out.hrs/out.expected*100):null;return out;
}
function mrGridEnergy(r,col){if(!r?.ok||!Array.isArray(r.data?.rows))return null;const a=r.data.rows.filter(x=>x[col]!==null&&x[col]!==undefined&&Number.isFinite(Number(x[col]))).sort((x,y)=>x[0]-y[0]);let mwh=0,mins=0,peak=0;for(let i=0;i<a.length;i++){peak=Math.max(peak,Number(a[i][col])||0);if(i){const dt=(a[i][0]-a[i-1][0])/60000;if(dt>0&&dt<=30){mwh+=(Number(a[i][col])+Number(a[i-1][col]))/2*dt;mins+=dt;}}}return {mu:mwh/1e6,peak,coverage:mins/1440*100,n:a.length};}
function mrStatus(s){return s?.ok?'Available':'Unavailable';}
function mrGridPanel(g){
  if(!g?.catered)return '<div class="mr-foot">No historical grid data for this date.</div>';
  const share=100*g.gsecl/g.catered;
  return `<div style="display:flex;align-items:center;gap:12px"><div style="width:84px;height:84px;flex:none;border-radius:50%;background:conic-gradient(#07877b ${share}%,#dce7f1 0);display:grid;place-items:center"><b style="background:white;border-radius:50%;line-height:62px;width:62px;text-align:center">${mrNum(share,1)}%</b></div><div><b>${mrNum(g.catered,3)} MU catered</b><br>Peak ${mrNum(g.peak,0)} MW<br>GSECL share · ${mrNum(g.gsecl,2)} MU</div></div>
  ${[['GSECL','gsecl','#07877b'],['Gujarat solar','solar','#ea980f'],['Gujarat wind','wind','#2864af']].map(([l,k,c])=>`<div style="margin:5px 0">${l} · ${mrNum(g[k],3)} MU · ${mrNum(g[k]*100/g.catered,1)}%<div style="background:#edf2f7"><div style="height:5px;background:${c};width:${100*g[k]/g.catered}%"></div></div></div>`).join('')}<div class="mr-foot">${g.source} · Shares overlap. Solar and wind are statewide.</div>`;
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-mr="share"]');
  if(!button || !MR.date) return;
  Native.shareMorningReports(MR.date);
  button.disabled=true;
  button.textContent='Opening reports…';
  setTimeout(()=>{button.disabled=false;button.textContent='Share both PDFs on WhatsApp';},4000);
});
function wMorningReport(){
  const date=MR.date||mrIso(new Date(Date.now()-864e5)),p=mrPeriods(date),D=MR.data||{},day=mrUnitAgg(D.day,p.day[0],p.day[1]),fy=mrUnitAgg(D.fy,p.fy[0],p.fy[1]),month=mrUnitAgg(D.fy,p.month[0],p.month[1]),pr=D.paf?.data,coal=D.coal?.data,rows=pr?.rows||[],total=(pr?.totals||[]).find(x=>x.group==='TOTAL (GSECL)')||{},liveG=typeof S!=='undefined'?S.gsecl:null,liveH=typeof S!=='undefined'?S.home:null;
  const area=(label,v,sub)=>`<div class="mr-kpi"><span>${label}</span><b class="num">${v}</b><small>${sub}</small></div>`;
  const report=D.mu?.data?.date===date?D.mu.data:null,mu=report?.values?report:null;
  const fuels=['Coal','Lignite','Gas','Hydro','RE'],energy=(x,k,i)=>mu?mrNum(mu.values[k]?.[i]):x?mrNum(x[k],2):'—';
  const basis=mu?(mu.source==='PDF'?'Morning Dashboard · includes RE':'Provisional · solar used for RE')+(D.mu.stale?' · cached':''):'Unit readings only · RE unavailable';
  const coalRows=[];if(coal?.stock){const latest={};coal.stock.filter(x=>x.date===diAdd(date,1)).forEach(x=>{if(!latest[x.plant]||latest[x.plant].date<x.date)latest[x.plant]=x;});Object.values(latest).sort((a,b)=>a.plant.localeCompare(b.plant)).forEach(x=>coalRows.push(x));}
  const losses=rows.filter(x=>!x.total&&x.afc_loss!==null&&x.afc_loss<0).sort((a,b)=>a.afc_loss-b.afc_loss);
  const coverageVals=rows.filter(x=>x.afc).map(x=>x.days_ytd/Math.max(1,pr.days_elapsed)*100),coverage=coverageVals.length?Math.min(...coverageVals):null;
  const incomplete=!!pr&&rows.some(x=>x.afc&&Number(x.days_ytd)<Number(pr.days_elapsed)),pafReady=!!pr&&!incomplete;
  const source=(name,ok,stamp='')=>`<span class="mr-src ${ok?'ok':'bad'}">${name}: ${ok?(stamp||'ready'):'unavailable'}</span>`;
  return `<div class="mr-wrap" id="mrPrint"><div class="mr-toolbar"><label>Report date <input type="date" class="search" id="mrDate" value="${esc(date)}" max="${mrIso(new Date(Date.now()-864e5))}" style="width:auto;margin:0 0 0 5px"></label><button class="btn" data-mr="refresh">${MR.busy?'Refreshing…':'Refresh data'}</button><button class="btn" data-mr="print">Print view</button>${wCan('adminonly')?'<button class="btn" data-mr="dashboard">Dashboard PDF</button><button class="btn" data-mr="detail">Detailed PDF</button>':''}${wMe().role==='superadmin' && typeof Native.shareMorningReports==='function'?'<button class="btn" data-mr="share">Share both PDFs on WhatsApp</button>':''}</div>
  ${MR.busy&&!MR.data?'<div class="card">Reading connected sources…</div>':''}${MR.err?`<div class="alert"><span>!</span><span>${esc(MR.err)}</span></div>`:''}
  <header class="mr-head"><div><div class="mr-eyebrow">GSECL CONNECT · MANAGEMENT BRIEF</div><h1>Morning Dashboard</h1><div class="mr-sub">Operating summary through ${mrDateLabel(date)} · FY ${date.slice(0,4)}–${String(Number(date.slice(0,4))+1).slice(-2)}</div></div><div class="mr-brand">GSECL<br><small>Generation · Fuel · Recovery</small></div></header>
  <section class="mr-kpis">${area('Installed capacity',day?mrNum(day.capacity,0)+' MW':'—','GSECL UnitMu unit master')}${area('Generation · day',energy(day,'total',0)+' MU',mu?basis:day?`Unit readings · ${mrNum(day.coverage,0)}% hours covered`:'No unit readings')}${area('Generation · MTD',energy(month,'total',1)+' MU',mu?basis:month?`Unit readings · ${mrNum(month.coverage,0)}% hours covered`:'No unit readings')}${area('Generation · FY to date',energy(fy,'total',2)+' MU',mu?basis:fy?`Unit readings · ${mrNum(fy.coverage,0)}% hours covered`:'No unit readings')}${area('YTD PAF',pafReady?mrNum(total.ytd,2)+'%':'—',pafReady?`Norm ${mrNum(total.target_paf,2)}% · complete history`:'Withheld · SLDC history incomplete')}${area('AFC recovery',pafReady&&total.afc_actual!==null?'₹'+mrNum(total.afc_actual,2)+' Cr':'—',pafReady?`Target ₹${mrNum(total.afc_target,2)} Cr · loss ₹${mrNum(total.afc_loss==null?null:Math.abs(total.afc_loss),2)} Cr`:'Withheld · SLDC history incomplete')}</section>
  ${incomplete?`<div class="mr-warning"><b>Incomplete SLDC history.</b> Missing periods are marked with a dash. ${esc((pr.missing_dates||[]).join(", "))}</div>`:''}
  <div class="mr-grid"><section class="mr-panel"><h2>Generation by fuel · MU</h2><table class="mr-table"><thead><tr><th>Fuel</th><th>Daily</th><th>MTD</th><th>FYTD</th></tr></thead><tbody>${fuels.map(k=>`<tr><td>${k}</td><td>${energy(day,k,0)}</td><td>${energy(month,k,1)}</td><td>${energy(fy,k,2)}</td></tr>`).join('')}<tr class="mr-total"><td>Total GSECL</td><td>${energy(day,'total',0)}</td><td>${energy(month,'total',1)}</td><td>${energy(fy,'total',2)}</td></tr></tbody></table><div class="mr-foot">${basis}</div></section>
  <section class="mr-panel"><h2>Gujarat · ${mrDateLabel(date)}</h2>${mrGridPanel(report?.grid)}</section>
  ${report?.plf?`<section class="mr-panel mr-wide"><h2>Station PLF (%) · thermal and hydro</h2><div class="mr-foot">${date==='2026-12-18'?'Station statement through 18 Dec 2026':'Actual unit MU ÷ installed capacity-hours · 18 Dec 2026 closing statement carried forward. Incomplete periods show a dash.'}</div><table class="mr-table"><tr><th>Station</th><th>Day</th><th>MTD</th><th>YTD</th></tr>${Object.entries(report.plf).map(([k,a])=>`<tr class="${k.startsWith('TOTAL')?'mr-total':''}"><td>${esc(k)}</td>${a.map(x=>`<td>${x==null?'—':mrNum(x,2)}</td>`).join('')}</tr>`).join('')}</table></section>`:''}
  <section class="mr-panel mr-wide"><h2>PAF, actual PLF and AFC recovery · PPA group</h2>${!pr?'<div class="mr-foot">PAF recovery statement unavailable. Check the signed-in account’s PAF access.</div>':`<div class="mr-scroll"><table class="mr-table"><thead><tr><th>Station / PPA group</th><th>Norm PAF</th><th>PAF daily</th><th>PAF MTD</th><th>PAF YTD</th><th>PLF daily</th><th>PLF MTD</th><th>PLF YTD</th><th>AFC target ₹ Cr</th><th>Recovered ₹ Cr</th><th>Loss ₹ Cr</th></tr></thead><tbody>${rows.filter(x=>!x.total).map(x=>`<tr><td>${esc(x.group)}</td><td>${mrNum(x.target_paf,2)}%</td><td>${mrNum(x.daily,2)}%</td><td>${mrNum(x.mtd,2)}%</td><td>${mrNum(x.ytd,2)}%</td><td>${mrNum(x.plf_daily,2)}%</td><td>${mrNum(x.plf_mtd,2)}%</td><td>${mrNum(x.plf_ytd,2)}%</td><td>${mrNum(x.afc_target,2)}</td><td>${mrNum(x.afc_actual,2)}</td><td class="${x.afc_loss<0?'mr-neg':''}">${mrNum(x.afc_loss==null?null:Math.abs(x.afc_loss),2)}</td></tr>`).join('')}<tr class="mr-total"><td>GSECL Total</td><td>${mrNum(total.target_paf,2)}%</td><td>${mrNum(total.daily,2)}%</td><td>${mrNum(total.mtd,2)}%</td><td>${mrNum(total.ytd,2)}%</td><td>${mrNum(total.plf_daily,2)}%</td><td>${mrNum(total.plf_mtd,2)}%</td><td>${mrNum(total.plf_ytd,2)}%</td><td>${mrNum(total.afc_target,2)}</td><td>${mrNum(total.afc_actual,2)}</td><td>${mrNum(total.afc_loss==null?null:Math.abs(total.afc_loss),2)}</td></tr></tbody></table></div>`}</section>
  <section class="mr-panel"><h2>Coal / lignite stock</h2>${coalRows.length?`<div class="mr-scroll"><table class="mr-table"><thead><tr><th>Station</th><th>As of</th><th>Stock MT</th><th>Days</th><th>Receipt MT</th></tr></thead><tbody>${coalRows.map(x=>`<tr><td>${esc(x.plant)}</td><td>${mrDateLabel(x.date)}</td><td>${mrNum(x.end_stock,0)}</td><td>${mrNum(x.availability_days,1)}</td><td>${mrNum(x.receipt,0)}</td></tr>`).join('')}</tbody></table></div>`:'<div class="mr-foot">No stock rows available in the last 90 days, or coal access is not enabled for this account.</div>'}</section>
  <section class="mr-panel"><h2>Live operating snapshot</h2><div class="mr-live">${area('GSECL generation',liveG?.ok?mrNum(liveG.totals?.gen,0)+' MW':'—',liveG?.ok?`Feed time ${esc(liveG.data_time||'—')}`:'Feed unavailable')}${area('Gujarat catered',liveH?.ok&&liveH.catered?mrNum(liveH.catered.value,0)+' MW':'—',liveH?.ok?`SLDC · ${esc(liveH.time||'—')}`:'Grid feed unavailable')}${area('Frequency',liveH?.ok&&liveH.freq?mrNum(liveH.freq.value,3)+' Hz':'—','SLDC live reading')}</div><div class="mr-foot">Live snapshot time is independent of the report date above.</div></section></div>
  <footer class="mr-sources">${source('UnitMu',!!(D.day?.ok&&D.fy?.ok))}${source('PAF / AFC statement',!!D.paf?.ok)}${source('CoalStock sheet',!!D.coal?.ok)}<span>Generated ${new Date(MR.at||Date.now()).toLocaleString('en-IN',{hour12:false})}</span></footer></div>`;
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-mr]');if(!b)return;if(b.dataset.mr==='refresh')return mrLoad(true);if(b.dataset.mr==='print')return window.print();
  b.disabled=true;
  conAsk(id=>Connect.openPdf(id,'mgmt_report',JSON.stringify({day:MR.date,kind:b.dataset.mr}))).then(r=>{if(!r.ok)alert(r.error||'PDF unavailable');}).finally(()=>{b.disabled=false;});});
document.addEventListener('change',e=>{if(e.target.id==='mrDate'&&e.target.value){MR.date=e.target.value;mrLoad(true);}});
(function mrStyle(){const s=document.createElement('style');s.textContent=`.mr-wrap{max-width:1200px;margin:0 auto;color:#15223a}.mr-toolbar{display:flex;gap:8px;align-items:center;justify-content:flex-end;flex-wrap:wrap;margin:0 0 10px}.mr-toolbar label{font-size:12px;color:var(--muted)}.mr-head{display:flex;justify-content:space-between;align-items:center;background:linear-gradient(110deg,#11284d,#1d477a);color:#fff;border-radius:16px;padding:18px 22px;margin-bottom:10px}.mr-head h1{font-size:24px;margin:4px 0}.mr-eyebrow{font-size:10px;letter-spacing:.15em;color:#9cc9ff;font-weight:800}.mr-sub{font-size:12px;color:#d3e2f6}.mr-brand{text-align:right;font-size:18px;font-weight:800;letter-spacing:.04em}.mr-brand small{font-size:9px;font-weight:500;color:#ccdaec}.mr-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px;margin-bottom:9px}.mr-kpi{border:1px solid #dce5f0;background:#fff;border-radius:11px;padding:10px 11px;min-width:0}.mr-kpi>span{display:block;color:#5d6b81;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em}.mr-kpi>b{display:block;font-size:19px;margin:4px 0;color:#183d76}.mr-kpi>small{display:block;font-size:10px;color:#708096;line-height:1.35}.mr-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}.mr-panel{background:#fff;border:1px solid #dce5f0;border-radius:12px;padding:12px;min-width:0;break-inside:avoid}.mr-panel h2{font-size:14px;margin:0 0 8px;color:#1b355a}.mr-wide{grid-column:1/-1}.mr-table{width:100%;border-collapse:collapse;font-size:11px}.mr-table th{background:#edf3fa;color:#506078;text-align:right;padding:6px 7px;white-space:nowrap}.mr-table th:first-child,.mr-table td:first-child{text-align:left}.mr-table td{text-align:right;border-bottom:1px solid #e9eef5;padding:5px 7px;white-space:nowrap}.mr-total td{font-weight:800;background:#f4f7fb}.mr-neg{color:#bd3838;font-weight:700}.mr-scroll{overflow-x:auto}.mr-foot{font-size:9px;color:#718096;margin-top:6px;line-height:1.4}.mr-live{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.mr-live .mr-kpi{padding:8px}.mr-live .mr-kpi>b{font-size:15px}.mr-warning{padding:8px 10px;border-radius:8px;background:#fff7e7;border:1px solid #fed991;color:#88530b;font-size:11px;margin:7px 0}.mr-sources{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:8px 2px;color:#6a788d;font-size:9px}.mr-src{padding:3px 6px;border-radius:14px;background:#edf1f6}.mr-src.ok{color:#146b45}.mr-src.bad{color:#9a3f3f}.mr-sources>span:last-child{margin-left:auto}@media(max-width:750px){.mr-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.mr-grid{grid-template-columns:1fr}.mr-wide{grid-column:auto}.mr-head{padding:14px}.mr-head h1{font-size:20px}.mr-live{grid-template-columns:1fr 1fr}}@media print{@page{size:A4 landscape;margin:8mm}body{background:#fff!important}.mr-toolbar,#nav,#qfoot,.pg-h,.mr-wrap~*{display:none!important}#v-connect{position:static!important;display:block!important}.mr-wrap{max-width:none;font-size:9px}.mr-head{padding:10px 16px;margin-bottom:6px}.mr-head h1{font-size:19px}.mr-kpis{grid-template-columns:repeat(6,1fr);gap:4px;margin-bottom:5px}.mr-kpi{padding:6px}.mr-kpi>b{font-size:14px}.mr-grid{grid-template-columns:1fr 1fr;gap:5px}.mr-panel{padding:7px}.mr-panel h2{font-size:11px}.mr-table{font-size:8px}.mr-table td,.mr-table th{padding:3px 4px}.mr-foot,.mr-sources{font-size:7px}.mr-warning{font-size:8px;padding:5px}.mr-wide{grid-column:1/-1}}`;
  document.head.appendChild(s);})();
