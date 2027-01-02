// OWNER_VISUAL_APPROVAL: CLIENT_DEALS_ATTENTION_CLOSEOUT_PARITY_V1
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const deals=readFileSync('assets/portal-runtime/client-deals-authoritative-v1.js','utf8');
const closeout=readFileSync('assets/portal-runtime/client-closeout-documents-v1.js','utf8');
const attach=readFileSync('scripts/attach-client-deals-authoritative-v1.mjs','utf8');
const owner=readFileSync('supabase/functions/rona-owner-acceptance/index.ts','utf8');
const cache=readFileSync('scripts/emit-client-runtime-cache-policy.mjs','utf8');
const migration=readFileSync('supabase/migrations/20261005172000_client_closeout_document_kinds_v1.sql','utf8');
const portalApi=readFileSync('functions/portal/api/[[path]].js','utf8');

test('Client ATTENTION CLOSEOUT opens dedicated client workspace instead of native deal passport',()=>{
  assert.match(deals,/20261005-client-deals-authoritative-closeout-v14/);
  assert.match(deals,/dealStage\(d\)==='ATTENTION'/);
  assert.match(deals,/closeout_stage/);
  assert.match(deals,/rona:client:closeout-open/);
  assert.match(deals,/event\.stopImmediatePropagation\(\)/);
  assert.match(closeout,/20261005-client-closeout-documents-v3/);
  assert.match(closeout,/rona:client:closeout-open/);
});

test('Client CLOSEOUT workspace mirrors six-document set but preserves Owner completion authority',()=>{
  for(const value of [
    'Подписанное дополнительное соглашение',
    'Инвойс',
    'Инструкция по возврату порожних вагонов',
    'ЖД коды на возврат порожних вагонов',
    'СМГС с отметкой о выдаче груза',
    'СМГС №2 на порожние вагоны',
    'SMGS_DELIVERY_STAMP',
    'SMGS_EMPTY_WAGONS',
    'Клиент не может самостоятельно перевести сделку в «Завершенные»'
  ]) assert.ok(closeout.includes(value),value);
  assert.doesNotMatch(closeout,/Завершить сделку/);
  assert.doesNotMatch(closeout,/\/admin\/deals\//);
});

test('Client can upload only two CLOSEOUT SMGS kinds and Admin impersonation stays read-only',()=>{
  assert.match(owner,/CLIENT_CLOSEOUT_DOCUMENT_KINDS/);
  assert.match(owner,/'delivery-stamp':'SMGS_DELIVERY_STAMP'/);
  assert.match(owner,/'empty-wagons':'SMGS_EMPTY_WAGONS'/);
  assert.match(owner,/clientCloseoutDealAccess/);
  assert.match(owner,/client_user_has_deal_access/);
  assert.match(owner,/DEAL_NOT_IN_CLOSEOUT/);
  assert.match(owner,/CLIENT_CLOSEOUT_DOCUMENT_ALREADY_UPLOADED/);
  assert.match(owner,/ctx\.impersonation\?\.subjectMode==='ADMIN_ENTITY'/);
  assert.match(closeout,/ADMIN ENTITY · READ ONLY/);
  assert.match(closeout,/Загрузка недоступна в режиме просмотра/);
});

test('Client CLOSEOUT document routes are narrow and use existing storage/download workflow',()=>{
  assert.ok(owner.includes('closeout-documents'));
  assert.match(owner,/delivery-stamp\|empty-wagons/);
  assert.match(owner,/registerClientCloseoutPdf/);
  assert.match(owner,/registerDealPdf\(ctx,req,dealId,kind,true\)/);
  assert.match(closeout,/\/v1\/client\/documents\//);
  assert.match(closeout,/\/download/);
  assert.match(closeout,/const API='\/portal\/api'/);
  assert.doesNotMatch(closeout,/\/portal\/owner-api/);
  assert.match(portalApi,/CLIENT_CLOSEOUT_API/);
  assert.match(portalApi,/isClientCloseoutPath/);
  assert.match(portalApi,/clientCloseoutOwnerPath/);
  assert.match(portalApi,/CLIENT_CLOSEOUT_OWNER_ACCEPTANCE_V1/);
  assert.match(closeout,/FormData/);
  assert.match(closeout,/application\/pdf/);
});

test('Canonical Client build attaches one closeout runtime with no-store cache policy',()=>{
  assert.match(attach,/client-closeout-documents-v1\.js\?v=20261005-client-closeout-v3-imp-tab/);
  assert.match(attach,/20261005-client-closeout-documents-v3/);
  assert.match(attach,/CLIENT_CLOSEOUT_DOCUMENTS_RUNTIME_NOT_SINGLE/);
  assert.match(cache,/client-closeout-documents-v\*\.js/);
});


test('Deal document-kind constraint permits the complete CLOSEOUT document set',()=>{
  for(const kind of [
    'ADDENDUM','INVOICE','SIGNED_ADDENDUM',
    'EMPTY_WAGON_RETURN_INSTRUCTION','EMPTY_WAGON_RETURN_RAIL_CODES',
    'SMGS_DELIVERY_STAMP','SMGS_EMPTY_WAGONS'
  ]) assert.ok(migration.includes(`'${kind}'`),kind);
  assert.match(migration,/drop constraint if exists owner_deal_documents_document_kind_check/);
  assert.match(migration,/add constraint owner_deal_documents_document_kind_check/);
});


test('Client CLOSEOUT portal bridge preserves admin impersonation and multipart upload semantics',()=>{
  assert.match(portalApi,/const CLIENT_CLOSEOUT_API=.*rona-owner-acceptance/);
  assert.ok(portalApi.includes("const targetRoleRoute=/^\\/v1\\/(client|agent)(\\/|$)/.test(path)"));
  assert.match(portalApi,/x-rona-admin-impersonation-token/);
  assert.match(portalApi,/x-rona-impersonation-tab/);
  assert.match(portalApi,/const closeoutUpload=isClientCloseoutUpload\(path,request\.method\)/);
  assert.match(portalApi,/signedAddendumUpload\?source\.trim\(\):null/);
  assert.match(portalApi,/if\(uploadParts\.source\)fd\.append\('sourceUnsignedDocumentId'/);
  assert.match(portalApi,/x-rona-impersonation-ended/);
  assert.match(portalApi,/IMPERSONATION_SESSION_INVALID/);
  assert.match(closeout,/new URLSearchParams\(location\.search\)\.get\('impSession'\)/);
  assert.match(closeout,/headers\.set\('x-rona-impersonation-tab',impersonationTab\)/);
  assert.match(closeout,/IMPERSONATION_TAB_RE/);
});


test('CLOSEOUT projection is server-internal and no longer depends on ADMIN JWT context',()=>{
  assert.match(owner,/async function closeoutProjectionForDealKey\(dealKey,reader=sql\)/);
  assert.match(owner,/rail_deal_monitoring_control_v1/);
  assert.match(owner,/deal_finance_authority_payments_v8_read_v1/);
  assert.match(owner,/rail_operational_current_position_v1/);
  assert.match(owner,/rail_xlsx_resolution_effective_v1/);
  assert.match(owner,/post_rail_completion_attention/);
  assert.match(owner,/closeout_balance_direction/);
  const clientBlock=owner.slice(owner.indexOf('async function clientCloseoutDealAccess'),owner.indexOf('async function clientCloseoutDocuments'));
  const completeBlock=owner.slice(owner.indexOf('async function completeDealFromCloseout'),owner.indexOf('async function paymentHandoff'));
  assert.doesNotMatch(clientBlock,/owner_deals_current_v4/);
  assert.doesNotMatch(completeBlock,/owner_deals_current_v4/);
  assert.match(clientBlock,/closeoutProjectionForDealKey\(d\.deal_key\)/);
  assert.match(completeBlock,/closeoutProjectionForDealKey\(current\.id,tx\)/);
  assert.match(completeBlock,/isolation level serializable/);
  assert.match(completeBlock,/assertRailCloseoutCurrent\(readiness,body\)/);
  assert.ok(completeBlock.indexOf('assertRailCloseoutCurrent(readiness,body)')<completeBlock.indexOf('ensureCloseoutAssistantArchiveTask(tx,ctx,current,dealId)'));
  assert.match(completeBlock,/validateRailCloseoutConfirmation/);
});
