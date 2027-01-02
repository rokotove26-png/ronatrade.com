import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
const base='supabase/functions/';
const read=p=>readFileSync(base+p,'utf8');
const sha=p=>createHash('sha256').update(readFileSync(base+p)).digest('hex');
// Exact verified deployed production wrapper chain, not a bypassing plain index.
const approved={
 'rona-portal-api/payments-v8-production-hardening.ts':'f0b63f704f26dfc2ae2268b270bade0480b7ba1e9fb1f69c989c125d3ba540ff',
 'rona-portal-api/application-business-bootstrap-v2.ts':'ed270f0d0351a258485a240bf7631227da7b4fde79a3cf5b3b2c302659c34b77',
 'rona-portal-api/stage24-bootstrap.ts':'d7d4606c1e51d47d30d6b13289c6345fc3787a140809a9b425eed463a5ad13b0',
 'rona-portal-api/stage23-bootstrap.ts':'e15c5611ba0877b7fc831fa72601c764540e45680d7ab14ba6aaff0333020243',
 'rona-portal-api/stage21-bootstrap.ts':'79993529ad08e4aacb07cdc2fdbe62f8cb95fbf6177d9a3462399e81da5e818d',
 'rona-portal-api/bootstrap.ts':'cdf0afa5408cf4a0de727ff7a4488db41974a1855c25ef1e860f512aa4485b9a',
 'rona-admin-control-plane/owner-auth-fallback-wrapper.ts':'e004b5536e9dc1ba9597eb03aeaa7b3a4667b97ae45ba743aa8716d9d9dafb4c',
 'rona-portal-api/deno.json':'969f03f7291b5451268b71367243776c829cb56e3bc3f06fab88f23d1b81623a',
 'rona-admin-control-plane/deno.json':'969f03f7291b5451268b71367243776c829cb56e3bc3f06fab88f23d1b81623a'
};
test('live wrapper bytes and exact import chain remain unchanged; verified JWT is mandatory',()=>{
 for(const [p,h] of Object.entries(approved)){
  if(p==='rona-portal-api/application-business-bootstrap-v2.ts'&&sha(p)!==h){
   // Exact owner-approved application-only PDF validator wiring. Prove the
   // import and injected dependency reverse to the original live wrapper;
   // no prior finance/payment behavior or verified JWT requirement may change.
   const current=read(p),newHash='80a7e3025d0b81243632ee96086b82333c7a01c52e700532e824797748e62590';
   const manifest=JSON.parse(readFileSync('governance/owner-approved-next-five-package-20270102.json','utf8'));
   assert.equal(manifest.productionBase,'e939f28d07afa8c000ef82bb801a170db6330836');assert.equal(manifest.files[base+p],newHash);assert.equal(sha(p),newHash,p);
   const addedImport="import {createApplicationPdfValidator} from '../_shared/client-application-business-v2/application-pdf-v1.mjs';\n";
   const addedDependency=",validateApplicationPdf:async (bytes:Uint8Array)=>createApplicationPdfValidator(await import('npm:pdf-lib@1.17.1'))(bytes)";
   assert.equal(current.split(addedImport).length,2);assert.equal(current.split(addedDependency).length,2);
   assert.equal(createHash('sha256').update(current.replace(addedImport,'').replace(addedDependency,'')).digest('hex'),h,p);continue;
  }
  if(p!=='rona-portal-api/bootstrap.ts'||sha(p)===h){assert.equal(sha(p),h,p);continue;}
  // Exact owner-approved, count-only Monitor enrichment. Prove the two
  // additions reverse byte-for-byte to the deployed wrapper; all other
  // wrappers and the import/JWT assertions below remain unchanged.
  const current=read(p),newHash='74e68eda0d84d0196a7e9088ce34402d1e52669801acf76a224df265e3f8be5b';
  const manifest=JSON.parse(readFileSync('governance/owner-approved-native-monitoring-center-release-20270102.json','utf8'));
  assert.equal(manifest.productionBase,'ca8766f4856727f67eb967b5b0e1defe839447aa');
  assert.equal(manifest.files[base+p],newHash);assert.equal(sha(p),newHash,p);
  const addedDirectory=`          payload.data.company_directory=directory.map((row:any,i:number)=>{
            const ctx=contexts[i];
            const count=ctx?.client_id===row.client_id&&ctx?.contract_id===row.contract_id?ctx.monitoring_deals_total:null;
            return {...row,monitoring_deals_total:Number.isSafeInteger(count)&&count>=0?count:null};
          });`;
  const addedMetric='              monitoring_deals_total:Number.isSafeInteger(payload.data.monitoring_deals_total)&&payload.data.monitoring_deals_total>=0?payload.data.monitoring_deals_total:null,\n';
  assert.equal(current.split(addedDirectory).length,2);assert.equal(current.split(addedMetric).length,2);
  const historical=current.replace(addedDirectory,'          payload.data.company_directory=directory;').replace(addedMetric,'');
  assert.equal(createHash('sha256').update(historical).digest('hex'),h,p);
 }
 const chain=['payments-v8-production-hardening.ts','application-business-bootstrap-v2.ts','stage24-bootstrap.ts','stage23-bootstrap.ts','stage21-bootstrap.ts','bootstrap.ts'];
 for(let i=0;i<chain.length-1;i++)assert.ok(read('rona-portal-api/'+chain[i]).includes('./'+chain[i+1]));
 assert.match(read('rona-portal-api/bootstrap.ts'),/import "\.\/index\.ts"/);
 assert.match(read('rona-admin-control-plane/owner-auth-fallback-wrapper.ts'),/await import\('\.\/index\.ts'\)/);
 const config=readFileSync('supabase/config.toml','utf8');
 assert.match(config,/\[functions\.rona-portal-api\]\s*verify_jwt = true\s*entrypoint = "\.\/functions\/rona-portal-api\/payments-v8-production-hardening\.ts"/);
});
function response(body,status=200){return new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});}
async function executeWrapper(path,inner,globals={}){
 let served=null;const Deno={serve(first,second){served=typeof first==='function'?first:second;return {finished:Promise.resolve(),shutdown(){},ref(){},unref(){}};}};
 const qaImport=async()=>Deno.serve(inner);
 let source=read(path);
 // Mock ONLY external imports/database and inner registration, execute the
 // actual unchanged deployed outer wrapper logic with a synthetic handler.
 source=source.replace(/^import [^\n]+;\n/gm,'').replace(/await import\((['"])[^'"]+\1\)/g,'await qaImport()');
 const js=stripTypeScriptTypes(source,{mode:'transform'});
 const context=vm.createContext({Deno,qaImport,Request,Response,Headers,URL,URLSearchParams,atob,crypto,console,...globals});
 await vm.runInContext('(async()=>{'+js+'\n})()',context);assert.equal(typeof served,'function');return served;
}
test('actual Payments V8 outer wrapper delegates new scoped routes unchanged and retains authority intercept',async()=>{
 const paths=[];let sqlCalls=0,authCalls=0;
 const serve=await executeWrapper('rona-portal-api/payments-v8-production-hardening.ts',async req=>{paths.push(new URL(req.url).pathname);return response({ok:true,data:{source:'QA_SCOPED_CORE_SENTINEL'}});},{
  apiRoute:u=>u.pathname,
  sql:()=>{sqlCalls++;throw Error('Unexpected Finance SQL on unrelated reference route');},
  authenticate:async()=>{authCalls++;return {user:'QA_USER',name:'QA',roles:['AGENT'],sid:'QA_SESSION',exp:'2030-01-01'};},
  send:(_origin,status,body)=>response(body,status),isAuthDbUnavailable:()=>false,
  buildConfirmedFundingAggregate:()=>{throw Error('unexpected finance aggregate');},buildPaymentsCurrencyAggregates:()=>{throw Error('unexpected finance currency projection');}
 });
 for(const route of ['/v1/market-native-reference','/v1/client/lpg-market-reference','/v1/agent/lpg-market-reference','/v1/agent/commercial-proposals']){
  const r=await serve(new Request('https://qa.invalid'+route));assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,data:{source:'QA_SCOPED_CORE_SENTINEL'}});
 }
 assert.equal(paths.length,4);assert.equal(sqlCalls,0);assert.equal(authCalls,0);
 const auth=await serve(new Request('https://qa.invalid/session/authority'));assert.equal(auth.status,200);assert.equal((await auth.json()).authority,'PORTAL_SESSION_AUTHORITY_V1');assert.equal(paths.length,4);assert.equal(authCalls,1);
});
test('actual Admin owner fallback delegates LPG reference and preserves exact verified-owner route',async()=>{
 const paths=[];const serve=await executeWrapper('rona-admin-control-plane/owner-auth-fallback-wrapper.ts',async req=>{paths.push(new URL(req.url).pathname);return response({ok:true,data:'QA_ADMIN_CORE'});});
 const r=await serve(new Request('https://qa.invalid/prices/lpg-market-reference'));assert.equal(r.status,200);assert.equal((await r.json()).data,'QA_ADMIN_CORE');
 const denied=await serve(new Request('https://qa.invalid/owner-auth-fallback'));assert.equal(denied.status,401);
 const source=read('rona-admin-control-plane/owner-auth-fallback-wrapper.ts'),constant=name=>source.match(new RegExp("const "+name+"='([^']+)'"))[1];
 // Synthetic claims only. Actual signature verification is the mandatory
 // Supabase verify_jwt gateway; this isolated test cannot authenticate anyone.
 const claims={iss:constant('EXPECTED_ISSUER'),sub:constant('OWNER_AUTH_USER_ID'),email:constant('OWNER_EMAIL'),role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+60,session_id:'QA_SESSION',app_metadata:{portal_identity:constant('OWNER_IDENTITY')}};
 const req=j=>new Request('https://qa.invalid/owner-auth-fallback',{headers:{authorization:'Bearer qa.'+Buffer.from(JSON.stringify(j)).toString('base64url')+'.qa'}});
 assert.equal((await serve(req({...claims,iss:'https://invalid.example'}))).status,403);
 assert.equal((await serve(req(claims))).status,200);assert.deepEqual(paths,['/prices/lpg-market-reference']);
});
