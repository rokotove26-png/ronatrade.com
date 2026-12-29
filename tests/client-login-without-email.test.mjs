import test from 'node:test';
import assert from 'node:assert/strict';
import {clientLoginAddress as portal} from '../functions/portal/client-login-address.js';
import {clientLoginAddress as edge} from '../supabase/functions/rona-admin-client-authority/client-login-address.js';
import {onRequest} from '../functions/portal/[[path]].js';
import {readFileSync} from 'node:fs';
test('same internal account identity on both sides, case insensitive, no real address', async()=>{
 const a=await portal('  Crait  '); assert.equal(a,await edge('CRAIT'));
 assert.match(a,/^rona-client-[a-f0-9]{48}@example\.invalid$/);
 assert.notEqual(a,await edge('Fargona'));
 await assert.rejects(edge('name@example.com'),/INVALID_LOGIN/);
});
test('actual login route maps plain name, preserves existing email, enforces origin and denies bad password',async()=>{
 const saved=globalThis.fetch, calls=[];
 globalThis.fetch=async (url, opts)=>{calls.push(JSON.parse(opts.body)); return new Response(JSON.stringify({error:'invalid_grant'}),{status:400});};
 try {
  for(const name of ['Crait','existing@example.com']){
   const req=new Request('https://ronaoil.com/portal/auth/login',{method:'POST',headers:{origin:'https://ronaoil.com','content-type':'application/json'},body:JSON.stringify({identifier:name,password:'synthetic-invalid-password'})});
   const res=await onRequest({request:req});assert.equal(res.status,401);
   assert.equal(calls.at(-1).email,name.includes('@')?name:await edge(name));
  }
  const req=new Request('https://ronaoil.com/portal/auth/login',{method:'POST',headers:{origin:'https://example.com','content-type':'application/json'},body:JSON.stringify({identifier:'Crait',password:'fake'})});
  assert.equal((await onRequest({request:req})).status,403);assert.equal(calls.length,2);
 }finally{globalThis.fetch=saved;}
});
test('client user modal contains no contact inputs or submitted contact values',()=>{
 const js=readFileSync('portal-src/ecosystem-v2/assets/admin-clients.js','utf8');
 const dialog=js.slice(js.indexOf('function userDialog()'),js.indexOf('function passwordDialog()'));
 assert.match(dialog,/name="login"/);assert.match(dialog,/name="contract"/);
 assert.doesNotMatch(dialog,/name="(?:email|phone)"|f\.get\('(email|phone)'\)/);
});
