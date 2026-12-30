// Display-only directory for the new, owner-managed agent cards.
// It does not create assignments, deal grants, price entitlements or access.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Only owner-approved metadata; never expose storage/contract/deal identifiers.
const validContractDate=v=>v===null||(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v);
export function projectAgentClientContract(v){
 if(!v||typeof v.number!=='string'||!v.number.trim()||v.number.length>320||v.status!=='ACTIVE'||!validContractDate(v.effectiveFrom)||!validContractDate(v.effectiveTo)||(v.effectiveFrom&&v.effectiveTo&&v.effectiveFrom>v.effectiveTo))return null;
 return {number:v.number.trim(),status:v.status,effectiveFrom:v.effectiveFrom,effectiveTo:v.effectiveTo};
}
export async function readCurrentAgentDirectory(db,identity,adminEntity,authorizedDealsByClient=new Map()){
 const person=String(identity?.agent_person_key||'');
 const legal=identity?.agent_legal_entity_key==null?null:String(identity.agent_legal_entity_key);
 if(!uuid.test(person)||(legal!==null&&!uuid.test(legal)))return {status:'NOT_AVAILABLE',clients:[],legalEntity:null};
 // For a normal session the active binding's person AND legal identity must match.
 // An administrator's read-only entity preview already binds the exact person;
 // fail closed if that person represents more than one current agent card.
 const rows=await db`
 with eligible as materialized (
   select ac.id,le.agent_legal_entity_id,le.legal_name
   from portal_private.agent_card_profiles_v1 ac
   join portal_private.agent_persons ap on ap.id=ac.agent_person_key
   left join portal_private.agent_legal_entities le on le.id=ac.agent_legal_entity_key
   where ac.agent_person_key=${person}::uuid
     and (${adminEntity===true}::boolean or ac.agent_legal_entity_key is not distinct from ${legal}::uuid)
     and ap.lifecycle_state='ACTIVE'
     and ap.authority_state not in ('REJECTED','SUPERSEDED')
     and (ac.agent_legal_entity_key is null or (le.lifecycle_state='ACTIVE' and le.authority_state not in ('REJECTED','SUPERSEDED')))
   order by ac.id limit 2
 ), cardinality as (select count(*)::int card_count from eligible),
 chosen as (select e.* from eligible e cross join cardinality c where c.card_count=1)
 select c.card_count,ch.agent_legal_entity_id,ch.legal_name,
        d.client_id,d.legal_name as client_name,d.registration_country,
        d.contract_number,d.contract_status,d.effective_from,d.effective_to
 from cardinality c left join chosen ch on true
 left join lateral (
   select cl.client_id,cl.legal_name,cl.registration_country,
          current_contract.contract_number,current_contract.contract_status,current_contract.effective_from,current_contract.effective_to
   from portal_private.agent_card_client_links_v1 l
   join portal_private.clients cl on cl.id=l.client_key
   join portal_private.client_card_profiles cp on cp.client_key=cl.id
   left join lateral (
     select min(btrim(ct.current_external_contract_number)) contract_number,
            min(ct.contract_status::text) contract_status,
            to_char(min(ct.effective_from),'YYYY-MM-DD') effective_from,
            to_char(min(ct.effective_to),'YYYY-MM-DD') effective_to
     from portal_private.contracts ct
     where ct.client_key=cl.id
       and cl.authority_state in ('CONFIRMED','VERIFIED')
       and ct.lifecycle_state='ACTIVE'
       and ct.authority_state in ('CONFIRMED','VERIFIED')
       and ct.contract_status='ACTIVE'
       and ct.signed_contract_confirmed_at is not null
       and nullif(btrim(ct.current_external_contract_number),'') is not null
       and (ct.effective_from is null or ct.effective_from<=current_date)
       and (ct.effective_to is null or ct.effective_to>=current_date)
     having count(*)=1
   ) current_contract on true
   where l.agent_card_key=ch.id
     and cl.lifecycle_state='ACTIVE'
     and cl.authority_state not in ('REJECTED','SUPERSEDED')
   order by cl.legal_name,cl.client_id
 ) d on true
 order by d.legal_name,d.client_id
 `;
 if(!Array.isArray(rows)||!rows.length)return {status:'NOT_AVAILABLE',clients:[],legalEntity:null};
 const cardCount=Number(rows[0].card_count);
 if(cardCount!==1)return {status:cardCount>1?'AMBIGUOUS':'NOT_AVAILABLE',clients:[],legalEntity:null};
 const clients=[],seen=new Set();
 for(const r of rows){
   const id=typeof r.client_id==='string'?r.client_id:'';
   const name=typeof r.client_name==='string'?r.client_name:'';
   if(!id||!name||seen.has(id))continue;
   seen.add(id);
   // Directory membership alone can never create access to a deal.
   const grants=authorizedDealsByClient.get(id);
   clients.push({clientId:id,name,country:typeof r.registration_country==='string'?r.registration_country:null,deals:Array.isArray(grants)?[...new Set(grants.map(String))]:[],contract:projectAgentClientContract({number:r.contract_number,status:r.contract_status,effectiveFrom:r.effective_from,effectiveTo:r.effective_to})});
 }
 const r=rows[0];
 return {status:'READY',clients,legalEntity:r.agent_legal_entity_id?{id:String(r.agent_legal_entity_id),name:String(r.legal_name||'')}:null};
}
