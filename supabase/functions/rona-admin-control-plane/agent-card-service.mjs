import {validateAgentCard,error} from './agent-card-validation.mjs';
const BUCKET='rona-portal-private',MAX_PDF=20*1024*1024;
const hash=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
const norm=x=>String(x||'').trim().normalize('NFKC').replace(/\s+/gu,' ').toLowerCase().replace(/ё/g,'е');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Only called after the established control plane has verified ADMIN role + active session.
export function createAgentCardService({sql,service,audit,nextAgentPersonId}){
 async function register(){
  return await sql`
 select ac.id,ac.agent_kind as kind,coalesce(le.agent_legal_entity_id,ap.agent_person_id) agent_id,
 coalesce(le.legal_name,ap.full_name) name,ac.country,ac.registered_address as address,
 coalesce(le.tax_identifier,ap.tax_identifier) tax,le.registration_identifier registration,
 case when le.id is not null then ap.full_name else null end representative,
 ac.profile,ac.kyc_state,ac.contract_reference as contract_number,
 (ac.contract_storage_key is not null and so.storage_state='VERIFIED') signed,
 coalesce((select jsonb_agg(jsonb_build_object('id',c.client_id,'name',c.legal_name,'percent',l.commission_percent) order by c.legal_name)
 from portal_private.agent_card_client_links_v1 l join portal_private.clients c on c.id=l.client_key
 where l.agent_card_key=ac.id and c.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and c.authority_state not in ('REJECTED','SUPERSEDED')),'[]'::jsonb) clients
 from portal_private.agent_card_profiles_v1 ac join portal_private.agent_persons ap on ap.id=ac.agent_person_key
 left join portal_private.agent_legal_entities le on le.id=ac.agent_legal_entity_key
 left join portal_private.storage_objects so on so.id=ac.contract_storage_key
 where ap.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and ap.authority_state not in ('REJECTED','SUPERSEDED')
 and (le.id is null or (le.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and le.authority_state not in ('REJECTED','SUPERSEDED')))
 order by coalesce(le.legal_name,ap.full_name)`;
 }
 async function create(ctx,req){
  let form,raw;try{form=await req.formData();raw=JSON.parse(String(form.get('profile')||''));}catch{throw error('INVALID_AGENT_FORM')}
  const file=form.get('file'),hasFile=file instanceof File;
  const p=validateAgentCard(raw,hasFile);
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
    if(p.kind==='LEGAL_ENTITY'){
     await tx`select pg_advisory_xact_lock(hashtext('portal_private.agent_legal_entity_identity_v1'))`;
     const entities=await tx`select legal_name,tax_identifier,registration_identifier from portal_private.agent_legal_entities`;
     if(entities.some(a=>norm(a.legal_name)===norm(p.name)||(p.tax&&a.tax_identifier===p.tax)||(p.registration&&a.registration_identifier===p.registration)))throw error('AGENT_LEGAL_ENTITY_ALREADY_EXISTS',409);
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
    const profile={phone:p.phone,email:p.email,bank:p.bank,account:p.account,bic:p.bic,contractFilename:filename};
    const cards=await tx`insert into portal_private.agent_card_profiles_v1(agent_person_key,agent_legal_entity_key,agent_kind,country,registered_address,profile,contract_reference,contract_storage_key,bilateral_signed_at,bilateral_signed_by,created_by)
     values(${person[0].id}::uuid,${legalKey}::uuid,${p.kind},${p.country},${p.address},${sql.json(profile)},${p.contractNumber},${storageKey}::uuid,${hasFile?new Date().toISOString():null}::timestamptz,${hasFile?ctx.user:null}::uuid,${ctx.user}::uuid) returning id`;
    for(const c of ids)await tx`insert into portal_private.agent_card_client_links_v1(agent_card_key,client_key,commission_percent,linked_by) values(${cards[0].id}::uuid,${c.id}::uuid,${p.clients.find(x=>x.id===c.client_id).percent},${ctx.user}::uuid)`;
    await audit(tx,ctx,'ADMIN_AGENT_CARD_CREATED','AGENT_CARD',agentId,req,{card_id:cards[0].id,kind:p.kind,bilateral_signed:hasFile,contract_sha256:sha,client_links:p.clients,access_changed:false,deal_terms_changed:false});
    return{id:cards[0].id,agentId,signed:hasFile};
   });committed=true;return result;
  }finally{if(objectName&&!committed)await service.storage.from(BUCKET).remove([objectName]).catch(()=>null);}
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
 return {register,create,download};
}
