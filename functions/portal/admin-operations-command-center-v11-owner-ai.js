import { patchAdminOperationsCommandCenterV10Clean as patchV10 } from './admin-operations-command-center-v10-clean.js';

export const OPERATIONS_COMMAND_CENTER_VERSION='v11-owner-ai-office-v1';
export const OWNER_AI_OFFICE_CONTRACT='RONA_OWNER_AI_OFFICE_V1';

function replaceRequired(source,from,to,label){
  const first=source.indexOf(from);
  if(first<0)throw new Error('ADMIN_OPERATIONS_V11_SOURCE_MISMATCH:'+label);
  if(source.indexOf(from,first+from.length)>=0)throw new Error('ADMIN_OPERATIONS_V11_SOURCE_NOT_UNIQUE:'+label);
  return source.slice(0,first)+to+source.slice(first+from.length);
}

const OWNER_COCKPIT_RUNTIME=String.raw`function buildOwnerCockpit(ops) {
  const arr=x=>Array.isArray(x)?x:[];
  const key=x=>String(x??'').trim().toUpperCase();
  const labels=[['decision','Требует решения руководителя'],['approval','Готово к утверждению'],['work','В работе / внутреннее ожидание'],['counterparty','Ожидаем контрагента'],['technical','Технические блокеры']];
  const groups=labels.map(([id,title])=>({id,title,rows:[]}));
  const ai=ops?.aiOffice;
  if(ai?.contract!=='RONA_OWNER_AI_OFFICE_V1'||!Array.isArray(ops?.tasks)||!Array.isArray(ai.dependencies)||!Array.isArray(ai.exceptionCockpits))return {ready:false,groups};
  const partial=ops.tasks.length>=200||ai.dependencies.length>=200;
  const deps=ai.dependencies.filter(d=>key(d.status)==='OPEN');
  const blocked=new Set(),conflicts=new Set(),action=new Map(),progressRefs=new Map(),candidateByTask=new Map();
  for(const {cockpit} of ai.exceptionCockpits){
    for(const x of arr(cockpit?.BLOCKED)){blocked.add(x.task_id);if(x.progress_record_id)progressRefs.set(x.task_id,'COORDINATION:'+x.progress_record_id)}
    for(const x of arr(cockpit?.STATE_CONFLICTS))conflicts.add(x.task_id);
    for(const x of arr(cockpit?.ACTION_NOW))action.set(x.task_id,x.next_required_action||x.recommended_action||null);
    for(const x of arr(cockpit?.RECONCILIATION_CANDIDATES)){const prior=candidateByTask.get(x.task_id);candidateByTask.set(x.task_id,prior?[...prior,x]:[x])}
  }
  const seen=new Set(),terminal=new Set(['COMPLETED','CLOSED','CANCELLED','CANCELED','DONE','REJECTED']);
  for(const t of ops.tasks){
    if(!t?.task_id||t.qa_only===true||terminal.has(key(t.status))||seen.has(t.task_id))continue;
    seen.add(t.task_id);
    const ds=deps.filter(d=>d.task_id===t.task_id);
    const humans=ds.filter(d=>['OWNER','TREASURY'].includes(key(d.depends_on_role)));
    const technical=conflicts.has(t.task_id)||((key(t.assigned_functional_role)==='SYSTEM_ADMIN'||key(t.authority_domain)==='TECHNICAL')&&(blocked.has(t.task_id)||['WAITING','BLOCKED'].includes(key(t.status))));
    const counterparty=ds.some(d=>key(d.dependency_type)==='EXTERNAL'&&['COUNTERPARTY','CLIENT','SUPPLIER','CARRIER','FORWARDER'].includes(key(d.depends_on_entity_type)));
    const approvedReady=!partial&&key(t.status)==='DECIDED'&&humans.some(d=>key(d.dependency_type)==='APPROVAL')&&ds.every(d=>key(d.dependency_type)==='APPROVAL')&&!blocked.has(t.task_id)&&!conflicts.has(t.task_id);
    const group=conflicts.has(t.task_id)?'technical':approvedReady?'approval':humans.length?'decision':technical?'technical':counterparty?'counterparty':'work';
    const candidateList=candidateByTask.get(t.task_id)||[];
    const candidate=candidateList.length===1?candidateList[0]:null;
    const evidence=[...new Set([candidate?.source_ref,t.source_type&&t.source_object_id?t.source_type+':'+t.source_object_id:null,progressRefs.get(t.task_id),...ds.map(d=>d.source_ref)].filter(Boolean))];
    const next=ds.map(d=>[d.depends_on_role||d.depends_on_entity_type||d.depends_on_task_id,d.required_state].filter(Boolean).join(' · ')).filter(Boolean);
    groups.find(g=>g.id===group).rows.push({id:t.task_id,title:t.title||t.task_id,role:t.role_title||t.assigned_functional_role||'Роль не указана',status:t.status||'Статус не указан',priority:t.priority||null,blocked:blocked.has(t.task_id)||conflicts.has(t.task_id),due:t.due_at||null,next:next.length?next.join('; '):candidate?.recommended_action||action.get(t.task_id)||null,evidence,candidate,sourceType:t.source_type,sourceObjectId:t.source_object_id,dealId:t.deal_id||null,applicationId:t.application_id||null});
  }
  // Group only a source-locked pair for the same deal and the same category.
  // An ambiguous pair, missing source match, or conflicting deal link remains separate.
  for(const g of groups){
    const byDeal=new Map();
    for(const row of g.rows){
      const c=row.candidate;
      if(row.sourceType!=='PORTAL_REVERSE_EVENT'||!c||c.event_id!==row.sourceObjectId||c.source_ref!=='PORTAL_REVERSE_EVENT:'+c.event_id)continue;
      const isPayment=c.event_type==='PAYMENT_EXPECTATION_CANCELLATION_FINANCIAL_HOLD';
      const isDeal=c.event_type==='DEAL_CANCELLATION_FINANCIAL_HOLD';
      if(!isPayment&&!isDeal)continue;
      const prefix=isPayment?'PAYMENT_EXPECTATION:':'DEAL:';
      if(typeof c.entity_ref!=='string'||!c.entity_ref.startsWith(prefix))continue;
      const id=c.entity_ref.slice(prefix.length);
      if(!id.startsWith('DEAL-')||id.includes(':')||(row.dealId&&row.dealId!==id))continue;
      const item=byDeal.get(id)||{payment:[],deal:[]};
      item[isPayment?'payment':'deal'].push(row);
      byDeal.set(id,item);
    }
    const pairs=new Map();
    for(const [id,p] of byDeal){
      if(p.payment.length!==1||p.deal.length!==1)continue;
      const children=[p.deal[0],p.payment[0]];
      const parent={id:'case:'+id,title:'Финансовая блокировка · '+id,dealId:id,children};
      for(const row of children)pairs.set(row.id,parent);
    }
    const emitted=new Set();g.cards=[];
    for(const row of g.rows){
      const pair=pairs.get(row.id);
      if(!pair)g.cards.push(row);
      else if(!emitted.has(pair.id)){g.cards.push(pair);emitted.add(pair.id)}
    }
  }
  return {ready:true,partial,generatedAt:ops.generated_at||null,groups};
}
function renderOwnerCockpit(e,ops,open,refreshError) {
  const data=buildOwnerCockpit(ops);
  const section=e('section',{'data-rona-owner-cockpit':'v1',class:'rona-fd-v5-screen'});
  section.style.cssText='padding:14px;min-width:0;display:grid;gap:12px';
  section.append(e('h2',{text:'Пульт руководителя'}));
  if(!data.ready||refreshError){
    section.append(e('p',{text:'Не удалось подтвердить актуальный источник задач. Нулевые значения не подставляются.'}));
    return section;
  }
  section.append(e('p',{text:(data.generatedAt?'Снимок: '+data.generatedAt:'Время снимка не указано')+(data.partial?' · Ограниченный снимок: часть записей может не отображаться.':'')+' · Только чтение. Ожидание контрагента и готовность к утверждению требуют явного основания.'}));
  const grid=e('div',{});grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px;align-items:start';
  for(const g of data.groups){
    const panel=e('section',{class:'rona-fd-v5-screen'});panel.style.cssText='padding:12px;min-width:0;overflow-wrap:anywhere';
    panel.append(e('h3',{text:g.title+' · '+g.cards.length+' кейсов / '+g.rows.length+' задач'}));
    if(!g.rows.length)panel.append(e('p',{text:'Нет подтверждённых записей в снимке.'}));
    const renderTask=r=>{
      const item=e('article',{});item.style.cssText='padding:10px 0;border-top:1px solid rgba(128,181,214,.24);display:grid;gap:5px';
      item.append(e('strong',{text:r.title}),e('div',{text:r.role+' · '+r.status+(r.blocked?' · BLOCKED':'')+(r.priority?' · '+r.priority:'')}),e('div',{text:'Следующий шаг: '+(r.next||'не указан в источнике')}));
      if(r.due)item.append(e('div',{text:'Срок: '+r.due}));
      const detail=e('details',{},e('summary',{text:'Источник / '+r.id}));for(const ref of r.evidence)detail.append(e('div',{text:ref}));item.append(detail);
      if(r.dealId||r.applicationId)item.append(e('button',{type:'button',text:r.dealId?'Открыть сделку':'Открыть заявку',onclick:()=>open(r.dealId?{target:'deals',dealId:r.dealId}:{target:'applications',applicationId:r.applicationId})}));
      return item;
    };
    for(const card of g.cards){
      if(!card.children){panel.append(renderTask(card));continue;}
      const caseCard=e('article',{},e('strong',{text:card.title}),e('div',{text:'2 связанные задачи · обе сохранены, не закрыты автоматически'}));
      caseCard.style.cssText='padding:10px 0;border-top:1px solid rgba(128,181,214,.24)';
      for(const child of card.children)caseCard.append(renderTask(child));
      caseCard.append(e('button',{type:'button',text:'Открыть сделку',onclick:()=>open({target:'deals',dealId:card.dealId})}));
      panel.append(caseCard);
    }
    grid.append(panel);
  }
  section.append(grid);return section;
}
`;

export function patchAdminOperationsCommandCenterV11(script){
  let patched=patchV10(script);

  patched=replaceRequired(
    patched,
    "  const k=ready?(snap.kpis||{}):{};\n  const deals=ready&&Array.isArray(snap.deals)?snap.deals:[];",
    "  const k=ready?(snap.kpis||{}):{};\n  const aiOffice=adminData?.operations?.aiOffice||{},aiK=aiOffice?.metrics||{};\n  const deals=ready&&Array.isArray(snap.deals)?snap.deals:[];",
    'ai-office-read-model'
  );

  patched=replaceRequired(
    patched,
    "  const activeN=num('activeDeals'),executionN=num('executionDeals'),actionN=num('actionsRequired'),unseenN=unseenActions===null?null:unseenActions.length,railN=num('trustedWagons'),paymentN=num('paymentsDue'),criticalN=num('criticalEvents'),clientsN=num('clientsOnline'),agentsN=num('agentsOnline'),documentsN=num('documentsTotal'),documentsAttentionN=num('documentsAttention');",
    "  const activeN=num('activeDeals'),executionN=num('executionDeals'),actionN=num('actionsRequired'),unseenN=unseenActions===null?null:unseenActions.length,railN=num('trustedWagons'),paymentN=num('paymentsDue'),criticalN=num('criticalEvents'),clientsN=num('clientsOnline'),agentsN=num('agentsOnline'),documentsN=num('documentsTotal'),documentsAttentionN=num('documentsAttention');\n  const humanDecisionN=Number(aiK?.owner_interventions||0),activeAiN=Number(aiK?.active_ai_roles||0),aiGapN=Number(aiK?.ai_role_gaps||0),openDependencyN=Number(aiK?.open_dependencies||0),aiExceptionN=Number(aiK?.action_now||0)+Number(aiK?.blocked_ai||0)+Number(aiK?.state_conflicts||0);",
    'owner-ai-kpis'
  );

  patched=replaceRequired(
    patched,
    "  const stateTone=!ready?(ronaOpsV10Error?'amber':'cyan'):(criticalN||0)>0?'red':(actionN||0)>0?'amber':'green';\n  const stateCode=!ready?(ronaOpsV10Error?'DATA DEGRADED':'DATA SYNC'):(criticalN||0)>0?'MASTER WARNING':(actionN||0)>0?'MASTER CAUTION':'SYSTEM NORMAL';\n  const stateText=!ready?(ronaOpsV10Error?('Ошибка Operations V2: '+ronaOpsV10Error):'Синхронизация единого операционного снимка…'):(criticalN||0)>0?('Критические события: '+criticalN):(actionN||0)>0?('Открыто действий: '+actionN+' · новых: '+(unseenN===null?'—':unseenN)):'Контур стабилен';",
    "  const stateTone=!ready?(ronaOpsV10Error?'amber':'cyan'):humanDecisionN>0?'amber':(criticalN||0)>0?'red':aiGapN>0?'amber':'green';\n  const stateCode=!ready?(ronaOpsV10Error?'DATA DEGRADED':'DATA SYNC'):humanDecisionN>0?'OWNER ACTION':(criticalN||0)>0?'MASTER WARNING':aiGapN>0?'AI ROLE GAP':'AI OFFICE NORMAL';\n  const stateText=!ready?(ronaOpsV10Error?('Ошибка Operations V2: '+ronaOpsV10Error):'Синхронизация единого операционного снимка…'):humanDecisionN>0?('Нужно решение собственника/казначея: '+humanDecisionN):(criticalN||0)>0?('Критические события ИИ-контура: '+criticalN):aiGapN>0?('Не материализовано ИИ-ролей: '+aiGapN):'ИИ-контур стабилен';",
    'owner-state-semantics'
  );

  patched=replaceRequired(
    patched,
    "e('div',{class:'rona-fd-v5__overline',text:'RONA TRADE · OPERATIONS FLIGHTDECK'}),e('h1',{class:'rona-ops-v4__title',text:'Операционный центр'}),e('div',{class:'rona-fd-v5__subtitle'},e('span',{class:'rona-fd-v5__bus-dot'}),e('span',{text:'OPERATIONS CURRENT V2'}),e('span',{text:'·'}),e('span',{text:'FACTUAL STATE ONLY'}))",
    "e('div',{class:'rona-fd-v5__overline',text:'RONA TRADE · OWNER AI COMMAND CENTER'}),e('h1',{class:'rona-ops-v4__title',text:'Центр собственника'}),e('div',{class:'rona-fd-v5__subtitle'},e('span',{class:'rona-fd-v5__bus-dot'}),e('span',{text:'OWNER + TREASURY · HUMAN'}),e('span',{text:'·'}),e('span',{text:'ОСТАЛЬНЫЕ ОПЕРАЦИОННЫЕ РОЛИ · AI'}))",
    'owner-ai-title'
  );

  patched=replaceRequired(
    patched,
    "gauge('CAUT-03','Требует действия',unseenN===null?'—':unseenN,ready?(unseenN===null?('Статус просмотра недоступен · открыто: '+String(actionN||0)):('Непросмотренные · открыто всего: '+String(actionN||0))):'Источник не готов','home',ready&&(unseenN||0)>0?'amber':'green'),",
    "gauge('OWN-03','Решение человека',humanDecisionN,'Только собственник / казначей','home',humanDecisionN>0?'amber':'green'),",
    'human-decision-gauge'
  );

  patched=replaceRequired(
    patched,
    "const gauge=(code,label,value,foot,target,tone)=>e('button',{class:'rona-fd-v5-gauge is-'+(tone||'cyan'),type:'button','data-code':code,'aria-label':label+': '+String(value),onclick:()=>code==='CAUT-03'?ronaOpsV10OpenAttention():adminHomeNavigate(target)},",
    "const gauge=(code,label,value,foot,target,tone)=>e('button',{class:'rona-fd-v5-gauge is-'+(tone||'cyan'),type:'button','data-code':code,'aria-label':label+': '+String(value),onclick:()=>code==='OWN-03'?ronaOpsV10OpenAttention():adminHomeNavigate(target)},",
    'human-decision-open'
  );

  patched=replaceRequired(
    patched,
    "system('DOCUMENT CONTROL','Документы',documentsN===null?'—':documentsN,ready?(String(documentsAttentionN||0)+' требуют контроля'):'Источник не готов','documents',ready&&(documentsAttentionN||0)>0?'amber':ready?'green':'cyan')\n  );",
    "system('DOCUMENT CONTROL','Документы',documentsN===null?'—':documentsN,ready?(String(documentsAttentionN||0)+' требуют контроля'):'Источник не готов','documents',ready&&(documentsAttentionN||0)>0?'amber':ready?'green':'cyan'),\n    system('AI OFFICE','Активные ИИ-роли',activeAiN,'ИИ-офис · gaps: '+String(aiGapN)+' · dependencies: '+String(openDependencyN)+' · exceptions: '+String(aiExceptionN),'home',(aiGapN||aiExceptionN)?'amber':'green')\n  );",
    'ai-office-system-card'
  );

  patched=replaceRequired(
    patched,
    "const footer=e('footer',{class:'rona-fd-v5__footer'},e('span',{},'DATA BUS · ',e('strong',{text:'OPERATIONS CURRENT V2'}),' · SINGLE OWNER'),e('span',{text:stamp?('CURRENT STATE · '+String(stamp)):'CURRENT STATE · —'}));",
    "const footer=e('footer',{class:'rona-fd-v5__footer'},e('span',{},'OWNER/AI BUS · ',e('strong',{text:'OWNER + TREASURY ARE THE ONLY HUMAN ACTORS'}),' · TASK ROLES = AI ROUTING TAXONOMY'),e('span',{text:stamp?('CURRENT STATE · '+String(stamp)):'CURRENT STATE · —'}));",
    'owner-ai-footer'
  );

  patched=replaceRequired(
    patched,
    "  window.__RONA_ADMIN_OPERATIONS_COMMAND_CENTER__='v10-operations-current-v2-single-owner';",
    "  window.__RONA_ADMIN_OPERATIONS_COMMAND_CENTER__='v11-owner-ai-office-v1';\n  window.__RONA_OWNER_AI_OFFICE__='RONA_OWNER_AI_OFFICE_V1';\n  window.__RONA_HUMAN_ACTOR_RULE__='ONLY_OWNER_AND_TREASURY_ARE_HUMAN';",
    'browser-version'
  );

  patched=replaceRequired(patched,
    "  root.append(top,instruments,workspace,systemsBar,footer);",
    "  root.append(top,instruments,workspace,systemsBar,renderOwnerCockpit(e,snap?.ownerTaskCockpit||adminData?.operations,ronaOpsV10Open,snap?.ownerTaskCockpit?ronaOpsV10Error:window.__RONA_OWNER_ADMIN_REFRESH_ERROR__),footer);",
    'owner-cockpit-panel'
  );
  patched=OWNER_COCKPIT_RUNTIME+"\n"+patched;
  if(!patched.includes("window.__RONA_OWNER_AI_OFFICE__='RONA_OWNER_AI_OFFICE_V1'"))throw new Error('ADMIN_OPERATIONS_V11_MARKER_MISSING');
  if(!patched.includes("'Решение человека'"))throw new Error('ADMIN_OPERATIONS_V11_HUMAN_DECISION_MISSING');
  if(!patched.includes("'OWNER + TREASURY · HUMAN'"))throw new Error('ADMIN_OPERATIONS_V11_HUMAN_TOPOLOGY_MISSING');
  if(!patched.includes("'Активные ИИ-роли'")||!patched.includes("'ИИ-офис · gaps: '"))throw new Error('ADMIN_OPERATIONS_V11_AI_OFFICE_MISSING');
  return patched;
}
