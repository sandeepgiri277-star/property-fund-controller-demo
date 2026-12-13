export function createQuarterReview({api,requestApi,esc,money,mm,pct,multiple,signed,fund,table,bar,source,cards,title,refresh,download}){
  let review,error,pending=false,aiStatus='';
  let recommendations={};
  let decisions={};
  const labels={covenant:'Loan covenant headroom',valuation:'Valuation drivers',fees:'Management fee impact'};
  const statuses={breach:'Potential breach',watch:'Low headroom','missing-data':'Evidence required',flag:'Material change'};
  const reviewState=()=>review?.findings.length?Object.keys(decisions).length+' of '+review.findings.length+' reviewed':'';
  const pp=value=>value===null?'—':(100*value).toFixed(2)+' pp';
  const names=trusts=>trusts.map(fund).join(' · ');

  function decisionsPanel(){
    if(!review.findings.length) return '<section class="panel"><h2>Review complete</h2><p>No issues triggered the configured review checks.</p></section>';
    return '<section class="review-findings" aria-label="Findings for approval">'+review.findings.map(finding=>{
      const decision=decisions[finding.id];
      const option=decision?.option??recommendations[finding.id]??0;
      const [label,detail]=finding.actions[option];
      return `<article class="panel finding">
        <div class="finding-heading"><h2>${labels[finding.id]}</h2><span class="review-badge ${finding.status}">${statuses[finding.status]}</span></div>
        <p class="muted">${finding.trusts.length?names(finding.trusts):'Review total'}</p>
        ${findingEvidence(finding.id)}
        <div class="proposal"><strong>${label}</strong><p>${detail}</p></div>
        ${decision?`<div class="actions"><strong class="${decision.state==='approved'?'positive':'muted'}">${decision.state==='approved'?'Approved for follow-up':'Dismissed'}</strong><button class="link" data-review-undo="${finding.id}">Undo</button></div>`:
          `<div class="actions"><button class="primary" data-review-approve="${finding.id}">Approve next step</button><button class="secondary" data-review-dismiss="${finding.id}">Dismiss</button></div>`}
      </article>`;
    }).join('')+'</section>';
  }

  function findingEvidence(id){
    if(id==='covenant') return review.byTrust.map(({covenant:c})=>`<p class="finding-evidence"><strong>${c.trust}</strong> · LVR ${pct(c.lvr)}${c.lvrHeadroom===null?'':` · ${pp(c.lvrHeadroom)} headroom`}<br><span class="muted">${c.missingReason??`ICR ${multiple(c.icr)} · ${multiple(c.icrHeadroom)} headroom.`}</span></p>`).join('');
    if(id==='valuation') {
      const leader=review.assets[0];
      return `<p class="finding-evidence"><strong>${signed(review.change,mm)}</strong> across received valuations. ${esc(leader.name)} contributed ${signed(leader.change,mm)}.</p>`;
    }
    return `<p class="finding-evidence"><strong>${signed(review.quarterlyFee,money)}</strong> estimated quarterly fee change and ${signed(review.profitChange,money)} after tax.</p>`;
  }

  function approvedActions(){
    const approved=review.findings.filter(item=>decisions[item.id]?.state==='approved');
    if(!approved.length) return '';
    return `<section class="panel"><h2>Approved follow-ups</h2><ol class="approved-actions">${approved.map(f=>{
      const [label,detail]=f.actions[decisions[f.id].option];
      return `<li><strong>${label}</strong><p>${detail}</p></li>`;
    }).join('')}</ol><p class="source">Approvals are recorded in this review. Follow-ups are ready for the user to carry out.</p></section>`;
  }

  function evidence(){
    const leaders=review.assets.filter(p=>p.change!==0).slice(0,5);
    return `<section class="panel"><h2>Review evidence</h2>
      ${table(['Trust','Opening value','Closing value','Valuation change','Estimated fee change'],review.byTrust.map(t=>[
        fund(t.trust)+(t.scope==='partial'?' (partial)':''),mm(t.prior),mm(t.current),signed(t.change,mm),signed(t.quarterlyFee,money)
      ]))}
      ${leaders.length?`<h3>Largest asset changes</h3>${leaders.map(p=>bar(esc(p.name),p.change,Math.abs(leaders[0].change),n=>signed(n,mm))).join('')}`:''}
      <details><summary>All property figures and valuer commentary</summary>
      ${table(['Property','Opening','Closing','Change','Commentary and source'],review.assets.map(p=>[esc(p.name),money(p.prior),money(p.current),signed(p.change,money),
        `<p>${esc(p.notes||'—')}<small class="muted"> ${esc(p.source??'Uploaded workbook · Qrt Change')}</small></p>`]))}</details>
      <details><summary>Covenant measures, thresholds and fee assumptions</summary>
        ${table(['Trust','Period-end debt','LVR','Max LVR','LVR headroom','Value floor at LVR limit','ICR','Min ICR','ICR headroom'],review.byTrust.map(({covenant:c})=>[
          c.trust,money(c.debt),pct(c.lvr),pct(c.lvrMax),pp(c.lvrHeadroom),mm(c.valuationFloor),multiple(c.icr),multiple(c.icrMin),multiple(c.icrHeadroom)
        ]))}
        ${review.byTrust.map(({covenant:c})=>source(`<strong>${c.trust}</strong> · ${c.modelSource} and ${c.inputsSource}`)).join('')}
        ${source(`The workbook labels the covenant thresholds as placeholders. Demo review buffers: ${pp(review.rules.lvrReviewBuffer)} LVR and ${multiple(review.rules.icrReviewBuffer)} ICR. The valuation flag uses ${pct(review.rules.valuationChange)} absolute change and the fee flag uses ${money(review.rules.quarterlyFeeChange)} absolute quarterly change.`)}
        ${source(`The fee estimate uses the manager workbook’s ${pct(review.feeRate)} annual marginal fee rate, divided by four. The profit estimate uses ${pct(review.taxRate)} tax and holds other costs flat. Source: Manager Budget Model · Dashboard!B76 and Assumptions!D6.`)}
      </details>
    </section>`;
  }

  function html(){
    return title('Quarterly review','Review incoming valuations, investigate exceptions and approve the proposed follow-ups.')+
      `<section class="panel review-intake"><h2>Quarterly valuation intake</h2>
        <div class="actions"><button class="primary" data-review-simulate ${pending?'disabled':''}>Simulate June quarter arrival</button></div>
        <form id="review-import"><label>Or select a quarterly valuation workbook (.xlsx)<input type="file" name="workbook" accept=".xlsx" required></label><button class="secondary" ${pending?'disabled':''}>Import and review</button></form>
        ${pending?'<p role="status">Checking the quarterly figures…</p>':''}
        ${error?`<p role="alert" class="error">${esc(error)}</p>`:''}
      </section>`+
      (review?`<div class="review-period"><div><h2>${review.origin==='snapshot'?'Simulated arrival':'Imported valuation'} · ${review.closing}</h2><p class="muted">${review.opening} to ${review.closing} · ${review.assets.length} properties · ${reviewState()}</p></div><div class="actions"><span role="status" class="review-badge">${aiStatus}</span><button class="secondary" data-download-review>Download review workbook</button></div></div>`+
        (!review.complete?'<p class="notice">Partial valuation register. Totals and fee estimates cover only the properties received.</p>':'')+
        cards([['Closing valuation',mm(review.current)],['Quarterly change',signed(review.change,mm),pct(review.changeRate)],
          ['Estimated quarterly fee change',signed(review.quarterlyFee,money)],['Findings for review',String(review.findings.length)]])+
        decisionsPanel()+approvedActions()+evidence():'');
  }

  async function run(file){
    if(pending)return;
    pending=true;
    error='';
    refresh();
    try {
      const next=await requestApi('quarter-review',{method:'POST',
        ...(file?{headers:{'Content-Type':'application/octet-stream'},body:file}:{})});
      const payload=await next.json();
      if(!next.ok) throw Error(payload.error);
      review=payload;
      recommendations={};
      decisions={};
      aiStatus=file?'Local recommendations':'Checks complete · AI prioritising';
      if(!file){
        api('quarter-recommendations',{}).then(choices=>{
          if(review!==payload)return;
          recommendations=choices;
          aiStatus='AI priorities ready';
        }).catch(()=>{
          if(review===payload) aiStatus='Local recommendations';
        }).finally(()=>{if(review===payload) refresh();});
      }
    } catch(failure) {
      error=failure.message;
    } finally {
      pending=false;
      refresh();
    }
  }

  function handle(button){
    if(button.hasAttribute('data-review-simulate')) {run();return;}
    if(button.hasAttribute('data-download-review')){
      download(button,`Quarterly review · ${review.closing}`,{
        answer:`${review.findings.length} findings across ${review.assets.length} received properties, with supporting figures and follow-up decisions.`,
        quarterReview:{review,decisions,recommendations}
      });
      return;
    }
    const {reviewApprove,reviewDismiss,reviewUndo}=button.dataset;
    if(reviewUndo) delete decisions[reviewUndo];
    if(reviewApprove||reviewDismiss){
      const id=reviewApprove??reviewDismiss;
      decisions[id]={state:reviewApprove?'approved':'dismissed',option:recommendations[id]??0};
    }
    if(reviewApprove||reviewDismiss||reviewUndo) refresh();
  }

  return {html,run,handle};
}
