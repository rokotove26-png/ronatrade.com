import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  augmentFinancePilotToolsList,
  createFinancePaymentsV7NativeHooks,
  FINANCE_PILOT_LEGACY_TOOL_NAMES,
  FINANCE_PILOT_MAIL_READ_TOOL_NAMES,
  FINANCE_PILOT_OFFICE_TOOL_NAMES,
} from '../../supabase/functions/rona-mcp-gateway/finance-payments-v7-extension.mjs';

import { buildRegistryContract } from '../../supabase/functions/rona-mcp-gateway/state-projection.mjs';

const gateway = readFileSync('supabase/functions/rona-mcp-gateway/index.ts', 'utf8');
const finance = readFileSync('supabase/functions/rona-mcp-gateway/finance-payments-v7-extension.mjs', 'utf8');

function tool(name, marker = name) {
  return {
    name,
    title: `legacy:${marker}`,
    description: `legacy tool ${marker}`,
    inputSchema: { type: 'object', additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  };
}

function toolsResponse(tools) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id: 7, result: { tools } }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function mcpRequest(segment, method = 'tools/list', name = null) {
  return new Request(`https://example.supabase.co/functions/v1/rona-mcp-gateway/${segment}/mcp`, {
    method: 'POST',
    headers: { authorization: 'Bearer test-only-token' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 7, method, params: name ? { name, arguments: {} } : {} }),
  });
}

test('MCP gateway keeps the canonical single Deno.serve owner', () => {
  assert.match(gateway, /const originalServe = Deno\.serve\.bind\(Deno\)/);
  assert.equal((gateway.match(/\(Deno\)\.serve = function/g) || []).length, 1);
  assert.doesNotMatch(gateway, /mutableDeno|financeServe|FINANCE_GATEWAY_UPSTREAM_HANDLER_NOT_CAPTURED/);
  assert.doesNotMatch(gateway, /await import\(UPSTREAM\)/);
  assert.match(gateway, /36727a94820e1e85e95d4abfc5d6aab8234c5c18\/supabase\/functions\/rona-mcp-gateway\/index\.js/);
});

test('Finance Pilot tools/list preserves legacy business tools and admits only allowlisted recovery, mail reads and four role-scoped office tools', async () => {
  assert.equal(FINANCE_PILOT_LEGACY_TOOL_NAMES.length, 8);
  const legacy = FINANCE_PILOT_LEGACY_TOOL_NAMES.map((name, i) => tool(name, `legacy-${i}`));
  const infraNames = ['execution_checkpoint_read','execution_checkpoint_submit'];
  const infra = infraNames.map(name => tool(name, name));
  const mail = FINANCE_PILOT_MAIL_READ_TOOL_NAMES.map(name => tool(name, name));
  const officeNames = ['coordination_detail','exception_cockpit','document_handoff_reply_submit','task_complete'];
  assert.deepEqual(FINANCE_PILOT_OFFICE_TOOL_NAMES, officeNames);
  const office = officeNames.map(name => ({
    ...tool(name),
    annotations: { ...tool(name).annotations, readOnlyHint: ['coordination_detail','exception_cockpit'].includes(name) },
    securitySchemes: [{ type: 'oauth2', scopes: [['coordination_detail','exception_cockpit'].includes(name) ? 'mcp:read' : 'mcp:coordinate'] }],
  }));
  const upstream = toolsResponse([...legacy, ...infra, ...mail, ...office, tool('mail_send', 'must-filter'), tool('task_close'), tool('finance_event_submit'), tool('future-helper', 'future'), office[0]]);

  const response = await augmentFinancePilotToolsList(mcpRequest('finance-pilot'), upstream);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-rona-finance-tools-count'), '8');
  assert.equal(response.headers.get('x-rona-finance-infra-tools-count'), '2');
  assert.equal(response.headers.get('x-rona-finance-mail-read-tools-count'), '4');
  assert.equal(response.headers.get('x-rona-finance-office-tools-count'), '4');

  const body = await response.json();
  const names = body.result.tools.map(t => t.name);
  assert.deepEqual(names, [...FINANCE_PILOT_LEGACY_TOOL_NAMES, ...infraNames, ...FINANCE_PILOT_MAIL_READ_TOOL_NAMES, ...officeNames]);
  assert.equal(names.length, 18);
  for (const excluded of ['mail_send','task_close','finance_event_submit','future-helper']) assert.ok(!names.includes(excluded));
  for (const upstreamTool of office) assert.deepEqual(body.result.tools.find(t => t.name === upstreamTool.name), upstreamTool);

  for (let i = 0; i < legacy.length; i += 1) {
    assert.deepEqual(body.result.tools[i], legacy[i], `legacy tool changed: ${legacy[i].name}`);
  }
});

test('ordinary Finance and all other role routes remain untouched by Finance normalization', async () => {
  const legacy = FINANCE_PILOT_LEGACY_TOOL_NAMES.map(name => tool(name));
  const upstreamTools = [...legacy, tool('coordination_detail')];
  const routes = [
    'finance',
    'legal',
    'legal-pilot',
    'operations',
    'operations-pilot',
    'market-analyst',
    'market-analyst-pilot',
    'rail-logistics',
    'rail-logistics-pilot',
    'assistant',
    'system-admin',
    'system-admin-pilot',
  ];

  for (const route of routes) {
    const response = await augmentFinancePilotToolsList(mcpRequest(route), toolsResponse(upstreamTools));
    const body = await response.json();
    assert.deepEqual(body.result.tools.map(t => t.name), upstreamTools.map(t => t.name), route);
    assert.equal(response.headers.get('x-rona-finance-tools-count'), null, route);
  }
});

test('Finance compatibility hook has no direct write tool implementation', async () => {
  const hooks = createFinancePaymentsV7NativeHooks({ sql: null });
  const direct = await hooks.toolCall(mcpRequest('finance-pilot', 'tools/call', 'finance_event_submit'), {
    jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'finance_event_submit', arguments: {} },
  });
  assert.equal(direct, null);
  assert.doesNotMatch(finance, /name:\s*['"]finance_event_submit['"]/);
  assert.doesNotMatch(finance, /persist_finance_event_v7/);
});

test('Finance Pilot with incomplete legacy surface fails closed without inventing tools', async () => {
  const readOnly = FINANCE_PILOT_LEGACY_TOOL_NAMES.slice(0, 3).map(name => tool(name));
  const response = await augmentFinancePilotToolsList(mcpRequest('finance-pilot'), toolsResponse(readOnly));
  const body = await response.json();
  assert.deepEqual(body.result.tools.map(t => t.name), FINANCE_PILOT_LEGACY_TOOL_NAMES.slice(0, 3));
});

test('Finance allowlist does not synthesize missing lifecycle tools or change descriptors', async () => {
  const legacy = FINANCE_PILOT_LEGACY_TOOL_NAMES.map(name => tool(name));
  const readOnly = tool('coordination_detail');
  const response = await augmentFinancePilotToolsList(mcpRequest('finance-pilot'), toolsResponse([...legacy, readOnly]));
  const body = await response.json();
  assert.deepEqual(body.result.tools, [...legacy, readOnly]);
  assert.equal(response.headers.get('x-rona-finance-office-tools-count'), '1');
  for (const name of ['exception_cockpit','document_handoff_reply_submit','task_complete']) assert.ok(!body.result.tools.some(t => t.name === name));
});

test('Finance registry reports 18 enabled only from existing descriptors and preserves runtime scope gates', async () => {
  const office = FINANCE_PILOT_OFFICE_TOOL_NAMES.map(name => ({
    ...tool(name),
    annotations: { ...tool(name).annotations, readOnlyHint: ['coordination_detail','exception_cockpit'].includes(name) },
  }));
  const registered = [
    ...FINANCE_PILOT_LEGACY_TOOL_NAMES.map(name => tool(name)),
    ...['execution_checkpoint_read','execution_checkpoint_submit'].map(name => tool(name)),
    ...FINANCE_PILOT_MAIL_READ_TOOL_NAMES.map(name => tool(name)), ...office,
  ];
  const response = await augmentFinancePilotToolsList(mcpRequest('finance-pilot'), toolsResponse(registered));
  const enabled = (await response.json()).result.tools;
  const ctx = {role:'FINANCE', identity_id:'AI-FINANCE', server_slug:'rona-mcp-finance-pilot', scope:'mcp:read mcp:coordinate'};
  const registry = await buildRegistryContract(ctx, registered, enabled, enabled);
  assert.equal(registry.reconciliation.enabled_count, 18);
  assert.equal(registry.reconciliation.authorized_count, 18);
  assert.deepEqual(registry.reconciliation.intentionally_filtered, []);
  const readRegistry = await buildRegistryContract({...ctx,scope:'mcp:read'}, registered, enabled, enabled);
  assert.ok(readRegistry.authorized.names.includes('coordination_detail'));
  assert.ok(readRegistry.authorized.names.includes('exception_cockpit'));
  assert.ok(!readRegistry.authorized.names.includes('task_complete'));
  assert.ok(!readRegistry.authorized.names.includes('document_handoff_reply_submit'));
});
