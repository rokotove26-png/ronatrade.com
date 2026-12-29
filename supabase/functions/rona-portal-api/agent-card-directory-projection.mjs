// Display-only directory for the new, owner-managed agent cards.
// It does not create assignments, deal grants, price entitlements or access.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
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
        d.client_id,d.legal_name as client_name,d.registration_country
 from cardinality c left join chosen ch on true
 left join lateral (
   select cl.client_id,cl.legal_name,cl.registration_country
   from portal_private.agent_card_client_links_v1 l
   join portal_private.clients cl on cl.id=l.client_key
   join portal_private.client_card_profiles cp on cp.client_key=cl.id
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
   clients.push({clientId:id,name,country:typeof r.registration_country==='string'?r.registration_country:null,deals:Array.isArray(grants)?[...new Set(grants.map(String))]:[]});
 }
 const r=rows[0];
 return {status:'READY',clients,legalEntity:r.agent_legal_entity_id?{id:String(r.agent_legal_entity_id),name:String(r.legal_name||'')}:null};
}
