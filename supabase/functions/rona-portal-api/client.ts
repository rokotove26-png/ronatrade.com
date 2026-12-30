import "./client-deal-economics-projection.ts";
import "./client-payments-v7-projection.ts";
import { sql, type Ctx, isAdminEntityClient } from "./shared.ts";

export async function clientBootstrap(c:Ctx){
  const bound=c.impersonation?.effectiveRole==="CLIENT"?c.impersonation.targetClientKey:null;
  const adminEntity=isAdminEntityClient(c);
  const contexts=adminEntity
    ?await sql`
      select distinct
        cl.client_id,cl.legal_name,cl.registration_country,cl.registered_address,
        null::text as contact_phone,
        ct.contract_id,ct.current_external_contract_number,ct.contract_status,ct.effective_from,ct.effective_to,
        ct.signed_contract_confirmed_at,ct.updated_at
      from portal_private.clients cl
      join portal_private.contracts ct on ct.client_key=cl.id
      where cl.id=${bound}::uuid
        and cl.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
        and cl.authority_state not in ('REJECTED'::portal_private.authority_state_enum,'SUPERSEDED'::portal_private.authority_state_enum)
        and ct.lifecycle_state not in ('ARCHIVED'::portal_private.lifecycle_state_enum,'SUPERSEDED'::portal_private.lifecycle_state_enum)
        and ct.authority_state<>'REJECTED'::portal_private.authority_state_enum
      order by cl.legal_name,ct.contract_id
    `
    :await sql`select distinct cl.client_id,cl.legal_name,cl.registration_country,cl.registered_address,bp.contact_phone,ct.contract_id,ct.current_external_contract_number,ct.contract_status,ct.effective_from,ct.effective_to,ct.signed_contract_confirmed_at,ct.updated_at from portal_private.client_user_bindings b join portal_private.clients cl on cl.id=b.client_key join portal_private.contracts ct on ct.id=b.contract_key left join portal_private.client_user_binding_profiles bp on bp.binding_id=b.id where b.user_id=${c.user}::uuid and (${bound}::uuid is null or b.client_key=${bound}::uuid) and portal_private.client_user_has_contract_access(${c.user}::uuid,ct.id,now()) order by cl.legal_name,ct.contract_id`;

  // Directory-only sibling metadata for a real user's preview. The current
  // bearer deliberately remains bound to its original target. A sibling needs
  // a fresh Admin handoff, which checks the same effective user's live grant.
  const portalUserPreview=c.impersonation?.effectiveRole==="CLIENT"&&c.impersonation.subjectMode==="PORTAL_USER"&&Boolean(bound);
  const previewSwitch=portalUserPreview&&contexts.length
    ?{effective_portal_user_id:c.user,target_client_id:String(contexts[0].client_id),
      siblings:await sql`select distinct cl.client_id,cl.legal_name,cl.registration_country,ct.contract_id,ct.current_external_contract_number,ct.contract_status,ct.effective_from,ct.effective_to
        from portal_private.client_user_bindings b
        join portal_private.clients cl on cl.id=b.client_key
        join portal_private.contracts ct on ct.id=b.contract_key
        where b.user_id=${c.user}::uuid and b.client_key<>${bound}::uuid
          and b.status='ACTIVE' and b.revoked_at is null and b.valid_from<=now() and (b.valid_to is null or b.valid_to>now())
          and b.lifecycle_state='ACTIVE' and b.authority_state in ('CONFIRMED','VERIFIED')
          and cl.lifecycle_state='ACTIVE' and cl.authority_state in ('CONFIRMED','VERIFIED')
          and portal_private.client_user_has_contract_access(${c.user}::uuid,ct.id,now())
        order by cl.legal_name,ct.contract_id`}
    :null;

  // Legacy price-book data is retired from the current cabinet. No price lookup.
  return{
    generated_at:new Date().toISOString(),
    data_contract:adminEntity?"1.4-admin-entity-preview":"1.4",
    requires_context_selection:contexts.length>1,
    contexts,price_authority:[],selected_context:null,
    applications:[] as unknown[],deals:[] as unknown[],documents:[] as unknown[],payments:[] as unknown[],
    shipments:[] as unknown[],rail_documents:[] as unknown[],market:[] as unknown[],notifications:[] as unknown[],
    admin_entity_preview:adminEntity,client_preview_switch:previewSwitch
  };
}

export async function clientShipments(c:Ctx,clientId:string,contractId:string){
  const bound=c.impersonation?.effectiveRole==="CLIENT"?c.impersonation.targetClientKey:null;
  const adminEntity=isAdminEntityClient(c);
  const context=adminEntity
    ?await sql`select ct.id as contract_key,cl.id as client_key from portal_private.clients cl join portal_private.contracts ct on ct.client_key=cl.id where cl.client_id=${clientId} and ct.contract_id=${contractId} and cl.id=${bound}::uuid limit 1`
    :await sql`select ct.id as contract_key,cl.id as client_key from portal_private.clients cl join portal_private.contracts ct on ct.client_key=cl.id where cl.client_id=${clientId} and ct.contract_id=${contractId} and (${bound}::uuid is null or cl.id=${bound}::uuid) and portal_private.client_user_has_contract_access(${c.user}::uuid,ct.id,now()) limit 1`;
  if(context.length!==1)return null;
  return adminEntity
    ?await sql`select s.id as shipment_key,s.shipment_id,d.deal_id,s.shipment_status::text,s.origin_location,s.destination_location,s.planned_departure_at,s.actual_departure_at,s.planned_arrival_at,s.actual_arrival_at,s.closed_at from portal_private.shipments s join portal_private.deals d on d.id=s.deal_key join portal_private.clients cl on cl.id=d.client_key join portal_private.contracts ct on ct.id=d.contract_key where cl.id=${bound}::uuid and cl.client_id=${clientId} and ct.contract_id=${contractId} and s.client_key=cl.id order by s.created_at desc`
    :await sql`select s.id as shipment_key,s.shipment_id,d.deal_id,s.shipment_status::text,s.origin_location,s.destination_location,s.planned_departure_at,s.actual_departure_at,s.planned_arrival_at,s.actual_arrival_at,s.closed_at from portal_private.shipments s join portal_private.deals d on d.id=s.deal_key join portal_private.clients cl on cl.id=d.client_key join portal_private.contracts ct on ct.id=d.contract_key where cl.client_id=${clientId} and ct.contract_id=${contractId} and s.client_key=cl.id and portal_private.client_user_has_contract_access(${c.user}::uuid,ct.id,now()) and portal_private.client_user_has_shipment_access(${c.user}::uuid,s.id,now()) order by s.created_at desc`;
}
