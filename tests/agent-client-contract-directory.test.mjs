import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {readCurrentAgentDirectory,projectAgentClientContract} from '../supabase/functions/rona-portal-api/agent-card-directory-projection.mjs';
import {onRequest} from '../functions/portal/api/[[path]].js';
const uid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const dt={number:'SYNTHETIC-CURRENT',status:'ACTIVE',effectiveFrom:'2020-01-01',effectiveTo:'2099-12-31'};
test('actual SQL selects exactly one current confirmed signed contract for direct agent card, never other records',async()=>{
 const db=new PGlite();
 try{
 await db.exec(`
 create schema portal_private;
 create table portal_private.agent_card_profiles_v1(id uuid,agent_person_key uuid,agent_legal_entity_key uuid);
 create table portal_private.agent_persons(id uuid,lifecycle_state text,authority_state text);
 create table portal_private.agent_legal_entities(id uuid,agent_legal_entity_id text,legal_name text,lifecycle_state text,authority_state text);
 create table portal_private.agent_card_client_links_v1(agent_card_key uuid,client_key uuid);
 create table portal_private.clients(id uuid,client_id text,legal_name text,registration_country text,lifecycle_state text,authority_state text);
 create table portal_private.client_card_profiles(client_key uuid);
 create table portal_private.contracts(client_key uuid,current_external_contract_number text,contract_status text,lifecycle_state text,authority_state text,signed_contract_confirmed_at timestamptz,effective_from date,effective_to date,secret_pdf text,bank text);
 `);
 for(const [card,person,legal] of [[1,3,5],[2,4,6]]){
  await db.query("insert into portal_private.agent_persons values ($1,'ACTIVE','CONFIRMED')",[uid(person)]);
  await db.query("insert into portal_private.agent_legal_entities values ($1,'SYNTHETIC-AGENT-ID','Synthetic agent','ACTIVE','CONFIRMED')",[uid(legal)]);
  await db.query("insert into portal_private.agent_card_profiles_v1 values ($1,$2,$3)",[uid(card),uid(person),uid(legal)]);
 }
 for(let n=11;n<=20;n++){
  await db.query("insert into portal_private.clients values ($1,$2,$3,'QA',$4,$5)",[uid(n),'Q'+n,'Synthetic Company '+n,n===18?'ARCHIVED':'ACTIVE',n===19?'DRAFT':'CONFIRMED']);
  await db.query("insert into portal_private.client_card_profiles values ($1)",[uid(n)]);
  await db.query("insert into portal_private.agent_card_client_links_v1 values ($1,$2)",[uid(n===20?2:1),uid(n)]);
 }
 const add=(n,number,lifecycle='ACTIVE',signed=true,from='2020-01-01',to='2099-12-31',authority='CONFIRMED',status='ACTIVE')=>db.query("insert into portal_private.contracts values ($1,$2,$3,$4,$5,case when $6::boolean then now() else null end,$7::date,$8::date,'SYNTHETIC-SECRET-PDF','SYNTHETIC-SECRET-BANK')",[uid(n),number,status,lifecycle,authority,signed,from,to]);
 await add(11,dt.number);await add(11,'SYNTHETIC-OLD','ARCHIVED');await add(12,'SYNTHETIC-NO-DATE','ACTIVE',true,null,null);
 await add(13,'SYNTHETIC-AMBIGUOUS-1');await add(13,'SYNTHETIC-AMBIGUOUS-2');
 await add(14,'SYNTHETIC-EXPIRED','ACTIVE',true,'2000-01-01','2001-01-01');await add(15,'SYNTHETIC-FUTURE','ACTIVE',true,'2098-01-01','2099-01-01');
 await add(16,'SYNTHETIC-UNSIGNED','ACTIVE',false);await add(18,'SYNTHETIC-ARCHIVED');await add(19,'SYNTHETIC-UNCONFIRMED');await add(20,'SYNTHETIC-OTHER');
 const sql=async(strings,...args)=>(await db.query(strings.map((x,i)=>i===0?x:'$'+i+x).join(''),args)).rows;
 const a={agent_person_key:uid(3),agent_legal_entity_key:uid(5)},b={agent_person_key:uid(4),agent_legal_entity_key:uid(6)};
 const out=await readCurrentAgentDirectory(sql,a,false),by=Object.fromEntries(out.clients.map(x=>[x.clientId,x.contract]));
 assert.equal(out.status,'READY');assert.deepEqual(by.Q11,dt);
 assert.deepEqual(by.Q12,{number:'SYNTHETIC-NO-DATE',status:'ACTIVE',effectiveFrom:null,effectiveTo:null});
 for(const n of [13,14,15,16,17,19])assert.equal(by['Q'+n],null);
 assert.ok(!('Q18' in by)&&!('Q20' in by));assert.doesNotMatch(JSON.stringify(out),/SECRET|SYNTHETIC-OLD|SYNTHETIC-EXPIRED|SYNTHETIC-OTHER/);
 assert.deepEqual((await readCurrentAgentDirectory(sql,a,true)).clients,out.clients);
 assert.deepEqual((await readCurrentAgentDirectory(sql,{...a,agent_legal_entity_key:uid(6)},false)).clients,[]);
 assert.deepEqual((await readCurrentAgentDirectory(sql,b,false)).clients.map(x=>x.clientId),['Q20']);
 await db.query("insert into portal_private.agent_card_profiles_v1 values ($1,$2,$3)",[uid(7),uid(3),uid(6)]);
 assert.deepEqual(await readCurrentAgentDirectory(sql,{...a,agent_legal_entity_key:null},true),{status:'AMBIGUOUS',clients:[],legalEntity:null});
 }finally{await db.close()}
});
test('both server whitelist boundaries remove extras or deny invalid metadata',async()=>{
 const extras={...dt,pdfUrl:'SYNTHETIC-SECRET',bank:'SYNTHETIC-SECRET',contractId:'SYNTHETIC-SECRET'};
 assert.deepEqual(projectAgentClientContract(extras),dt);
 for(const invalid of [{...dt,number:' '},{...dt,status:'CANCELLED'},{...dt,effectiveFrom:'2026-02-31'},{...dt,effectiveFrom:'2099-12-31',effectiveTo:'2020-01-01'},{...dt,effectiveTo:undefined}])assert.equal(projectAgentClientContract(invalid),null);
 const original=globalThis.fetch;
 globalThis.fetch=async()=>new Response(JSON.stringify({ok:true,data:{directoryStatus:'READY',directoryClients:[{clientId:'QA',name:'Synthetic company',deals:[],contract:extras},{clientId:'QB',name:'Invalid',deals:[],contract:{...dt,effectiveFrom:'2026-02-31'}}]}}),{status:200,headers:{'content-type':'application/json'}});
 try{
  const request=new Request('https://ronaoil.com/portal/api/v1/agent/bootstrap',{headers:{cookie:'rona_portal_at=SYNTHETIC-AUTH'}}),response=await onRequest({request}),json=await response.json();
  assert.equal(response.status,200);assert.deepEqual(json.data.directoryClients[0].contract,dt);assert.equal(json.data.directoryClients[1].contract,null);assert.doesNotMatch(JSON.stringify(json),/SYNTHETIC-SECRET/);
 }finally{globalThis.fetch=original}
 const edge=readFileSync('supabase/functions/rona-portal-api/index.ts','utf8');
 assert.match(edge,/contract:projectAgentClientContract\(r\.contract\)/);
 assert.match(edge,/import \{projectAgentClientContract\} from "\.\/agent-card-directory-projection\.mjs"/);
});
