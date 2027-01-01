/* Approved Ecosystem v2 client register; only authoritative Admin data. */
(()=>{
'use strict';
const D=document,ASSET_BASE=new URL('./',document.currentScript?.src||location.href),L=()=>D.querySelector('#L'),C=()=>D.querySelector('#C'),active=()=>D.body.dataset.lens==='people';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clientUIStrings={"REGISTERED_CLIENT_IDENTITY_CONFLICT":["Historical company match: confirm the registered signed contract and check the company identity.","历史公司匹配：请确认已登记的签署合同并核对公司身份。"],"Сайт":["Website","网站"],"Источник публичных контактов":["Public contact source","公开联系方式来源"],"INVALID_WEBSITE":["Invalid website address","网站地址无效"],"KYC пройден":["KYC passed","KYC 已通过"],"Подтверждён администратором":["Confirmed by administrator","管理员已确认"],"Снят":["Waived","已解除检查"],"Снято":["Waived","已解除检查"],"Формальная проверка не проведена":["Review not yet confirmed","尚未确认审核"],"Выберите действующий договор из реестра компании. Оригинальный номер сохраняется.":["Choose a current registered contract. The original number is preserved.","请选择公司登记的有效合同，保留原合同编号。"],"Зарегистрированный PDF проверен и готов к прикреплению.":["Registered PDF verified and ready to attach.","登记的 PDF 已验证，可关联。"],"Выберите текущий зарегистрированный PDF.":["Select the current registered PDF.","请选择当前登记的 PDF。"],"Выбрать другой зарегистрированный PDF":["Choose another registered PDF","选择另一份登记的 PDF"],"Приложить зарегистрированный PDF":["Attach registered PDF","关联登记的 PDF"],"В реестре пока нет действующих документов этой компании.":["No current registered documents for this company.","该公司暂无有效登记文件。"],"Не удалось загрузить список договоров":["Could not load contract list","无法加载合同清单"],"Готов":["Ready","就绪"],"В реестре":["Registered","已登记"],"Не подписан":["Unsigned","未签署"],"Выбрать договор":["Choose contract","选择合同"],"Договор сохранён":["Contract saved","合同已保存"],"Логотип компании":["Company logo","公司标识"],"Источник логотипа":["Logo source","标识来源"],"Документ компании":["Company document","公司文件"],"Официальный сайт":["Official website","官方网站"],"Предоставлен компанией":["Supplied by company","公司提供"],"Ссылка на источник или название документа":["Source URL or document name","来源链接或文件名称"],"Изображение или PDF (первая страница)":["Image or PDF (first page)","图片或 PDF（首页）"],"Проверить возможный официальный сайт":["Check possible official website","检查可能的官方网站"],"Сохранить логотип":["Save logo","保存标识"],"Подтверждаю принадлежность логотипа компании и достоверность источника.":["I confirm that this logo belongs to the company and its source is reliable.","我确认标识属于该公司且来源可靠。"],"Выберите только логотип этой компании. Не используйте логотип RONA, банка, печать или подпись.":["Choose only this company’s logo, not a RONA or bank logo, stamp, or signature.","仅选择该公司标识，请勿选择 RONA、银行标识、印章或签名。"],"Для PDF выделите прямоугольником только знак компании. Документ обрабатывается локально, передаётся только подтверждённый фрагмент.":["For a PDF, crop only the company mark. Processing is local; only the confirmed crop is uploaded.","对于 PDF，请仅框选公司标识。文件在本地处理，仅上传确认后的区域。"]};
const t=(s,...a)=>{const v=clientUIStrings[s];return v&&RONA_LANG.lang!=='ru'?v[RONA_LANG.lang==='zh'?1:0]:_t(s,...a);}, key=(a,label,primary=false)=>'<button type="button" class="key'+(primary?' r':'')+'" data-cr="'+esc(a)+'">'+esc(t(label))+'</button>';
const block=(klass,title,body)=>'<section class="blk '+klass+'"><header><h2>'+esc(t(title))+'</h2></header>'+body+'</section>';
const plain=x=>x==null||x===''?'—':esc(x), list=(xs,fn,empty)=>xs.length?'<ul class="us9">'+xs.map(fn).join('')+'</ul>':'<p class="sub">'+esc(t(empty))+'</p>';
const read=async(path,body)=>{const r=await fetch('/portal/admin-authority'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:{accept:'application/json',...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});const j=await r.json().catch(()=>null);if(!r.ok||!j?.ok){if([401,403,409].includes(r.status))for(const source of ['REGISTRY_CLIENTS','REGISTRY_AGENTS','REGISTRY_RISKS'])window.RONA_SECTION_EVENTS?.clear(source);throw Error(j?.code||'HTTP_'+r.status);}return j};
const retiredClients=new Set();
let rows=[],q='',state='',agent='',kycFilter='',sort='legal_name',asc=true,selected='',mode='list',pending=null,loaded=false,error='',draft={},way='hand',busy=false,selectedFiles=[],readControl=null,readRun=0,readState='',readUiState='idle',readJob=null,suspendedClient=null,docResult=null,fieldEvidence={},manualFields=new Set(),kitAccepted=new Set(),kitWaived=new Set(),recognizedContract=null,recognizedContractMetadata=null,recognizedContractChoices=[],contractConfirmed=false,externalRun=0,externalState='',externalBusy=false,externalComplete=false,externalAutoKey='',ocrLang='eng+rus+uzb+ara+chi_sim';
// Presentation only: never rewrite the canonical legal name or contract record.
function compactCompanyName(value){
 const raw=String(value||'').trim();if(!raw)return '';
 const prefix=/^(?:(?:Совместное предприятие\s+)?(?:Общество с ограниченной ответственностью|Общество с дополнительной ответственностью|ОсОО|ООО|СП\s+ООО|АО)|(?:Joint Venture\s+)?Limited Liability Company|LLC\s+JV|LLC|MChJ\s+QK|MChJ)(?=[\s«"“])/iu;
 if(!prefix.test(raw))return raw;
 const v=raw.replace(prefix,'').trim(),quoted=v.match(/^[^«"“]{0,80}[«"“]([^»"”]{1,250})[»"”](?:\s*\([^)]*\))?$/u);
 return (quoted?.[1]||v.replace(/^[«"“]|[»"”]$/gu,'')).trim()||raw;
}
const displayName=x=>{const short=String(x?.profile?.shortName||'').trim(),legal=String(x?.legal_name||'').trim();return compactCompanyName(short&&compactCompanyName(short)===short?short:legal||short);};
const status=x=>x.lifecycle_state==='DRAFT'?'Ждёт договор':x.lifecycle_state==='ACTIVE'?'Активен':x.lifecycle_state;
const stClass=x=>x.lifecycle_state==='ACTIVE'?'ok':x.lifecycle_state==='DRAFT'?'am':'gr';
const kycPassed=x=>x?.profile?.evidence?.controlClosed===true;
const kycState=x=>kycPassed(x)?'PASSED':Object.keys(x?.profile?.evidence?.fields||{}).length||(x?.profile?.evidence?.kit||[]).length?'REVIEW':'NEED';
const kycLabel=x=>kycState(x)==='PASSED'?'KYC пройден':kycState(x)==='REVIEW'?'На проверке':'Нужны документы';
const kycClass=x=>kycState(x)==='PASSED'?'ok':kycState(x)==='REVIEW'?'ice':'am';
const contract=x=>x.contracts?.[0]?.number||x.contracts?.[0]?.id||'';
const directoryAgents=x=>agentUI?.clientAgents(x.client_id)||[];
const agents=x=>directoryAgents(x).map(a=>a.name).join(', ');
const cols=[['legal_name','Алфавит'],['registration_country','Страна'],['agents','Агент']];
const val=(x,k)=>k==='legal_name'?displayName(x):k==='contract'?contract(x):k==='agents'?agents(x):k==='deals'?String(activeDeals(x).length):k==='state'?status(x):k==='kyc'?kycLabel(x):String(x[k]||'');
// Risk monitoring is a read-only projection of completed server checks. The
// decorative screen never makes an external check and cannot manufacture CLEAR.
const RISK_CLEAR_MAX_AGE_MS=36*60*60*1000;
let riskItems=new Map(),riskScopes={},riskCheckedAt=null,riskAvailability='pending',riskRequest=0;
const riskKey=(kind,id)=>JSON.stringify([kind,String(id||'')]);
// A risk belongs to the exact identity shown by the current saved register, not
// merely to a reused card ID. Fingerprints are page-memory only and mirror the
// public identity fields used by the server (no bank/contact/private ID fields).
const riskIdentities=new Map(),riskIdentityKeys={client:new Set(),agent:new Set()},riskReadyKinds=new Set(),riskUnresolvedKinds=new Set(),riskMutationPendingKinds=new Set();
let riskIdentityRevision=0,riskDirectoriesSettled=false,riskRefreshWanted=false,riskRefreshInFlight=null,riskEnterRun=0;
const riskIdentityPart=value=>value==null?null:String(value);
function clientRiskIdentity(x){return JSON.stringify(['LEGAL_ENTITY',riskIdentityPart(x.registration_country),riskIdentityPart(x.legal_name),riskIdentityPart(x.tax_identifier),riskIdentityPart(x.registration_identifier)]);}
function clientRiskDraftChanged(x,form){if(!x)return true;const field=(v)=>String(v??'').trim();return [['legal_name','legalName'],['registration_country','registrationCountry'],['tax_identifier','taxIdentifier'],['registration_identifier','registrationIdentifier']].some(([stored,key])=>Object.hasOwn(form,key)&&field(x[stored])!==field(form[key]));}
function requestRiskRefresh(){riskRefreshWanted=true;if(registryNonRiskDialogOpen()||!riskDirectoriesSettled||riskRefreshInFlight||riskMutationPendingKinds.size)return riskRefreshInFlight;riskRefreshWanted=false;const task=loadRiskMonitor(true);riskRefreshInFlight=task;void task.finally(()=>{if(riskRefreshInFlight!==task)return;riskRefreshInFlight=null;if(riskDirectoriesSettled&&riskRefreshWanted)requestRiskRefresh();});return task;}
function invalidateRiskIdentity(kind,id){const key=riskKey(kind,id);riskItems.delete(key);riskIdentities.delete(key);delete riskScopes[kind];riskCheckedAt=null;riskIdentityRevision++;riskUnresolvedKinds.add(kind);riskMutationPendingKinds.add(kind);riskRefreshWanted=true;}
function syncRiskIdentities(kind,records){
 const prev=riskIdentityKeys[kind],next=new Map(records.filter(r=>r.id&&typeof r.identity==='string').map(r=>[riskKey(kind,r.id),r.identity]));let changed=false;
 for(const key of prev)if(!next.has(key)){riskItems.delete(key);riskIdentities.delete(key);changed=true;}
 for(const [key,identity] of next){if(riskIdentities.get(key)!==identity){riskItems.delete(key);changed=true;}riskIdentities.set(key,identity);}
 riskIdentityKeys[kind]=new Set(next.keys());const wasReady=riskReadyKinds.has(kind),wasUnresolved=riskUnresolvedKinds.has(kind);riskReadyKinds.add(kind);riskUnresolvedKinds.delete(kind);riskMutationPendingKinds.delete(kind);
 if(changed||!wasReady||wasUnresolved){delete riskScopes[kind];riskCheckedAt=null;riskIdentityRevision++;requestRiskRefresh();}
 return changed;
}
function riskRegisterFailed(kind){riskReadyKinds.delete(kind);riskUnresolvedKinds.add(kind);riskMutationPendingKinds.delete(kind);delete riskScopes[kind];riskCheckedAt=null;riskIdentityRevision++;riskRefreshWanted=true;}
function refreshRiskOnReturn(kind){if(riskUnresolvedKinds.has(kind)){if(kind==='client')void load(true);else void agentUI?.load();return;}if(!riskRefreshInFlight&&(riskRefreshWanted||riskAvailability==='unavailable'))requestRiskRefresh();}
function finishRiskEntry(run){if(run!==riskEnterRun)return;riskDirectoriesSettled=true;requestRiskRefresh();}
let riskLive=null,riskLiveLoading=null,registryLiveFlight=null,registryLiveWanted=false,registryLiveStopped=false;
// The owner-private read already carries the current exact registry. Compare
// substantive rows rather than a global revision, generated time or signed URL.
function registrySnapshot(source,records,key){const contract=window.RONA_SECTION_EVENTS;if(!contract)return;const strip=x=>x&&typeof x==='object'?Array.isArray(x)?x.map(strip):Object.fromEntries(Object.entries(x).filter(([k])=>!['updated_at','updatedAt','generated_at','generatedAt','signed_url','signedUrl'].includes(k)).map(([k,v])=>[k,strip(v)])):x;contract.observe(source,'admin',contract.fingerprint([...records].sort((a,b)=>String(a[key]).localeCompare(String(b[key]))).map(strip)));}
// An open access/password/contract/other action dialog owns its pending UI.
// Risk detail is still live, and its own exact confirmation guard is unchanged.
function registryNonRiskDialogOpen(){return typeof document!=='undefined'&&!!document.querySelector('dialog[open]:not(#risk-monitor-dialog):not(.counterparty-sanction-dialog)');}
const registrySafe=(explicit=false)=>!registryNonRiskDialogOpen()&&!busy&&(explicit||!riskAcceptBusy)&&agentUI?.eventRefreshAllowed?.()!==false&&!riskMutationPendingKinds.size&&(!active()||!['new','edit','agent-new'].includes(mode));
function flushRegistryDeferred(){if(registryLiveStopped||!registrySafe())return;if(registryLiveWanted&&!registryLiveFlight)refreshRegistryLive();else if(!registryLiveFlight&&riskRefreshWanted)requestRiskRefresh();}

function refreshRegistryLive(explicit=false){if(registryLiveStopped)return;registryLiveWanted=true;if(registryLiveFlight||!registrySafe(explicit))return registryLiveFlight;registryLiveWanted=false;
 const acceptWhen=()=>{if(!registrySafe(explicit)){registryLiveWanted=true;return false;}return !registryLiveStopped;};
 const run=++riskEnterRun;riskDirectoriesSettled=false;riskRefreshWanted=true;const work=Promise.allSettled([load(true,true,acceptWhen),agentUI?agentUI.load(acceptWhen):ensureAgentUI(acceptWhen)]);registryLiveFlight=work;
 void work.finally(()=>{if(registryLiveFlight!==work)return;registryLiveFlight=null;if(registryLiveStopped)return;if(!acceptWhen()){riskDirectoriesSettled=true;return;}finishRiskEntry(run);flushRegistryDeferred();});return work;}

function setupRiskLive(){
 if(registryLiveStopped)return;if(riskLive){riskLive.viewChanged();return;}
 if(riskLiveLoading)return;
 riskLiveLoading=import(new URL('./risk-registry-events.js?v=e9ab2ff64df14ccf',ASSET_BASE).href).then(({makeRiskLiveRefresh})=>{
  riskLive=makeRiskLiveRefresh({socketFactory:u=>new WebSocket(u),isVisible:()=>!registryLiveStopped&&!D.hidden,refresh:()=>{refreshRegistryLive();}});
  D.addEventListener('visibilitychange',()=>riskLive.viewChanged(),{passive:true});window.addEventListener('focus',()=>{if(active()||loaded||riskLive.connected())riskLive.focus();},{passive:true});window.addEventListener('pagehide',()=>riskLive.stop(),{passive:true});new MutationObserver(()=>{if(registryLiveWanted&&!registryLiveFlight&&registrySafe())refreshRegistryLive();}).observe(D.body,{attributes:true,attributeFilter:['data-lens']});riskLive.viewChanged();
 }).catch(()=>{riskLive={viewChanged:()=>{},stop:()=>{},connected:()=>false,focus:()=>{if(active()&&!D.hidden&&!registryLiveStopped)refreshRegistryLive();}};window.addEventListener('focus',()=>riskLive.focus(),{passive:true});}).finally(()=>{riskLiveLoading=null;});
}


function riskTime(raw,now=Date.now()){if(typeof raw!=='string'||raw.length>80)return null;const t=Date.parse(raw);return Number.isFinite(t)&&t<=now+300000?new Date(t).toISOString():null;}
function riskFresh(time,now=Date.now()){return !!time&&now-Date.parse(time)<=RISK_CLEAR_MAX_AGE_MS;}
function safeRiskSource(raw){if(typeof raw!=='string'||raw.length>2048)return '';try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)return '';u.search='';u.hash='';return u.href;}catch{return '';}}
function riskText(raw,max=160){return typeof raw==='string'?raw.trim().replace(/[\x00-\x1f\x7f]/g,' ').slice(0,max):'';}
const riskCategories=['ENFORCEMENT','DEFENDANT_CASE'],riskHash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)?v:null;
const riskStatuses=['CONFIRMED_NEGATIVE','CONFIRMED_ACTIVE','UNAVAILABLE','UNSUPPORTED','IDENTITY_NOT_CONFIRMED','NOT_AUTHORIZED','NOT_CHECKED','SCREENED_NO_SIGNAL'];
const riskReasons=['OFFICIAL_SOURCE_UNAVAILABLE','CONFLICTING_OPEN_SIGNALS','SEARCH_FAILED','UNSUPPORTED_JURISDICTION','IDENTITY_UNCERTAIN','ACCESS_REQUIRED','NOT_RUN','OPEN_SEARCH_NO_SIGNAL','EXACT_OFFICIAL_MATCH','OFFICIAL_EXACT_NEGATIVE'];
function normalizeRiskReview(item,status,checkedAt,now){
 const raw=item.review;if(!raw||(raw.status!==status&&!(raw.status==='CLEAR'&&status==='INCOMPLETE')))return null;
 const checks={};for(const kind of riskCategories){const c=raw.checks?.[kind],observedAt=riskTime(c?.observedAt,now);if(!c||!riskStatuses.includes(c.status)||!observedAt||!['FULL','PARTIAL','NONE'].includes(c.coverage)||!['EXACT','UNCERTAIN','NONE'].includes(c.identityMatch))continue;checks[kind]={status:c.status,observedAt,coverage:c.coverage,identityMatch:c.identityMatch,sourceUrl:safeRiskSource(c.sourceUrl),reason:riskReasons.includes(raw.reasonCodes?.[kind])?raw.reasonCodes[kind]:null};}
 const fp=raw.fresh===true&&raw.identityState==='CURRENT'&&riskFresh(checkedAt,now)&&riskCategories.every(k=>checks[k])&&['RISK','INCOMPLETE'].includes(status)?riskHash(item.issueFingerprint):null;
 const acceptedAt=riskTime(item.acceptance?.acceptedAt,now),suspendedAt=riskTime(item.suspension?.decidedAt,now),suspension=item.suspension?.state==='SUSPENDED'&&suspendedAt?{decidedAt:suspendedAt}:null;
 return {checks,identityState:raw.identityState==='CURRENT'?'CURRENT':'NO_CURRENT_OBSERVATION',fresh:raw.fresh===true,issueFingerprint:fp,acceptance:!suspension&&fp&&acceptedAt&&item.acceptance?.issueFingerprint===fp?{acceptedAt,issueFingerprint:fp}:null,suspension,resumeFingerprint:suspension?riskHash(item.resumeFingerprint):null};
}
function normalizeRiskProjection(raw,now=Date.now()){
 const items=new Map(),scopes={};if(!raw||!Array.isArray(raw.items))return {items,scopes,checkedAt:null,availability:'unavailable'};
 const validStatus=s=>['CLEAR','RISK','INCOMPLETE','PENDING'].includes(s)?s:'INCOMPLETE';
 for(const [kind,key] of [['client','companies'],['agent','agents']]){const r=raw[key];if(r&&typeof r==='object')scopes[kind]={status:r.status==='NO_ACTIVE'?'NO_ACTIVE':validStatus(r.status),checkedAt:riskTime(r.checkedAt,now),activeTotal:Number.isInteger(r.activeTotal)&&r.activeTotal>=0?r.activeTotal:null,suspendedTotal:Number.isInteger(r.suspendedTotal)&&r.suspendedTotal>=0?r.suspendedTotal:null};}
 for(const item of raw.items){if(!item||!['client','agent'].includes(item.kind)||typeof item.id!=='string'||!item.id.trim()||item.id.length>200)continue;
  const key=riskKey(item.kind,item.id),checkedAt=riskTime(item.checkedAt,now),findings=(Array.isArray(item.findings)?item.findings:[]).slice(0,20).map(f=>({kind:riskText(f?.kind,50),label:riskText(f?.label),sourceUrl:safeRiskSource(f?.sourceUrl),observedAt:riskTime(f?.observedAt,now)})).filter(f=>['ENFORCEMENT','DEFENDANT_CASE'].includes(f.kind)&&f.label&&f.observedAt&&f.sourceUrl);
  let status=validStatus(item.status);if(status==='CLEAR'&&(!checkedAt||!riskFresh(checkedAt,now)||!Array.isArray(item.findings)||item.findings.length!==0))status='INCOMPLETE';if(status==='RISK'&&!findings.length)status='INCOMPLETE';
  // Duplicate/ambiguous rows can never establish green; retain an independently confirmed risk.
  const old=items.get(key),entry={kind:item.kind,id:item.id,status,checkedAt,findings,review:normalizeRiskReview(item,status,checkedAt,now),manualSuspendFingerprint:item.suspension==null?riskHash(item.manualSuspendFingerprint):null};if(old){old.manualSuspendFingerprint=null;entry.manualSuspendFingerprint=null;const retainedSuspension=old.review?.suspension||entry.review?.suspension||null;if(old.status==='RISK'){old.review=retainedSuspension?{checks:{},suspension:retainedSuspension}:null;continue;}if(entry.status!=='RISK'){entry.status='INCOMPLETE';entry.findings=[];}entry.review=retainedSuspension?{checks:{},suspension:retainedSuspension}:null;}
  items.set(key,entry);
 }
 return {items,scopes,checkedAt:riskTime(raw.checkedAt,now),availability:'ready'};
}
function riskEntry(kind,id){const key=riskKey(kind,id),item=riskItems.get(key),identity=riskIdentities.get(key);return riskReadyKinds.has(kind)&&identity!==undefined&&item?.identity===identity?item:{kind,id,status:'PENDING',checkedAt:null,findings:[]};}
function effectiveRiskStatus(item){return item.status==='CLEAR'&&!riskFresh(item.checkedAt)?'INCOMPLETE':item.status;}
// Previously confirmed risk is sticky until the authoritative server resolves it.
// A missed daily refresh changes the caveat, never hides the red designation.
function retainedRiskIsStale(item){return item.status==='RISK'&&(riskAvailability!=='ready'||!riskFresh(item.checkedAt)||!item.findings.some(f=>riskFresh(f.observedAt)));}
function riskSuspended(item){return !!item.review?.suspension;}
function riskAccepted(item){return !riskSuspended(item)&&riskAvailability==='ready'&&riskFresh(item.checkedAt)&&item.review?.acceptance?.issueFingerprint===item.review?.issueFingerprint&&!!item.review?.issueFingerprint;}
function riskPriority(kind,id){const x=riskEntry(kind,id),s=effectiveRiskStatus(x);return riskSuspended(x)?2:riskAccepted(x)?0:s==='RISK'?1:(s==='INCOMPLETE'&&x.review?.identityState==='CURRENT')?0.5:0;}
function riskCardClass(kind,id){const x=riskEntry(kind,id);return riskSuspended(x)?' risk-suspended':riskAccepted(x)?' risk-accepted':effectiveRiskStatus(x)==='RISK'?' risk-alert':effectiveRiskStatus(x)==='INCOMPLETE'?' risk-incomplete':'';}
function riskCardBadge(kind,id){const x=riskEntry(kind,id),s=effectiveRiskStatus(x),accepted=riskAccepted(x),suspended=riskSuspended(x);if(!suspended&&!accepted&&!['RISK','INCOMPLETE'].includes(s))return '';const cls=suspended?'risk-suspended-badge':accepted?'risk-accepted-badge':s==='RISK'?'':'risk-incomplete-badge';return '<span class="risk-card-badge st '+cls+'" data-risk-card-detail="'+esc(String(id))+'" data-risk-kind="'+esc(kind)+'" title="'+esc(riskStatusLabel(suspended?'SUSPENDED':s))+'"><i class="lamp"></i>'+esc(suspended?pwText('Приостановлено','Suspended','已暂停'):accepted?riskStatusLabel('ACCEPTED'):s==='RISK'?pwText('Риск','Risk','风险'):riskStatusLabel(s))+'</span>';}
function riskVisualStatus(kind,id){const x=riskEntry(kind,id);return riskSuspended(x)?'SUSPENDED':riskAccepted(x)?'ACCEPTED':effectiveRiskStatus(x);}
function riskHeaderBadge(kind,id){const status=riskVisualStatus(kind,id);if(!['SUSPENDED','RISK','INCOMPLETE','ACCEPTED'].includes(status))return '';return '<span class="risk-header-state risk-header-'+status.toLowerCase()+'"><i class="lamp" aria-hidden="true"></i>'+esc(riskStatusLabel(status))+'</span>';}
function riskSideBadge(kind,id){const status=riskVisualStatus(kind,id);if(!['SUSPENDED','RISK','INCOMPLETE','ACCEPTED'].includes(status))return '';return '<em class="risk-side-state risk-side-'+status.toLowerCase()+'"'+(status==='SUSPENDED'?' title="'+esc(riskStatusLabel(status))+'"':'')+'>'+esc(status==='SUSPENDED'?pwText('Приостановлено','Suspended','已暂停'):riskStatusLabel(status))+'</em>';}
function riskStatusLabel(status){return status==='NO_ACTIVE'?pwText('Нет активных контрагентов','No active counterparties','无活跃交易对手'):status==='SUSPENDED'?pwText('Сотрудничество приостановлено','Cooperation suspended','合作暂停'):status==='ACCEPTED'?pwText('Риски приняты','Risks accepted','风险已接受'):status==='CLEAR'?pwText('Явных рисков не найдено','No obvious risks found','未发现明显风险'):status==='RISK'?pwText('Обнаружен риск','Risk detected','发现风险'):status==='INCOMPLETE'?pwText('Проверка неполная','Incomplete check','检查不完整'):pwText('Ожидает проверки','Awaiting check','等待检查');}
function riskSummary(kind,records,registered){
 const items=records.map(r=>riskEntry(kind,r.id)),activeItems=items.filter(x=>!riskSuspended(x)),statuses=activeItems.map(effectiveRiskStatus),scope=riskScopes[kind],checkedAt=scope?.checkedAt||null,risks=statuses.filter(s=>s==='RISK').length,clear=statuses.filter(s=>s==='CLEAR').length;
 const suspended=items.length-activeItems.length,staleRisks=activeItems.filter(retainedRiskIsStale).length,riskObservedAt=activeItems.filter(x=>x.status==='RISK').flatMap(x=>x.findings.map(f=>f.observedAt)).sort().at(-1)||null;
 const accepted=activeItems.filter(riskAccepted).length,unresolvedRisk=activeItems.some(x=>effectiveRiskStatus(x)==='RISK'&&!riskAccepted(x)),processed=activeItems.filter(x=>['CLEAR','RISK'].includes(effectiveRiskStatus(x))||riskAccepted(x)).length;
 const scopeConsistent=(scope?.activeTotal==null||scope.activeTotal===activeItems.length)&&(scope?.suspendedTotal==null||scope.suspendedTotal===suspended);
 const status=unresolvedRisk?'RISK':!registered||riskAvailability!=='ready'||!items.length?'PENDING':!scopeConsistent?'INCOMPLETE':!activeItems.length?(scope?.status==='NO_ACTIVE'?'NO_ACTIVE':'PENDING'):accepted>0&&activeItems.every(x=>effectiveRiskStatus(x)==='CLEAR'||riskAccepted(x))?'ACCEPTED':clear===activeItems.length&&scope?.status==='CLEAR'&&riskFresh(scope.checkedAt)?'CLEAR':statuses.every(s=>s==='PENDING')&&(!scope||scope.status==='PENDING')?'PENDING':'INCOMPLETE';
 return {kind,status,checkedAt,risks,staleRisks,riskObservedAt,clear,accepted,suspended,processed,total:activeItems.length,items};
}
function riskRecords(kind){return kind==='client'?rows.filter(x=>['ACTIVE','DRAFT'].includes(x.lifecycle_state)&&!['REJECTED','SUPERSEDED'].includes(x.authority_state)).map(x=>({id:x.client_id,name:displayName(x),identity:clientRiskIdentity(x)})):(agentUI?.riskRecords?.()||[]);}
function riskDate(value){if(!value)return pwText('Нет подтверждённых данных','No verified data','暂无核实数据');try{return new Intl.DateTimeFormat(registryLocale(),{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(value));}catch{return pwText('Нет подтверждённых данных','No verified data','暂无核实数据');}}
/* Display authoritative CLEAR exactly as the registry projects it. An
   accepted express screening is distinct from a full official negative;
   its existing reason text remains visible. Incomplete/stale observations
   never turn green merely because no positive finding was recorded. */
function riskLedgerMark(item,category){
 const c=item.review?.checks?.[category],current=riskAvailability==='ready'&&item.review?.identityState==='CURRENT'&&item.review?.fresh===true&&riskFresh(item.checkedAt);
 const fresh=x=>current&&!!x&&riskFresh(x.observedAt),official=x=>fresh(x)&&x.status==='CONFIRMED_NEGATIVE'&&x.coverage==='FULL'&&x.identityMatch==='EXACT',express=x=>fresh(x)&&x.status==='SCREENED_NO_SIGNAL'&&x.coverage==='PARTIAL'&&x.identityMatch==='NONE'&&!x.sourceUrl;
 const expressClear=effectiveRiskStatus(item)==='CLEAR'&&!item.findings?.length&&riskCategories.every(k=>{const x=item.review?.checks?.[k];return official(x)||express(x);});
 const negative=official(c)||(expressClear&&express(c)),positive=c?.status==='CONFIRMED_ACTIVE';
 const tone=negative?'clear':positive?'risk':c?'amber':'pending',mark=negative?'✓':positive?'!':'—';
 const title=c?riskCheckReason(c):pwText('Нет записанного результата проверки','No recorded check result','没有已记录的检查结果');
 const label=category==='DEFENDANT_CASE'?pwText('Суды','Courts','法院'):pwText('Взыскания','Enforcement','执行');
 return '<span class="risk-ledger-check risk-ledger-'+tone+'" title="'+esc(riskCategoryLabel(category)+' · '+title)+'">'+esc(label)+' <b aria-label="'+esc(title)+'">'+mark+'</b></span>';
}
function riskLedger(kind,records,summary){
 const byId=new Map(summary.items.map(x=>[x.id,x])),ordered=records.filter(r=>!riskSuspended(byId.get(r.id)||{})).sort((a,b)=>riskPriority(kind,b.id)-riskPriority(kind,a.id)||String(a.code||a.id).localeCompare(String(b.code||b.id),registryLocale(),{numeric:true}));
 const items=ordered.map(r=>{const x=byId.get(r.id);if(!x)return '';const status=riskVisualStatus(kind,r.id),tone=status==='CLEAR'&&riskAvailability==='ready'?'clear':['RISK','SUSPENDED'].includes(status)?'risk':['ACCEPTED','INCOMPLETE'].includes(status)?'amber':'pending',code=kind==='client'?r.id:r.code||r.name;
  return '<li class="risk-ledger-row risk-ledger-row-'+tone+'" data-risk-row-id="'+esc(r.id)+'" title="'+esc((r.name||r.code||r.id)+' · '+riskStatusLabel(status))+'"><b class="risk-ledger-id">'+esc(code)+'</b>'+riskLedgerMark(x,'DEFENDANT_CASE')+riskLedgerMark(x,'ENFORCEMENT')+'</li>';
 }).join('');
 return '<ul class="risk-ledger" aria-label="'+esc(pwText('Записанные результаты по карточкам','Recorded checks by card','档案检查记录'))+'">'+(items||'<li class="risk-ledger-empty">'+esc(pwText('Нет записанных результатов','No recorded results','没有已记录的结果'))+'</li>')+'</ul>';
}

function riskPanelMarkup(kind,records,registered){const s=riskSummary(kind,records,registered),tone=s.status==='CLEAR'?'clear':s.status==='RISK'?'risk':'amber';
 return '<section class="rad risk-monitor risk-monitor--'+tone+'" data-risk-monitor="'+kind+'" aria-label="'+esc(pwText('Мониторинг рисков','Risk monitor','风险监测'))+'"><header><h2>'+esc(pwText('Мониторинг рисков','Risk monitor','风险监测'))+'</h2><p>'+esc(pwText('Проверка ежедневно · суды / взыскания','Daily check · courts / enforcement','每日检查 · 法院 / 执行'))+'</p></header><div class="scope" data-scope="'+(kind==='client'?'co':'ag')+'" aria-hidden="true"><canvas></canvas></div>'+riskLedger(kind,records,s)+'<dl><dt class="risk-monitor-state"'+(s.staleRisks?' title="'+esc(pwText('Риск сохраняется · проверку обновить','Risk retained · refresh needed','风险仍在；需更新检查')+' · '+pwText('Риск подтверждён','Risk observed','风险确认')+': '+riskDate(s.riskObservedAt))+'"':'')+'>'+esc(s.status==='CLEAR'?pwText('Рисков нет','No risks','无风险'):riskStatusLabel(s.status))+'</dt><dd class="'+(tone==='clear'?'ok':tone==='risk'?'er':'am')+'" role="status">'+((s.status==='RISK'?s.items.filter(x=>!riskSuspended(x)&&effectiveRiskStatus(x)==='RISK'&&!riskAccepted(x)).length:s.accepted)|| (s.status==='CLEAR'?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>':'—'))+'</dd><dt>'+esc(pwText('Последняя проверка','Last check','最近检查'))+'</dt><dd><time'+(s.checkedAt?' datetime="'+esc(s.checkedAt)+'"':' title="'+esc(riskDate(null))+'" aria-label="'+esc(riskDate(null))+'"')+'>'+esc(s.checkedAt?riskDate(s.checkedAt):pwText('Нет данных','No data','暂无数据'))+'</time></dd><dt>'+esc(pwText('Карточек обработано','Cards processed','档案已处理'))+'</dt><dd class="risk-coverage">'+s.processed+' / '+s.total+'</dd>'+'</dl>'+'<button type="button" class="more" data-risk-details="'+kind+'">'+esc(pwText('Подробнее','Details','详情'))+'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button></section>';
}
const riskPanelCache=new WeakMap();
function syncRiskPanel(node,kind,registered){const html=riskPanelMarkup(kind,riskRecords(kind),registered),prev=node.querySelector(':scope > .risk-monitor');if(prev&&riskPanelCache.get(prev)===html)return;const template=D.createElement('template');template.innerHTML=html;const next=template.content.firstElementChild,focused=prev?.contains(D.activeElement);if(prev)prev.replaceWith(next);else node.append(next);riskPanelCache.set(next,html);if(focused)next.querySelector('[data-risk-details]')?.focus({preventScroll:true});}
function riskCategoryLabel(k){return k==='ENFORCEMENT'?pwText('Исполнительные производства','Enforcement proceedings','强制执行程序'):pwText('Суды (в роли ответчика)','Court cases (defendant)','法院案件（被告）');}
function riskCheckReason(c){
 const labels={CONFIRMED_NEGATIVE:'Официальная проверка: активных записей не найдено',CONFIRMED_ACTIVE:'Подтверждена активная запись',UNAVAILABLE:'Официальное подтверждение не получено; точная причина не записана',UNSUPPORTED:'Источник проверки для этой юрисдикции не поддерживается',IDENTITY_NOT_CONFIRMED:'Точное совпадение проверяемого лица не подтверждено',NOT_AUTHORIZED:'Нет доступного разрешённого источника',NOT_CHECKED:'Проверка не выполнена',SCREENED_NO_SIGNAL:'Экспресс-поиск не выявил явных сигналов; полная проверка не проводилась'};
 const reasons={OFFICIAL_SOURCE_UNAVAILABLE:'Официальный источник недоступен',CONFLICTING_OPEN_SIGNALS:'Открытые сведения противоречат друг другу; официального подтверждения нет',SEARCH_FAILED:'Поиск завершился с ошибкой'};
 return reasons[c.reason]||labels[c.status]||'Подробности проверки не записаны';
}
function riskDecisionButton(x,action,fp,label,cls=''){return '<button type="button" class="key '+cls+'" data-risk-accept-kind="'+esc(x.kind)+'" data-risk-accept-id="'+esc(x.id)+'" data-risk-accept-fingerprint="'+esc(fp)+'" data-risk-action="'+action+'"'+(riskAcceptBusy?' disabled data-risk-busy':'')+'>'+(cls.includes('risk-footer-resume')?'<span>'+esc(label)+'</span>':esc(label))+'</button>';}
function riskAcceptButton(x,includeSuspension=true){
 if(riskAvailability!=='ready')return '';
 if(riskSuspended(x))return includeSuspension&&x.review?.resumeFingerprint?riskDecisionButton(x,'resume',x.review.resumeFingerprint,'Снять приостановку','risk-resume-button'):'';
 if(!x.review?.issueFingerprint||!['INCOMPLETE','RISK'].includes(effectiveRiskStatus(x)))return '';
 return (riskAccepted(x)?'':riskDecisionButton(x,'accept',x.review.issueFingerprint,pwText('Принять риски','Accept risks','接受风险'),'risk-accept-button'))+(includeSuspension?riskDecisionButton(x,'suspend',x.review.issueFingerprint,'Экскомьюникадо','risk-suspend-button'):'');
}
// One mutually exclusive owner decision slot immediately before Delete.
// This explicit manual suspension is independent of underlying KYC/risk.
function riskFooterResume(kind,id){
 const x=riskEntry(kind,id),suspended=riskSuspended(x),label=suspended?pwText('Снять санкции','Lift sanctions','解除限制'):'EXCOMMUNICADO';
 const action=suspended?'resume':'manual-suspend',fp=suspended?x.review?.resumeFingerprint:x.manualSuspendFingerprint,cls=suspended?'risk-resume-button risk-footer-resume':'risk-suspend-button risk-footer-suspend';
 if(riskAvailability==='ready'&&fp)return riskDecisionButton(x,action,fp,label,cls);
 const why=pwText('Обновите данные карточки.','Refresh the counterparty data.','请刷新交易对手资料。');
 return '<button type="button" class="key '+cls+'" disabled title="'+esc(why)+'" aria-label="'+esc(label+' · '+why)+'">'+(suspended?'<span>'+esc(label)+'</span>':esc(label))+'</button>';
}
function riskDetailsBody(x,dossier=false){
 const status=effectiveRiskStatus(x),checks=x.review?.checks||{};
 const lines=riskCategories.map(k=>{const c=checks[k],ico=k==='ENFORCEMENT'?'<path d="m13.5 4 6.5 6.5M10.5 7l6.5 6.5M15.25 5.75 8.75 12.25M12 10.5 3.5 19l1.5 1.5 8.5-8.5M12 21h9"/>':'<path d="M12 4v16M7 20h10M4.5 8 12 5.5 19.5 8M4.5 8 2 14h5zM19.5 8 17 14h5z"/>';return '<div class="risk-check-line'+(dossier?' rc':'')+'">'+(dossier?'<svg viewBox="0 0 24 24" aria-hidden="true">'+ico+'</svg><div>':'')+'<b>'+esc(riskCategoryLabel(k))+'</b><span>'+esc(c?riskCheckReason(c):'Нет записанного результата проверки')+'</span>'+(c?'<small>'+esc(riskDate(c.observedAt))+' · '+esc(c.coverage==='FULL'?'Полная проверка':c.coverage==='PARTIAL'?'Частичная проверка':'Покрытие не подтверждено')+' · '+esc(c.identityMatch==='EXACT'?'Точное совпадение':c.identityMatch==='UNCERTAIN'?'Совпадение не подтверждено':'Точное совпадение не установлено')+'</small> '+(c.sourceUrl?'<a href="'+esc(c.sourceUrl)+'" rel="noopener noreferrer" target="_blank">Официальный источник</a>':'<small>Официальная ссылка не записана</small>'):'')+(dossier?'</div>':'')+'</div>';}).join('');
 const summary=(riskSuspended(x)?'<div class="risk-suspended-notice">Сотрудничество приостановлено · '+esc(riskDate(x.review.suspension.decidedAt))+'<small>Новые заявки и сделки не принимаются; существующие обязательства сохраняются.</small></div>':'')+'<div class="risk-detail-status '+(status==='RISK'?'risk-raw-red':status==='INCOMPLETE'?'risk-raw-amber':'')+'">'+esc(riskStatusLabel(status))+'</div>'+(riskAccepted(x)?'<div class="risk-review-accepted">✓ '+esc(riskStatusLabel('ACCEPTED'))+' · '+esc(riskDate(x.review.acceptance.acceptedAt))+'<small>Решение администратора; исходные сведения и открытые риски сохранены.</small></div>':'')+'<p class="sub">Последняя проверка · '+esc(riskDate(x.checkedAt))+'</p>'+(retainedRiskIsStale(x)?'<p class="risk-stale-note">Ранее подтверждённый риск сохраняется до подтверждённого закрытия. Требуется обновление проверки.</p>':'')+(x.review?.fresh===false?'<p class="risk-stale-note">Свежего наблюдения по текущей карточке нет. Требуется обновить проверку.</p>':'');
 const checkGrid='<div class="risk-check-grid">'+lines+'</div>';
 const findings=(x.findings.length?'<ul class="risk-confirmed-list">'+x.findings.map(f=>'<li><b>'+esc(f.label)+'</b><small>'+esc(riskDate(f.observedAt))+' · <a href="'+esc(f.sourceUrl)+'" rel="noopener noreferrer" target="_blank">Источник</a></small></li>').join('')+'</ul>':'');
 return dossier?'<div class="risk-dossier-strip rk"><div class="risk-dossier-summary rh '+(riskSuspended(x)||status==='RISK'?'er':riskAccepted(x)||status==='INCOMPLETE'?'am':status==='CLEAR'?'ok':'ice')+'" data-risk-summary-tone="'+esc(status.toLowerCase())+'"><span class="shield"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.6 3 8 7.5 9.5 4.5-1.5 7.5-4.9 7.5-9.5V6Z"/>'+(status==='CLEAR'&&!riskAccepted(x)&&!riskSuspended(x)?'<path d="m8.5 12 2.5 2.5 4.5-5"/>':'<path d="M12 8v5M12 16v.2"/>')+'</svg></span><div><header><h2>'+esc(pwText('Мониторинг рисков','Risk monitor','风险监测'))+'</h2></header>'+summary+'</div></div>'+checkGrid+'</div>'+findings:summary+checkGrid+findings;
}
function riskDossierBlock(kind,id){const x=riskEntry(kind,id);return '<section class="risk-dossier-block blk">'+riskDetailsBody(x,true)+'<div class="risk-decision-actions">'+(riskSuspended(x)?'':riskAcceptButton(x,false))+'</div></section>'+(riskSuspended(x)?'<svg class="risk-excommunicado-stamp" viewBox="0 0 500 500" aria-hidden="true" focusable="false"><defs><path id="risk-stamp-rona-arc" d="M75 250a175 175 0 0 1 350 0"/></defs><circle class="stamp-rim" cx="250" cy="250" r="230"/><circle class="stamp-rim-inner" cx="250" cy="250" r="212"/><circle class="stamp-inner" cx="250" cy="250" r="154"/><text class="stamp-round-title"><textPath href="#risk-stamp-rona-arc" startOffset="50%" text-anchor="middle" textLength="357" lengthAdjust="spacing">RONA TRADE</textPath></text><path class="stamp-rule" d="M98 206H402M98 294H402"/><text class="stamp-main-title" x="250" y="270" text-anchor="middle" textLength="386" lengthAdjust="spacingAndGlyphs">EXCOMMUNICADO</text><g class="stamp-star"><path d="M250 335l7 17h19l-15 12 6 18-17-11-17 11 6-18-15-12h19z"/><path d="M188 348l4 10h11l-9 7 3 10-9-6-9 6 3-10-9-7h11zM312 348l4 10h11l-9 7 3 10-9-6-9 6 3-10-9-7h11z"/></g></svg>':'');}
function openRiskDetails(kind,onlyId){if(!['client','agent'].includes(kind))return;const existing=D.querySelector('#risk-monitor-dialog');if(existing?.open)return;existing?.remove();const records=riskRecords(kind),summary=riskSummary(kind,records,kind==='client'?loaded:agentUI?.riskLoaded?.()===true),names=new Map(records.map(r=>[r.id,r.name]));const title=pwText('Мониторинг рисков','Risk monitor','风险监测')+' · '+pwText(kind==='client'?'Клиенты':'Агенты',kind==='client'?'Clients':'Agents',kind==='client'?'客户':'代理');
 const detail=summary.items.filter(x=>(!onlyId||x.id===onlyId)&&(effectiveRiskStatus(x)!=='CLEAR'||riskSuspended(x))).sort((a,b)=>riskPriority(kind,b.id)-riskPriority(kind,a.id));
 const contents=detail.length?detail.map(x=>'<article class="risk-detail-item '+(effectiveRiskStatus(x)==='RISK'?'risk-detail-alert':'')+'"><h3><button type="button" class="risk-card-open-button" data-risk-open-kind="'+esc(kind)+'" data-risk-open-id="'+esc(x.id)+'">'+esc((riskSuspended(x)?riskStatusLabel('SUSPENDED')+' — ':'')+(names.get(x.id)||x.id))+'</button></h3>'+riskDetailsBody(x)+(detail.length>1?riskAcceptButton(x):'')+'</article>').join(''):'<p class="sub">'+esc(riskStatusLabel(summary.status))+'</p>';
 const dlg=D.createElement('dialog');dlg.id='risk-monitor-dialog';dlg.className='risk-detail-dialog';dlg.dataset.riskDialogKind=kind;dlg.dataset.riskDialogId=onlyId||'';dlg.setAttribute('aria-labelledby','risk-dialog-title');dlg.innerHTML='<header><h2 id="risk-dialog-title">'+esc(title)+'</h2><p class="sub">Последняя проверка · '+esc(riskDate(summary.checkedAt))+'</p><p class="sub risk-detail-scope">Ежедневный экспресс-поиск по открытым источникам: суды (ответчик) и исполнительные производства. Не заменяет полную юридическую проверку.</p></header><div class="risk-detail-results">'+contents+'</div><footer><button type="button" class="key" data-risk-close>'+esc(pwText('Закрыть','Close','关闭'))+'</button>'+(detail.length===1?riskAcceptButton(detail[0]):'')+'</footer>';D.body.append(dlg);dlg.querySelector('[data-risk-close]').addEventListener('click',()=>dlg.close());dlg.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dlg.close();}});dlg.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();dlg.close();});dlg.addEventListener('close',()=>dlg.remove(),{once:true});dlg.showModal();dlg.querySelector('[data-risk-close]').focus();
}
function refreshOpenRiskDialog(){if(riskConfirmDialog?.open){riskDialogRefreshDeferred=true;return;}riskDialogRefreshDeferred=false;const dlg=D.querySelector('#risk-monitor-dialog');if(!dlg?.open)return;const kind=dlg.dataset.riskDialogKind,id=dlg.dataset.riskDialogId;dlg.remove();openRiskDetails(kind,id||undefined);}
let riskAcceptBusy=false,riskConfirmDialog=null,riskDialogRefreshDeferred=false;
function riskDecisionIntent(button){
 const {riskAcceptKind:kind,riskAcceptId:id,riskAcceptFingerprint:fp,riskAction:action}=button.dataset;
 if(!button.isConnected||!['client','agent'].includes(kind)||!riskHash(fp)||!['accept','suspend','resume','manual-suspend'].includes(action))return null;
 const originDialog=button.closest('#risk-monitor-dialog'),record=riskRecords(kind).find(r=>r.id===id),identity=riskIdentities.get(riskKey(kind,id));
 if(!record||identity===undefined||record.identity!==identity)return null;
 if(action==='manual-suspend'&&(!button.closest('.counterparty-card-footer')||originDialog))return null;
 const intent={kind,id,fp,action,identity,name:record.name,mode,originDialog,dialogKind:originDialog?.dataset.riskDialogKind,dialogId:originDialog?.dataset.riskDialogId};
 return riskDecisionIsCurrent(intent)?intent:null;
}
function riskDecisionIsCurrent(intent){
 const {kind,id,fp,action,identity,originDialog}=intent,x=riskEntry(kind,id);
 if(!active()||riskAvailability!=='ready'||riskIdentities.get(riskKey(kind,id))!==identity||!riskRecords(kind).some(r=>r.id===id&&r.identity===identity))return false;
 if(originDialog){if(mode!==intent.mode||!originDialog.isConnected||!originDialog.open||D.querySelector('#risk-monitor-dialog')!==originDialog||originDialog.dataset.riskDialogKind!==intent.dialogKind||originDialog.dataset.riskDialogId!==intent.dialogId||intent.dialogKind!==kind||(intent.dialogId&&intent.dialogId!==id))return false;}
 else if(!(kind==='client'&&mode==='card'&&selected===id||kind==='agent'&&mode==='agent-card'&&agentUI?.selectedId?.()===id))return false;
 if(action==='manual-suspend')return !riskSuspended(x)&&x.manualSuspendFingerprint===fp;
 if(action==='resume')return riskSuspended(x)&&x.review?.resumeFingerprint===fp;
 return !riskSuspended(x)&&x.review?.issueFingerprint===fp&&['INCOMPLETE','RISK'].includes(effectiveRiskStatus(x))&&(action!=='accept'||!riskAccepted(x));
}
function cancelRiskDecisionConfirmation(){const dlg=riskConfirmDialog;if(!dlg?.open)return false;dlg.close();return true;}
function brandedRiskConfirmation(intent){
 if(riskConfirmDialog||D.querySelector('#box'))return Promise.resolve(false);
 const lifting=intent.action==='resume',title=lifting?pwText('Снять санкции?','Lift sanctions?','解除限制？'):pwText('Приостановить сотрудничество?','Suspend cooperation?','暂停合作？');
 const prompt=lifting?pwText('Возобновить сотрудничество. Исходные сведения о рисках сохранятся без изменений; риски не будут приняты или сняты автоматически.','Resume cooperation. Existing risk information remains unchanged; risks will not be automatically accepted or cleared.','恢复合作。风险信息保持不变，不会自动接受或解除风险。'):pwText('Новые заявки и сделки не принимаются. Существующие обязательства сохраняются.','New applications and deals will not be accepted. Existing obligations remain in force.','不再接受新的申请和交易。现有义务继续有效。');
 const label=lifting?pwText('Снять санкции','Lift sanctions','解除限制'):'EXCOMMUNICADO';
 return new Promise(resolve=>{
  const dlg=D.createElement('dialog');dlg.id='box';dlg.className='counterparty-sanction-dialog';dlg.setAttribute('aria-labelledby','sanction-confirm-title');dlg.setAttribute('aria-describedby','sanction-confirm-description');
  dlg.innerHTML='<h2 id="sanction-confirm-title">'+esc(title)+'</h2><form class="form"><p class="counterparty-retirement-name"><strong>'+esc(intent.name||intent.id)+'</strong><span>'+esc(intent.id)+'</span></p><p id="sanction-confirm-description">'+esc(prompt)+'</p><div class="keys"><button type="button" class="key" data-sanction-cancel>'+esc(pwText('Отмена','Cancel','取消'))+'</button><button type="button" class="key '+(lifting?'risk-resume-button':'risk-suspend-button')+'" data-sanction-confirm>'+esc(label)+'</button></div></form>';
  const cancel=dlg.querySelector('[data-sanction-cancel]'),confirm=dlg.querySelector('[data-sanction-confirm]');let finished=false;
  const finish=answer=>{if(finished)return;finished=true;confirm.disabled=true;if(dlg.open)dlg.close();dlg.remove();if(riskConfirmDialog===dlg)riskConfirmDialog=null;resolve(answer);};
  dlg.querySelector('form').addEventListener('submit',e=>e.preventDefault());
  cancel.addEventListener('click',()=>finish(false));confirm.addEventListener('click',e=>{if(e.isTrusted)finish(true);});
  dlg.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();finish(false);});dlg.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(false);}});dlg.addEventListener('close',()=>finish(false),{once:true});
  riskConfirmDialog=dlg;D.body.append(dlg);try{dlg.showModal();cancel.focus();}catch{finish(false);}
 });
}
async function acceptRiskClick(button){
 if(riskAcceptBusy)return;const intent=riskDecisionIntent(button);if(!intent)return;
 const {kind,id,fp,action}=intent;riskAcceptBusy=true;for(const b of D.querySelectorAll('[data-risk-accept-kind]')){b.disabled=true;b.setAttribute('data-risk-busy','');}
 let dlg=null,dialogKind,dialogId;
 try{
  if(action!=='accept'&&!await brandedRiskConfirmation(intent))return;
  if(!riskDecisionIsCurrent(intent)){toast('Данные карточки изменились. Откройте подтверждение заново.');return;}
  dlg=D.querySelector('#risk-monitor-dialog');dialogKind=dlg?.dataset.riskDialogKind;dialogId=dlg?.dataset.riskDialogId;
  await post('/companies/risk-monitor/'+action,{kind,id,issueFingerprint:fp,confirm:true});await loadRiskMonitor();if(active()&&(mode==='card'||mode==='agent-card'))render();if(dlg?.open){dlg.remove();openRiskDetails(dialogKind,dialogId||undefined);}const latest=riskEntry(kind,id),effective=['suspend','manual-suspend'].includes(action)?riskSuspended(latest):action==='resume'?!riskSuspended(latest)&&riskAvailability==='ready':riskAccepted(latest);if(!effective){toast('Решение сохранено, но актуальная проверка изменилась или недоступна.');}else toast(['suspend','manual-suspend'].includes(action)?'Сотрудничество приостановлено.':action==='resume'?'Приостановка снята.':'Риски приняты. Исходные сведения о проверке сохранены.');
 }catch(e){await loadRiskMonitor();if(active()&&(mode==='card'||mode==='agent-card'))render();if(dlg?.open){dlg.remove();openRiskDetails(dialogKind,dialogId||undefined);}toast('Решение не сохранено: проверка изменилась или доступ недоступен.');}
 finally{riskAcceptBusy=false;for(const b of D.querySelectorAll('[data-risk-busy]')){b.disabled=false;b.removeAttribute('data-risk-busy');}if(riskDialogRefreshDeferred)refreshOpenRiskDialog();if(riskAvailability!=='ready'&&active()&&['list','card','agent-card'].includes(mode))render();}
}
async function loadRiskMonitor(background=false){
 const serial=++riskRequest,revision=riskIdentityRevision,snapshot=new Map(riskIdentities),ready=new Set(riskReadyKinds);riskAvailability='pending';
 riskItems=new Map([...riskItems].filter(([key,item])=>(item.status==='RISK'||riskSuspended(item))&&item.identity===snapshot.get(key)));
 if(active()&&mode==='list')render();let timer;
 try{const r=await Promise.race([read('/companies/risk-monitor'),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('RISK_MONITOR_TIMEOUT')),15000);})]);
  if(serial!==riskRequest||revision!==riskIdentityRevision)return;if(background&&registryNonRiskDialogOpen()){riskRefreshWanted=true;return;}
  const projection=normalizeRiskProjection(r.data);if(projection.availability==='ready'){
   // Only bind evidence to an identity established before this GET. Unknown
   // or changed cards stay pending until their own register and fresh GET.
   const bound=new Map([...riskItems].filter(([key,item])=>!ready.has(item.kind)&&item.identity===snapshot.get(key)));
   for(const [key,item] of projection.items){const identity=snapshot.get(key);if(ready.has(item.kind)&&identity!==undefined&&identity===riskIdentities.get(key))bound.set(key,{...item,identity});}
   riskItems=bound;
   if(ready.has('client')&&ready.has('agent')){const contract=window.RONA_SECTION_EVENTS;if(contract)contract.observe('REGISTRY_RISKS','admin',contract.fingerprint([...bound.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,item])=>[key,item.identity,effectiveRiskStatus(item),riskSuspended(item),item.review?.issueFingerprint||null,item.review?.acceptance?.issueFingerprint||null,(item.findings||[]).map(x=>[x.kind,x.label,x.sourceUrl]),Object.entries(item.review?.checks||{}).map(([category,x])=>[category,x.status,x.reason,x.coverage,x.identityMatch,x.sourceUrl])])));}
   riskScopes=Object.fromEntries(Object.entries(projection.scopes).filter(([kind])=>ready.has(kind)));riskCheckedAt=projection.checkedAt;
  }riskAvailability=projection.availability;
 }catch{if(serial!==riskRequest||revision!==riskIdentityRevision)return;if(background&&registryNonRiskDialogOpen()){riskRefreshWanted=true;return;}riskAvailability='unavailable';}
 finally{clearTimeout(timer);if(serial===riskRequest&&revision===riskIdentityRevision&&(!background||!registryNonRiskDialogOpen())&&active()&&['list','card','agent-card'].includes(mode)){render();refreshOpenRiskDialog();}}
}

const chosen=()=>rows.find(x=>x.client_id===selected);
const matches=()=>rows.filter(x=>[displayName(x),x.legal_name,x.client_id,x.tax_identifier,x.registration_identifier,x.registered_address,x.registration_country,...(x.contracts||[]).map(c=>c.number||c.id),...(x.deals||[]).map(d=>d.id),...(directoryAgents(x).map(a=>a.name))].join(' ').toLowerCase().includes(q.toLowerCase())&&(!state||x.lifecycle_state===state)&&(!agent||directoryAgents(x).some(a=>a.id===agent))&&(!kycFilter||kycState(x)===kycFilter)).sort((a,b)=>riskPriority('client',b.client_id)-riskPriority('client',a.client_id)||(asc?1:-1)*val(a,sort).localeCompare(val(b,sort),sort==='legal_name'?registryLocale():undefined,sort==='legal_name'?{numeric:true,sensitivity:'base',ignorePunctuation:true}:{numeric:true}));
const search=()=>'<label class="find"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg><input type="search" data-cr-search value="'+esc(q)+'" placeholder="'+esc(t('Название, номер, сделка'))+'" aria-label="'+esc(t('Найти компанию'))+'"></label>';
// Current source cabinet mounts only the single opened physical drawer.
let fileMotion=false,activeFileTransition=null,activeFileMotionCleanup=null,motionSerial=0,fileScrollY=0,agentFileScrollY=0;
const registryLocale=()=>window.RONA_LANG?.lang==='en'?'en':window.RONA_LANG?.lang==='zh'?'zh':'ru';
const fileLetter=x=>String(displayName(x)).normalize('NFKC').match(/[\p{L}\p{N}]/u)?.[0].toLocaleUpperCase(registryLocale())||'•';
const openDrawers={client:0,agent:0},drawerBusy={client:false,agent:false},drawerGeneration={client:0,agent:0};
function resetNativeDrawer(kind){drawerGeneration[kind]++;drawerBusy[kind]=false;openDrawers[kind]=0;}
const drawerSize=n=>n<=40?5:n<=240?20:n<=1200?50:Math.ceil(n/240)*10;
const sourceHead=(value,k=1)=>{const v=String(value||'').replace(/[«»"]/g,'').trim();return v?v[0].toLocaleUpperCase(registryLocale())+(k>1?v.slice(1,k).toLocaleLowerCase(registryLocale()):''):'•';};
const drawerGroups=rows=>{const out=[],size=drawerSize(rows.length);for(let i=0;i<rows.length;i+=size)out.push(rows.slice(i,i+size));return out;};
function drawerRange(group,letter,alphabetical){
 if(!alphabetical||!group.length)return '';
 const script=l=>/\p{Script=Cyrillic}/u.test(l)?'cyrl':/\p{Script=Latin}/u.test(l)?'latn':/\p{Script=Han}/u.test(l)?'han':/\p{Script=Arabic}/u.test(l)?'arab':/\p{Script=Greek}/u.test(l)?'grek':/\p{Script=Hebrew}/u.test(l)?'hebr':/\p{N}/u.test(l)?'number':'other';
 const ranges=[];for(const item of group){const initial=letter(item),kind=script(initial),prev=ranges.at(-1);if(prev?.kind===kind)prev.last=initial;else ranges.push({kind,first:initial,last:initial});}
 return ranges.map(({first,last})=>first===last?first:first+'–'+last).join(' · ');
}

const boxChevron='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9.5 6 6 6-6"/></svg>';
const cardChevron='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
function sourcePills(label,links){return '<span class="ln"><small>'+esc(label)+'</small>'+(links.length?links.slice(0,3).map(y=>'<u>'+esc(y.displayName||y.name)+'</u>').join('')+'<u class="n" data-n="'+(links.length-3)+'"'+(links.length>3?'':' hidden')+'>+'+(links.length-3)+'</u>':'<u class="no">'+esc(t('Нет'))+'</u>')+'</span>';}
function drawerMarkup(kind,number,group,ids,letter,alphabetical,contents,on){
 const tone=id=>riskVisualStatus(kind,id),risks=ids.filter(id=>tone(id)==='ACCEPTED'||tone(id)==='RISK').length;
 const range=(alphabetical?drawerRange(group,letter,true):String(group[0]?.client_id||group[0]?.agent_id||'').replace(/^\D+/,'')+' – '+String(group.at(-1)?.client_id||group.at(-1)?.agent_id||'').replace(/^\D+/,''))||'—';
 const label=pwText('Реестр','Register','档案')+' '+String(number).padStart(2,'0');
 return '<button type="button" class="bx'+(on?' on':'')+'" data-registry-toggle data-box="'+kind+':'+(number-1)+'" data-registry-drawer="'+esc(JSON.stringify(ids))+'" aria-expanded="'+String(on)+'" aria-label="'+esc(label+' · '+range)+'"><i class="shn"></i><span class="lab"><b>'+esc(range)+'</b></span><span class="bars" aria-hidden="true">'+ids.map(id=>'<i class="'+(tone(id)==='ACCEPTED'?'am':tone(id)==='RISK'?'er':'')+'"></i>').join('')+'</span><span class="num"><b><s>'+esc(pwText('Реестр','Register','档案'))+' </s>'+String(number).padStart(2,'0')+'</b><small>'+esc(pwText('Карточек: ','Cards: ','档案：')+group.length)+(risks?'<em>'+esc(pwText('риск: ','risk: ','风险：')+risks)+'</em>':'')+'</small></span><span class="hv">'+boxChevron+'</span></button>';
}
function nativeStack(kind,items,id,letter,alphabetical,markup,name){
 const b=drawerGroups(items);if(!b.length)return '<div class="stk" data-stack="'+kind+'"><div class="well"><ul class="cards">'+markup([])+'</ul></div></div>';
 if(openDrawers[kind]>=b.length)openDrawers[kind]=0;
 const o=openDrawers[kind],k=b.length>1&&b[0].length+b.length>24?3:1,head=name?x=>sourceHead(name(x),k):letter,f=b.map((g,i)=>drawerMarkup(kind,i+1,g,g.map(id),head,alphabetical,'',i===o)),well=o<0?'':'<div class="well"><ul class="cards" data-cards="'+kind+'">'+markup(b[o],k)+'</ul></div>';
 return '<div class="stk'+(o<0?' shut':'')+'" data-stack="'+kind+'">'+(b.length>3?well+'<div class="rack'+(b.length>8?' n4':' n2')+'">'+f.join('')+'</div>':f.map((v,i)=>i===o?well+v:v).join(''))+'</div>';
}
function restoreDrawers(root=C()){window.RONA_KARTOTEKA_MOTION?.fit(root);}
function revealDrawer(folder){folder?.scrollIntoView?.({block:'nearest',behavior:'instant'});}
function revealClient(id){if(rows.some(x=>x.client_id===id)&&!matches().some(x=>x.client_id===id)){q=state=agent=kycFilter='';}const i=matches().findIndex(x=>x.client_id===id);if(i>=0)openDrawers.client=Math.floor(i/drawerSize(matches().length));}
function toggleDrawer(button){
 const [kind,raw]=button.dataset.box.split(':'),i=Number(raw),s=button.closest('.stk');if(!s||drawerBusy[kind])return;
 const was=openDrawers[kind],next=was===i?-1:i,generation=++drawerGeneration[kind],key=button.dataset.registryDrawer;let completed=false;window.RONA_KARTOTEKA_MOTION?.clear();
 const put=()=>{if(completed||generation!==drawerGeneration[kind])return;completed=true;drawerBusy[kind]=false;if(!active()||mode!=='list')return;const stack=C().querySelector('[data-stack="'+kind+'"]'),target=[...(stack?.querySelectorAll('[data-registry-toggle]')||[])].find(b=>b.dataset.registryDrawer===key);openDrawers[kind]=next<0?-1:target?Number(target.dataset.box.split(':')[1]):next;render();const n=C().querySelector('[data-stack="'+kind+'"]');if(next>=0&&n&&!matchMedia('(prefers-reduced-motion: reduce)').matches){n.classList.add('coming');const last=n.querySelector('.cards li:last-child');const end=e=>{if(e.animationName==='rise'&&e.target===last){n.classList.remove('coming');n.removeEventListener('animationend',end);}};n.addEventListener('animationend',end);setTimeout(()=>{n.classList.remove('coming');n.removeEventListener('animationend',end);},1800);}C().querySelector('[data-box="'+kind+':'+i+'"]')?.focus({preventScroll:true});};
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||was<0)return put();drawerBusy[kind]=true;const u=s.querySelector('.cards'),top=u?.scrollTop||0,hgt=u?.clientHeight||0;let q=0;if(u)for(const li of u.children){if(li.offsetTop+li.offsetHeight<top||li.offsetTop>top+hgt)continue;li.style.setProperty('--sink-delay',((9-Math.min(q++,9))*.012).toFixed(3)+'s');}s.classList.add('going');requestAnimationFrame(()=>{if(generation!==drawerGeneration[kind])return;const animations=[...(u?.children||[])].flatMap(li=>{getComputedStyle(li).animationName;return (li.getAnimations?.()||[]).filter(a=>a.animationName==='sink');});if(animations.length){Promise.allSettled(animations.map(a=>a.finished)).then(put);setTimeout(put,2500);}else setTimeout(put,430);});
}
function sizeRegistryRails(){if(!active()||mode!=='list')return;window.RONA_KARTOTEKA_MOTION?.sync();}
window.addEventListener('resize',sizeRegistryRails);
const registryRows=(a,k=1)=>{
 if(!a.length)return '<li class="void"><h2>'+esc(t(loaded?(rows.length?'Ничего не нашлось':'Компаний пока нет'):'Загрузка…'))+'</h2><p>'+esc(t(error?'Не удалось загрузить реестр':rows.length?'Измените запрос или снимите фильтры.':'Добавьте новую компанию'))+'</p>'+key(error?'retry':rows.length?'reset':'new',error?'Повторить':rows.length?'Показать всех':'Новая компания',!rows.length&&!error)+'</li>';
 return a.map((x,i)=>'<li class="file-entry" style="--i:'+i+';--d:'+(a.length-1-i)+';--tab:'+(i%5)+';--rise-delay:'+(.04+Math.min(i,9)*.045).toFixed(3)+'s;--born-delay:'+(.25+Math.min(i,9)*.07).toFixed(3)+'s"><button type="button" class="cd filing-card '+stClass(x)+riskCardClass('client',x.client_id)+'" data-company="'+esc(x.client_id)+'" aria-label="'+esc(displayName(x)+' · '+t(status(x)))+'"><i class="tab" aria-hidden="true">'+esc(sourceHead(displayName(x),k))+'</i>'+logoBadge(x)+'<span class="nm"><b>'+plain(displayName(x))+'</b><small><em>'+esc(x.client_id)+'</em>'+plain(x.registration_country)+'<span class="dn">'+esc(t('Сделки'))+': '+activeDeals(x).length+'</span></small></span><span class="cn"><small>'+esc(t('Договор'))+'</small><b>'+plain(contract(x))+'</b></span><span class="ss"><span class="st '+stClass(x)+'"><i class="lamp"></i>'+esc(t(status(x)))+'</span><span class="st '+kycClass(x)+'"><i class="lamp"></i>'+esc(t(kycLabel(x)))+'</span>'+riskCardBadge('client',x.client_id)+'</span>'+sourcePills(t('Агенты'),directoryAgents(x))+'<span class="go">'+cardChevron+'</span></button></li>').join('');
};
function filingDrawers(){return nativeStack('client',matches(),x=>x.client_id,fileLetter,sort==='legal_name',registryRows,displayName);}
function counts(){D.querySelectorAll('.cnt9').forEach(x=>x.textContent=t('Всего компаний: {0}',rows.length)+(q||state||agent||kycFilter?' · '+matches().length:''));}
const hydratedCompanyLogos=new WeakSet();
function logoReady(n){
 const badge=n.parentElement;if(!badge||!n.naturalWidth||!n.naturalHeight)return;
 // Match the matte of opaque, neutral-white company marks instead of using a
 // dark inset or cropping the image. Transparent and coloured marks are left
 // untouched. Sample an already-loaded same-origin image; no extra requests.
 try{
  const c=D.createElement('canvas');c.width=c.height=1;const ctx=c.getContext('2d',{willReadFrequently:true});
  if(ctx){const w=n.naturalWidth,h=n.naturalHeight,points=[[0,0],[w-1,0],[0,h-1],[w-1,h-1],[0,Math.floor(h/2)],[w-1,Math.floor(h/2)]],samples=points.map(([x,y])=>{ctx.clearRect(0,0,1,1);ctx.drawImage(n,x,y,1,1,0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data);});
   if(samples.every(([r,g,b,a])=>a>=250&&Math.min(r,g,b)>=230&&Math.max(r,g,b)-Math.min(r,g,b)<=18)){const channels=[0,1,2].map(i=>Math.round(samples.reduce((sum,p)=>sum+p[i],0)/samples.length));badge.style.setProperty('--company-logo-paper','rgb('+channels.join(',')+')');badge.classList.add('logo-paper');}
  }
 }catch{}badge.classList.add('logo-ready');
}
function hydrateCompanyLogos(root=C()){root?.querySelectorAll('img[data-company-logo]').forEach(n=>{if(hydratedCompanyLogos.has(n))return;hydratedCompanyLogos.add(n);n.addEventListener('error',()=>n.remove(),{once:true});n.addEventListener('load',()=>logoReady(n),{once:true});if(n.complete){if(n.naturalWidth)logoReady(n);else n.remove();}});}
function refreshRows(){const n=C().querySelector('.filing-stage');if(n){n.innerHTML=filingDrawers();restoreDrawers(n);hydrateCompanyLogos(n);listMarkup.delete(n.closest('.filing-reg'));}const reset=L().querySelector('.rs9');if(reset)reset.hidden=!(q||state||agent||kycFilter);counts();}
function stopCardMotion(){
 ++motionSerial;if(activeFileTransition){try{activeFileTransition.skipTransition();}catch{}activeFileTransition=null;}
 activeFileMotionCleanup?.();activeFileMotionCleanup=null;fileMotion=false;
}
function cardMotion(from,update,target,focusTarget=false){
 stopCardMotion();const token=motionSerial;
 let finished=false;const apply=()=>{if(token!==motionSerial||!active())return false;update();finished=true;return true;};
 const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(!from||reduced||typeof D.startViewTransition!=='function'){if(!apply())return;if(!reduced){const n=target();n?.animate?.([{opacity:0,transform:'translateY(12px) scale(.97)'},{opacity:1,transform:'translateY(0) scale(1)'}],{duration:280,easing:'ease-out'});}if(focusTarget)target()?.focus?.({preventScroll:true});return;}
 fileMotion=true;from.style.viewTransitionName='client-file-motion';let to;
 const cleanup=()=>{from.style.viewTransitionName='';if(to)to.style.viewTransitionName='';};activeFileMotionCleanup=cleanup;
 try{const transition=D.startViewTransition(()=>{if(!apply())return;to=target();if(to){to.style.viewTransitionName='client-file-motion';if(focusTarget)to.focus?.({preventScroll:true});}});activeFileTransition=transition;transition.ready?.catch(()=>{});transition.finished.catch(()=>{}).finally(()=>{if(token!==motionSerial)return;cleanup();activeFileMotionCleanup=null;fileMotion=false;activeFileTransition=null;if(focusTarget&&active())to?.focus?.({preventScroll:true});});}
 catch{cleanup();activeFileMotionCleanup=null;fileMotion=false;if(!finished&&apply()&&focusTarget)target()?.focus?.({preventScroll:true});}
}
function openClientCard(id,from){
 const update=()=>{if(['new','edit'].includes(mode)){if(!suspendClientDraft())resetReading();}selected=id;mode='card';render();};
 if(mode==='list'&&from?.classList.contains('filing-card')){fileScrollY=window.scrollY||0;cardMotion(from,update,()=>C().querySelector('.dossier-card'));}else update();
}
function closeClientCard(discard=false){
 const id=selected,from=mode==='card'?C().querySelector('.dossier-card'):null;
 const update=()=>{if(discard||!suspendClientDraft())resetReading();mode='list';error='';const index=matches().findIndex(x=>x.client_id===id);if(index>=0)revealClient(id);render();refreshRiskOnReturn('client');if(from){window.scrollTo(0,fileScrollY);const dest=[...C().querySelectorAll('.filing-card')].find(x=>x.dataset.company===id);if(dest){revealDrawer(dest);const r=dest.getBoundingClientRect();if(r.top<100||r.bottom>innerHeight-100)dest.scrollIntoView({block:'center',behavior:'instant'});}}};
 cardMotion(from,update,()=>Array.from(C().querySelectorAll('.filing-card')).find(x=>x.dataset.company===id),!!from);
}
function agentFolder(id){return Array.from(C().querySelectorAll('.agent-filing .filing-card')).find(x=>x.dataset.arCard===id);}
function openAgentCard(next,from,id){
 const update=()=>{mode=next;render();};
 if(mode==='list'&&next==='agent-card'&&id&&from?.classList?.contains('filing-card')){agentFileScrollY=window.scrollY||0;cardMotion(from,update,()=>C().querySelector('.agent-dossier'));}
 else{stopCardMotion();update();}
}
function closeAgentCard(id){
 const from=mode==='agent-card'?C().querySelector('.agent-dossier'):null;
 const update=()=>{mode='list';if(from&&id)agentUI?.ensureFolderVisible(id);render();refreshRiskOnReturn('agent');if(from){window.scrollTo(0,agentFileScrollY);const dest=agentFolder(id);if(dest){revealDrawer(dest);const r=dest.getBoundingClientRect();if(r.top<100||r.bottom>innerHeight-100)dest.scrollIntoView({block:'center',behavior:'instant'});}}};
 if(from&&id)cardMotion(from,update,()=>agentFolder(id),true);else{stopCardMotion();update();}
}

function filingSortControls(){return '<label class="filing-sort"><span>'+esc(pwText('Сортировка','Sort','排序'))+'</span><span class="srt"><select data-cr-sort-select>'+cols.map(([k,n])=>'<option value="'+esc(k)+'"'+(sort===k?' selected':'')+'>'+esc(n==='Алфавит'?pwText('Алфавит','Alphabet','字母顺序'):t(n))+'</option>').join('')+'</select><button type="button" class="key sq filing-direction'+(asc?'':' dn')+'" data-cr-sort="'+esc(sort)+'" aria-label="'+esc(pwText('Изменить направление сортировки','Reverse sort order','反转排序'))+'">'+'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></span></label><button class="lk9 rs9" data-cr="reset"'+(q||state||agent||kycFilter?'':' hidden')+'>'+esc(t('Снять фильтры'))+'</button>';}
function clientSideRows(){const all=matches();if(q)return all;return drawerGroups(all).find(g=>g.some(x=>x.client_id===selected))||drawerGroups(all)[0]||[];}
function header(){
 const addLabel=suspendedClient?pwText('Продолжить черновик компании','Resume company draft','继续公司草稿'):pwText('Новая компания','New company','新公司');
 const add=mode==='list'?'<button type="button" class="plus" data-cr="new" aria-label="'+esc(addLabel)+'" title="'+esc(addLabel)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>':'';
 const head='<div class="head'+(mode==='list'?' registry-head':'')+'"><span class="badge"><svg viewBox="0 0 24 24" aria-hidden="true">'+window.RONA_ECOSYSTEM_SECTIONS.I.people+'</svg></span><div><h1>'+esc(t('Клиенты'))+'</h1><p class="sub">'+esc(t('Компании, договоры и доступы'))+'</p></div>'+add+'</div>';
 if(mode!=='list')return head+'<div class="bk9">'+key('all','‹ '+t('Весь реестр'))+'<span class="cnt9"></span></div>'+search()+'<ul class="r8s">'+clientSideRows().map(x=>'<li><button class="r8 '+stClass(x)+riskCardClass('client',x.client_id)+'" data-company="'+esc(x.client_id)+'" aria-current="'+(x.client_id===selected)+'">'+logoBadge(x,'s')+'<b>'+esc(displayName(x))+'</b><small>'+esc(x.client_id)+'</small>'+riskSideBadge('client',x.client_id)+'</button></li>').join('')+'</ul>';
 const a=[...new Map(rows.flatMap(x=>directoryAgents(x)).map(a=>[a.id,a])).values()];
 return head+search()+'<div class="flt"><div class="seg">'+[['','Все'],['ACTIVE','Активен'],['DRAFT','Ждёт договор']].map(([v,n])=>'<button data-cr-state="'+v+'" aria-pressed="'+(state===v)+'">'+esc(t(n))+'<i>'+rows.filter(x=>!v||x.lifecycle_state===v).length+'</i></button>').join('')+'</div><h2 class="cap">'+esc(t('Проверка KYC'))+'</h2><ul class="ky">'+[['PASSED','Проверен','ok'],['REVIEW','На проверке','ice'],['NEED','Нужны документы','am'],['EXPIRED','Срок истёк','er']].map(([v,n,k])=>'<li><button class="'+k+'" type="button" data-cr-kyc="'+v+'" aria-pressed="'+(kycFilter===v)+'"'+(v==='EXPIRED'?' disabled':'')+'><i class="lamp"></i><b>'+esc(t(n))+'</b><span>'+rows.filter(x=>kycState(x)===v).length+'</span></button></li>').join('')+'</ul></div><div class="pair"><label><span>'+esc(t('Кто ведёт клиента'))+'</span><select data-cr-agent><option value="">'+esc(t('Все'))+'</option>'+a.map(x=>'<option value="'+esc(x.id)+'"'+(agent===x.id?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label>'+filingSortControls()+'</div>';
}
// A lazy module request must also settle or the form never leaves reading state.
function loadLocalDocumentReader(load,opts={}){
 const signal=opts.signal;
 return new Promise((resolve,reject)=>{
  let done=false,timer;const stop=()=>finish(Error('CANCELLED'));
  const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',stop);error?reject(error):resolve(value);};
  if(signal?.aborted){stop();return;}signal?.addEventListener('abort',stop,{once:true});
  timer=setTimeout(()=>finish(Error('READ_TIMEOUT_READER_MODULE')),45000);
  Promise.resolve().then(load).then(value=>finish(null,value),finish);
 }).then(reader=>{if(signal?.aborted)throw Error('CANCELLED');return reader;});
}
let agentUI=null,agentUIOpening=null;
async function ensureAgentUI(acceptWhen=null){
 if(agentUI)return agentUI;if(agentUIOpening)return agentUIOpening;
 agentUIOpening=(async()=>{
  const mod=await import('./agent-register-ui.js?v=2a82c8fb87847602');
  window.RONA_AGENT_READ=async(files,opts)=>{const reader=await loadLocalDocumentReader(()=>import('./agent-document-reader.js?v=1591128d61866963'),opts);return reader.readClientDocuments(files,{...opts,role:'agent'});};
  agentUI=mod.makeAgentRegister({read,render,companies:()=>rows,drawerMarkup,nativeStack,sourcePills,cardChevron,drawerSize,sourceHead,companyLogoBadge:logoBadge,resetDrawer:resetNativeDrawer,revealDrawerId:(kind,items,id)=>{const index=items.indexOf(id);if(index>=0)openDrawers[kind]=Math.floor(index/drawerSize(items.length));},riskPriority,riskCardClass,riskCardBadge,riskStatusLabel,riskDossierBlock,riskFooterResume,riskHeaderBadge,riskSideBadge,riskSyncIdentities:syncRiskIdentities,riskInvalidateIdentity:invalidateRiskIdentity,riskRegisterFailed,onCards:cards=>registrySnapshot('REGISTRY_AGENTS',cards,'id'),open:openAgentCard,back:closeAgentCard,esc,t,pwText,sharedPasswordFields:passwordFields,sharedBindPasswordFields:bindPasswordFields,sharedDialog:dialog,sharedPost:post,sharedRetirementDialog:retirementDialog,sharedLogoDialog:(card,isCurrent,refresh)=>logoDialog(card,{path:'/agents/cards/'+encodeURIComponent(card.id)+'/logo',isCurrent:()=>active()&&mode==='agent-card'&&isCurrent(),refresh})});
  await agentUI.load(acceptWhen);return agentUI;
 })().catch(()=>{agentUIOpening=null;return null;});
 return agentUIOpening;
}
function agentControls(){return agentUI?.controls()||'<div class="head"><div><h1>'+esc(t('Агенты'))+'</h1><p class="sub">Загрузка реестра…</p></div></div>';}
function agentCabinet(){return agentUI?.cabinet()||'<section class="drw filing-reg agent-filing" data-w="ag"><header><h2>Картотека агентов</h2></header><p>Загрузка…</p></section>';}

function register(){return '<section class="drw filing-reg" data-w="co"><header><h2>'+esc(pwText('Картотека компаний','Company files','公司档案柜'))+'</h2><p class="cnt9"></p></header><div class="filing-stage">'+filingDrawers()+'</div></section>';}
// Canonical card structure taken from approved app.js: header, figures, column blocks b1–b7.
const link=(op,label,enabled=true)=>`<button class="lk9" type="button" data-cr="${esc(op)}" ${enabled?'':'aria-disabled="true"'}>${esc(t(label))}</button>`;
const panel=(cls,title,body,act='')=>`<section class="blk ${cls}"><header><h2>${esc(t(title))}</h2>${act}</header>${body}</section>`;
const records=(names,evidence={})=>`<ul class="docs">${names.map(n=>{const id=kitNames.find(([,label])=>label===n)?.[0],accepted=(evidence?.kit||[]).includes(id),waived=(evidence?.waived||[]).includes(id);return `<li class="${accepted||waived?'ok':'gr'}"><button type="button" aria-disabled="true" data-cr="pending:document"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v4h4"/></svg><b>${esc(t(n))}</b><em>${esc(t(accepted?'Не ждём':waived?'Снят':'Ждём'))}</em></button></li>`;}).join('')}</ul>`;
const fieldsByCard=x=>[
 ['Полное название',x.legal_name],['Страна',x.registration_country],['Регистрационный номер',x.registration_identifier],['Налоговый номер',x.tax_identifier],['Юридический адрес',x.registered_address],
 ['Банк',x.profile?.bank],['Счёт',x.profile?.account],['БИК или SWIFT',x.profile?.bik],['Директор',x.profile?.director],['Телефон',x.profile?.phone,'phone'],['Почта',x.profile?.email,'email'],['Сайт',x.profile?.website,'website']
];
const activeDeals=x=>(x.deals||[]).filter(d=>!['CANCELLED','CANCELED','ANNULLED','CLOSED','COMPLETED','ARCHIVED'].includes(String(d.status||'').toUpperCase()));
const logoInitials=x=>esc(displayName(x).replace(/[«»"']/g,'').split(/[\s-]+/).filter(w=>/^\p{L}/u.test(w)).slice(0,2).map(w=>w[0]).join('').toUpperCase());
function logoBadge(x,size=''){return `<span class="mono company-logo${size?' '+esc(size):''}" aria-hidden="true" title="${esc(x.profile?.logoSourceReference||'')}"><span>${logoInitials(x)}</span>${x.profile?.logoAvailable===true?`<img data-company-logo src="/portal/admin-authority/companies/${encodeURIComponent(x.client_id)}/logo" alt="">`:''}</span>`;}
function logoDialog(x,scope=null){if(!x)return;let sourceCanvas=null,crop=null,preview=null,epoch=0;
 const stillCurrent=scope?.isCurrent||(()=>chosen()?.client_id===x.client_id),logoPath=scope?.path||('/companies/'+encodeURIComponent(x.client_id)+'/logo'),refreshLogo=scope?.refresh||(()=>load(true));
 const dlg=dialog('Логотип компании',`<p class="sub">${esc(t('Выберите только логотип этой компании. Не используйте логотип RONA, банка, печать или подпись.'))}</p><label><span>${esc(t('Источник логотипа'))}</span><select name="sourceKind" required><option value="COMPANY_DOCUMENT">${esc(t('Документ компании'))}</option><option value="OFFICIAL_WEBSITE">${esc(t('Официальный сайт'))}</option><option value="COMPANY_SUPPLIED">${esc(t('Предоставлен компанией'))}</option></select></label><label><span>${esc(t('Ссылка на источник или название документа'))}</span><input name="sourceReference" maxlength="500" required></label><label><span>${esc(t('Изображение или PDF (первая страница)'))}</span><input name="file" type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf" required></label><p class="sub">${esc(t('Для PDF выделите прямоугольником только знак компании. Документ обрабатывается локально, передаётся только подтверждённый фрагмент.'))}</p><canvas class="logo-candidate" hidden></canvas><img class="logo-preview" alt="" hidden><label class="attest-switch"><input name="confirmed" type="checkbox" required><i aria-hidden="true"></i><span>${esc(t('Подтверждаю принадлежность логотипа компании и достоверность источника.'))}</span></label>`,async f=>{if(!preview||!f.get('confirmed')||!stillCurrent())throw Error('LOGO_CONFIRMATION_REQUIRED');const ref=String(f.get('sourceReference')||'').trim();if(!ref)throw Error('LOGO_SOURCE_REQUIRED');await read(logoPath,{png:preview,sourceKind:String(f.get('sourceKind')),sourceReference:ref,confirmed:true});await refreshLogo();},'Сохранить логотип');
 const form=dlg.querySelector('form'),file=form.querySelector('[name=file]'),can=dlg.querySelector('canvas'),img=dlg.querySelector('.logo-preview'),confirm=form.querySelector('[name=confirmed]'),err=dlg.querySelector('.err');
 const domain=String(x.profile?.email||'').split('@').pop().trim().toLowerCase();if(/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(domain)&&!/(gmail\.com|mail\.ru|yandex\.ru|outlook\.com|hotmail\.com|qq\.com)$/.test(domain)){const a=D.createElement('a');a.textContent=t('Проверить возможный официальный сайт')+' · '+domain;a.href='https://'+domain;a.target='_blank';a.rel='noopener noreferrer';form.prepend(a);}
 const reset=()=>{preview=null;crop=null;sourceCanvas=null;img.hidden=true;img.removeAttribute('src');can.hidden=true;confirm.checked=false;err.textContent='';};
 const finish=(src,r)=>{if(!r||r.w<3||r.h<3)throw Error('LOGO_CROP_REQUIRED');const c=D.createElement('canvas'),scale=Math.min(1,512/Math.max(r.w,r.h));c.width=Math.max(1,Math.round(r.w*scale));c.height=Math.max(1,Math.round(r.h*scale));c.getContext('2d').drawImage(src,r.x,r.y,r.w,r.h,0,0,c.width,c.height);let url=c.toDataURL('image/png');while(url.length>349528&&Math.min(c.width,c.height)>24){const smaller=D.createElement('canvas');smaller.width=Math.max(1,Math.floor(c.width*.8));smaller.height=Math.max(1,Math.floor(c.height*.8));smaller.getContext('2d').drawImage(c,0,0,smaller.width,smaller.height);c.width=smaller.width;c.height=smaller.height;c.getContext('2d').drawImage(smaller,0,0);url=c.toDataURL('image/png');}if(url.length>349528)throw Error('LOGO_TOO_LARGE');preview=url.split(',')[1];img.src=url;img.hidden=false;confirm.checked=false;};
 file.addEventListener('change',async()=>{const run=++epoch;reset();try{const f=file.files?.[0];if(!f||f.size>40*1024*1024)throw Error('LOGO_FILE_TOO_LARGE');const pdf=f.type==='application/pdf'||/\.pdf$/i.test(f.name);if(pdf){const bytes=new Uint8Array(await f.arrayBuffer());if(String.fromCharCode(...bytes.slice(0,5))!=='%PDF-')throw Error('INVALID_PDF');const p=await import(new URL('./ocr/pdf.min.mjs',ASSET_BASE).href);p.GlobalWorkerOptions.workerSrc=new URL('./ocr/pdf.worker.min.mjs',ASSET_BASE).href;const task=p.getDocument({data:bytes,isEvalSupported:false,cMapUrl:new URL('./ocr/cmaps/',ASSET_BASE).href,cMapPacked:true,standardFontDataUrl:new URL('./ocr/standard_fonts/',ASSET_BASE).href});let doc;try{doc=await task.promise;const page=await doc.getPage(1),vp0=page.getViewport({scale:1}),vp=page.getViewport({scale:Math.min(2,1800/Math.max(vp0.width,vp0.height))});const c=D.createElement('canvas');c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;if(run!==epoch||!dlg.isConnected)return;sourceCanvas=c;can.width=c.width;can.height=c.height;can.getContext('2d').drawImage(c,0,0);can.hidden=false;form.querySelector('[name=sourceKind]').value='COMPANY_DOCUMENT';form.querySelector('[name=sourceReference]').value=f.name+' · page 1';}finally{await task.destroy().catch(()=>{});}}else{if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>5*1024*1024)throw Error('INVALID_LOGO_IMAGE');const bitmap=await createImageBitmap(f);try{if(run===epoch&&dlg.isConnected)finish(bitmap,{x:0,y:0,w:bitmap.width,h:bitmap.height});}finally{bitmap.close()}}}catch(e){if(run===epoch)err.textContent=String(e.message||e)}});
 let start=null;const pt=e=>{const r=can.getBoundingClientRect();return [Math.max(0,Math.min(can.width,(e.clientX-r.left)*can.width/r.width)),Math.max(0,Math.min(can.height,(e.clientY-r.top)*can.height/r.height))]};can.addEventListener('pointerdown',e=>{if(sourceCanvas){start=pt(e);can.setPointerCapture(e.pointerId);}});can.addEventListener('pointerup',e=>{if(!start||!sourceCanvas)return;const end=pt(e);crop={x:Math.floor(Math.min(start[0],end[0])),y:Math.floor(Math.min(start[1],end[1])),w:Math.floor(Math.abs(start[0]-end[0])),h:Math.floor(Math.abs(start[1]-end[1]))};start=null;try{finish(sourceCanvas,crop);const g=can.getContext('2d');g.drawImage(sourceCanvas,0,0);g.strokeStyle='#ff3030';g.lineWidth=3;g.strokeRect(crop.x,crop.y,crop.w,crop.h);}catch(e){err.textContent=String(e.message||e)}});
 dlg.addEventListener('close',()=>{epoch++;reset();},{once:true});
}
function contactValue(x,v,field){
 const src=x.profile?.publicContactProvenance?.[field], title=src?.source_url||src?.sourceUrl||'';
 const attr=title?' title="'+esc(t('Источник публичных контактов')+': '+title)+'"':'';
 if(field==='website'&&typeof v==='string'){try{const u=new URL(v);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)return '<a href="'+esc(u.href)+'" target="_blank" rel="noopener noreferrer"'+attr+'>'+plain(v)+'</a>';}catch{}}
 if(field==='email'&&typeof v==='string'){
  const address=v.trim();
  // A single, literal address only; never inject mailto headers or recipients.
  const parts=address.match(/^([A-Za-z0-9._+!'$&*=^{}|~-]+)@([A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+)$/);
  if(parts&&parts[1].length<=64&&address.length<=254&&!parts[1].startsWith('.')&&!parts[1].endsWith('.')&&!parts[1].includes('..'))return '<a href="mailto:'+esc(encodeURIComponent(parts[1])+'@'+parts[2])+'"'+attr+'>'+plain(v)+'</a>';
 }
 return attr?'<span'+attr+'>'+plain(v)+'</span>':plain(v);
}
function historyLabel(action){
 const labels={
 ADMIN_COMPANY_DRAFT_CREATED:'Создана карточка компании',
 ADMIN_COMPANY_RESTORED_IN_NEW_REGISTER:'Создана карточка компании',
 ADMIN_COMPANY_CREATED:'Создана карточка компании',
 ADMIN_COMPANY_PROFILE_UPDATED:'Изменены сведения о компании',
 ADMIN_COMPANY_LOGO_CONFIRMED:'Обновлён логотип',
 ADMIN_COMPANY_ACCESS_REVOKED:'Закрыт доступ пользователя'
 };
 return labels[action]||pwText('Обновлены данные компании','Company details updated','公司资料已更新');
}
function card(x){
 if(!x)return register();
 const name=displayName(x);
 const facts=`<dl class="facts">${fieldsByCard(x).map(([label,v,field])=>`${['Банк','Директор'].includes(label)?'<hr>':''}<div${v==null||v===''?' class="nil"':''}><dt>${esc(t(label))}</dt><dd>${contactValue(x,v,field)}</dd></div>`).join('')}</dl>`;
 const info=records(['Свидетельство о регистрации','Устав','Карточка реквизитов'],x.profile?.evidence);
 const approved=kycPassed(x),ring=`<div class="ring ${approved?'ok':'gr'}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28"/><circle cx="32" cy="32" r="28" pathLength="100"/><path d="${approved?'m21 33 8 8 15-17':'M24 32h16'}" pathLength="100"/></svg><div><strong>${esc(t(approved?'KYC пройден':'Статус не подтверждён'))}</strong><span>${esc(t(approved?'Подтверждён администратором':'Формальная проверка не проведена'))}</span></div></div>`;
 const kyc=ring+records(['Анкета KYC','Подтверждение полномочий директора','Паспорт директора','Сведения о владельцах','Финансовый отчёт'],x.profile?.evidence);
 const users=`<ul class="us9">${(x.users||[]).map((u,i)=>`<li class="ok"><i class="lamp"></i><b>${plain(u.name)}</b><em>${plain(u.status)}</em><small>${plain(u.login)}</small><p>${link('revoke-access:'+i,'Закрыть доступ')}${link('password:'+i,'Сменить пароль')}</p></li>`).join('')||`<li class="gr"><i class="lamp"></i><b>${esc(t('Пользователей пока нет'))}</b></li>`}</ul>`;
 const contracts=(x.contracts||[]).length?`<ul class="us9">${x.contracts.map((c,i)=>`<li class="${c.signed?'ok':'am'}"><i class="lamp"></i><b>${plain(c.number||c.id)}</b><em>${esc(t(c.signed?'Подписан':c.status))}</em><small>${esc(t('PDF с подписями:'))} ${esc(t(c.signed?'загружен':'нет файла'))}</small><p>${c.signed?link('download:'+i,'Скачать PDF'):link('attach:'+i,'Прикрепить PDF')}</p></li>`).join('')}</ul>`:`<p class="sub">${esc(t('Договоров пока нет.'))}</p>`;
 const assigned=directoryAgents(x);const ag=assigned.length?'<ul class="ti">'+assigned.map(a=>{const title=a.displayName||a.name,p=a.percent==null||a.percent===''||!Number.isFinite(Number(a.percent))?null:Number(a.percent),initial=String(title||'').replace(/[«»"]/g,'').trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]||'').join('').toUpperCase()||'—',inner='<span class="mono s">'+esc(initial)+'</span><b>'+plain(title)+'</b><em>'+plain(p==null?'—':a.percent+'%')+'</em><small>'+plain(a.id)+'</small>'+(p==null?'':'<i style="--p:'+Math.min(100,Math.max(0,p))+'"></i>');return '<li>'+(a.directory&&a.cardId?'<button type="button" data-ar-card="'+esc(a.cardId)+'" title="'+esc(a.name)+'">'+inner+'</button>':a.directory?'<div class="tie-static">'+inner+'</div>':'<div class="tie-static">'+inner+'<button class="lk9" data-go="bonus">'+esc(t('Вознаграждение'))+'</button></div>')+'</li>';}).join('')+'</ul>'+`<p class="sub">${esc(pwText('Связь задаётся в картотеке агентов. Вознаграждение рассчитывается отдельно по сделке.','Relationship is set in agent files. Rewards are calculated separately for each deal.','关系在代理档案中设置。报酬按交易单独计算。'))}</p>`:`<p class="sub">${esc(t('Агенты не назначены.'))}</p>`;

 const dealList=(x.applications||[]).length||(x.deals||[]).length?`<ul class="us9 ln">${(x.applications||[]).map(a=>`<li class="ice"><button data-go="apps"><i class="lamp"></i><b>${plain(a.id)}</b><em>${plain(a.status)}</em></button></li>`).join('')}${(x.deals||[]).map(d=>`<li class="${activeDeals(x).includes(d)?'ok':'gr'}"><button data-go="deals"><i class="lamp"></i><b>${plain(d.id)}</b><em>${plain(d.status)}</em></button></li>`).join('')}</ul>`:`<p class="sub">${esc(t('Заявок и сделок пока нет.'))}</p>`;
 const figs=`<div class="figs"><div><b>${activeDeals(x).length}</b><span>${esc(t('Сделки в работе'))}</span></div><div class="nil"><b>—</b><span>${esc(t('Тонны по сделкам'))}</span></div><div class="nil"><b>—</b><span>${esc(t('Получено'))}</span></div><div class="nil"><b>—</b><span>${esc(t('Ещё ждём'))}</span></div></div>`;
 return `<article class="dos dossier-card${riskCardClass('client',x.client_id)}" data-w="co"><span class="tab dossier-tab-mark" aria-hidden="true">${esc(fileLetter(x))}</span><div class="scr"><header class="dh">${logoBadge(x)}<div><h1>${plain(name)}</h1><p class="${stClass(x)}"><i class="lamp"></i><em>${esc(t(status(x)))}</em><span>${plain(x.client_id)}</span><span>${plain(x.registration_country)}</span>${riskHeaderBadge('client',x.client_id)}</p></div><div class="keys">${key('logo','Логотип')}${key('edit','Изменить')}${key('enter','Кабинет клиента',true)}</div></header>${figs}${riskDossierBlock('client',x.client_id)}<div class="blks">
 <div>${panel('b1','Сведения и реквизиты',facts+info)}</div>
 <div>${panel('b2','Проверка KYC',kyc,link('kyc-check','Проверка KYC'))}${panel('b6','Доступ в кабинет',users,'<div class="access-actions">'+link('new-user','Новый пользователь')+link('existing-user',pwText('Существующий пользователь','Existing user','现有用户'))+'</div>')}</div>
 <div>${panel('b3','Договоры',contracts,link('new-contract','Новый договор'))}${panel('b4','Агент',ag)}${panel('b5','Заявки и сделки',dealList)}${panel('b7','История',`<ul class="log9">${(x.history||[]).slice(0,4).map(h=>`<li><time>${esc(new Date(h.at).toLocaleDateString(RONA_LANG.lang==='zh'?'zh-CN':RONA_LANG.lang))}</time><span>${esc(t(historyLabel(h.action)))}</span></li>`).join('')||`<li><span>—</span><span>${esc(t('Нет записей'))}</span></li>`}</ul>`)}</div></div></div><footer class="front low counterparty-card-footer"><i class="shn"></i><span class="lab"><b>${plain(x.client_id)}</b></span><span class="acts9">${riskFooterResume('client',x.client_id)}<button type="button" class="key counterparty-delete" data-cr="delete-counterparty">${esc(pwText('Удалить контрагента','Delete counterparty','删除交易对手'))}</button></span></footer></article>`;
}


const fields=[
 ['Компания',[['shortName','Название',320,false],['legalName','Полное название',320,true],['registrationCountry','Страна регистрации',80,true],['registrationIdentifier','Регистрационный номер',100,false],['taxIdentifier','Налоговый номер',80,false],['registeredAddress','Юридический адрес',500,false]]],
 ['Банк',[['bank','Банк',320,false],['account','Счёт',120,false],['bik','БИК или SWIFT',120,false]]],
 ['Контакты',[['director','Директор',320,false],['phone','Телефон',120,false],['email','Почта',320,false],['website','Сайт',500,false]]],
 ['Работа с RONA',[]]
];
const fieldHTML=([n,l,max,req])=>'<label class="fd'+(way==='docs'&&fieldEvidence[n]&&(mode!=='edit'||selectedFiles.length||externalComplete||fieldEvidence[n].conflict)?(fieldEvidence[n].conflict?' am':fieldEvidence[n].manual?' ice':fieldEvidence[n].sure?' ok':' am'):'')+'" data-fd="'+esc(n)+'"><span>'+esc(t(l))+(noteFor(n)?'<em>'+noteFor(n)+'</em>':'')+'</span><textarea rows="1" name="'+n+'" maxlength="'+max+'"'+(req?' required':'')+' autocomplete="off">'+esc(draft[n]||'')+'</textarea>'+(way==='docs'&&fieldEvidence[n]?.conflict?'<select data-candidate-field="'+esc(n)+'"><option value="">'+esc(t('Выберите подтверждённое значение'))+'</option>'+fieldEvidence[n].candidates.map((o,i)=>'<option value="'+i+'">'+esc(o.v+(o.externalLabel?' · '+o.externalLabel:''))+'</option>').join('')+'</select>':'')+'</label>';
function fitFields(){for(const el of C().querySelectorAll('.fd textarea'))el.style.removeProperty('height');}
window.addEventListener('resize',()=>{if(active()&&(mode==='new'||mode==='edit'))fitFields();});


const kitNames=[['cert','Свидетельство о регистрации'],['law','Устав'],['bank','Карточка реквизитов'],['form','Анкета KYC'],['authority','Подтверждение полномочий директора'],['pass','Паспорт директора'],['owners','Сведения о владельцах'],['fin','Финансовый отчёт'],['con','Подписанный договор']];
const kitStatus=()=>kitNames.map(([id,n])=>`<li class="${kitAccepted.has(id)||kitWaived.has(id)?'ok':'gr'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v4h4"/></svg><b>${esc(t(n))}</b><em>${esc(t(kitAccepted.has(id)?'Не ждём':kitWaived.has(id)?'Снят':'Ждём'))}</em></li>`).join('');
function kitPanel(){return `<div class="kit"><label class="zone"><input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx" data-kit><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M7.500 9.500 12 5l4.500 4.500M4 15v4.500h16V15"/></svg><b>${esc(t('Перетащите файлы сюда'))}</b><span>${esc(selectedFiles.length?t('Выбрано файлов: {0}',selectedFiles.length):t('или нажмите, чтобы выбрать'))}</span></label><ul class="slots">${kitStatus()}</ul>${readUiState==='failed'?`<div class="form"><label><span>${esc(t('Язык распознавания'))}</span><select data-ocr-lang>${[['eng+rus+uzb+ara+chi_sim','Все 5 языков / All 5 languages'],['rus+eng','Русский / English'],['uzb+rus+eng','O‘zbek / Русский / English'],['ara+eng','العربية / English'],['chi_sim+eng','中文 / English']].map(([v,n])=>`<option value="${v}"${v===ocrLang?' selected':''}>${esc(n)}</option>`).join('')}</select></label></div>`:''}<p class="sub" data-ocr-status role="status">${esc(readState||t('Выберите документ: распознавание начнётся автоматически.'))}</p><div class="keys">${selectedFiles.length?(readControl?key('ocr-cancel','Отменить распознавание'):(readUiState==='failed'?key('ocr-retry','Повторить распознавание')+key('ocr-local','Распознать на компьютере'):'')):''}${key('external-check',pwText('Сверить с внешними источниками','Check external sources','核对外部来源')).replace('<button','<button'+(externalBusy||busy?' disabled':''))}</div><p class="sub" data-external-state role="status">${esc(externalState)}</p></div>`;}
function resetReading(){externalRun++;externalState='';externalBusy=false;externalComplete=false;externalAutoKey='';readControl?.abort();readRun++;readControl=null;readJob=null;selectedFiles=[];readState='';readUiState='idle';docResult=null;fieldEvidence={};manualFields=new Set();kitAccepted=new Set();kitWaived=new Set();recognizedContract=null;recognizedContractMetadata=null;recognizedContractChoices=[];contractConfirmed=false;}
function noteFor(n){const o=fieldEvidence[n];if(!o||way!=='docs'||(mode==='edit'&&!selectedFiles.length&&!externalComplete&&!o.conflict))return '';return o.conflict?esc(t('Несколько значений — проверьте')):o.method==='external'&&(o.externalLabel||o.sourceUrl)?esc('Источник: '+(o.externalLabel||o.sourceUrl)):!o.sure&&!o.manual?esc(t('Проверьте')):'';}
function statusText(s){readState=s;const n=C().querySelector('[data-ocr-status]');if(n)n.textContent=s;}
window.RONA_CLIENT_READ=async(files,opts)=>{const reader=await loadLocalDocumentReader(()=>import('./client-document-reader.js?v=3c2c05c565f463a4'),opts);return reader.readClientDocuments(files,opts);};
function cancelDocumentRead(){if(readControl){readControl.abort();readControl=null;readJob=null;readRun++;readUiState='cancelled';statusText('Распознавание отменено. Можно заполнить сведения вручную.');render();}}
function applyClientReadResult(r,currentFiles,ai){
  docResult=r;let filled=0;
  if(r.contractNumberConflict){if(!contractConfirmed){recognizedContract=null;recognizedContractMetadata=null;recognizedContractChoices=[];}}
  else if(r.contractNumber?.v&&(r.source!=='ai'||r.contractNumber.sure)&&!contractConfirmed){
   const next=r.contractNumber,prior=recognizedContractMetadata;
   if(prior&&!ai.sameValue(prior.v,next.v)){
    recognizedContractChoices=[prior,next];recognizedContract=null;
   }else{
    recognizedContractChoices=[];if(!prior||/\.pdf$/i.test(next.from)||!/\.pdf$/i.test(prior.from))recognizedContractMetadata=next;
    const file=currentFiles.find(x=>x.name===recognizedContractMetadata.from&&/\.pdf$/i.test(x.name));
    if(file){if(!recognizedContract)filled++;recognizedContract={file,number:recognizedContractMetadata.v};}
   }
  }
  for(const [field,o] of Object.entries(r.fields||{})){
   if(manualFields.has(field)){if(r.source!=='ai')fieldEvidence[field]={...o,manual:true};continue;}
   if(r.source==='ai'){if(!manualFields.has(field)&&draft[field]&&fieldEvidence[field]?.method==='local-preview'&&ai.sameValue(draft[field],o.v)){fieldEvidence[field]=o;continue;}const m=ai.mergeAiField(draft[field],[o],{manual:manualFields.has(field)});if(m.value){draft[field]=m.value.v;filled++;fieldEvidence[field]=m.value;}else if(m.choices)fieldEvidence[field]={conflict:true,candidates:m.choices,method:'ai',from:m.choices.map(x=>x.from).filter(Boolean).join(', ')};}else{draft[field]=o.v;filled++;fieldEvidence[field]=o;}
  }
  for(const [field,items] of Object.entries(r.conflicts||{})){
   if(manualFields.has(field))continue;
   const options=r.source==='ai'?ai.mergeAiField(draft[field],items,{manual:manualFields.has(field)}).choices:items;if(options)fieldEvidence[field]={conflict:true,method:r.source==='ai'?'ai':undefined,from:options.map(x=>x.from).filter((v,i,a)=>a.indexOf(v)===i).join(', '),candidates:options};
  }
  for(const id of r.kit||[]){kitAccepted.add(id);kitWaived.delete(id);}
  if(!draft.shortName&&!manualFields.has('shortName')&&draft.legalName&&!r.conflicts?.legalName&&!r.conflicts?.shortName){draft.shortName=compactCompanyName(draft.legalName);fieldEvidence.shortName={...(fieldEvidence.legalName||{}),derived:true};}
  const c=Object.keys(r.fields||{}).length+(r.contractNumber?1:0),conf=Object.keys(r.conflicts||{}).length+(r.contractNumberConflict||recognizedContractChoices.length?1:0);
  readUiState=c||conf?'done':'failed';if(r.failures?.length)readUiState='failed';
  const timed=r.failures?.some(f=>/^(READ_TIMEOUT_|OCR_ENGINE_)/.test(f.code||''));
  statusText((c||conf?'Распознавание завершено. ':'Не удалось извлечь реквизиты. ')+t('Извлечено полей: {0}',c)+' · Заполнено автоматически: '+filled+(conf?' · '+t('Требуют проверки: {0}',conf):'')+(r.failures?.length?' · '+t('Не прочитано полностью: {0}',r.failures.length):'')+'. '+(timed?'Модуль чтения не ответил вовремя. Повторите распознавание или заполните непрочитанные поля вручную. ':'' )+t('Проверьте перед сохранением.'));
  render();
}
function applyClientPreview(job){
 if(readJob!==job||readControl!==job.controller||job.done||job.previewApplied||job.controller.signal.aborted||!job.preview)return;
 job.previewApplied=true;const r=job.preview;
 if(!r.fields?.legalName?.sure||r.conflicts?.legalName)return;
 let filled=0;
 for(const [k,v] of Object.entries(r.fields||{})){
  if(v.sure!==true||r.conflicts?.[k]||draft[k]||manualFields.has(k))continue;
  draft[k]=v.v;fieldEvidence[k]={...v,method:'local-preview'};filled++;
 }
 if(!contractConfirmed&&!recognizedContractMetadata&&r.contractNumber?.sure&&!r.contractNumberConflict){
  recognizedContractMetadata={...r.contractNumber,method:'local-preview'};filled++;
  const file=job.files.find(x=>x.name===r.contractNumber.from&&/\.pdf$/i.test(x.name));
  if(file&&!recognizedContract)recognizedContract={file,number:r.contractNumber.v};
 }
 if(filled){job.previewCount=filled;statusText(job.notice+' · Предварительно заполнено: '+filled);render();}
}
function settleClientRead(job){
 if(readJob!==job||readControl!==job.controller||!job.done||job.controller.signal.aborted)return;
 try{if(job.error)throw job.error;applyClientReadResult(job.result,job.files,job.ai);}
 catch(e){readUiState='failed';statusText(!job.localOnly&&e?.message==='AI_FILES_LIMIT'?'Лео принимает до 8 файлов общим объёмом до 25 МБ. Используйте резервное распознавание или меньший комплект.':!job.localOnly?'Фоновое распознавание не завершилось. Повторите запрос или заполните вручную.':/^READ_TIMEOUT_|OCR_ENGINE_/.test(e?.message||'')?'Модуль чтения не ответил вовремя. Повторите или заполните вручную.':t('Не удалось прочитать документы. Повторите или введите сведения вручную.'));}
 readControl=null;readJob=null;if(externalAutoKey&&externalAutoKey!==JSON.stringify([draft.legalName,draft.registrationCountry,draft.taxIdentifier||'',draft.registrationIdentifier||''])){externalAutoKey='';externalRun++;externalBusy=false;externalComplete=false;externalState='Реквизиты изменились. Выполните сверку заново.';}render();
 const r=docResult,identityConfirmed=k=>!!draft[k]&&(manualFields.has(k)||fieldEvidence[k]?.sure===true&&fieldEvidence[k]?.method!=='local-preview');if(r&&identityConfirmed('legalName')&&identityConfirmed('registrationCountry')&&(identityConfirmed('taxIdentifier')||identityConfirmed('registrationIdentifier'))&&!['legalName','registrationCountry','taxIdentifier','registrationIdentifier'].some(k=>r.conflicts?.[k]||fieldEvidence[k]?.conflict)){const autoKey=JSON.stringify([draft.legalName,draft.registrationCountry,draft.taxIdentifier||'',draft.registrationIdentifier||'']);if(autoKey!==externalAutoKey){externalAutoKey=autoKey;void checkExternal();}}
}
async function startDocumentRead(localOnly=false){
 if(!selectedFiles.length)return;
 if(suspendedClient){statusText('Есть сохранённый черновик с документами. Сначала завершите его из реестра.');return;}
 readControl?.abort();const controller=new AbortController();readRun++;readControl=controller;
 const job={controller,files:[...selectedFiles],localOnly,done:false,result:null,error:null,ai:null,notice:localOnly?t('Читаем документы…'):'Готовим защищённую передачу Лео…'};
 readJob=job;docResult=null;readUiState='pending';statusText(job.notice);render();
 const current=()=>readJob===job&&readControl===controller&&!controller.signal.aborted;
 const progress=p=>{if(controller.signal.aborted)return;job.notice=typeof p==='string'?p:t(p.phase==='loading-ocr'?'Загрузка распознавания…':'Читаем документы…')+(Number.isFinite(p.percent)?' '+p.percent+'%':'');if(current())statusText(job.notice+(job.previewCount?' · Предварительно заполнено: '+job.previewCount:''));};
 try{
  job.ai=await loadLocalDocumentReader(()=>import('./document-ai-reader.mjs?v=62f2937f61a60ef9'),{signal:controller.signal});
  if(!localOnly){const eligible=job.ai.eligibleTextPreviewFiles(job.files);if(eligible.length)void Promise.resolve().then(()=>window.RONA_CLIENT_READ(eligible,{signal:controller.signal,lang:ocrLang,fastTextOnly:true})).then(r=>{if(!controller.signal.aborted){job.preview=r;if(current())applyClientPreview(job);}}).catch(()=>{});}

  job.result=!localOnly?await job.ai.readAiDocuments(job.files,{kind:'client',signal:controller.signal,progress}):await window.RONA_CLIENT_READ(job.files,{lang:ocrLang,signal:controller.signal,progress});
 }catch(e){job.error=e;}
 finally{job.done=true;if(current())settleClientRead(job);}
}
function suspendClientDraft(){
 if(!['new','edit'].includes(mode)||!selectedFiles.length||busy||suspendedClient)return false;
 // In-memory original draft, including its already selected File references.
 // Never write a document/request identifier/PII to local or session storage.
 suspendedClient={mode,selected,draft,way,selectedFiles,readControl,readJob,readState,readUiState,docResult,fieldEvidence,manualFields,kitAccepted,kitWaived,recognizedContract,recognizedContractMetadata,recognizedContractChoices,contractConfirmed,externalState,externalComplete,externalAutoKey,ocrLang,error};
 readControl=null;readJob=null;resetReading();draft={};return true;
}
function resumeClientDraft(){
 const held=suspendedClient;suspendedClient=null;resetReading();
 if(held){({mode,selected,draft,way,selectedFiles,readControl,readJob,readState,readUiState,docResult,fieldEvidence,manualFields,kitAccepted,kitWaived,recognizedContract,recognizedContractMetadata,recognizedContractChoices,contractConfirmed,externalState,externalComplete,externalAutoKey,ocrLang,error}=held);if(readJob?.notice)readState=readJob.notice;}
 else{selected='';mode='new';draft={};way='hand';error='';}
 render();if(readJob?.done)settleClientRead(readJob);else if(readJob?.preview)applyClientPreview(readJob);
}

function syncClientExternalButton(){if(mode==='new'||mode==='edit'){const button=C().querySelector('[data-cr="external-check"]');if(button){button.hidden=false;button.disabled=externalBusy||busy;}}}
function externalStatus(v){externalState=v;const n=C().querySelector('[data-external-state]');if(n)n.textContent=v;syncClientExternalButton();}
const externalFieldNames=new Set(['registrationIdentifier','taxIdentifier','registrationCountry','legalName','registeredAddress','website','phone','email']);
const compareExternal=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
function mergeExternalResult(result){
 let filled=0,conflicts=0;
 for(const [field,items] of Object.entries(result.fields||{})){
  if(!externalFieldNames.has(field)||!Array.isArray(items))continue;
  const candidates=items.slice(0,5).filter(i=>typeof i?.v==='string'&&i.v.trim()&&i.v.length<=500&&/^https:\/\//i.test(String(i.sourceUrl||''))&&['VERIFIED','CANDIDATE'].includes(i.confidence)).map(i=>({v:i.v.trim(),from:i.sourceUrl,locator:i.sourceLabel||'',sourceUrl:i.sourceUrl,externalLabel:String(i.sourceLabel||'').slice(0,85),sure:i.confidence==='VERIFIED',method:'external'}));
  const distinct=[...new Map(candidates.map(o=>[compareExternal(o.v),o])).values()];
  if(!distinct.length)continue;
  const previous=draft[field]||'', prior=fieldEvidence[field]?.candidates||[];
  if(previous&&distinct.every(o=>compareExternal(o.v)===compareExternal(previous)))continue;
  if(manualFields.has(field)&&!previous)continue;
  if(!manualFields.has(field)&&!previous&&!prior.length&&distinct.length===1&&distinct[0].sure){draft[field]=distinct[0].v;fieldEvidence[field]=distinct[0];filled++;continue;}
  const options=[...(previous?[{v:previous,from:fieldEvidence[field]?.from||'',locator:fieldEvidence[field]?.locator||'',sure:!!fieldEvidence[field]?.sure,externalLabel:pwText('Текущее значение','Current value','当前值')}]:[]),...prior,...distinct];
  const unique=[...new Map(options.map(o=>[compareExternal(o.v),o])).values()];
  fieldEvidence[field]={conflict:true,candidates:unique.slice(0,8),from:'',manual:false};conflicts++;
 }
 render();
 externalStatus(pwText('Сверка завершена. Заполнено: ','Check completed. Filled: ','核对完成，补全：')+filled+pwText(' · На выбор: ',' · Choose: ',' · 待选择：')+conflicts+(result.logo?.sourceUrl?pwText(' · Найден официальный логотип.',' · Official logo found.',' · 已找到官方标识。'):'')+(result.note?' · '+String(result.note).slice(0,200):''));
}
async function checkExternal(){
 if(externalBusy)return;
 if(busy){externalStatus(pwText('Дождитесь завершения сохранения.','Wait for saving to finish.','请等待保存完成。'));return;}
 if(!String(draft.legalName||'').trim()||!String(draft.registrationCountry||'').trim()){externalStatus(pwText('Сначала укажите название компании и страну.','Enter company name and country first.','请先输入公司名称及国家。'));return;}
 const identity=JSON.stringify([draft.legalName,draft.registrationCountry,draft.taxIdentifier||'',draft.registrationIdentifier||'']);if(fieldEvidence.legalName?.conflict||fieldEvidence.registrationCountry?.conflict){externalStatus(pwText('Сначала выберите подтверждённое название и страну.','Choose the confirmed company name and country first.','请先选择已确认的名称和国家。'));return;}if(externalComplete&&externalAutoKey===identity){externalStatus(pwText('Сверка уже завершена. ','Check already completed. ','核对已完成。')+externalState.replace(/^(Сверка уже завершена\. |Check already completed\. |核对已完成。)/,''));return;}const run=++externalRun;externalAutoKey=identity;
 const current=()=>run===externalRun&&(mode==='new'||mode==='edit')&&identity===JSON.stringify([draft.legalName,draft.registrationCountry,draft.taxIdentifier||'',draft.registrationIdentifier||'']);
 externalBusy=true;externalComplete=false;externalStatus(pwText('Запрашиваем сверку публичных источников…','Requesting public source check…','正在请求公共来源核对…'));
 try{
  let r=(await read('/companies/external-check',{legalName:draft.legalName,registrationCountry:draft.registrationCountry,taxIdentifier:draft.taxIdentifier||'',registrationIdentifier:draft.registrationIdentifier||''})).data;
  for(let i=0;i<180&&current();i++){
   if(r.status==='COMPLETE'||r.status==='NO_MATCH'){externalComplete=r.status==='COMPLETE';mergeExternalResult(r.result||{});return;}
   if(r.status==='FAILED'||r.status==='EXPIRED'){externalStatus(pwText('Сверку не удалось завершить. Повторите запрос.','Check could not finish. Retry.','核对未完成，请重试。'));return;}
   externalStatus(pwText('Сверка ожидает обработки. Можно продолжать заполнение.','Check queued. You may continue editing.','核对排队中，您可以继续填写。'));
   await new Promise(resolve=>setTimeout(resolve,5000));
   if(!current())return;
   r=(await read('/companies/external-check/'+encodeURIComponent(r.requestId))).data;
  }
  if(current())externalStatus(pwText('Сверка ещё не завершена. Нажмите кнопку повторно, чтобы получить результат.','Check still pending. Press again to retrieve.','核对尚未完成，再次点击获取结果。'));
 }catch(e){if(current())externalStatus(pwText('Не удалось запустить сверку. ','Could not start check. ','无法启动核对：')+String(e.message||e));}
 finally{if(run===externalRun){externalBusy=false;syncClientExternalButton();}}
}
function workFields(){const x=mode==='edit'?chosen():null,old=x?.contracts?.[0]?.number,number=recognizedContractChoices.length?'':recognizedContract?.number||recognizedContractMetadata?.v||old||'';return `<label class="fd"><span>${esc(t('Номер договора'))}</span><textarea rows="1" disabled>${esc(number)}</textarea>${recognizedContractChoices.length?'<select data-contract-number-choice><option value="">Выберите номер договора</option>'+recognizedContractChoices.map((o,i)=>'<option value="'+i+'">'+esc(o.v+' · '+o.from+' · '+(o.locator||''))+'</option>').join('')+'</select>':''}${recognizedContractMetadata&&!recognizedContract&&!recognizedContractChoices.length?'<p class="sub">Номер найден в '+esc(recognizedContractMetadata.from||'документе')+'. Для оформления договора нужен подписанный PDF.</p>':''}${x&&!old?'<button type="button" class="key" data-cr="new-contract">'+esc(t('Выбрать договор'))+'</button>':''}</label>${recognizedContract&&!x?.contracts?.some(c=>c.number===recognizedContract.number&&c.signed)?'<label class="attest-switch contract-check"><input type="checkbox" name="confirmContract" data-contract-confirm '+(contractConfirmed?'checked':'')+' required><i aria-hidden="true"></i><span>'+esc(t('Подтверждаю двустороннее подписание договора'))+'</span></label>':''}<div class="fd"><span id="client-editor-agents-label">${esc(t('Агент'))}</span><div class="pk client-editor-agent-chips" role="list" aria-labelledby="client-editor-agents-label">${directoryAgents(x||{}).map(a=>`<u role="listitem">${esc(a.name)}</u>`).join('')||`<u class="no" role="listitem">${esc(t('Без агента'))}</u>`}</div></div>`; }
function form(){const plates=fields.map(([n,fs],i)=>`<fieldset class="f${i+1}"><legend>${esc(t(n))}</legend>${fs.length?fs.map(fieldHTML).join(''):workFields()}</fieldset>`);const editing=mode==='edit'&&way==='hand';return `<article class="dos ed ${way==='docs'?'from kt9':'hand'} ${editing?'client-edit-bank-layout':'new-card-layout'}" data-w="co"><i class="tab" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/></svg></i><div class="scr"><header class="dh"><div><h1>${esc(t(mode==='edit'?(displayName(chosen())||'Изменить'):'Новая компания'))}</h1><p><span>${esc(t(mode==='edit'?'Изменение сведений':'Заполните сведения и сохраните карточку'))}</span></p></div><div class="keys">${key('discard-draft','Отмена')}<button type="submit" form="company-create" class="key r"${busy?' disabled':''}>${esc(t('Сохранить'))}</button></div></header>
<div class="ways9 ways" role="group">${[['hand','Вручную','Ввести сведения самому','<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>'],['docs','Из документов','Загрузить комплект и проверить','<path d="M7 3h7l4 4v14H7zM14 3v4h4M12.5 18v-6.5M10 14l2.5-2.5L15 14"/>']].map(([a,n,d,icon])=>`<button class="way9" data-cr-way="${a}" aria-pressed="${way===a}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><b>${esc(t(n))}</b><span>${esc(t(d))}</span></button>`).join('')}</div>
<p class="err" role="alert">${esc(error)}</p><div class="fill"><form id="company-create" class="fset">${way==='docs'?kitPanel():readControl?'<div class="kit"><p class="sub" data-ocr-status role="status">'+esc(readState)+'</p>'+key('ocr-cancel','Отменить распознавание')+'</div>':''}${editing?plates[0]+plates[1]+plates[3]+plates[2]:`<div class="new-card-primary">${plates[0]}${plates[3]}</div>${plates[1]}${plates[2]}`}</form></div></div><footer class="front low editor-id-footer"><i class="shn"></i><span class="lab"><b>${esc(mode==='edit'?(chosen()?.client_id||'—'):t('Новая'))}</b></span><span class="acts9"></span></footer></article>`}
function toast(s){const n=D.querySelector('#T');n.textContent=t(s);n.classList.add('on');setTimeout(()=>n.classList.remove('on'),4200);}
function dialog(title,content,submit,button='Сохранить'){
 const dlg=D.createElement('dialog');dlg.id='box';dlg.innerHTML=`<h2>${esc(t(title))}</h2><form class="form"><p class="err" role="alert"></p>${content}<div class="keys"><button type="button" class="key" data-cr-cancel>${esc(t('Отмена'))}</button><button type="submit" class="key r">${esc(t(button))}</button></div></form>`;D.body.append(dlg);dlg.querySelector('[data-cr-cancel]').onclick=()=>dlg.close();dlg.addEventListener('close',()=>dlg.remove(),{once:true});dlg.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=dlg.querySelector('[type=submit]');b.disabled=true;try{await submit(new FormData(e.target));dlg.close()}catch(err){const code=String(err.message||err);if(code==='PASSWORD_POLICY_FAILED'&&dlg.querySelector('[name=pw]')){const field=dlg.querySelector('[name=pw]');field.setCustomValidity(pwText('Пароль должен соответствовать всем требованиям под полем.','Password must meet all requirements below the field.','密码必须满足字段下方的所有要求。'));field.reportValidity();}else{dlg.querySelector('.err').textContent=code;}b.disabled=false;}};dlg.showModal();return dlg;
}
const retirementErrors={
 ACTIVE_DEALS_DECISION_REQUIRED:()=>pwText('Удаление заблокировано: сначала завершите или отмените активные сделки.','Deletion blocked: first close or cancel active deals.','请先关闭或取消进行中的交易。'),
 NONTERMINAL_APPLICATIONS_DECISION_REQUIRED:()=>pwText('Удаление заблокировано: сначала завершите или отмените незавершённые заявки.','Deletion blocked: first complete or cancel pending requests.','请先完成或取消待处理申请。'),
 RETIREMENT_PREFLIGHT_STALE:()=>pwText('Данные изменились. Закройте окно и подтвердите удаление заново.','Details changed. Close this dialog and confirm again.','数据已变更，请关闭窗口后重新确认。'),
 RETIREMENT_CONFIRMATION_EXPIRED:()=>pwText('Срок подтверждения истёк. Откройте окно заново.','Confirmation expired. Open this dialog again.','确认已过期，请重新打开窗口。'),
 AUTH_CLEANUP_RETRY_REQUIRED:()=>pwText('Закрытие доступа не завершилось. Повторите подтверждение в этом окне.','Access cleanup incomplete. Retry in this dialog.','访问清理未完成，请在此窗口重试。'),
 RETIREMENT_POSTCONDITION_FAILED:()=>pwText('Сервер не подтвердил завершение удаления. Повторите подтверждение в этом окне.','Server has not verified deletion. Retry in this dialog.','服务器未确认删除完成，请重试。')
};
function retirementError(e){const code=String(e?.message||e);return retirementErrors[code]?.()||pwText('Удаление не подтверждено сервером: ','Deletion was not confirmed by the server: ','服务器未确认删除：')+code;}
function retirementDialog(kind,entityId,cardName,cardId=entityId,isCurrent=()=>active()&&mode==='card'&&chosen()?.client_id===cardId){
 if(!entityId||!isCurrent()||D.querySelector('.counterparty-retirement-dialog'))return;
 const path='/retirement/'+kind+'/'+encodeURIComponent(entityId)+'/',title=pwText('Удалить контрагента?','Delete counterparty?','删除交易对手？');
 const prompt=pwText('Контрагент исчезнет из рабочей картотеки. Его связанные доступы будут закрыты; архив договоров, сделок, платежей и аудит сохранятся.','The counterparty will disappear from the active register. Related access will be closed; contract, deal, payment and audit history is retained.','交易对手将从活动登记册移除。相关访问将关闭，合同、交易、付款和审计历史保留。');
 let preflight=null,executing=false;
 const dlg=dialog(title,'<p class="counterparty-retirement-name"><strong>'+esc(cardName)+'</strong><span>'+esc(entityId)+'</span></p><p>'+esc(prompt)+'</p><p data-retirement-impact class="sub" role="status">'+esc(pwText('Проверяю связи и ограничения…','Checking access and restrictions…','正在检查关联和限制…'))+'</p>',async()=>{
  if(!preflight||!active()||!isCurrent()||!dlg.open)throw Error(pwText('Карточка изменилась. Откройте подтверждение заново.','Card changed. Open the confirmation again.','档案已变更，请重新确认。'));
  executing=true;cancel.disabled=true;
  try{
   const result=await post(path+'execute',{operationId:preflight.operationId,confirmationNonce:preflight.confirmationNonce});
   if(result?.status!=='COMPLETED'||result?.retired!==true)throw Error('RETIREMENT_POSTCONDITION_FAILED');
   // The server alone determines success. Ignore an older in-flight register read.
   if(kind==='company'){retiredClients.add(cardId);rows=rows.filter(x=>x.client_id!==cardId);syncRiskIdentities('client',riskRecords('client'));}
   else agentUI?.removeRetired?.(cardId);
   if(active()){stopCardMotion();mode='list';selected='';listMarkup=new WeakMap();render();toast(pwText('Контрагент удалён из картотеки','Counterparty removed from the register','交易对手已从登记册移除'));}
   void (async()=>{if(pending)await pending;await Promise.allSettled([load(true,true),agentUI?.load()]);requestRiskRefresh();})();
  }catch(e){if(['RETIREMENT_PREFLIGHT_STALE','RETIREMENT_CONFIRMATION_EXPIRED'].includes(String(e?.message)))preflight=null;throw Error(retirementError(e));}
  finally{executing=false;cancel.disabled=false;}
 },pwText('Удалить контрагента','Delete counterparty','删除交易对手'));
 dlg.classList.add('counterparty-retirement-dialog');const button=dlg.querySelector('[type=submit]'),cancel=dlg.querySelector('[data-cr-cancel]'),impact=dlg.querySelector('[data-retirement-impact]');
 button.classList.add('counterparty-delete');button.disabled=true;cancel.focus();
 dlg.addEventListener('cancel',e=>{if(executing)e.preventDefault();});
 void (async()=>{try{
  const p=await post(path+'preview',{}),summary=p?.preview;
  if(!dlg.isConnected||!dlg.open||!isCurrent())return;
  if(!p?.operationId||!p?.confirmationNonce||summary?.entityPublicId!==entityId||summary?.entityType!==kind.toUpperCase())throw Error('RETIREMENT_PREFLIGHT_MISMATCH');
  const i=summary.impact||{},n=v=>Number.isSafeInteger(Number(v))&&Number(v)>=0?String(Number(v)):'—';
  impact.textContent=(kind==='company'?pwText('Пользовательские привязки: ','User bindings: ','用户关联：')+n(i.clientBindings)+' · '+pwText('Назначения агентов: ','Agent assignments: ','代理分配：')+n(i.agentAssignments):pwText('Доступы агента: ','Agent access: ','代理访问：')+n(i.agentBindings)+' · '+pwText('Назначения компаний: ','Company assignments: ','公司分配：')+n(i.companyAssignments));
  preflight=p;button.disabled=false;
 }catch(e){if(dlg.isConnected){impact.textContent=retirementError(e);button.disabled=true;}}})();
}
function beginClientEdit(x,method='hand'){
 if(!suspendClientDraft())resetReading();mode='edit';draft={...x.profile,legalName:x.legal_name,registrationCountry:x.registration_country||'',taxIdentifier:x.tax_identifier||'',registrationIdentifier:x.registration_identifier||'',registeredAddress:x.registered_address||''};
 fieldEvidence={...(x.profile?.evidence?.fields||{})};kitAccepted=new Set([...(x.profile?.evidence?.kit||[]),...(x.contracts?.some(c=>c.signed)?['con']:[])]);kitWaived=new Set(x.profile?.evidence?.waived||[]);way=method;selectedFiles=[];error='';render();
}
function kycDialog(){
 const x=chosen();if(!x)return;
 const original=x.profile?.evidence||{},e={...original,kit:[...(original.kit||[]),...(x.contracts?.some(c=>c.signed)?['con']:[])]},passed=kycPassed(x),at=e.controlClosedAt?new Date(e.controlClosedAt).toLocaleDateString(RONA_LANG.lang==='zh'?'zh-CN':RONA_LANG.lang):'';
 dialog('Проверка KYC','<p class="sub '+(passed?'ok':'am')+'"><strong>'+esc(t(kycLabel(x)))+'</strong>'+(passed&&at?' · '+esc(at):'')+'</p>'+records(kitNames.map(([,n])=>n),e)+'<p class="sub">'+esc(t(passed?'Подтверждён администратором':'Подтвердите проверку при сохранении сведений из документов.'))+'</p>',async()=>{beginClientEdit(x,'docs');},'Изменить');
}
const post=async(path,body,headers={})=>{const f=body instanceof FormData,r=await fetch('/portal/admin-authority'+path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{accept:'application/json',...(f?{}:{'content-type':'application/json'}),...headers},body:f?body:JSON.stringify(body)});const j=await r.json().catch(()=>null);if(!r.ok||!j?.ok)throw Error(j?.code||'HTTP_'+r.status);return j.data||j;};
async function registerContractFor(clientId,file,number,registryNumber=''){
 const attestation={type:'BILATERAL_SIGNED_CONTRACT_ATTESTATION',confirmed:true},path='/companies/'+encodeURIComponent(clientId)+'/contracts/registered';
 if(!file&&registryNumber)return await post(path,{registryNumber,contractNumber:number,adminClaimsBilateralSigned:true,adminAttestation:attestation});
 const fd=new FormData();fd.set('clientId',clientId);fd.set('contractNumber',number);if(registryNumber)fd.set('registryNumber',registryNumber);fd.set('adminClaimsBilateralSigned','true');fd.set('adminAttestation',JSON.stringify(attestation));fd.set('file',file);
 return await post(path,fd);
}
const contractErrors={
 REGISTERED_PDF_NOT_READY:'PDF пока не перенесён из реестра. Можно выбрать действующий оригинал.',
 REGISTERED_PDF_CHECKSUM_MISMATCH:'Контрольная сумма PDF не совпала. Договор не сохранён.',
 CURRENT_REGISTERED_PDF_NOT_FOUND:'Этот PDF не совпадает с текущей зарегистрированной версией. Выберите зарегистрированный оригинал.',
 CURRENT_REGISTERED_VERSION_UNSIGNED:'В реестре текущая версия отмечена как неподписанная покупателем.',
 REGISTERED_CONTRACT_PARTY_MISMATCH:'Зарегистрированный документ относится к другому контрагенту.',
 REGISTERED_CONTRACT_NUMBER_MISMATCH:'Номер не совпадает с зарегистрированным номером.',
 REGISTERED_CONTRACT_NUMBER_UNVERIFIED:'Номер договора не подтверждён карточкой реестра. Проверьте зарегистрированный номер.',
 CONTRACT_NUMBER_ALREADY_REGISTERED:'Договор с этим номером уже зарегистрирован.',
 REGISTERED_DOCUMENT_ALREADY_LINKED:'Документ уже связан с договором.',
 REGISTERED_PDF_CHANGED:'Версия в реестре изменилась. Выберите действующий PDF.'
};
function contractError(e){return t(contractErrors[e?.message]||e?.message||'Не удалось зарегистрировать договор');}
function newContractDialog(){
 const x=chosen();if(!x)return;let selectedRecord=null,options=[],reading=0,contractReader=null;
 const dlg=dialog('Новый договор',`<p class="sub">${esc(t('Выберите действующий договор из реестра компании. Оригинальный номер сохраняется.'))}</p><div class="contract-picks" data-contract-list role="group"><p class="sub">${esc(t('Загрузка…'))}</p></div><label class="fd"><span>${esc(t('Номер договора'))}</span><input name="number" maxlength="160" required autocomplete="off"></label><label class="contract-file" data-contract-file hidden><span>${esc(t('Приложить зарегистрированный PDF'))}</span><input name="file" type="file" accept="application/pdf,.pdf" disabled></label><p class="sub" data-contract-read role="status"></p><label class="attest-switch"><input type="checkbox" name="confirm" required><i aria-hidden="true"></i><span>${esc(t('Подтверждаю двустороннее подписание договора'))}</span></label>`,async f=>{
  try{const file=f.get('file'),ready=selectedRecord?.pdfAvailable===true;await registerContractFor(x.client_id,ready?null:file,f.get('number'),selectedRecord?.registryNumber||'');await load(true);toast('Договор сохранён');}catch(e){throw Error(contractError(e));}
 },'Сохранить');
 const list=dlg.querySelector('[data-contract-list]'),file=dlg.querySelector('[name=file]'),number=dlg.querySelector('[name=number]'),status=dlg.querySelector('[data-contract-read]'),confirm=dlg.querySelector('[name=confirm]');
 const fallback=dlg.querySelector('[data-contract-file]');
 function choose(i){
  contractReader?.abort();contractReader=null;reading++;selectedRecord=options[i]||null;for(const b of list.querySelectorAll('[data-contract-choice]'))b.setAttribute('aria-pressed',String(Number(b.dataset.contractChoice)===i));
  number.value=selectedRecord?.number||'';number.readOnly=!!selectedRecord?.number;const ready=selectedRecord?.pdfAvailable===true;if(!ready){fallback.hidden=false;file.disabled=false;file.required=true;}else{fallback.hidden=true;file.disabled=true;file.required=false;}
  file.value='';confirm.checked=false;status.textContent=t(ready?'Зарегистрированный PDF проверен и готов к прикреплению.':'Выберите текущий зарегистрированный PDF.');
 }
 void read('/companies/'+encodeURIComponent(x.client_id)+'/contracts/registered').then(j=>{
  if(!dlg.isConnected)return;options=Array.isArray(j.data?.contracts)?j.data.contracts:[];
  list.innerHTML=options.length?options.map((r,i)=>`<button type="button" class="contract-choice ${r.unsigned?'disabled':''}" data-contract-choice="${i}" aria-pressed="false"${r.unsigned?' disabled':''}><span class="contract-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/></svg></span><span class="contract-info"><b>${esc(r.number||r.registryNumber)}</b><small>${esc(r.registryNumber)}${r.date?' · '+esc(String(r.date).slice(0,10)):''}</small></span><span class="contract-state ${r.unsigned?'am':r.pdfAvailable?'ok':'ice'}"><i class="lamp"></i>${esc(t(r.unsigned?'Не подписан':r.pdfAvailable?'Готов':'В реестре'))}</span></button>`).join(''):'<p class="sub">'+esc(t('В реестре пока нет действующих документов этой компании.'))+'</p>';
  list.innerHTML+='<button type="button" class="key contract-other" data-contract-other>'+esc(t('Выбрать другой зарегистрированный PDF'))+'</button>';
  const i=options.findIndex(r=>!r.unsigned);choose(i);
  if(i<0){fallback.hidden=false;file.disabled=false;file.required=true;}
 }).catch(e=>{list.textContent=t('Не удалось загрузить список договоров');fallback.hidden=false;file.disabled=false;file.required=true;status.textContent=contractError(e);});
 list.addEventListener('click',ev=>{const b=ev.target.closest('[data-contract-choice],[data-contract-other]');if(!b||b.disabled)return;if(b.hasAttribute('data-contract-other'))choose(-1);else choose(Number(b.dataset.contractChoice));});
 dlg.addEventListener('close',()=>{contractReader?.abort();contractReader=null;reading++;},{once:true});
 file.addEventListener('change',async ev=>{contractReader?.abort();contractReader=null;const f=ev.target.files[0],id=++reading;if(!f)return;const controller=new AbortController();contractReader=controller;status.textContent=t('Читаем документы…');try{const r=await window.RONA_CLIENT_READ([f],{lang:ocrLang,signal:controller.signal});if(id!==reading||controller.signal.aborted||!dlg.open)return;if(r.contractNumber?.v&&!number.readOnly)number.value=r.contractNumber.v;status.textContent=t(number.value?'Проверьте номер договора':'Введите номер из зарегистрированного договора');}catch(e){if(id===reading&&!controller.signal.aborted)status.textContent=t('Введите номер из зарегистрированного договора');}finally{if(contractReader===controller)contractReader=null;}});
}
async function enterClient(){try{const x=chosen(),r=await read('/impersonation/targets/company/'+encodeURIComponent(x.client_id));const z=r.data||r,us=z.users||[];if(z.canImpersonate===false||(!us.length&&z.subjectMode!=='ADMIN_ENTITY'))return toast('Для этой сущности нет активной Portal-учётной записи.');
dialog('Кабинет клиента','<p class="sub">'+esc(x.legal_name)+'</p>'+(us.length?'<label><span>'+esc(t('Пользователь кабинета'))+'</span><select name="target">'+us.map(u=>'<option value="'+esc(u.portal_user_id||u.id)+'">'+esc(u.display_name||u.name||u.login_name)+'</option>').join('')+'</select></label>':''),async f=>{const p=await post('/impersonation/start',{kind:'COMPANY',entityId:x.client_id,targetPortalUserId:f.get('target')||null},{'x-rona-admin-handoff':'clients-agents-v8'});if(p.targetPath!=='/portal/client'||!p.impersonation?.id)throw Error('IMPERSONATION_START_FAILED');location.assign('/portal/client?impSession='+encodeURIComponent(p.impersonation.id));},'Войти в кабинет');}catch(e){toast(e.message)}}
function attachDialog(i){const x=chosen(),c=x?.contracts[i];if(!c)return;dialog('Прикрепить PDF','<label><span>'+esc(t('Действующий двусторонне подписанный договор'))+'</span><input name="file" type="file" required accept="application/pdf,.pdf"></label><label class="attest-switch"><input type="checkbox" name="confirm" required><i aria-hidden="true"></i><span>'+esc(t('Подтверждаю двустороннее подписание договора'))+'</span></label>',async f=>{const fd=new FormData();fd.set('clientId',x.client_id);fd.set('adminClaimsBilateralSigned','true');fd.set('adminAttestation',JSON.stringify({type:'BILATERAL_SIGNED_CONTRACT_ATTESTATION',confirmed:true}));fd.set('file',f.get('file'));await post('/contracts/'+encodeURIComponent(c.id)+'/signed-document/attach',fd);await load(true);},'Прикрепить PDF');}

const passwordRules=[
 ['От 10 до 128 символов','10–128 characters','10–128 个字符',v=>v.length>=10&&v.length<=128],
 ['Заглавная буква','Uppercase letter','大写字母',v=>/[A-ZА-ЯЁ]/.test(v)],
 ['Строчная буква','Lowercase letter','小写字母',v=>/[a-zа-яё]/.test(v)],
 ['Цифра','Number','数字',v=>/[0-9]/.test(v)],
 ['Специальный символ (!, @, # и т. п.)','Special character (!, @, #, etc.)','特殊字符（!、@、# 等）',v=>/[^A-Za-zА-Яа-яЁё0-9\s]/.test(v)]
];
const pwText=(ru,en,zh)=>RONA_LANG.lang==='zh'?zh:RONA_LANG.lang==='en'?en:ru;
function passwordFields(){
 return '<label><span>'+esc(t('Пароль'))+'</span><input name="pw" type="password" minlength="10" maxlength="128" autocomplete="new-password" aria-describedby="pw-rules" required></label><div class="pw-guide" id="pw-rules" aria-live="polite">'+passwordRules.map(([ru,en,zh],i)=>'<small data-pw-rule="'+i+'"><i aria-hidden="true">○</i>'+esc(pwText(ru,en,zh))+'</small>').join('')+'</div><label><span>'+esc(t('Повторите пароль'))+'</span><input name="repeat" type="password" minlength="10" maxlength="128" autocomplete="new-password" required></label>';
}
function bindPasswordFields(dlg){
 const pw=dlg.querySelector('[name=pw]'),repeat=dlg.querySelector('[name=repeat]'),guide=dlg.querySelector('#pw-rules');
 if(!pw||!repeat||!guide)return;
 const sync=()=>{
  const missing=passwordRules.filter((rule,i)=>{const ok=rule[3](pw.value),el=guide.querySelector('[data-pw-rule="'+i+'"]');el.classList.toggle('met',ok);el.querySelector('i').textContent=ok?'✓':'○';return !ok;});
  pw.setCustomValidity(pw.value&&missing.length?pwText('Не выполнены требования: ','Password requirements missing: ','未满足密码要求：')+missing.map(rule=>pwText(...rule.slice(0,3))).join(', '):'');
  repeat.setCustomValidity(repeat.value&&repeat.value!==pw.value?pwText('Пароли не совпадают','Passwords do not match','两次密码不一致'):'');
 };
 pw.addEventListener('input',sync);repeat.addEventListener('input',sync);sync();
}
function revokeAccessDialog(i){
 const x=chosen(),u=x?.users[i];if(!x||!u?.id)return;
 const tr=(ru,en,zh)=>pwText(ru,en,zh);
 dialog(tr('Закрыть доступ','Revoke access','撤销访问权限'),'<p class="sub">'+esc(tr('Закрыть доступ пользователя к этой компании? Доступ к другим компаниям и сам аккаунт сохранятся.','Revoke this user’s access to this company? Other company access and the account remain unchanged.','撤销用户对本公司的权限？其他公司权限和账户不变。'))+'</p><p><strong>'+plain(u.name)+'</strong> · '+plain(u.login)+'</p><p class="sub">'+plain(x.legal_name)+'</p>',async()=>{
  const ids=[...new Set((x.users||[]).filter(v=>v.id===u.id&&v.status==='ACTIVE'&&v.contractId&&(x.contracts||[]).some(c=>c.id===v.contractId)).map(v=>v.contractId))];
  if(!ids.length)throw Error(tr('Нет действующей привязки к договору.','No active contract binding.','没有有效合同关联。'));
  try{for(const id of ids)await post('/access/users/'+encodeURIComponent(u.id)+'/contracts/'+encodeURIComponent(id)+'/revoke',{});}
  finally{await load(true);}
  toast(tr('Доступ закрыт','Access revoked','访问权限已撤销'));
 },tr('Закрыть доступ','Revoke access','撤销访问权限'));
}
function passwordDialog(i){const u=chosen()?.users[i];if(!u?.id)return;const dlg=dialog('Сменить пароль',passwordFields(),async f=>{if(f.get('pw')!==f.get('repeat'))throw Error(t('Пароли не совпадают'));await post('/access/users/'+encodeURIComponent(u.id)+'/password',{password:f.get('pw')});toast('Сохранено');});bindPasswordFields(dlg);}
function userDialog(){const x=chosen();if(!x?.contracts?.length){return toast('Для открытия доступа сначала зарегистрируйте договор.');}const dlg=dialog('Новый пользователь','<label><span>'+esc(t('Ф.И.О. пользователя'))+'</span><input name="name" required></label><label><span>'+esc(t('Единый логин'))+'</span><input name="login" required></label>'+passwordFields()+'<label><span>'+esc(t('Договор'))+'</span><select name="contract">'+x.contracts.map(c=>'<option value="'+esc(c.id)+'">'+plain(c.number||c.id)+'</option>').join('')+'</select></label>',async f=>{if(f.get('pw')!==f.get('repeat'))throw Error(t('Пароли не совпадают'));await post('/access/users',{name:f.get('name'),login:f.get('login'),initialPassword:f.get('pw'),role:'Клиент',bindingRole:'Уполномоченный представитель',contractIds:[f.get('contract')]});await load(true);},'Создать доступ');bindPasswordFields(dlg);}

async function existingUserDialog(){
 const x=chosen();
 if(!x)return;
 const tr=(ru,en,zh)=>pwText(ru,en,zh), contracts=(x.contracts||[]).filter(c=>c.signed&&c.status==='ACTIVE');
 if(!contracts.length){toast(tr('Сначала зарегистрируйте действующий подписанный договор.','Register an active signed contract first.','请先登记有效的已签署合同。'));return;}
 try{
  const result=await read('/bootstrap');
  if(chosen()?.client_id!==x.client_id)return;
  const pool=(result.data?.accessUsers||[]).filter(u=>u.status==='ACTIVE'&&!u.deletionPending&&(u.role==='Клиент'||u.role==='CLIENT')&&u.login&&u.id);
  const has=(u,id)=>(u.bindings||[]).some(b=>b.status==='ACTIVE'&&b.contractId===id);
  const candidates=pool.filter(u=>contracts.some(c=>!has(u,c.id)));
  if(!candidates.length){toast(tr('Нет действующих пользователей для новой привязки.','No active users available for a new binding.','没有可供新关联的有效用户。'));return;}
  const options=contracts.map(c=>'<option value="'+esc(c.id)+'">'+plain(c.number||c.id)+'</option>').join('');
  const dlg=dialog(tr('Существующий пользователь','Existing user','现有用户'),'<p class="sub">'+esc(tr('Предоставьте выбранной учётной записи доступ к этой компании по договору. Логин и пароль не изменятся.','Grant the selected account access to this company under a contract. Login and password remain unchanged.','为所选账户授予此公司的合同访问权限。登录名和密码不变。'))+'</p><label><span>'+esc(t('Договор'))+'</span><select name="contract">'+options+'</select></label><label><span>'+esc(tr('Выберите пользователя','Select user','选择用户'))+'</span><select name="user" required></select></label><p class="sub" data-existing-user-companies></p>',async f=>{
   const user=pool.find(u=>u.id===f.get('user')),contract=contracts.find(c=>c.id===f.get('contract'));
   if(!user||!contract||has(user,contract.id))throw Error(tr('Выберите пользователя и новый договор.','Select a user and a new contract.','请选择用户和新合同。'));
   try{await post('/access/users/'+encodeURIComponent(user.id)+'/contracts',{contractIds:[contract.id]});}
   catch(e){if(e.message==='SIGNED_CONTRACT_GATE_NOT_SATISFIED')throw Error(tr('Подписанный договор не подтверждён сервером. Проверьте зарегистрированный PDF.','The signed contract is not verified. Check the registered PDF.','已签署合同尚未验证，请检查登记的 PDF。'));throw e;}
   await load(true);toast(tr('Доступ предоставлен','Access granted','访问权限已授予'));
  },tr('Предоставить доступ','Grant access','授予访问权限'));
  const cs=dlg.querySelector('[name=contract]'),us=dlg.querySelector('[name=user]'),hint=dlg.querySelector('[data-existing-user-companies]');
  const drawHint=()=>{const u=pool.find(v=>v.id===us.value), companies=[...new Set((u?.bindings||[]).filter(b=>b.status==='ACTIVE').map(b=>b.company).filter(Boolean))];hint.textContent=u?tr('Уже доступные компании: ','Existing companies: ','已授权公司：')+(companies.join(' · ')||'—'):'';};
  const drawUsers=()=>{us.innerHTML='<option value="">'+esc(tr('Выберите пользователя','Select user','选择用户'))+'</option>'+candidates.filter(u=>!has(u,cs.value)).map(u=>'<option value="'+esc(u.id)+'">'+esc((u.name||u.login)+' · '+u.login)+'</option>').join('');drawHint();};
  cs.addEventListener('change',drawUsers);us.addEventListener('change',drawHint);drawUsers();
 }catch(e){toast(tr('Не удалось получить список пользователей: ','Could not load users: ','无法加载用户列表：')+e.message);}
}

// Preserve independent cabinets during asynchronous registry resolution. Replacing
// unchanged folders restarts filing-arrive at opacity zero and briefly erases them.
let listMarkup=new WeakMap(),nativeBornTimer=0;
function enterNativeMotion(){clearTimeout(nativeBornTimer);if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;D.body.classList.add('born');nativeBornTimer=setTimeout(()=>D.body.classList.remove('born'),2200);}
function listPanel(node,html){if(listMarkup.get(node)===html)return;node.innerHTML=html;listMarkup.set(node,html);}
function listCabinet(center,previous,html){
 if(previous&&listMarkup.get(previous)===html)return;
 const template=D.createElement('template');template.innerHTML=html;const next=template.content.firstElementChild;
 // A previously visible cabinet is data-refreshing, not entering the scene again.
 if(previous)previous.replaceWith(next);else center.append(next);listMarkup.set(next,html);
}
function render(){if(!active()){if(registryLiveWanted&&!registryLiveFlight&&registrySafe())queueMicrotask(()=>{if(registryLiveWanted&&!registryLiveFlight&&registrySafe())refreshRegistryLive();});return;}D.body.classList.remove('held');D.body.dataset.state=error&&!loaded?'error':'ready';const prevSub=D.body.dataset.sub;D.body.dataset.sub=mode==='agent-new'?'new':mode==='agent-card'?'card':mode;if(prevSub!==D.body.dataset.sub&&D.body.dataset.sub!=='list'){window.scrollTo?.(0,0);const workspace=D.querySelector('main');if(workspace)workspace.scrollTop=0;}const left=D.querySelector('#L'),right=D.querySelector('#R');left.classList.remove('agent-side');right.classList.remove('agent-side');if(mode==='list'){listPanel(left,header());left.classList.add('client-file-controls','pn');left.dataset.w='co';listPanel(right,agentControls());right.classList.add('agent-file-controls','pn');right.dataset.w='ag';syncRiskPanel(left,'client',loaded);syncRiskPanel(right,'agent',agentUI?.riskLoaded?.()===true);const center=C();let companies=center.querySelector(':scope > .filing-reg:not(.agent-filing)'),agents=center.querySelector(':scope > .agent-filing');if(!companies||!agents){center.replaceChildren();companies=agents=null;}listCabinet(center,companies,register());listCabinet(center,agents,agentCabinet());restoreDrawers(center);sizeRegistryRails();}else{listMarkup.delete(left);listMarkup.delete(right);right.classList.remove('agent-file-controls','pn');left.classList.remove('client-file-controls','pn');if(mode.startsWith('agent-')){left.replaceChildren();right.classList.add('agent-side','pn');right.dataset.w='ag';right.innerHTML=agentUI?.side()||'';}else{right.replaceChildren();left.innerHTML=header();left.classList.add('pn');left.dataset.w='co';}C().innerHTML=mode==='agent-new'?agentUI?.form()||'':mode==='agent-card'?agentUI?.dossier()||'':(mode==='new'||mode==='edit')?form():card(chosen());}counts();hydrateCompanyLogos();window.RONA_KARTOTEKA_MOTION?.sync();if(mode==='new'||mode==='edit'||mode==='agent-new')fitFields();window.RONA_RENDER_BACKDROP?.();if(registryLiveWanted&&!registryLiveFlight&&registrySafe())queueMicrotask(()=>{if(registryLiveWanted&&!registryLiveFlight&&registrySafe())refreshRegistryLive();});}

let clientLoadGeneration=0,clientLoadBackground=false;
async function load(force=false,alreadyPainted=false,acceptWhen=null){if(pending&&!(force&&!acceptWhen&&clientLoadBackground))return pending;if(loaded&&!force){if(!alreadyPainted)render();return;}const generation=++clientLoadGeneration;clientLoadBackground=!!acceptWhen;error='';if(!alreadyPainted)render();let repaint=true;pending=(async()=>{try{const j=await read('/companies/register');if(generation!==clientLoadGeneration)return pending;if(acceptWhen&&!acceptWhen()){repaint=false;return;}if(!Array.isArray(j.data?.clients))throw Error('INVALID_REGISTER');rows=j.data.clients.filter(x=>!retiredClients.has(x.client_id));loaded=true;registrySnapshot('REGISTRY_CLIENTS',rows,'client_id');syncRiskIdentities('client',riskRecords('client'));}catch(e){if(generation!==clientLoadGeneration)return pending;if(acceptWhen&&!acceptWhen()){repaint=false;return;}riskRegisterFailed('client');error=t('Не удалось загрузить реестр')+' ('+e.message+')';}finally{if(generation===clientLoadGeneration){pending=null;clientLoadBackground=false;if(repaint)render();}}})();return pending}


const historicContractKey=v=>String(v||'').normalize('NFKC').trim().toUpperCase().replace(/\s+/g,'').replace(/^(\d+\/)(?:РТ|PT|RT)(?=-\d+-\d+$)/u,'$1RT');
async function save(){if(busy)return;const identityChanged=mode==='new'||(mode==='edit'&&clientRiskDraftChanged(chosen(),draft));busy=true;error='';render();try{const candidate=recognizedContract&&contractConfirmed?recognizedContract:null;const r=await read(mode==='edit'?'/companies/'+encodeURIComponent(selected)+'/profile':'/companies/draft',mode==='new'&&candidate?{...draft,confirmedContractNumber:candidate.number,bilateralContractConfirmed:true}:draft);if(!r.company?.clientId)throw Error('INVALID_SAVE');if(identityChanged)invalidateRiskIdentity('client',r.company.clientId);selected=r.company.clientId;mode='card';await load(true);if(candidate&&chosen()?.contracts?.some(c=>c.signed&&historicContractKey(c.number||c.id)===historicContractKey(candidate.number))){toast('Договор уже связан с компанией');}else if(candidate){try{await registerContractFor(selected,candidate.file,candidate.number);await load(true);toast('Компания и договор сохранены');}catch(e){toast('Компания сохранена. Договор: '+contractError(e));}}else if(r.company.duplicate){toast('Компания уже существует');}}catch(e){error=t('Не сохранилось. Проверьте данные и повторите.')+' ('+t(e.message==='REGISTERED_CLIENT_IDENTITY_CONFLICT'?'Найдена историческая компания. Проверьте её название и подтвердите номер подписанного договора.':e.message)+')';}finally{busy=false;render();}}
D.addEventListener('input',e=>{if(!active())return;if(agentUI?.event(e))return;if(e.target.matches('[data-cr-search]')){q=e.target.value;resetNativeDrawer('client');if(mode==='list')refreshRows();else{const old=L().querySelector('.r8s'),tpl=D.createElement('template');tpl.innerHTML=header();const next=tpl.content.querySelector('.r8s');if(old&&next){old.replaceWith(next);hydrateCompanyLogos(next);counts();}}}else if(e.target.matches('[data-contract-confirm]')){contractConfirmed=e.target.checked;}else if(e.target.closest('#company-create')&&e.target.name){draft[e.target.name]=e.target.value;if(['legalName','registrationCountry','taxIdentifier','registrationIdentifier'].includes(e.target.name)&&externalAutoKey&&externalAutoKey!==JSON.stringify([draft.legalName,draft.registrationCountry,draft.taxIdentifier||'',draft.registrationIdentifier||''])){externalAutoKey='';externalRun++;externalBusy=false;externalComplete=false;externalStatus('Реквизиты изменились. Выполните сверку заново.');}if(e.target.matches('textarea'))fitFields();manualFields.add(e.target.name);if(fieldEvidence[e.target.name])fieldEvidence[e.target.name]=['ai','local-preview','external'].includes(fieldEvidence[e.target.name].method)?{manual:true,from:'',locator:'',sure:false}:{...fieldEvidence[e.target.name],manual:true};}});
D.addEventListener('change',e=>{if(!active())return;if(agentUI?.event(e))return;if(e.target.matches('[data-cr-sort-select]')){sort=e.target.value;asc=true;resetNativeDrawer('client');render();}else if(e.target.matches('[data-cr-agent]')){agent=e.target.value;resetNativeDrawer('client');render();}else if(e.target.matches('[data-kit]')){selectedFiles=[...new Map([...selectedFiles,...e.target.files].map(f=>[JSON.stringify([f.name,f.size,f.lastModified]),f])).values()].slice(0,20);render();void startDocumentRead();}else if(e.target.matches('[data-ocr-lang]')){ocrLang=e.target.value;}else if(e.target.matches('[data-contract-number-choice]')&&e.target.value!==''){const o=recognizedContractChoices[Number(e.target.value)];if(o){recognizedContractMetadata=o;recognizedContractChoices=[];const f=selectedFiles.find(x=>x.name===o.from&&/\.pdf$/i.test(x.name));recognizedContract=f?{file:f,number:o.v}:null;contractConfirmed=false;render();}}else if(e.target.matches('[data-candidate-field]')&&e.target.value!==''){const n=e.target.dataset.candidateField,o=fieldEvidence[n]?.candidates[Number(e.target.value)];if(o){draft[n]=o.v;fieldEvidence[n]={...o,manual:true};manualFields.add(n);if(n==='legalName'&&!manualFields.has('shortName')&&(!draft.shortName||fieldEvidence.shortName?.derived)){draft.shortName=compactCompanyName(o.v);fieldEvidence.shortName={...o,derived:true};}render();}}});
D.addEventListener('submit',e=>{if(active()&&agentUI?.event(e))return;if(active()&&e.target.id==='company-create'){e.preventDefault();const f=new FormData(e.target);draft=Object.fromEntries(f);delete draft.confirmContract;if(!draft.shortName&&draft.legalName)draft.shortName=compactCompanyName(draft.legalName);if(way==='docs'||Object.keys(fieldEvidence).length||kitAccepted.size||kitWaived.size)draft.documentEvidence={fields:Object.fromEntries(Object.entries(fieldEvidence).filter(([,o])=>!o.conflict||o.manual).map(([k,o])=>[k,{from:o.from||'',locator:o.locator||'',sure:!!o.sure,manual:!!o.manual,externalSourceUrl:o.method==='external'?o.sourceUrl||'':undefined}])),kit:[...kitAccepted],controlClosed:way==='docs'||kitWaived.size>0};if(readControl){statusText(t('Дождитесь окончания распознавания.'));return;}if(Object.entries(fieldEvidence).some(([k,o])=>o.method==='ai'&&o.conflict&&!manualFields.has(k))){statusText('Подтвердите значения с расхождениями перед сохранением.');return;}void save();}});
D.addEventListener('click',e=>{if(!active())return;const accept=e.target.closest('[data-risk-accept-kind]');if(accept){e.preventDefault();if(e.isTrusted)void acceptRiskClick(accept);return;}const detailOpen=e.target.closest('[data-risk-open-kind]');if(detailOpen){e.preventDefault();const kind=detailOpen.dataset.riskOpenKind,id=detailOpen.dataset.riskOpenId;if(!riskRecords(kind).some(r=>r.id===id))return;D.querySelector('#risk-monitor-dialog')?.close();if(kind==='client')openClientCard(id);else if(kind==='agent')agentUI?.openRiskCard?.(id);return;}const riskCard=e.target.closest('[data-risk-card-detail]');if(mode==='list'&&riskCard){e.preventDefault();openRiskDetails(riskCard.dataset.riskKind,riskCard.dataset.riskCardDetail);return;}const riskButton=e.target.closest('[data-risk-details]');if(mode==='list'&&riskButton){e.preventDefault();openRiskDetails(riskButton.dataset.riskDetails);return;}const toggle=e.target.closest('[data-registry-toggle]');if(mode==='list'&&toggle){e.preventDefault();toggleDrawer(toggle);return;}if(agentUI?.event(e))return;const b=e.target.closest('[data-cr],[data-company],[data-cr-state],[data-cr-sort],[data-cr-way],[data-cr-kyc]');if(!b)return;e.preventDefault();const d=b.dataset;
 if(d.company){openClientCard(d.company,b);return;}if(d.crState!==undefined){state=d.crState;resetNativeDrawer('client');render();return;}if(d.crKyc){kycFilter=kycFilter===d.crKyc?'':d.crKyc;resetNativeDrawer('client');render();return;}if(d.crSort){asc=sort===d.crSort?!asc:true;sort=d.crSort;resetNativeDrawer('client');render();return;}if(d.crWay){way=d.crWay;render();return;}
 if(d.cr?.startsWith('pending:')){const n=D.querySelector('#T');n.textContent=t('Это действие требует подключения данных.');n.classList.add('on');setTimeout(()=>n.classList.remove('on'),4500);return;}
 if(d.cr==='delete-counterparty'){const x=chosen();if(x&&mode==='card')retirementDialog('company',x.client_id,displayName(x));return;}if(d.cr==='new-contract'){newContractDialog();return;}if(d.cr==='kyc-check'){kycDialog();return;}if(d.cr==='enter'){void enterClient();return;}if(d.cr==='new-user'){userDialog();return;}if(d.cr==='existing-user'){void existingUserDialog();return;}if(d.cr?.startsWith('revoke-access:')){revokeAccessDialog(Number(d.cr.split(':')[1]));return;}if(d.cr?.startsWith('password:')){passwordDialog(Number(d.cr.split(':')[1]));return;}if(d.cr?.startsWith('download:')){const x=chosen(),c=x?.contracts[Number(d.cr.split(':')[1])];if(c){const a=D.createElement('a');a.href='/portal/admin-authority/companies/'+encodeURIComponent(x.client_id)+'/contracts/'+encodeURIComponent(c.id)+'/download';a.download='';D.body.append(a);a.click();a.remove();}return;}
 if(d.cr?.startsWith('attach:')){void attachDialog(Number(d.cr.split(':')[1]));return;}
 switch(d.cr){case'logo':logoDialog(chosen());return;case'edit':beginClientEdit(chosen());return;case'new':resumeClientDraft();return;case'discard-draft':closeClientCard(true);return;case'all':closeClientCard();return;case'reset':q=state=agent=kycFilter='';resetNativeDrawer('client');break;case'retry':void load(true);return;case'ocr-retry':if(readUiState==='failed')void startDocumentRead();return;case'ocr-local':if(readUiState==='failed')void startDocumentRead(true);return;case'ocr-cancel':cancelDocumentRead();return;case'external-check':void checkExternal();return;}render();
});
window.RONA_CLIENT_REGISTER={stopEvents(){registryLiveStopped=true;riskLive?.stop();for(const id of ['REGISTRY_CLIENTS','REGISTRY_AGENTS','REGISTRY_RISKS'])window.RONA_SECTION_EVENTS?.clear(id);},filingLinks(){return active()&&mode==='list'&&loaded&&!pending&&!error&&riskDirectoriesSettled&&riskReadyKinds.has('client')&&riskReadyKinds.has('agent')&&!riskUnresolvedKinds.size&&!riskMutationPendingKinds.size?agentUI?.filingLinks?.()||[]:[];},leave(){clearTimeout(nativeBornTimer);D.body.classList.remove('born');cancelRiskDecisionConfirmation();stopCardMotion();for(const kind of ['client','agent']){drawerGeneration[kind]++;drawerBusy[kind]=false;}window.RONA_KARTOTEKA_MOTION?.clear();},enter(){cancelRiskDecisionConfirmation();stopCardMotion();agentUI?.suspendCreate?.();if(!suspendClientDraft())resetReading();mode='list';error='';listMarkup=new WeakMap();setupRiskLive();render();enterNativeMotion();// Some authoritative profile/link mutations do not publish REGISTRY yet.
 // A deliberate entry is the safe boundary for a one-time current read.
 void refreshRegistryLive(true);},back(){if(cancelRiskDecisionConfirmation())return true;if(active()&&mode.startsWith('agent-')){if(agentUI?.cancelEdit?.())return true;const id=agentUI?.selectedId?.();if(!agentUI?.suspendCreate?.())agentUI?.reset();closeAgentCard(id);return true;}if(active()&&mode!=='list'){closeClientCard();return true;}return false;}};
D.addEventListener('close',flushRegistryDeferred,true);new MutationObserver(flushRegistryDeferred).observe(D.body,{childList:true});
setupRiskLive();
})();
