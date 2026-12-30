import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {onRequest as bootstrapRoute} from '../functions/portal/api/v1/client/bootstrap.js';

const TAB='55555555-5555-4555-8555-555555555555',USER='11111111-1111-4111-8111-111111111111',NEW_TAB='66666666-6666-4666-8666-666666666666';
const row=(client_id,contract_id)=>({client_id,contract_id,legal_name:'Synthetic '+client_id,current_external_contract_number:'Contract '+contract_id});
const target=row('TEST-A','CON-A'),sibling=row('TEST-B','CON-B');
const directory={...target,source:'AUTHORITATIVE_AUTHORIZED_CONTEXT_DIRECTORY_DB',documents_predicate:'CURRENT_EFFECTIVE_CONTRACTUAL_ONLY',applications_total:1,deals_total:2,documents_total:3,current_signed_contract:null};
const fixture=()=>({contexts:[target],company_directory_source:directory.source,company_directory:[directory],price_authority:[],client_preview_switch:{target_client_id:target.client_id,effective_portal_user_id:USER,siblings:[{...sibling,contact_phone:'ignored',price:999}]}});
const request=(preview=true)=>new Request('https://ronaoil.com/portal/api/v1/client/bootstrap',{headers:{cookie:'rona_portal_at=ACCESS'+(preview?'; rona_admin_imp=OPAQUE':''),...(preview?{'x-rona-impersonation-tab':TAB}:{})}});
async function gateway(data,preview=true){
  const original=globalThis.fetch;
  globalThis.fetch=async input=>{
    const url=String(input);
    if(url.includes('/v1/client/bootstrap'))return new Response(JSON.stringify({ok:true,data}),{status:200});
    if(url.includes('/rest/v1/rpc/portal_client_recent_event_results_v1'))return new Response('[]',{status:200});
    throw Error('Unexpected upstream request: '+url);
  };
  try{const response=await bootstrapRoute({request:request(preview)});assert.equal(response.status,200);return (await response.json()).data;}
  finally{globalThis.fetch=original;}
}
const src=readFileSync('portal-src/ecosystem-v2/assets/client-canonical-live.js','utf8');
function canonical(tab,fetcher){
  const code=src.slice(src.indexOf('const SCOPE_SECTIONS='),src.indexOf('async function chooseFirm'));
  const box={location:{search:tab?'?impSession='+tab:'',assign:url=>box.navigated=url},URLSearchParams,URL,AbortController,setTimeout,clearTimeout,setInterval,clearInterval,RONA_LANG:{lang:'ru'},C:{},fx:{},f:{},phone:false,calm:true,D:{addEventListener(){}},window:{addEventListener(){}},FIRMS:[],firm:-1,fetch:fetcher,say:msg=>box.notice=msg,navigated:null};
  vm.createContext(box);
  // Match the canonical shell's script order; exercise the real sales-only module.
  vm.runInContext(readFileSync('portal-src/ecosystem-v2/assets/published-price-view.js','utf8'),box);
  vm.runInContext(readFileSync('portal-src/ecosystem-v2/assets/published-price-chart.js','utf8'),box);
  vm.runInContext(code+'\n globalThis.load=data=>{const rows=authorizedFirms(data);FIRMS.push(...rows);return rows};globalThis.switchRow=switchPreview;',box);
  return box;
}

test('authorized sibling cards are shown, but target bearer remains scoped and fresh strict handoff is required',async()=>{
  const data=await gateway(fixture());
  assert.equal(data.contexts.length,1);
  assert.equal(data.client_preview_switch.siblings.length,1);
  assert.equal(data.client_preview_switch.siblings[0].contact_phone,undefined);
  assert.equal(data.client_preview_switch.siblings[0].price,undefined);
  let init;
  const box=canonical(TAB,async(url,requestInit)=>{assert.equal(url,'/portal/admin-authority/impersonation/start');init=requestInit;return new Response(JSON.stringify({ok:true,data:{targetPath:'/portal/client',impersonation:{id:NEW_TAB,effectiveRole:'CLIENT',effectivePortalUserId:USER,subjectMode:'PORTAL_USER'}}}),{status:200})});
  const rows=box.load(data);
  assert.equal(rows.length,2);
  assert.equal(rows[1].previewSibling,true);
  assert.equal(rows[1].pdf,null);
  assert.equal(rows[1].docs,null);
  assert.equal(box.window.RONA_CLIENT_CONTEXT.getAuthorizedContexts().length,1);
  await box.switchRow(rows[1]);
  assert.deepEqual(JSON.parse(init.body),{kind:'COMPANY',entityId:'TEST-B',targetPortalUserId:USER,requireExactPortalUser:true});
  assert.equal(init.headers.authorization,undefined);
  assert.equal(init.credentials,'same-origin');
  assert.equal(box.navigated,'/portal/client?impSession='+NEW_TAB);
});

test('direct login and ADMIN_ENTITY never receive impersonation sibling metadata',async()=>{
  const direct=await gateway(fixture(),false);
  assert.equal(direct.client_preview_switch,null);
  const adminEntity=await gateway({...fixture(),admin_entity_preview:true});
  assert.equal(adminEntity.client_preview_switch,null);
  assert.equal(adminEntity.admin_entity_preview,true);
  assert.throws(()=>canonical(TAB).load({...fixture(),admin_entity_preview:true}),/CLIENT_PREVIEW_DIRECTORY_INVALID/);
  assert.throws(()=>canonical(TAB).load({...fixture(),contexts:[target,sibling]}),/CLIENT_IMPERSONATION_SCOPE_INVALID/);
});

test('duplicates, same target and malformed sibling entries cannot cross projection boundary',async()=>{
  for(const siblings of [[sibling,sibling],[target],[{client_id:'TEST-B'}]]){
    const data=fixture();data.client_preview_switch.siblings=siblings;
    assert.equal((await gateway(data)).client_preview_switch,null);
    assert.throws(()=>canonical(TAB).load(data),/CLIENT_PREVIEW_DIRECTORY_INVALID/);
  }
});

test('revoked grant rejection or wrong effective user response does not navigate',async()=>{
  for(const response of [
    new Response(JSON.stringify({ok:false,code:'TARGET_PORTAL_USER_NOT_FOUND'}),{status:409}),
    new Response(JSON.stringify({ok:true,data:{targetPath:'/portal/client',impersonation:{id:NEW_TAB,effectiveRole:'CLIENT',effectivePortalUserId:'wrong',subjectMode:'PORTAL_USER'}}}),{status:200}),
  ]){
    const box=canonical(TAB,async()=>response);
    const rows=box.load(await gateway(fixture()));
    await box.switchRow(rows[1]);
    assert.equal(box.navigated,null);
    assert.ok(box.notice);
  }
});

test('backend directory requires live grants; strict handoff cannot fall back to another user; mutation authority stays bound',()=>{
  const backend=readFileSync('supabase/functions/rona-portal-api/client.ts','utf8');
  assert.match(backend,/b\.user_id=\$\{c\.user\}::uuid and b\.client_key<>\$\{bound\}::uuid/);
  assert.match(backend,/b\.status='ACTIVE' and b\.revoked_at is null and b\.valid_from<=now\(\) and \(b\.valid_to is null or b\.valid_to>now\(\)\)/);
  assert.match(backend,/portal_private\.client_user_has_contract_access\(\$\{c\.user\}::uuid,ct\.id,now\(\)\)/);
  const control=readFileSync('supabase/functions/rona-admin-control-plane/admin-entity-control-v1.ts','utf8');
  assert.match(control,/requireExactPortalUser===true[\s\S]*?!users\.some[\s\S]*?fail\("TARGET_PORTAL_USER_NOT_FOUND",409\)/);
  assert.ok(control.indexOf('requireExactPortalUser===true')<control.indexOf("end_reason='REPLACED_BY_NEW_SESSION'"));
  assert.match(control,/end_reason='REPLACED_BY_NEW_SESSION'/);
});
