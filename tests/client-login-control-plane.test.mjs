import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clientLoginAddress as cp} from '../supabase/functions/rona-admin-control-plane/client-login-address.js';
import {clientLoginAddress as web} from '../functions/portal/client-login-address.js';
const source=readFileSync('supabase/functions/rona-admin-control-plane/index.ts','utf8');
test('the production admin proxy calls the control plane, not the client authority',()=>{
 assert.match(readFileSync('functions/portal/[[path]].js','utf8'),/fetch\(\x60\$\{ADMIN_CONTROL_PLANE_API\}\$\{upstreamPath\}/);
 assert.match(source,/path === "\/access\/users".*createAccessUser/);
});
test('actual client creation path supports username without contact email and keeps safeguards',async()=>{
 const code=source.slice(source.indexOf('async function createClientUser('),source.indexOf('async function createAgentUser('));
 const auths=[],audits=[], bindings=[];
 const fakeSql=Object.assign(()=>[],{begin:async f=>f((strings,...args)=>{if(strings.join('').includes('client_user_bindings'))bindings.push(args);return [];})});
 const factory=new Function('requiredText','validatePassword','clientLoginAddress','assertLoginAvailable','bindingEligible','contractCandidate','createAuthUser','sql','crypto','audit','service',code+';return createClientUser;');
 const f=factory((v,n)=>{if(!v)throw Error(n);return v;},p=>{assert.equal(p.length,12);return p;},cp,async n=>assert.equal(n,'TestUser'),async id=>({contract_id:id,contract_key:'test-contract',client_key:'test-company'}),async()=>null,async (e,p,l,n)=>{auths.push({e,l,n});return 'test-auth';},fakeSql,globalThis.crypto,async(...a)=>audits.push(a.at(-1)),{auth:{admin:{deleteUser:async()=>{}}}});
 const data=await f({user:'admin'},null,{name:'Synthetic user',login:'TestUser',initialPassword:'SamplePass1!',contractIds:['test-contract']});
 assert.equal(auths[0].e,await web('testuser')); assert.equal(audits[0].email,null);assert.equal(audits[0].auth_identity_kind,'INTERNAL_LOGIN');
 assert.deepEqual(data.linkedContractIds,['test-contract']); assert.equal(bindings.length,1);
 assert.match(source,/await assertPasswordPersisted\(authId, password\)/);
 assert.match(source.slice(source.indexOf('async function createAgentUser(')),/requiredText\(b.email, "EMAIL", 320\)/);
});
