import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {stripTypeScriptTypes} from 'node:module';
const src=readFileSync('supabase/functions/rona-admin-client-authority/index.ts','utf8');
const core=src.slice(src.indexOf('function companyIdentity('),src.indexOf('function validatePassword('));
const {legalStem,historicContractKey,countryKey}=new Function(stripTypeScriptTypes(core,{mode:'transform'})+'; return {legalStem,historicContractKey,countryKey};')();
test('same exact legal stem across standard LLC forms, not similar companies',()=>{
 assert.equal(legalStem('Общество с ограниченной ответственностью «EXAMPLE TRADE»'),legalStem('EXAMPLE TRADE LLC'));
 assert.notEqual(legalStem('EXAMPLE TRADING LLC'),legalStem('EXAMPLE TRADE LLC'));
 assert.equal(countryKey('Узбекистан'),countryKey('Uzbekistan'));
 assert.equal(historicContractKey('01/РТ-01-1926'),historicContractKey('01/RT-01-1926'));
 assert.notEqual(historicContractKey('01/РТ-01-1926'),historicContractKey('01/RT-02-1926'));
});
test('historical alias restoration requires explicit contract confirmation and verified signed contract',()=>{
 const draft=src.slice(src.indexOf('async function createDraftCompany('),src.indexOf('async function createDraftCompany(')+6500);
 assert.match(draft,/candidates.length!==1\|\|!b.confirmedContractNumber\|\|b.bilateralContractConfirmed!==true/);
 assert.match(draft,/so.storage_state='VERIFIED'/);
 assert.match(draft,/historicContractKey\(c.current_external_contract_number\)===expected/);
 assert.match(draft,/historical_records_preserved:true,contract_created:false,access_created:false/);
});
test('standard Russian LLC abbreviation and Latin alias match exact same primary name',()=>{
 assert.equal(legalStem('ОсОО «Пример (Example)»'),legalStem('Общество с ограниченной ответственностью \\"Пример\\"'));
 assert.equal(countryKey('Кыргызская Республика'),countryKey('Kyrgyz Republic'));
});
