import {validateCompanyLogo} from './company-logo.js';
import {validateAgentCard,validateAgentProfilePatch,AGENT_IDENTITY_EDIT_FIELDS,error} from './agent-card-validation.mjs';
const BUCKET='rona-portal-private',MAX_PDF=20*1024*1024;
const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
const norm=x=>String(x||'').trim().normalize('NFKC').replace(/\s+/gu,' ').toLowerCase().replace(/ё/g,'е');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Only called after the established control plane has verified ADMIN role + active session.
export function createAgentCardService({sql,service,audit,nextAgentPersonId}){
 async function register(){
  return await sql`
 select ac.id,ac.agent_kind as kind,ap.agent_person_id,coalesce(le.agent_legal_entity_id,ap.agent_person_id) agent_id,
 coalesce(le.legal_name,ap.full_name) name,ac.country,ac.registered_address as address,
 coalesce(le.tax_identifier,ap.tax_identifier) tax,le.registration_identifier registration,
 case when le.id is not null then ap.full_name else null end representative,
 (ac.profile||jsonb_build_object('logoAvailable',al.agent_card_key is not null,'logoSourceReference',al.source_reference)) as profile,ac.kyc_state,ac.profile->'kycApproval'->>'source' as kyc_source,ac.contract_reference as contract_number,ac.updated_at::text as profile_revision,
 (ac.contract_storage_key is not null or ac.bilateral_signed_at is not null) as contract_locked,
 (ac.contract_storage_key is null and ac.bilateral_signed_at is null and ap.authority_state='DRAFT' and (le.id is null or le.authority_state='DRAFT')) as identity_editable,
 (ac.contract_storage_key is not null and so.storage_state='VERIFIED') signed,
 case when ac.contract_storage_key is not null and so.storage_state='VERIFIED' and ac.bilateral_signed_at is not null and ac.bilateral_signed_by is not null
 and ap.authority_state='CONFIRMED' and ap.lifecycle_state='ACTIVE' and (le.id is null or (le.authority_state='CONFIRMED' and le.lifecycle_state='ACTIVE'))
 and not exists(select 1 from portal_private.agent_user_bindings ub where ub.agent_person_key=ac.agent_person_key and ub.revoked_at is null and ub.status in ('ACTIVE','SUSPENDED'))
 then jsonb_build_array('create') else '[]'::jsonb end access_actions,
 coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.display_name,'login',u.login_name,'status',u.status::text,'access_actions',
 case when u.auth_user_id is not null and u.status in ('ACTIVE','SUSPENDED') and ub.status in ('ACTIVE','SUSPENDED')
 and exists(select 1 from portal_private.portal_user_roles ur where ur.user_id=u.id and ur.role='AGENT' and ur.status='ACTIVE' and ur.revoked_at is null)
 and not exists(select 1 from portal_private.portal_user_roles ur where ur.user_id=u.id and ur.role<>'AGENT' and ur.status in ('ACTIVE','SUSPENDED') and ur.revoked_at is null)
 and not exists(select 1 from portal_private.agent_user_bindings ot where ot.user_id=u.id and ot.id<>ub.id and ot.status in ('ACTIVE','SUSPENDED') and ot.revoked_at is null)
 and not exists(select 1 from portal_private.client_user_bindings cb where cb.user_id=u.id and cb.status in ('ACTIVE','SUSPENDED') and cb.revoked_at is null)
 then case when u.status='ACTIVE' and ub.status='ACTIVE' then jsonb_build_array('password','block')
 when u.status='SUSPENDED' and ub.status='SUSPENDED' and ac.contract_storage_key is not null and so.storage_state='VERIFIED' and ac.bilateral_signed_at is not null and ac.bilateral_signed_by is not null and ap.authority_state='CONFIRMED' and ap.lifecycle_state='ACTIVE' and (le.id is null or (le.authority_state='CONFIRMED' and le.lifecycle_state='ACTIVE')) then jsonb_build_array('password','unblock')
 else jsonb_build_array('password') end else '[]'::jsonb end) order by u.login_name)
 from portal_private.agent_user_bindings ub join portal_private.portal_users u on u.id=ub.user_id where ub.agent_person_key=ac.agent_person_key and ub.agent_legal_entity_key is not distinct from ac.agent_legal_entity_key and ub.revoked_at is null and ub.status in ('ACTIVE','SUSPENDED')),'[]'::jsonb) users,
 coalesce((select jsonb_agg(jsonb_build_object('at',a.event_at,'action',a.action) order by a.event_at desc) from
 (select ae.event_at,ae.action from portal_private.audit_events ae where (ae.entity_type='AGENT_CARD' and (ae.entity_id=ac.id::text or ae.metadata->>'card_id'=ac.id::text)) or (ae.entity_type='PORTAL_USER' and ae.metadata->>'agent_card_id'=ac.id::text) order by ae.event_at desc limit 30) a),'[]'::jsonb) history,
 ac.created_at,ac.updated_at,

 coalesce((select jsonb_agg(jsonb_build_object('id',c.client_id,'name',c.legal_name,'percent',l.commission_percent) order by c.legal_name)
 from portal_private.agent_card_client_links_v1 l join portal_private.clients c on c.id=l.client_key
 where l.agent_card_key=ac.id and c.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and c.authority_state not in ('REJECTED','SUPERSEDED')),'[]'::jsonb) clients
 from portal_private.agent_card_profiles_v1 ac join portal_private.agent_persons ap on ap.id=ac.agent_person_key
 left join portal_private.agent_legal_entities le on le.id=ac.agent_legal_entity_key
 left join portal_private.storage_objects so on so.id=ac.contract_storage_key
 left join portal_private.agent_card_logos_v1 al on al.agent_card_key=ac.id
 where ap.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and ap.authority_state not in ('REJECTED','SUPERSEDED')
 and (le.id is null or (le.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and le.authority_state not in ('REJECTED','SUPERSEDED')))
 order by coalesce(le.legal_name,ap.full_name)`;
 }
 async function create(ctx,req){
  let form,raw;try{form=await req.formData();raw=JSON.parse(String(form.get('profile')||''));}catch{throw error('INVALID_AGENT_FORM')}
  const file=form.get('file'),hasFile=file instanceof File;
  const p=validateAgentCard(raw,hasFile);
  if(raw.kycAccepted!==true)throw error('ADMIN_KYC_ACCEPTANCE_REQUIRED');
  let objectName=null,rawId=null,sha=null,filename=null;
  if(hasFile){
   if(file.size<5||file.size>MAX_PDF||!file.name.toLowerCase().endsWith('.pdf')||(file.type&&file.type!=='application/pdf'))throw error('INVALID_PDF');
   const bytes=await file.arrayBuffer();if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw error('INVALID_PDF');
   sha=await hash(bytes);filename=file.name.split(/[\\/]/).pop().replace(/[\u0000-\u001f]/g,'').slice(0,180);
   objectName='agent-card-contracts/'+crypto.randomUUID()+'.pdf';
   const uploaded=await service.storage.from(BUCKET).upload(objectName,new Uint8Array(bytes),{contentType:'application/pdf',upsert:false,cacheControl:'0'});
   if(uploaded.error)throw error('STORAGE_UPLOAD_FAILED',502);
  }
  let committed=false;
  try{
   if(hasFile){const rr=await sql`select id from storage.objects where bucket_id=${BUCKET} and name=${objectName}`;if(rr.length!==1)throw error('STORAGE_OBJECT_ID_MISSING',502);rawId=rr[0].id;}
   const result=await sql.begin(async tx=>{
    await tx`select pg_advisory_xact_lock(hashtext('portal_private.agent_identity_match_v2'))`;
    const personName=p.kind==='INDIVIDUAL'?p.name:p.representative;
    // Do not infer identity or revive a legacy agent from a name alone.
    const all=await tx`select id,full_name,display_alias,tax_identifier,contact_email,contact_phone from portal_private.agent_persons`;
    if(all.some(a=>norm(a.full_name)===norm(personName)||norm(a.display_alias)===norm(personName)||(p.kind==='INDIVIDUAL'&&p.tax&&a.tax_identifier===p.tax)))throw error('AGENT_IDENTITY_ALREADY_EXISTS',409);
    let legacyProof=null;
    if(p.kind==='LEGAL_ENTITY'){
     await tx`select pg_advisory_xact_lock(hashtext('portal_private.agent_legal_entity_identity_v1'))`;
     const entities=await tx`select id,legal_name,tax_identifier,registration_identifier from portal_private.agent_legal_entities`;
     const matches=entities.filter(a=>norm(a.legal_name)===norm(p.name)||(p.tax&&norm(a.tax_identifier)===norm(p.tax))||(p.registration&&norm(a.registration_identifier)===norm(p.registration)));
     if(matches.length){
      // A fresh register card is NOT a revival of a pre-register frozen identity.
      // Only a single, exact legacy-name match and identical independently verified
      // archived signed agency PDF can permit an otherwise blocked new identity.
      // Old entity, person, document, assignments, terms and bindings remain untouched.
      const conflict=error('AGENT_LEGAL_ENTITY_ALREADY_EXISTS',409);
      if(matches.length!==1||!hasFile||!p.signed||!sha||norm(matches[0].legal_name)!==norm(p.name))throw conflict;
      const old=await tx`select le.id,le.legal_name,le.tax_identifier,le.registration_identifier from portal_private.agent_legal_entities le
       where le.id=${matches[0].id}::uuid and le.source_system='SOURCE_FREEZE_V5/AGENT' and le.source_version='v0.4'
       and le.lifecycle_state='ACTIVE' and le.authority_state='CONFIRMED'
       and not exists(select 1 from portal_private.agent_card_profiles_v1 ac where ac.agent_legal_entity_key=le.id)
       and not exists(select 1 from portal_private.agent_user_bindings ub where ub.agent_legal_entity_key=le.id and (ub.status is distinct from 'REVOKED' or ub.revoked_at is null))
       for update of le`;
      if(old.length!==1||norm(old[0].legal_name)!==norm(p.name)||(old[0].tax_identifier&&norm(old[0].tax_identifier)!==norm(p.tax))||(old[0].registration_identifier&&norm(old[0].registration_identifier)!==norm(p.registration)))throw conflict;
      const proof=await tx`select d.id as document_id,d.agent_legal_entity_key,d.storage_object_key from portal_private.agent_agency_contract_documents d
       join portal_private.storage_objects so on so.id=d.storage_object_key
       join storage.objects ob on ob.id=so.storage_object_id and ob.bucket_id=so.bucket_id and ob.name=so.object_name
       where d.document_kind='AGENCY_CONTRACT' and d.lifecycle_state='ACTIVE' and d.authority_state in ('SOURCE_RECEIVED','CONFIRMED')
       and lower(d.sha256)=${sha} and d.byte_size=${file.size} and so.bucket_id=${BUCKET} and so.object_kind='DOCUMENT' and so.content_type='application/pdf'
       and so.storage_state='VERIFIED' and so.verified_by is not null and so.verified_at is not null and lower(so.sha256)=${sha} and so.byte_size=${file.size}
       for share of d,so,ob`;
      if(proof.length!==1||proof[0].agent_legal_entity_key!==old[0].id)throw conflict;
      legacyProof={source_entity_id:old[0].id,source_document_id:proof[0].document_id,source_storage_key:proof[0].storage_object_key,source_class:'SOURCE_FREEZE_V5/AGENT:v0.4',identity_reused:false,legacy_records_changed:false};
     }
    }
    const ids=p.clients.length?await tx`select c.id,c.client_id from portal_private.clients c join portal_private.client_card_profiles cp on cp.client_key=c.id where c.client_id=any(${p.clients.map(x=>x.id)}::text[]) and c.lifecycle_state='ACTIVE' and c.authority_state not in ('REJECTED','SUPERSEDED') for update of c`:[];
    if(ids.length!==p.clients.length)throw error('CLIENT_SELECTION_NOT_ACTIVE',409);
    if(sha){const duplicate=await tx`select 1 from portal_private.agent_card_profiles_v1 ac join portal_private.storage_objects so on so.id=ac.contract_storage_key where so.sha256=${sha} limit 1`;if(duplicate.length)throw error('AGENT_CONTRACT_ALREADY_REGISTERED',409);}
    const lifecycle=hasFile?'ACTIVE':'DRAFT',authority=hasFile?'CONFIRMED':'DRAFT';
    const personId=await nextAgentPersonId(tx);
    const person=await tx`insert into portal_private.agent_persons(agent_person_id,full_name,display_alias,tax_identifier,contact_email,contact_phone,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
      values(${personId},${personName},${personName},${p.kind==='INDIVIDUAL'?p.tax:null},${p.kind==='INDIVIDUAL'?p.email:null},${p.kind==='INDIVIDUAL'?p.phone:null},'ADMIN_PORTAL','AGENT_CARD_REGISTER_V1',now(),${authority}::portal_private.authority_state_enum,${lifecycle}::portal_private.lifecycle_state_enum) returning id`;
    let legalKey=null,agentId=personId;
    if(p.kind==='LEGAL_ENTITY'){
      const seq=await tx`select coalesce(max(substring(agent_legal_entity_id from 3)::bigint),0)+1 n from portal_private.agent_legal_entities where agent_legal_entity_id ~ '^S-[0-9]+$'`;
      agentId='S-'+String(seq[0].n).padStart(3,'0');
      const le=await tx`insert into portal_private.agent_legal_entities(agent_legal_entity_id,legal_name,tax_identifier,registration_identifier,registration_country,registered_address,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
      values(${agentId},${p.name},${p.tax},${p.registration},${p.country},${p.address},'ADMIN_PORTAL','AGENT_CARD_REGISTER_V1',now(),${authority}::portal_private.authority_state_enum,${lifecycle}::portal_private.lifecycle_state_enum) returning id`;legalKey=le[0].id;
    }
    let storageKey=null;if(hasFile){
      const o=await tx`insert into portal_private.storage_objects(bucket_id,object_name,storage_object_id,object_kind,content_type,byte_size,sha256,storage_state,created_by,verified_by,verified_at)
      values(${BUCKET},${objectName},${rawId}::uuid,'DOCUMENT','application/pdf',${file.size},${sha},'VERIFIED',${ctx.user}::uuid,${ctx.user}::uuid,now()) returning id`;storageKey=o[0].id;
      if(legalKey)await tx`insert into portal_private.agent_agency_contract_documents(document_id,agent_legal_entity_key,storage_object_key,document_kind,contract_reference,authoritative_filename,sha256,byte_size,uploaded_by)
       values(${'AGENCY-'+agentId+'-'+crypto.randomUUID().slice(0,8).toUpperCase()},${legalKey}::uuid,${storageKey}::uuid,'AGENCY_CONTRACT',${p.contractNumber},${filename},${sha},${file.size},${ctx.user}::uuid)`;
    }
    const kycApproval={source:'ADMIN_CREATE_ATTESTATION',mode:'ADMIN_INFORMATIONAL_ONLY',approvedAt:new Date().toISOString(),approvedBy:ctx.user,documentsVerified:false};
    const profile={phone:p.phone,email:p.email,website:p.website,bank:p.bank,account:p.account,bic:p.bic,contractFilename:filename,kycApproval};
    const cards=await tx`insert into portal_private.agent_card_profiles_v1(agent_person_key,agent_legal_entity_key,agent_kind,country,registered_address,profile,kyc_state,contract_reference,contract_storage_key,bilateral_signed_at,bilateral_signed_by,created_by)
     values(${person[0].id}::uuid,${legalKey}::uuid,${p.kind},${p.country},${p.address},${sql.json(profile)},'PASSED',${p.contractNumber},${storageKey}::uuid,${hasFile?new Date().toISOString():null}::timestamptz,${hasFile?ctx.user:null}::uuid,${ctx.user}::uuid) returning id`;
    for(const c of ids)await tx`insert into portal_private.agent_card_client_links_v1(agent_card_key,client_key,commission_percent,linked_by) values(${cards[0].id}::uuid,${c.id}::uuid,${p.clients.find(x=>x.id===c.client_id).percent},${ctx.user}::uuid)`;
    await audit(tx,ctx,'ADMIN_AGENT_CARD_CREATED','AGENT_CARD',agentId,req,{card_id:cards[0].id,kind:p.kind,bilateral_signed:hasFile,contract_sha256:sha,client_links:p.clients,kyc_state:'PASSED',kyc_approval:kycApproval,access_changed:false,deal_terms_changed:false,...(legacyProof?{legacy_predecessor_evidence:legacyProof}:{})});
    return{id:cards[0].id,agentId,signed:hasFile};
   });committed=true;return result;
  }finally{if(objectName&&!committed)await service.storage.from(BUCKET).remove([objectName]).catch(()=>null);}
 }
 async function updateProfile(ctx,req,id){
  if(!uuid.test(id))throw error('INVALID_AGENT_CARD_ID');
  let raw;try{raw=await req.json();}catch{throw error('INVALID_AGENT_PROFILE_FIELDS');}
  const {expectedRevision,fields,directoryChanges}=validateAgentProfilePatch(raw);
  return await sql.begin(async tx=>{
   // Lock the same identity namespace as create; update only the exact existing UUID.
   await tx`select pg_advisory_xact_lock(hashtext('portal_private.agent_identity_match_v2'))`;
   await tx`select pg_advisory_xact_lock(hashtext('portal_private.agent_legal_entity_identity_v1'))`;
   const rows=await tx`select ac.id,ac.agent_person_key,ac.agent_legal_entity_key,ac.agent_kind as kind,ac.country,ac.registered_address as address,ac.profile,ac.contract_reference as "contractNumber",ac.updated_at::text as revision,
    (ac.contract_storage_key is not null or ac.bilateral_signed_at is not null) as contract_locked,
    exists(select 1 from portal_private.storage_objects vso where vso.id=ac.contract_storage_key and vso.storage_state='VERIFIED') and ac.bilateral_signed_at is not null and ac.bilateral_signed_by is not null as directory_allowed,ap.authority_state::text as person_authority,ap.full_name as person_name,ap.tax_identifier as person_tax,ap.contact_phone,ap.contact_email,ap.display_alias,ap.agent_person_id,
    le.authority_state::text as entity_authority,le.legal_name,le.tax_identifier as entity_tax,le.registration_identifier as registration,le.agent_legal_entity_id
    from portal_private.agent_card_profiles_v1 ac join portal_private.agent_persons ap on ap.id=ac.agent_person_key
    left join portal_private.agent_legal_entities le on le.id=ac.agent_legal_entity_key
    where ac.id=${id}::uuid and ap.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and ap.authority_state not in ('REJECTED','SUPERSEDED')
    and (le.id is null or (le.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and le.authority_state not in ('REJECTED','SUPERSEDED'))) for update of ac,ap`;
   if(rows.length!==1)throw error('AGENT_CARD_NOT_FOUND',404);
   const x=rows[0];if(x.revision!==expectedRevision)throw error('AGENT_PROFILE_CHANGED_RELOAD',409);
   const legal=x.kind==='LEGAL_ENTITY',current={name:legal?x.legal_name:x.person_name,country:x.country,tax:legal?x.entity_tax:x.person_tax,registration:legal?x.registration:null,representative:legal?x.person_name:null,address:x.address,contractNumber:x.contractNumber,email:x.profile?.email??(!legal?x.contact_email:null),phone:x.profile?.phone??(!legal?x.contact_phone:null),website:x.profile?.website??null,bank:x.profile?.bank??null,account:x.profile?.account??null,bic:x.profile?.bic??null};
   const patch=Object.fromEntries(Object.entries(fields).filter(([k,v])=>(current[k]??null)!==v));
   const edited=Object.keys(patch);if(!edited.length&&!directoryChanges.length)return{id:x.id,profile_revision:x.revision,changed:false};
   if(!legal&&edited.some(k=>k==='registration'||k==='representative'))throw error('INDIVIDUAL_IDENTITY_FIELD_UNEXPECTED');
   // Signed party identities and explicit binding/authority facts cannot be revised by a card form.
   const editingIdentity=edited.some(k=>AGENT_IDENTITY_EDIT_FIELDS.includes(k));
   if(editingIdentity&&(x.contract_locked||x.person_authority!=='DRAFT'||(legal&&x.entity_authority!=='DRAFT')))throw error('AGENT_IDENTITY_CORRECTION_REQUIRES_AUTHORITY',409);
   if(x.contract_locked&&edited.includes('contractNumber'))throw error('SIGNED_AGENT_CONTRACT_IMMUTABLE',409);
   const merged={...current,...patch};
   if(legal&&!merged.tax&&!merged.registration)throw error('LEGAL_ENTITY_IDENTIFIER_REQUIRED');
   if(editingIdentity){
    const personName=legal?merged.representative:merged.name;
    const others=await tx`select full_name,display_alias,tax_identifier from portal_private.agent_persons where id<>${x.agent_person_key}::uuid`;
    if(others.some(a=>norm(a.full_name)===norm(personName)||norm(a.display_alias)===norm(personName)||(!legal&&merged.tax&&a.tax_identifier===merged.tax)))throw error('AGENT_IDENTITY_ALREADY_EXISTS',409);
    if(legal){const entities=await tx`select legal_name,tax_identifier,registration_identifier from portal_private.agent_legal_entities where id<>${x.agent_legal_entity_key}::uuid`;if(entities.some(a=>norm(a.legal_name)===norm(merged.name)||(merged.tax&&a.tax_identifier===merged.tax)||(merged.registration&&a.registration_identifier===merged.registration)))throw error('AGENT_LEGAL_ENTITY_ALREADY_EXISTS',409);}
   }
   if(editingIdentity&&((!legal&&edited.some(k=>['name','tax'].includes(k)))||(legal&&edited.includes('representative')))){
    const personName=legal?merged.representative:merged.name;
    await tx`update portal_private.agent_persons set full_name=${personName},display_alias=case when display_alias is null or display_alias=full_name then ${personName} else display_alias end,
     tax_identifier=${legal?x.person_tax:merged.tax},updated_at=now() where id=${x.agent_person_key}::uuid`;
   }
   if(!legal&&edited.some(k=>['email','phone'].includes(k)))await tx`update portal_private.agent_persons set contact_email=${merged.email},contact_phone=${merged.phone},updated_at=now() where id=${x.agent_person_key}::uuid`;
   if(legal&&edited.some(k=>['name','country','tax','registration'].includes(k)))await tx`update portal_private.agent_legal_entities set legal_name=${merged.name},registration_country=${merged.country},tax_identifier=${merged.tax},registration_identifier=${merged.registration},updated_at=now() where id=${x.agent_legal_entity_key}::uuid`;
   if(legal&&edited.includes('address'))await tx`update portal_private.agent_legal_entities set registered_address=${merged.address},updated_at=now() where id=${x.agent_legal_entity_key}::uuid`;
   const changedLinks=[];
   if(directoryChanges.length){
    if(!x.directory_allowed)throw error('SIGNED_CONTRACT_REQUIRED_FOR_ASSIGNMENTS',409);
    const existing=await tx`select l.client_key,c.client_id,l.commission_percent from portal_private.agent_card_client_links_v1 l join portal_private.clients c on c.id=l.client_key where l.agent_card_key=${id}::uuid for update of l`;
    const previous=new Map(existing.map(c=>[c.client_id,c]));
    for(const c of directoryChanges){const old=previous.get(c.id);if(c.percent===null&&!old)throw error('AGENT_DIRECTORY_LINK_NOT_FOUND',409);if(c.percent!==null&&old&&Number(old.commission_percent)===c.percent)continue;
     if(c.percent===null){await tx`delete from portal_private.agent_card_client_links_v1 where agent_card_key=${id}::uuid and client_key=${old.client_key}::uuid`;changedLinks.push({clientId:c.id,before:Number(old.commission_percent),after:null});continue;}
     const clients=await tx`select c.id from portal_private.clients c join portal_private.client_card_profiles cp on cp.client_key=c.id where c.client_id=${c.id} and c.lifecycle_state='ACTIVE' and c.authority_state not in ('REJECTED','SUPERSEDED') for update of c`;
     if(clients.length!==1)throw error('CLIENT_SELECTION_NOT_ACTIVE',409);const clientKey=clients[0].id;
     if(old){await tx`update portal_private.agent_card_client_links_v1 set commission_percent=${c.percent} where agent_card_key=${id}::uuid and client_key=${clientKey}::uuid`;}
     else{await tx`insert into portal_private.agent_card_client_links_v1(agent_card_key,client_key,commission_percent,linked_by) values(${id}::uuid,${clientKey}::uuid,${c.percent},${ctx.user}::uuid)`;}
     changedLinks.push({clientId:c.id,before:old?Number(old.commission_percent):null,after:c.percent});
    }
   }
   if(!edited.length&&!changedLinks.length)return{id:x.id,profile_revision:x.revision,changed:false};
   const profilePatch=Object.fromEntries(edited.filter(k=>['email','phone','website','bank','account','bic'].includes(k)).map(k=>[k,patch[k]]));
   const saved=edited.some(k=>k==='country'||k==='contractNumber')
    ?await tx`update portal_private.agent_card_profiles_v1 set country=${merged.country},registered_address=${merged.address},contract_reference=${merged.contractNumber},profile=profile||${sql.json(profilePatch)}::jsonb,updated_at=now() where id=${id}::uuid returning updated_at::text as revision`
    :await tx`update portal_private.agent_card_profiles_v1 set registered_address=${merged.address},profile=profile||${sql.json(profilePatch)}::jsonb,updated_at=now() where id=${id}::uuid returning updated_at::text as revision`;
   await audit(tx,ctx,'ADMIN_AGENT_CARD_PROFILE_UPDATED','AGENT_CARD',id,req,{fields:edited,contract_file_changed:false,signature_changed:false,client_links_changed:changedLinks.length>0,client_directory_delta:changedLinks,access_changed:false,deal_terms_changed:false});
   return{id:x.id,profile_revision:saved[0].revision,changed:true};
  });
 }
 async function accessTarget(id,db=sql,requireEligible=true){
  if(!uuid.test(id))throw error('INVALID_AGENT_CARD_ID');
  const rows=await db`select ac.id,ac.agent_person_key,ac.agent_legal_entity_key,ap.agent_person_id,ap.full_name as person_name,le.agent_legal_entity_id,
   (ac.contract_storage_key is not null and so.storage_state='VERIFIED' and ac.bilateral_signed_at is not null and ac.bilateral_signed_by is not null and ap.authority_state='CONFIRMED' and ap.lifecycle_state='ACTIVE' and (le.id is null or (le.authority_state='CONFIRMED' and le.lifecycle_state='ACTIVE'))) as eligible
   from portal_private.agent_card_profiles_v1 ac join portal_private.agent_persons ap on ap.id=ac.agent_person_key left join portal_private.agent_legal_entities le on le.id=ac.agent_legal_entity_key left join portal_private.storage_objects so on so.id=ac.contract_storage_key
   where ac.id=${id}::uuid and ap.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and ap.authority_state not in ('REJECTED','SUPERSEDED') and (le.id is null or (le.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and le.authority_state not in ('REJECTED','SUPERSEDED'))) for update of ac,ap`;
  if(rows.length!==1)throw error('AGENT_CARD_NOT_FOUND',404);const x=rows[0];if(requireEligible&&x.eligible!==true)throw error('AGENT_ACCESS_SIGNED_CONTRACT_REQUIRED',409);return x;
 }
 async function assertAccessAvailable(target,db=sql){
  const rows=await db`select 1 from portal_private.agent_user_bindings where agent_person_key=${target.agent_person_key}::uuid and revoked_at is null and status in ('ACTIVE','SUSPENDED') limit 1`;
  if(rows.length)throw error('AGENT_PORTAL_USER_ALREADY_EXISTS',409);
 }
 async function accessUser(cardId,userId,action,db=sql){
  if(!uuid.test(userId)||!['password','block','unblock'].includes(action))throw error('INVALID_AGENT_ACCESS_ACTION');const target=await accessTarget(cardId,db,action==='unblock');
  const rows=await db`select u.id,u.status::text,ub.id as binding_id,ub.status::text as binding_status from portal_private.agent_user_bindings ub join portal_private.portal_users u on u.id=ub.user_id
   where u.id=${userId}::uuid and u.auth_user_id is not null and u.status in ('ACTIVE','SUSPENDED') and ub.status in ('ACTIVE','SUSPENDED') and ub.revoked_at is null and ub.agent_person_key=${target.agent_person_key}::uuid and ub.agent_legal_entity_key is not distinct from ${target.agent_legal_entity_key}::uuid
   and exists(select 1 from portal_private.portal_user_roles ur where ur.user_id=u.id and ur.role='AGENT' and ur.status='ACTIVE' and ur.revoked_at is null)
   and not exists(select 1 from portal_private.portal_user_roles ur where ur.user_id=u.id and ur.role<>'AGENT' and ur.status in ('ACTIVE','SUSPENDED') and ur.revoked_at is null)
   and not exists(select 1 from portal_private.agent_user_bindings ot where ot.user_id=u.id and ot.id<>ub.id and ot.status in ('ACTIVE','SUSPENDED') and ot.revoked_at is null)
   and not exists(select 1 from portal_private.client_user_bindings cb where cb.user_id=u.id and cb.status in ('ACTIVE','SUSPENDED') and cb.revoked_at is null) for update of u,ub`;
  if(rows.length!==1)throw error('AGENT_CARD_USER_SCOPE_MISMATCH',409);const u=rows[0];if((action==='block'&&(u.status!=='ACTIVE'||u.binding_status!=='ACTIVE'))||(action==='unblock'&&(u.status!=='SUSPENDED'||u.binding_status!=='SUSPENDED')))throw error('AGENT_ACCESS_STATUS_CHANGED_RELOAD',409);return u;
 }
 async function logo(ctx,req,id){
  if(!uuid.test(id))throw error('INVALID_AGENT_CARD_ID');
  if(req.method==='GET'){
   const rows=await sql`select encode(l.png,'base64') image from portal_private.agent_card_logos_v1 l join portal_private.agent_card_profiles_v1 ac on ac.id=l.agent_card_key
    join portal_private.agent_persons ap on ap.id=ac.agent_person_key left join portal_private.agent_legal_entities le on le.id=ac.agent_legal_entity_key
    where ac.id=${id}::uuid and ap.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and ap.authority_state not in ('REJECTED','SUPERSEDED') and (le.id is null or (le.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and le.authority_state not in ('REJECTED','SUPERSEDED'))) `;
   if(rows.length!==1)throw error('LOGO_NOT_FOUND',404);
   return new Response(Uint8Array.from(atob(rows[0].image),c=>c.charCodeAt(0)),{headers:{'content-type':'image/png','cache-control':'private,no-store','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'}});
  }
  if(req.method!=='POST')throw error('METHOD_NOT_ALLOWED',405);
  if(Number(req.headers.get('content-length')||0)>355000)throw error('LOGO_TOO_LARGE',413);const raw=await req.text();if(raw.length>355000)throw error('LOGO_TOO_LARGE',413);
  let b;try{b=JSON.parse(raw);}catch{throw error('INVALID_LOGO_REQUEST');}
  if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).some(k=>!['png','sourceKind','sourceReference','confirmed'].includes(k)))throw error('INVALID_LOGO_REQUEST');
  if(b.confirmed!==true||!['COMPANY_DOCUMENT','OFFICIAL_WEBSITE','COMPANY_SUPPLIED'].includes(b.sourceKind))throw error('LOGO_CONFIRMATION_REQUIRED');
  if(typeof b.sourceReference!=='string'||!b.sourceReference.trim()||b.sourceReference.length>500||/[\u0000-\u001f]/u.test(b.sourceReference))throw error('INVALID_LOGO_SOURCE');
  let reference=b.sourceReference.trim();if(b.sourceKind==='OFFICIAL_WEBSITE'){let u;try{u=new URL(reference);}catch{throw error('INVALID_WEBSITE_REFERENCE');}if(u.protocol!=='https:'||u.username||u.password||u.href.length>500)throw error('INVALID_WEBSITE_REFERENCE');reference=u.href;}
  const image=await validateCompanyLogo(b.png),sha=await hash(image.bytes);
  return await sql.begin(async tx=>{
   const rows=await tx`select ac.id from portal_private.agent_card_profiles_v1 ac join portal_private.agent_persons ap on ap.id=ac.agent_person_key left join portal_private.agent_legal_entities le on le.id=ac.agent_legal_entity_key
    where ac.id=${id}::uuid and ap.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and ap.authority_state not in ('REJECTED','SUPERSEDED') and (le.id is null or (le.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and le.authority_state not in ('REJECTED','SUPERSEDED'))) for update of ac`;
   if(rows.length!==1)throw error('AGENT_CARD_NOT_FOUND',404);
   await tx`insert into portal_private.agent_card_logos_v1(agent_card_key,png,sha256,source_kind,source_reference,verification_origin,confirmed_by) values(${id}::uuid,decode(${b.png},'base64'),${sha},${b.sourceKind},${reference},'ADMIN_CONFIRMED',${ctx.user}::uuid)
    on conflict(agent_card_key) do update set png=excluded.png,sha256=excluded.sha256,source_kind=excluded.source_kind,source_reference=excluded.source_reference,verification_origin='ADMIN_CONFIRMED',confirmed_by=excluded.confirmed_by,confirmed_at=now()`;
   await audit(tx,ctx,'ADMIN_AGENT_LOGO_CONFIRMED','AGENT_CARD',id,req,{sha256:sha,source_kind:b.sourceKind,verification_origin:'ADMIN_CONFIRMED',access_changed:false,kyc_changed:false,contract_changed:false,client_links_changed:false});
   return{id,sha256:sha};
  });
 }
 async function download(ctx,req,id){
  if(!uuid.test(id))throw error('INVALID_AGENT_CARD_ID');
  const r=await sql`select ac.id,ac.profile,so.object_name,so.bucket_id from portal_private.agent_card_profiles_v1 ac join portal_private.storage_objects so on so.id=ac.contract_storage_key and so.storage_state='VERIFIED' where ac.id=${id}::uuid`;
  if(r.length!==1)throw error('AGENT_CONTRACT_NOT_FOUND',404);
  const x=r[0];if(x.bucket_id!==BUCKET||!String(x.object_name).startsWith('agent-card-contracts/'))throw error('INVALID_AGENT_STORAGE',500);
  const got=await service.storage.from(BUCKET).download(x.object_name);if(got.error||!got.data)throw error('STORAGE_DOWNLOAD_FAILED',502);
  await sql.begin(tx=>audit(tx,ctx,'ADMIN_AGENT_CONTRACT_DOWNLOADED','AGENT_CARD',id,req,{}));
  return new Response(got.data,{headers:{'content-type':'application/pdf','content-disposition':'attachment; filename="agent-contract.pdf"','cache-control':'no-store','x-content-type-options':'nosniff'}});
 }
 return {register,create,updateProfile,accessTarget,assertAccessAvailable,accessUser,logo,download};
}
