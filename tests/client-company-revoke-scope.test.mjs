import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const j=readFileSync('portal-src/ecosystem-v2/assets/admin-clients.js','utf8');
test('company-specific revoke uses only existing active contract bindings belonging to selected company',()=>{
 const s=j.slice(j.indexOf('function revokeAccessDialog('),j.indexOf('function passwordDialog('));
 assert.match(s,/x\.users/);assert.match(s,/v\.id===u\.id&&v\.status==='ACTIVE'/);assert.match(s,/x\.contracts\|\|\[\]/);assert.match(s,/c\.id===v\.contractId/);
 assert.match(s,/post\('\/access\/users\/'\+encodeURIComponent\(u\.id\)\+'\/contracts\/'\+encodeURIComponent\(id\)\+'\/revoke'/);
 assert.doesNotMatch(s,/\/delete|\/block|deleteUser/);
 const legacy=readFileSync('supabase/functions/rona-admin-authority/index.ts','utf8');
 assert.match(legacy,/changeBinding\(ctx,req,revoke\[1\],decodeURIComponent\(revoke\[2\]\),'revoke'\)/);
});
test('technical restore event is displayed as the approved Russian history label',()=>{
 assert.match(j,/ADMIN_COMPANY_RESTORED_IN_NEW_REGISTER:'Создана карточка компании'/);
});
