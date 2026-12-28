import test from 'node:test';import assert from 'node:assert/strict';import {extractClientFields} from '../portal-src/ecosystem-v2/assets/client-document-core.js';
const doc=(name,text,method='structured',side)=>({name,segments:[{text,method,locator:'1',side}]});
test('generic Russian-English KYC labels, evidence and correct coverage',()=>{
 const r=extractClientFields([doc('registration.pdf','Свидетельство о государственной регистрации\nПолное юридическое наименование | ООО «Пример»\nСтрана регистрации | Узбекистан\nРегистрационный номер | 123456\nИНН | 123456789\nЮридический адрес | г. Ташкент, ул. Примерная 1'),doc('bank.xlsx','Карточка реквизитов\nБанк | Fictional Bank\nAccount number | 12345678901234567890\nSWIFT | FBEXUZ22'),doc('kyc.xlsx','Анкета KYC\nFull legal name | ООО «Пример»\nDirector name | Иванов Иван Иванович\nContact phone | +998 90 123 45 67\nEmail | test@example.invalid')]);
 assert.equal(r.fields.legalName.v,'ООО «Пример»');assert.equal(r.fields.taxIdentifier.v,'123456789');assert.equal(r.fields.registrationCountry.v,'Узбекистан');assert.equal(r.fields.bank.v,'Fictional Bank');assert.equal(r.fields.account.v,'12345678901234567890');assert.equal(r.fields.bik.v,'FBEXUZ22');assert.equal(r.fields.director.v,'Иванов Иван Иванович');assert.equal(r.fields.email.v,'test@example.invalid');assert.ok(r.kit.includes('cert'));assert.ok(r.kit.includes('bank'));assert.ok(r.kit.includes('form'));assert.ok(!r.kit.includes('pass'));
});
test('file name alone is not evidence; empty or conflicting data not accepted',()=>{
 const r=extractClientFields([doc('Свидетельство о регистрации.pdf','Другое сообщение'),doc('bank.pdf','Bank details\nBank name | Example Bank'),doc('two.xlsx','Tax ID | 12345678'),doc('three.xlsx','Tax ID | 87654321')]);assert.ok(!r.kit.includes('cert'));assert.ok(!r.kit.includes('bank'));assert.ok(r.conflicts.taxIdentifier);assert.equal(r.fields.taxIdentifier,undefined);
});
test('supplier side excluded, scanned data tentative',()=>{
 const r=extractClientFields([doc('contract.pdf','SUPPLIER\nCompany name | RONA Trade\nTax ID | 111111111','ocr','seller'),doc('contract.pdf','BUYER\nCompany name | Independent Inc\nTax ID | 222222222','ocr','buyer')]);assert.equal(r.fields.legalName.v,'Independent Inc');assert.equal(r.fields.taxIdentifier.v,'222222222');assert.equal(r.fields.legalName.sure,false);assert.ok(!r.kit.includes('con'));
});
test('empty answer cell and guidance never populate company or tax fields',()=>{
 const r=extractClientFields([doc('blank.xlsx','KYC questionnaire\nПолное наименование / Full legal name |  | Как в реестре / As registered | Заполнить / Required\nНалоговый номер / Tax identification number |  | При отсутствии поясните / If none, explain\nЮридический адрес / Registered address |  | Улица, город, индекс, страна')]);
 assert.deepEqual(r.fields,{});assert.deepEqual(r.kit,[]);
});
