import { patchAdminOperationsCommandCenterV10Clean as patchV10, OPERATIONS_COMMAND_CENTER_VERSION } from './admin-operations-command-center-v10-clean.js';
export { OPERATIONS_COMMAND_CENTER_VERSION };
export const OWNER_TASK_COCKPIT_VERSION='v1';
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


export function patchAdminOwnerTaskCockpit(script) {
  const prior=patchV10(script);
  const anchor="  root.append(top,instruments,workspace,systemsBar,footer);";
  const first=prior.indexOf(anchor);
  if(first<0||prior.indexOf(anchor,first+anchor.length)>=0)throw new Error('OWNER_TASK_COCKPIT_RELEASE_SOURCE_MISMATCH');
  return OWNER_COCKPIT_RUNTIME+"\n"+prior.slice(0,first)+
    "  root.append(top,instruments,workspace,systemsBar,renderOwnerCockpit(e,snap?.ownerTaskCockpit,ronaOpsV10Open,ronaOpsV10Error),footer);" +
    prior.slice(first+anchor.length);
}
