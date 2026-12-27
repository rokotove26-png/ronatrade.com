import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

// Evaluate only the gateway's pure scope/binding helpers, without importing
// its DB/Edge server or issuing requests. Tests exercise actual source logic.
const source=readFileSync('supabase/functions/rona-mcp-gateway/index.js','utf8');
function exactOne(re){const matches=[...source.matchAll(new RegExp(re.source,'g'))];assert.equal(matches.length,1,`expected one canonical source definition ${re}`);return matches[0][0];}
const binding=exactOne(/const COORDINATE_PILOT_BINDINGS=Object\.freeze\(\{[\s\S]*?\}\);/);
const functions=['scopeHas','coordinationEnabled','scopeAllowed','gatewayScopes','roleArgInjected'].map(name=>exactOne(new RegExp(`function ${name}\\([^\\n]*?\\)\\{[^\\n]*\\}`))).join('\n');
const actual=new Function(binding+'\n'+functions+'\nreturn {coordinationEnabled,scopeAllowed,gatewayScopes,roleArgInjected}')();
const sys=Object.freeze({server_slug:'rona-mcp-system-admin-pilot',business_role:'SYSTEM_ADMIN',identity_id:'AI-SYSTEM-ADMIN'});

test('approved System Admin pilot is fixed to its canonical role and identity',()=>{
  assert.equal(actual.coordinationEnabled(sys),true);
  assert.equal(actual.scopeAllowed(sys,'mcp:read mcp:coordinate'),true);
  assert.deepEqual(actual.gatewayScopes(sys.server_slug),['mcp:read','mcp:coordinate','offline_access']);
  assert.match(readFileSync('functions/system-admin-pilot/[[path]].js','utf8'),/proxyBoundRoleRequest\(context,'system-admin-pilot'\)/);
  assert.ok(JSON.parse(readFileSync('_routes.json','utf8')).include.includes('/system-admin-pilot/*'));
});
test('wrong role, identity, primary or unregistered slug cannot coordinate',()=>{
  for(const delta of [{business_role:'FINANCE'},{identity_id:'AI-FINANCE'},{server_slug:'rona-mcp-system-admin'},{server_slug:'unknown'}]){
    const cfg={...sys,...delta};assert.equal(actual.coordinationEnabled(cfg),false);assert.equal(actual.scopeAllowed(cfg,'mcp:read mcp:coordinate'),false);
  }
  assert.deepEqual(actual.gatewayScopes('rona-mcp-system-admin'),['mcp:read','offline_access']);
});
test('caller role laundering remains forbidden for reads and writes',()=>{
  for(const field of ['role','business_role','identity_id','ai_identity_id','functional_role','server_slug','token_id','owner_admin'])assert.equal(actual.roleArgInjected({[field]:'SYNTHETIC'}),true);
  assert.equal(actual.roleArgInjected({task_id:'SYNTHETIC'}),false);
  assert.match(source,/roleArgInjected\(args\)\)return\{error:'ROLE_ARGUMENT_FORBIDDEN'\}/);
  assert.match(source,/roleArgInjected\(args\)\)return deniedWrite\(cfg,auth,ids,name,args,'ROLE_ARGUMENT_FORBIDDEN'\)/);
});
test('technical-only SYS authority and all authoritative business mutations remain blocked',()=>{
  assert.match(source,/SYSTEM_ADMIN:new Set\(\['TASK','SYSTEM'\]\)/);
  assert.match(source,/SYSTEM_ADMIN'&&!\['TECHNICAL','SYSTEM','SECURITY'\]\.includes\(String\(x\.authority_domain\)\.toUpperCase\(\)\)\)return\{ok:false,code:'SYSTEM_ADMIN_BUSINESS_WRITE_BLOCKED'/);
  assert.match(source,/SYSTEM_ADMIN'\)\{if\(!\['SYSTEM','TASK'\]\.includes\(type\)\)return deniedWrite\(cfg,auth,ids,name,args,'SYSTEM_ADMIN_BUSINESS_HANDOFF_BLOCKED'/);
  assert.doesNotMatch(source,/name:'(?:deal_status_write|payment_status_write|accounting_close|shipment_fact_create|rail_movement_fact_create|publication_publish|contract_mutate|document_mutate|client_binding_mutate)'/);
});
