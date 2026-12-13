import {createQuarterReview} from './quarter_review.js';

const $=selector=>document.querySelector(selector);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>n==null?'—':new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD',maximumFractionDigits:0}).format(n);
const mm=n=>n==null?'—':`${n<0?'−':''}$${(Math.abs(n)/1e6).toFixed(2)}m`;
const pct=n=>n==null?'—':(100*n).toFixed(2)+'%';
const multiple=n=>n==null?'—':n.toFixed(2)+'×';
const signed=(n,fmt)=> (n>0?'+':'')+fmt(n);
const tone=n=>n<0?'negative':n>0?'positive':'';
const sum=(list,fn)=>list.reduce((v,p)=>v+fn(p),0);
const fund=t=>t==='AET'?'Alpha Estate Trust':'Beta Estate Trust';
const cards=items=>'<div class="cards">'+items.map(([k,v,n])=>`<div class="card"><small>${k}</small><strong>${v}</strong>${n?`<em>${n}</em>`:''}</div>`).join('')+'</div>';
const panel=(title,html)=>`<section class="panel"><h2>${title}</h2>${html}</section>`;
const table=(labels,rows)=>`<div class="scroll"><table><thead><tr>${labels.map((v,i)=>`<th scope="col" class="${i?'num':''}">${v}</th>`).join('')}</tr></thead><tbody>${rows.map(cells=>`<tr>${cells.map((v,i)=>`<td class="${i&& !v.includes('<p')?'num':''}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const bar=(label,n,max,fmt=mm,alt=false)=>`<div class="bar-row"><span>${label}</span><span class="track" aria-hidden="true"><i class="fill ${n<0?'neg':alt?'alt':''}" style="width:${max?Math.min(100,Math.abs(n)/max*100):0}%"></i></span><span class="value">${fmt(n)}</span></div>`;
const source=(name)=>`<p class="source">${name}</p>`;
const title=(name,sub)=>`<h1>${name}</h1><p class="muted">${sub}</p>`;
const propLink=p=>`<button class="link" data-property="${p.id}">${esc(p.name)}</button>`;
let data, view='Overview', filter='All', property, active, result, corporateCase=1;
let uploadedQuarter, financingResult;
let financeControls={trust:'AET',rateBps:0,facilityChange:0};
let controls={ids:[1,2,3],months:12,bps:25,currentBps:0,currentBaseBps:0,quarters:2};
const history=[];
const apiOrigin=$('meta[name="demo-api-origin"]').content;
const login=$('#demo-login');
let apiToken;

async function requestApi(path,options={}){
  const headers=new Headers(options.headers);
  if(apiToken)headers.set('Authorization','Bearer '+apiToken);
  const response=await fetch(apiOrigin+'/api/'+path,{...options,headers});
  if(apiOrigin&&response.status===401&&path!=='session'&&!login.open)login.showModal();
  return response;
}
async function api(path,body) {
  const response=await requestApi(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const output=await response.json();
  if(!response.ok) throw Error(output.error);
  return output;
}
const quarterReview=createQuarterReview({
  api,requestApi,esc,money,mm,pct,multiple,signed,fund,table,bar,source,cards,title,
  refresh:()=>{if(view==='Review')render();},
  download:(button,question,response)=>downloadExcel(button,question,response)
});
function overview(){
  const delta=data.total-data.previous;
  return title('Portfolio overview','June 2026 close · AUD')+
    '<div class="actions"><button class="primary" data-view="Review">Open quarterly review</button></div>'+
    cards([['Property value',mm(data.total),'Ownership-adjusted'],['Net asset value',mm(sum(Object.values(data.nav),v=>v)),'Beta June report is draft'],['Portfolio forward IRR',pct(data.base.irr),'Ungeared, pre-fee · 19 modeled assets'],['Quarterly valuation',signed(delta,mm),signed(delta/data.previous,pct)+' vs March']])+
    '<div class="split">'+panel('Property value by trust',['AET','BET'].map((t,i)=>bar(fund(t),sum(data.properties.filter(p=>p.fund===t),p=>p.value),data.total,mm,i===1)).join('')+source('Valuation Update · Qrt Change!B35:G40'))+
    panel('Modelled trust returns',['AET','BET'].map((t,i)=>bar(fund(t),data.returns[t],.10,pct,i===1)).join('')+source('Financial Model · Cashflow_Annual_AET / BET!H232 · geared, post-fee and tax'))+'</div>'+
    panel('Largest quarterly valuation contributors',table(['Property','June value','Quarter change'],[...data.properties].sort((a,b)=>(b.value-b.previous)-(a.value-a.previous)).slice(0,5).map(p=>[propLink(p),mm(p.value),signed(p.value-p.previous,mm)])));
}
function properties(){
  const assets=data.properties.filter(p=>filter==='All'||p.fund===filter);
  const picker=`<label>Trust<select id="filter">${['All','AET','BET'].map(t=>`<option ${t===filter?'selected':''}>${t}</option>`).join('')}</select></label>`;
  if(property){
    const p=data.properties.find(item=>item.id===property);
    return title(p.name,`${fund(p.fund)} · ${p.state}`)+ '<button class="secondary" data-property="0">View all properties</button>'+
      cards([['June value',mm(p.value),'Ownership-adjusted'],['Current cap rate',pct(p.cap)],['Terminal yield',pct(p.terminal)],['WALE',p.wale==null?'—':p.wale.toFixed(2)+' years'],['Gross lettable area',p.area==null?'—':Math.round(p.area).toLocaleString()+' m²'],['Ownership',pct(p.ownership)]])+
      panel('Quarterly movement',`<p><strong>${signed(p.value-p.previous,money)}</strong> from March to June.</p><p>${esc(p.commentary||'The valuation schedule has no asset-specific commentary for this quarter.')}</p>`+source('Valuation Update · '+p.source))+
      panel('Reported valuation history',table(['Date','Ownership-adjusted value'],data.periods.map((d,i)=>[d,mm(p.history[i])]))+source('Valuation Update · Full Summary'))+
      panel('Forward return model',p.id===1?`<p>Property 1 was sold on ${data.property1.saleDate}, before the June forward model begins.</p>`+
        cards([['Historical sale IRR',pct(data.property1.irr)],['Net sale proceeds',money(data.property1.proceeds)]])+
        source('AET_BET Financial Model · AssetIRR!G563:N565'):`<div id="property-return">Loading modeled returns…</div>`);
  }
  return title('Properties','June 2026 valuation register · select a property to drill down.')+
    panel('Asset register',picker+table(['Property','State','Value','Cap rate','Quarter change'],assets.map(p=>[propLink(p),p.state,mm(p.value),pct(p.cap),signed(p.value-p.previous,mm)])));
}
function exportCsv(name,rows){
  const csv=rows.map(row=>row.map(value=>{
    let cell=String(value??'');
    if(typeof value==='string' && /^[\s]*[=+@-]/.test(cell)) cell="'"+cell;
    return '"'+cell.replaceAll('"','""')+'"';
  }).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function uploadedBridge(){
  if(!uploadedQuarter)return '';
  const {opening,closing,assets}=uploadedQuarter;
  const movement=p=>p.current-p.prior;
  const trustRows=['AET','BET'].map(t=>{
    const filtered=assets.filter(p=>p.trust===t);
    const delta=sum(filtered,movement);
    const fee=delta*data.corporate.rate/4;
    return [fund(t),mm(sum(filtered,p=>p.prior)),mm(sum(filtered,p=>p.current)),signed(delta,mm),signed(fee,money)];
  });
  return panel('Imported quarterly attribution',`<p>${opening} to ${closing} · ${assets.length} properties</p>`+
    table(['Trust','Opening','Closing','Change','Estimated quarterly fee change'],trustRows)+
    table(['Property','Opening','Closing','Change','Valuer commentary'],[...assets].sort((a,b)=>Math.abs(movement(b))-Math.abs(movement(a))).map(p=>[
      esc(p.name),money(p.prior),money(p.current),signed(movement(p),money),'<p>'+esc(p.notes||'—')+'</p>'
    ]))+
    '<button class="secondary" data-export="quarter">Download attribution CSV</button>'+
    source('Imported Qrt Change sheet · estimates use the marginal annual fee rate. Imported figures stay in this session and are kept out of live chat.'));
}
function valuations(){
  const ranked=[...data.properties].sort((a,b)=>Math.abs(b.value-b.previous)-Math.abs(a.value-a.previous));
  const sample=data.sample;
  return title('Valuation attribution','March to June 2026 · portfolio bridge and asset commentary.')+
    panel('Import a quarterly valuation',`<form id="quarter-import">
        <label>Valuation workbook (.xlsx)<input name="workbook" type="file" accept=".xlsx" required></label>
        <button class="primary">Build valuation bridge</button>
        <p class="source">Use the supplied Qrt Change layout with saved opening and closing values.</p>
        <p id="import-error" class="error" role="alert"></p>
      </form>`)+uploadedBridge()+
    cards([['March value',mm(data.previous)],['Quarter movement',signed(data.total-data.previous,mm)],['June value',mm(data.total)]])+
    panel('Change by trust',['AET','BET'].map(t=>bar(fund(t),sum(ranked.filter(p=>p.fund===t),p=>p.value-p.previous),data.total-data.previous)).join('')+source('Valuation Update · Qrt Change!B35:G40'))+
    panel('Quarterly valuation movement · manager fee sensitivity',table(['Trust','GAV change','Quarterly fee change','After-tax profit change'],Object.entries(data.quarterFeeBridge).map(([t,f])=>[fund(t),signed(f.movement,mm),signed(f.fee,money),signed(f.profit,money)]))+source('Incremental estimate at the manager model’s marginal annual fee rate. Actual invoiced fees depend on the contractual GAV basis and timing.'))+
    panel('Asset-by-asset drivers',table(['Property','March','June','Change','Valuer commentary'],ranked.map(p=>[propLink(p),mm(p.previous),mm(p.value),signed(p.value-p.previous,mm),'<p>'+esc(p.commentary||'—')+'</p>'])))+
    panel('FY26 worked attribution example',`<details><summary>${esc(sample.name)} · ${signed(sample.closing-sample.opening,money)}</summary><p>${money(sample.opening)} opening to ${money(sample.closing)} closing · 100% ownership basis</p>`+table(['Driver','Impact','Explanation'],sample.drivers.map(d=>[esc(d.label),money(d.impact??0),'<p>'+esc(d.notes)+'</p>']))+source('Investment Manager Valuation Attribution FY26 · Executive Summary!B6:F28')+'</details>');
}
function comparisons(items){
  return table(['Metric','Base','Revised','Change'],items.map(([label,a,b,fmt,points])=>[label,fmt(a),fmt(b),a==null||b==null?'—':`<span class="${tone(b-a)}">${points?signed((b-a)*100,n=>n.toFixed(2))+' pp':signed(b-a,fmt)}</span>`]));
}
function returns(pair){
  return comparisons([['IRR',pair.base.irr,pair.revised.irr,pct,true],['Equity multiple',pair.base.multiple,pair.revised.multiple,multiple],['Total return',pair.base.totalReturn,pair.revised.totalReturn,pct,true],['Lifetime net cash flow',pair.base.netCash,pair.revised.netCash,mm]]);
}
function outcomes(){
  if(!result) return '';
  const r=result;
  const max=Math.max(...r.annual.flatMap(y=>[Math.abs(y.base),Math.abs(y.revised)]));
  return panel('Return comparison',`<p class="muted">Full-property, ungeared and pre-fee. ${r.excluded.length?'Excluded from forward returns: '+r.excluded.map(id=>'Property '+id).join(', ')+'.':''}</p>`+
    '<h3>Selected modeled investment</h3>'+(r.investment?returns(r.investment):'<p>Forward return unavailable for selection.</p>')+
    '<h3>Modeled portfolio</h3>'+returns(r.portfolio)+
    (r.assets.length?'<details><summary>Individual property returns</summary>'+r.assets.map(a=>`<h3>Property ${a.id}</h3>`+returns(a)).join('')+'</details>':'')+
    source('AET_BET Financial Model · AssetIRR, NOI, Capex and Valuation')+
    '<button class="secondary" data-export="cash">Download monthly trust cash flows</button>')+
    panel('Portfolio cash flow by financial year',`<p class="muted">Base in blue · revised in green · outflows in red</p>`+r.annual.filter(y=>y.base||y.revised).map(y=>bar('FY'+y.year+' base',y.base,max,mm,true)+bar('FY'+y.year+' revised',y.revised,max)).join(''))+
    panel('Manager fee and profit impact',feeTable(r));
}
function feeTable(r){
  const fee=sum(r.fees,f=>f.feeDelta),profit=sum(r.fees,f=>f.profitDelta);
  return table(['Quarter','GAV change','Fee change','After-tax profit change'],r.fees.map(f=>['Q'+f.quarter,signed(f.gavDelta,mm),signed(f.feeDelta,money),signed(f.profitDelta,money)]).concat([['Period total','—',signed(fee,money),signed(profit,money)]]))+
    (r.bonus?cards([['Budgeted bonus pool',money(r.bonus.pool)],['Illustrative revised pool',money(r.bonus.revised)],['After-tax profit change after pool adjustment',signed(r.bonus.profitChange,money)]])+source(`Assumption entered for this scenario: ${r.inputs.bonusShare}% of the pre-tax fee change flows to the bonus pool, with a $0 floor. Individual allocations are determined by the partners.`):
       source(`FY27 budgeted bonus pool: ${money(data.corporate.bonusPool)}. Enter a bonus participation assumption to estimate a pool change.`))+
    source(`Current cap rate shock phases in linearly. Ownership-adjusted GAV proxy; marginal annual fee ${pct(data.corporate.rate)}, tax ${pct(data.corporate.tax)}, costs held flat. Manager Budget Model · Dashboard!B76, Assumptions!D6.`);
}
function financingPanel(){
  const r=financingResult;
  return panel('Trust financing sensitivity',`<form id="financing">
    <p class="muted">Recalculate geared pre-fee returns using the workbook’s repayment timing.</p>
    <div class="fields">
      <label>Trust<select name="trust">${['AET','BET'].map(t=>`<option value="${t}" ${t===financeControls.trust?'selected':''}>${fund(t)}</option>`).join('')}</select></label>
      <label>All-in rate change (bps)<input name="rateBps" type="number" min="-500" max="500" value="${financeControls.rateBps}" required></label>
      <label>Facility amount change (%)<input name="facilityChange" type="number" min="-100" max="100" step="any" value="${financeControls.facilityChange}" required></label>
    </div>
    <button class="primary">Calculate financing</button>
    <p class="error" id="financing-error" role="alert"></p>
  </form>`+(r?`<h3>${fund(r.trust)}</h3>`+
    comparisons([['All-in rate',r.baseRate,r.rate,pct,true],['Facility amount',r.baseFacility,r.facility,money]])+
    returns(r)+ '<button class="secondary" data-export="financing">Download monthly debt and cash flows</button>':'')+
    source('AET_BET Financial Model · Input_Financing and Cashflow_Mthly_AET/BET. This sensitivity uses the workbook sale dates.'));
}
function scenarios(){
  const fields=[['months','Exit timing change (months)',-24,23],['bps','Exit cap shift (bps)',-300,300],['currentBps','Current cap shift (bps)',-300,300],['currentBaseBps','Starting current cap (bps, 0 = reported)',0,2000],['quarters','Fee impact quarters',1,4]];
  return title('Scenario lab','Compare sale timing and exit pricing, then stress current valuations and corporate fees.')+
    panel('Scenario assumptions',`<form id="scenario"><div class="actions"><button type="button" class="secondary" data-preset="sale">Three-property exit</button><button type="button" class="secondary" data-preset="fee">Portfolio 6% to 7%</button></div><div class="fields">${fields.map(([id,label,min,max])=>`<label>${label}<input name="${id}" type="number" required min="${min}" max="${max}" value="${controls[id]}"></label>`).join('')}<label>Bonus participation (%)<input name="bonusShare" type="number" min="0" max="100" step="any" value="${controls.bonusShare??''}" placeholder="Optional assumption"></label></div><div class="checks">${data.properties.map(p=>`<label><input name="ids" type="checkbox" value="${p.id}" ${controls.ids.includes(p.id)?'checked':''}>${esc(p.name)}</label>`).join('')}</div><p class="notice">The financial model records Property 1 as sold before the forward period. The June valuation register still lists a value, which is included when assessing its fee sensitivity.</p><button class="primary">Calculate scenario</button><p class="error" id="scenario-error" role="alert"></p></form>`)+outcomes()+financingPanel();
}
function corporate(){
  const d=data.corporate, lookup=label=>d.rows.find(r=>r.label===label).values[corporateCase];
  const picker=`<label>FY27 plan<select id="case">${d.cases.map((c,i)=>`<option value="${i}" ${i===corporateCase?'selected':''}>${c}</option>`).join('')}</select></label>`;
  return title('Corporate controller','FY27 manager outlook · October 2026 reforecast.')+picker+
    cards([['Investor management fee',mm(lookup('Investor management fee'))],['Total revenue',mm(lookup('Total revenue'))],['Profit after tax',mm(lookup('Profit after tax'))],['After-tax margin',pct(lookup('Margin after tax'))]])+
    panel('Budget and forecast comparison',table(['Line item',...d.cases],d.rows.map(r=>[esc(r.label),...r.values.map(v=>r.label.includes('Margin')?pct(v??0):money(v??0))]))+source('Demo Manager Budget Scenario Model FY27 · Dashboard!B17:G54'))+
    (result?panel('Latest valuation sensitivity',feeTable(result)):'');
}
function render(){
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',b.dataset.view===view?'page':'false'));
  const chatting=view==='Controller';
  $('#controller').hidden=!chatting;
  $('#main').hidden=chatting;
  if(chatting){scrollConversation();return;}
  $('#main').innerHTML=({Overview:overview,Properties:properties,Scenarios:scenarios,Valuations:valuations,Corporate:corporate,Review:quarterReview.html})[view]();
  if(view==='Properties'&&property>1){
    const id=property;
    api('scenario',{ids:[id]}).then(r=>{if(view==='Properties'&&property===id) $('#property-return').innerHTML=returns(r.investment)+source('Financial Model · AssetIRR');})
      .catch(e=>{if(view==='Properties'&&property===id) $('#property-return').textContent=e.message;});
  }
}
async function calculate(){
  const form=$('#scenario');
  if(!form?.reportValidity()) return;
  const f=new FormData(form);
  controls={ids:f.getAll('ids').map(Number),months:+f.get('months'),bps:+f.get('bps'),currentBps:+f.get('currentBps'),currentBaseBps:+f.get('currentBaseBps'),quarters:+f.get('quarters'),bonusShare:f.get('bonusShare')===''?null:+f.get('bonusShare')};
  const button=form.querySelector('.primary');
  button.disabled=true;
  try{const latest=await api('scenario',controls);result=latest;active=latest.inputs;render();}
  catch(e){if(form.isConnected) $('#scenario-error').textContent=e.message;}
  finally{button.disabled=false;}
}
document.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!button||!data)return;
  quarterReview.handle(button);
  if(button.dataset.view){view=button.dataset.view;property=undefined;render();window.scrollTo(0,0);}
  if(button.dataset.property!==undefined){view='Properties';property=+button.dataset.property;render();window.scrollTo(0,0);}
  if(button.dataset.export==='cash') exportCsv('scenario-monthly-trust-cash-flows.csv',[
    ['Month','AET base AUD','AET revised AUD','BET base AUD','BET revised AUD'],
    ...result.monthly.map(r=>[r.date,r.AET.base,r.AET.revised,r.BET.base,r.BET.revised])
  ]);
  if(button.dataset.export==='financing') exportCsv(`${financingResult.trust}-monthly-financing.csv`,[
    ['Month','Draw AUD','Repayment AUD','Interest AUD','Fees AUD','Closing debt AUD','Base cash flow AUD','Revised cash flow AUD'],
    ...financingResult.rows.map(r=>[r.date,r.draw,r.repayment,r.interest,r.fee,r.debt,r.baseCash,r.cash])
  ]);
  if(button.dataset.export==='quarter') exportCsv(`valuation-bridge-${uploadedQuarter.closing}.csv`,[
    ['Opening date','Closing date','Trust','Property','Opening AUD','Closing AUD','Change AUD','Valuer commentary'],
    ...uploadedQuarter.assets.map(p=>[uploadedQuarter.opening,uploadedQuarter.closing,p.trust,p.name,p.prior,p.current,p.current-p.prior,p.notes])
  ]);
  if(button.dataset.preset){
    controls=button.dataset.preset==='sale'?{ids:[1,2,3],months:12,bps:25,currentBps:0,currentBaseBps:0,quarters:2}:{ids:data.properties.map(p=>p.id),months:0,bps:0,currentBps:100,currentBaseBps:600,quarters:2};
    render();calculate();
  }
});
$('#main').addEventListener('change',e=>{
  if(e.target.id==='filter'){filter=e.target.value;render();}
  if(e.target.id==='case'){corporateCase=+e.target.value;render();}
});
$('#main').addEventListener('submit',async e=>{
  e.preventDefault();
  const form=e.target;
  if(form.id==='scenario') return calculate();
  if(form.id==='review-import') return quarterReview.run(new FormData(form).get('workbook'));
  const button=form.querySelector('button');
  button.disabled=true;
  const fields=new FormData(form);
  try {
    if(form.id==='quarter-import'){
      const response=await requestApi('valuation-import',{method:'POST',body:fields.get('workbook')});
      const bridge=await response.json();
      if(!response.ok) throw Error(bridge.error);
      uploadedQuarter=bridge;
    }
    if(form.id==='financing'){
      financeControls={trust:fields.get('trust'),rateBps:+fields.get('rateBps'),facilityChange:+fields.get('facilityChange')};
      financingResult=await api('financing',financeControls);
    }
    if(form.isConnected) render();
  } catch(error){
    if(form.isConnected) form.querySelector('.error').textContent=error.message;
  } finally{
    button.disabled=false;
  }
});
const prompts=['Sell Properties 1, 2 and 3 one year later at +25 bps. Compare investment and portfolio returns.','Which assets drove AET’s June quarterly valuation movement?','If the portfolio cap rate rises from 6% to 7% over two quarters, how do corporate fees and profit change?'];
const extraPrompts=[
  'What are the June portfolio property value and reported NAV?',
  'Compare Alpha and Beta Trust property valuations and NAV at June 2026.',
  'What is Property 1’s historical sale IRR and why is it missing from the forward scenario?',
  'Which properties drove Beta Estate Trust’s June quarterly valuation movement?',
  'How do AET geared pre-fee returns change if its all-in financing rate rises by 100 bps?',
  'How do BET geared pre-fee returns change if its debt facility is 20% smaller?',
  'Model a one-year delay in the sale of Property 2 with the exit cap rate unchanged.',
  'If current cap rates rise 50 bps for AET over one quarter, what happens to manager fees?',
  'Stress portfolio current cap rates from 6% to 7% over two quarters and apply a 20% bonus participation assumption.'
];
const questionBox=$('#question');
const suggestionButton=$('#question-suggestion');
const suggestionLabel=$('#question-suggestion-label');
const normalizeQuestion=text=>text.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const completions=[...prompts,...extraPrompts].map(question=>({
  question,normalized:normalizeQuestion(question)
}));
let completion;
let completionDismissed=false;

function updateQuestionSuggestion(){
  const typed=normalizeQuestion(questionBox.value);
  const words=typed.split(' ');
  completion=undefined;
  if(!completionDismissed && !completions.some(item=>item.normalized===typed)){
    completion=completions.find(item=>item.normalized.startsWith(typed));
    if(!completion && typed.length>=2){
      completion=completions.find(item=>words.every(word=>item.normalized.split(' ').some(part=>part.startsWith(word))));
    }
  }
  suggestionButton.hidden=!completion;
  suggestionLabel.textContent=completion?'Complete with: '+completion.question:'';
}

function acceptQuestionSuggestion(){
  if(!completion)return;
  questionBox.value=completion.question;
  completionDismissed=true;
  questionBox.focus();
  questionBox.setSelectionRange(questionBox.value.length,questionBox.value.length);
  updateQuestionSuggestion();
}

questionBox.addEventListener('focus',updateQuestionSuggestion);
questionBox.addEventListener('input',()=>{
  completionDismissed=false;
  updateQuestionSuggestion();
});
questionBox.addEventListener('blur',event=>{
  if(event.relatedTarget!==suggestionButton) suggestionButton.hidden=true;
});
questionBox.addEventListener('keydown',event=>{
  if(event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return;
  if(event.key==='Escape'&&completion&&!suggestionButton.hidden){
    completionDismissed=true;
    updateQuestionSuggestion();
  }
  if(event.key==='Tab'&&!event.shiftKey&&completion&&!suggestionButton.hidden&&
     questionBox.selectionStart===questionBox.value.length&&questionBox.selectionEnd===questionBox.value.length){
    event.preventDefault();
    acceptQuestionSuggestion();
  }
});
suggestionButton.addEventListener('click',acceptQuestionSuggestion);

function scrollConversation(){
  const messages=$('#messages');
  messages.scrollTop=messages.scrollHeight;
}
function valuationVisual(v){
  const leading=v.rows.filter(row=>row.movement!==0).slice(0,5);
  const chart=leading.length? `<h3>Largest asset movements</h3>`+
    leading.map(row=>bar(esc(row.name),row.movement,Math.abs(leading[0].movement),n=>signed(n,mm))).join(''):'';
  const detailRows=v.rows.map(row=>[
    esc(row.name),money(row.opening),money(row.closing),signed(row.movement,money),
    `<p>${esc(row.commentary||'No asset-specific commentary recorded.')} <small class="muted">${esc(row.source)}</small></p>`
  ]);
  return cards([['March value',mm(v.opening)],['June value',mm(v.closing)],['Quarterly change',signed(v.movement,mm)]])+chart+
    `<details><summary>Asset-by-asset valuation drivers (${v.rows.length})</summary>`+
    table(['Property','March value','June value','Change','Valuer commentary'],detailRows)+'</details>'+
    source('Valuation Update · Qrt Change · ownership-adjusted values in AUD');
}
function scenarioVisual(r){
  const sections=[];
  if(r.inputs.months||r.inputs.bps||!r.inputs.currentBps){
    if(r.investment){
      const ids=r.inputs.ids.filter(id=>!r.excluded.includes(id));
      sections.push(`<h3>Selected investment · Properties ${ids.join(', ')}</h3>`+returns(r.investment));
    }
    sections.push('<h3>Modeled portfolio</h3>'+returns(r.portfolio));
    if(r.excluded.length) sections.push(`<p class="source">Excluded from forward returns: ${r.excluded.map(id=>'Property '+id).join(', ')}.</p>`);
  }
  if(r.inputs.currentBps||r.bonus) sections.push('<h3>Manager fee and profit impact</h3>'+feeTable(r));
  return sections.join('');
}
function renderChatAnswer(line,out){
  let summary=out.summary??out.answer;
  let visual='';
  if(out.valuation) visual=valuationVisual(out.valuation);
  if(out.snapshot) visual=table(['Scope','Property value (AUD)','Reported NAV (AUD)','NAV source status'],[
    ['Portfolio',money(out.snapshot.portfolio.valuation),money(out.snapshot.portfolio.nav),esc(out.snapshot.portfolio.navStatus)],
    ...out.snapshot.trusts.map(t=>[fund(t.trust),money(t.valuation),money(t.nav),esc(t.navStatus)])
  ])+source('Valuation Update · Qrt Change and June Monthly Reporting · BS_Fund');
  if(out.findings?.length) visual=table(['Finding','Detail'],out.findings.map(row=>[esc(row.label),`<p>${esc(row.detail)}</p>`]));
  if(out.result){
    summary='Here’s how the scenario changes the modeled results.';
    visual=scenarioVisual(out.result);
  }
  if(out.financing){
    summary=fund(out.financing.trust)+' · geared pre-fee returns at workbook sale dates.';
    visual=comparisons([
      ['All-in rate',out.financing.baseRate,out.financing.rate,pct,true],
      ['Facility amount',out.financing.baseFacility,out.financing.facility,money]
    ])+returns(out.financing);
  }
  const intro=document.createElement('p');
  intro.textContent=summary;
  line.replaceChildren(intro);
  if(visual){
    line.classList.add('has-visual');
    const block=document.createElement('div');
    block.className='answer-visual';
    block.innerHTML=visual;
    line.append(block);
  }
}
async function downloadExcel(button,question,response){
  if(button.disabled)return;
  const label=button.textContent;
  const error=button.parentElement.querySelector('.export-error')??document.createElement('span');
  error.className='error export-error';
  error.setAttribute('role','status');
  if(!error.isConnected)button.parentElement.append(error);
  button.disabled=true;
  button.textContent='Preparing Excel…';
  error.textContent='';
  try{
    const exportResponse=await requestApi('response-excel',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({question,response})
    });
    if(!exportResponse.ok) throw Error((await exportResponse.json()).error);
    const url=URL.createObjectURL(await exportResponse.blob());
    const link=document.createElement('a');
    link.href=url;
    link.download=response.quarterReview?'fund-controller-quarterly-review.xlsx':'fund-controller-response.xlsx';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(err){
    error.textContent=err.message||'Excel download failed. Try again.';
  }finally{
    button.disabled=false;
    button.textContent=label;
  }
}
function excelDownload(question,response){
  const actions=document.createElement('div');
  actions.className='response-actions';
  const button=document.createElement('button');
  button.type='button';
  button.className='secondary';
  button.textContent='Download Excel';
  button.addEventListener('click',()=>downloadExcel(button,question,response));
  actions.append(button);
  return actions;
}
function message(text,role){
  const item=document.createElement('div');
  item.className='message '+role;
  item.textContent=text;
  $('#messages').append(item);
  scrollConversation();
  return item;
}
for(const [container,questions] of [['#prompts',prompts],['#more-prompts',extraPrompts]]){
  $(container).innerHTML=questions.map((text,i)=>`<button class="prompt" type="button" data-prompt="${i}">${esc(text)}</button>`).join('');
  $(container).addEventListener('click',e=>{
    const button=e.target.closest('button[data-prompt]');
    if(!button)return;
    questionBox.value=questions[button.dataset.prompt];
    questionBox.focus();
    updateQuestionSuggestion();
  });
}
$('#chat').addEventListener('submit',async e=>{
  e.preventDefault();
  const box=$('#question'), question=box.value.trim(), button=e.target.querySelector('button');
  if(!question||button.disabled)return;
  button.disabled=true;box.value='';
  suggestionButton.hidden=true;
  $('#prompts').hidden=true;
  message(question,'user');const line=message('Analysing model data…','assistant');
  try{
    const out=await api('chat',{question,history,active});
    renderChatAnswer(line,out);
    const actions=excelDownload(question,out);
    line.append(actions);
    history.push({role:'user',content:question},{role:'assistant',content:out.answer});
    if(out.result || out.financing){
      if(out.result) active=out.result.inputs;
      const details=document.createElement('button');
      details.type='button';
      details.className='secondary';
      details.textContent='View scenario results';
      details.addEventListener('click',()=>{
        if(out.result){
          result=out.result;
          active=result.inputs;
          controls={...active};
        } else {
          financingResult=out.financing;
          financeControls={trust:financingResult.trust,
            rateBps:Math.round((financingResult.rate-financingResult.baseRate)*10000),
            facilityChange:(financingResult.facility/financingResult.baseFacility-1)*100};
        }
        view='Scenarios';
        render();
        window.scrollTo(0,0);
        document.querySelector('nav [data-view="Scenarios"]').focus();
        if(out.financing) $('#financing').scrollIntoView({block:'start'});
      });
      actions.prepend(details);
    }
  }catch(error){line.textContent=error.message;line.classList.add('error');box.value=question;}
  finally{
    button.disabled=false;
    if(view==='Controller'){
      const messages=$('#messages');
      messages.scrollTop+=line.getBoundingClientRect().top-messages.getBoundingClientRect().top-12;
    }
  }
});
async function openWorkspace(){
  data=await api('data');
  render();
  if(!data.ai)message('Live chat requires approval to share extracted financial context with OpenAI. The scenario controls are available locally.','assistant');
}

$('#demo-login-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.target;
  const button=form.querySelector('button');
  const error=$('#demo-login-error');
  const box=$('#demo-code');
  button.disabled=true;
  error.textContent='';
  try{
    const {token}=await api('session',{passphrase:box.value});
    apiToken=token;
    await openWorkspace();
    box.value='';
    login.close();
  }catch(failure){
    error.textContent=failure.message;
  }finally{
    button.disabled=false;
  }
});
login.addEventListener('cancel',event=>event.preventDefault());

try{
  if(apiOrigin)login.showModal();
  else await openWorkspace();
}catch(error){
  $('#main').textContent=error.message;
}
