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
test('Arabic KYC document, Arabic-Indic identifiers and bank details',()=>{
 const r=extractClientFields([doc('ar.pdf','شهادة التسجيل\nاسم الشركة | شركة المثال للتجارة\nدولة التسجيل | الإمارات العربية المتحدة\nرقم السجل التجاري | ١٢٣٤٥٦٧٨\nالرقم الضريبي | ٩٨٧٦٥٤٣٢١\nالعنوان القانوني | دبي، شارع المثال\nاسم المدير | أحمد المثال\nالبريد الإلكتروني | test@example.invalid\nرقم الهاتف | +٩٧١ ٥٠ ١٢٣ ٤٥٦٧'),doc('bank-ar.pdf','البيانات المصرفية\nاسم البنك | بنك المثال\nرقم الحساب | ١٢٣٤٥٦٧٨٩٠١٢٣٤٥٦٧٨٩٠\nرمز السويفت | EXAMAEAD')]);
 assert.equal(r.fields.legalName.v,'شركة المثال للتجارة');assert.equal(r.fields.registrationCountry.v,'الإمارات العربية المتحدة');assert.equal(r.fields.registrationIdentifier.v,'12345678');assert.equal(r.fields.taxIdentifier.v,'987654321');assert.equal(r.fields.director.v,'أحمد المثال');assert.equal(r.fields.account.v,'12345678901234567890');assert.ok(r.kit.includes('cert'));assert.ok(r.kit.includes('bank'));
});
test('Chinese and Uzbek labels, and abbreviated name stays separate',()=>{
 const a=extractClientFields([doc('cn.pdf','营业执照\n企业名称 | 示例贸易有限公司\n简称 | 示例\n注册国家 | 中国\n统一社会信用代码 | 913100001234567890\n住所 | 上海市示例路\n法定代表人 | 示例人')]);
 assert.equal(a.fields.legalName.v,'示例贸易有限公司');assert.equal(a.fields.shortName.v,'示例');assert.equal(a.fields.registrationIdentifier.v,'913100001234567890');assert.ok(a.kit.includes('cert'));
 const b=extractClientFields([doc('uz.pdf',"yuridik shaxs davlat ro'yxat\nto'liq nomi | Namuna MChJ\nqisqa nomi | Namuna\nro'yxatdan o'tgan mamlakat | O‘zbekiston\nro'yxat raqami | 123456\nSTIR | 123456789\nyuridik manzil | Toshkent")]);assert.equal(b.fields.legalName.v,'Namuna MChJ');assert.equal(b.fields.shortName.v,'Namuna');assert.ok(b.kit.includes('cert'));
});
test('canonical bilingual contract identifies buyer, representative and number; no prose fragments or supplier fields',()=>{
 const source={name:'example.pdf',segments:[
 {text:'КОНТРАКТ № SAMPLE-2026-001\nООО «РОНА Трейд», с одной стороны, и EXAMPLE FZCO, компания, в лице директора John Example, действующего на основании Устава, именуемая далее «Покупатель»',method:'text',locator:'1'},
 {text:'CONTRACT No. SAMPLE-2026-001\nRONA Trade LLC, on the one part, and EXAMPLE FZCO, a company, represented by Director John Example acting under its constitutional documents, hereinafter the “Buyer”',method:'text',locator:'1'},
 {text:'Company name of the contracting party shall not be disclosed\nSUPPLIER / RONA Trade LLC\nTax registration number: 123000000\nBank: Seller Bank\nE-mail: seller@example.invalid',method:'text',locator:'20'},
 {text:'BUYER / EXAMPLE FZCO\nCountry: United Arab Emirates\nRegistration No.: ABC123456\nTax Registration Number (TRN): 123456789012345\nAddress: Example Road, Dubai\nBank: Example Bank, Dubai\nUSD Account: 1234567890123456\nSWIFT: EXAMAEAD\nE-mail: buyer@example.invalid',method:'text',locator:'21'},
 {text:'ПОКУПАТЕЛЬ / EXAMPLE FZCO\nСтрана: Объединённые Арабские Эмираты\nРегистрационный №: ABC123456\nНалоговый номер (TRN): 123456789012345\nАдрес: Example Road, Dubai\nБанк: Example Bank, Дубай\nСчёт USD: 1234567890123456\nSWIFT: EXAMAEAD\nE-mail: buyer@example.invalid',method:'text',locator:'21'}]};
 const r=extractClientFields([source]);
 assert.equal(r.fields.legalName.v,'EXAMPLE FZCO');assert.equal(r.fields.registrationIdentifier.v,'ABC123456');assert.equal(r.fields.taxIdentifier.v,'123456789012345');assert.equal(r.fields.director.v,'John Example');assert.equal(r.fields.email.v,'buyer@example.invalid');assert.equal(r.fields.account.v,'1234567890123456');assert.equal(r.fields.bik.v,'EXAMAEAD');assert.ok(r.fields.bank.v.startsWith('Example Bank'));assert.equal(r.contractNumber.v,'SAMPLE-2026-001');assert.equal(r.fields.phone,undefined);assert.deepEqual(r.conflicts,{});assert.ok(!r.kit.includes('con'));
});
test('Chinese OCR whitespace and full-width punctuation normalized; corrupt numeric fragments rejected',()=>{
 const r=extractClientFields([doc('scan.png','营业 执照\n企业 名 称 ： 示例 贸易 有 限 公司\n注册 国家 : 中 国\n统一 社会 信用 代码 : 913100001234567890\n法 定 代表 人 : 张 三','ocr')]);assert.equal(r.fields.legalName.v,'示例贸易有限公司');assert.equal(r.fields.registrationCountry.v,'中国');assert.equal(r.fields.director.v,'张三');assert.equal(r.fields.registrationIdentifier.v,'913100001234567890');
 const bad=extractClientFields([doc('scan.png','الرقم الضريبي: 9/1/10477١','ocr')]);assert.equal(bad.fields.taxIdentifier,undefined);
});
test('scanned old contract selects only verified buyer column and preamble; no bank TIN or correspondent account',()=>{
 const source={name:'contract.pdf',segments:[
 {text:'CONTRACT No. 01/RT-02-2026\nRONA Trade LLC on the ane hand, and Limited Liability Company "EXAMPLE TRADE" (LLC "EXTR"), represented by Director Jane Example, acting on the basis of the Charter, hereinafter referred to as the "Buyer"',method:'ocr',locator:'1',contractScan:true,section:'preamble'},
 {text:'SUPPLIER:\nRONA Trade LLC\nTIN: 111111111\nLegal address: Kyrgyz Republic, Bishkek\nBank: Seller Bank\nE-mail: office_kg@ronaoil.com',method:'ocr',locator:'18',contractScan:true,section:'party-details',side:'seller'},
 {text:'"BUYER":\nEXAMPLE\nTRADE LLC\nTIN: 222222222\nLegal address:\nRepublic of Uzbekistan, Example City,\nExample Street\nBank details;\nBank: Example Bank, Example branch\nBank TIN: 999999999\nSWIFT: EXAMUZ22\nRF ruble account;\n12345678901234567890\nCorrespondent account:\n98765432109876543210\nBIC: 111111111\nTel; +998 90 123 45 67\nE-mail: example@example.invalid',method:'ocr',locator:'18',contractScan:true,section:'party-details',side:'buyer'}]};
 const r=extractClientFields([source]);
 assert.equal(r.fields.legalName.v,'EXAMPLE TRADE LLC');assert.equal(r.fields.taxIdentifier.v,'222222222');assert.equal(r.fields.director.v,'Jane Example');assert.equal(r.fields.registrationCountry.v,'Uzbekistan');assert.equal(r.fields.account.v,'12345678901234567890');assert.equal(r.fields.bik.v,'EXAMUZ22');assert.equal(r.fields.email.v,'example@example.invalid');assert.equal(r.fields.registrationIdentifier,undefined);assert.equal(r.contractNumber.v,'01/RT-02-2026');assert.deepEqual(r.conflicts,{});
});
test('genitive director names become nominative only in explicit contract preamble',async()=>{
 const {nominativeDirector}=await import('../portal-src/ecosystem-v2/assets/client-document-core.js');
 assert.equal(nominativeDirector('Иванова Акмалжона Жумакуловича'),'Иванов Акмалжон Жумакулович');
 assert.equal(nominativeDirector('Ивановой Анны Петровны'),'Иванова Анна Петровна');
 assert.equal(nominativeDirector('Петрова Павла Сергеевича'),'Петров Павел Сергеевич');
 assert.equal(nominativeDirector('Сокольского Дмитрия Игоревича'),'Сокольский Дмитрий Игоревич');
 assert.equal(nominativeDirector('Иванов Иван Иванович'),'Иванов Иван Иванович');
 assert.equal(nominativeDirector('Akmaljon Jumakulovich Example'),'Akmaljon Jumakulovich Example');
 assert.equal(nominativeDirector('Ким И.И.'),'Ким И.И.');
 const r=extractClientFields([doc('kyc.pdf','ФИО директора | Иванова Анна Петровна')]);assert.equal(r.fields.director.v,'Иванова Анна Петровна');
});

test('scanned joint venture card retains original name, rejects prose and separates accounts',()=>{
 const r=extractClientFields([
 {name:'contract.pdf',segments:[
  {text:'КОНТРАКТ № 01/РТ-08-1926\nс одной стороны, и Совместное предприятие Общество с ограниченной ответственностью «NORTH STAR» в лице директора Иванова Ивана Ивановича, действующего на основании Устава, именуемый в дальнейшем «Покупатель»',method:'ocr',contractScan:true,section:'preamble',language:'ru',locator:'1'},
  {text:'«BUYER»:\nNORTH STAR LLC JV\nTIN: 123456789\nLegal address:\nRepublic of Uzbekistan, Example city\nBank details:\nACC: 1234 5678 9012 3456\n7890\n0987 6543 2109 8765 4321\nExample Bank\nSWIFT: EXAMUZ22XXX',method:'ocr',contractScan:true,section:'party-details',side:'buyer',language:'en',locator:'9'}
 ]},
 {name:'partner-card.pdf',segments:[{text:'КАРТА ПАРТНЕРА\nСП ООО "NORTH STARR"\nЮридический адрес | Узбекистан, Example city\nИНН 123456789\nE-mail | partner@example.com\nИванов Иван Иванович\nБанковские Example Bank, МФО: 00083\nДиректор 43 MARK 422 И.И.Иванов.',method:'ocr',partnerCard:true,locator:'1'}]}
 ]);
 assert.equal(r.fields.director.v,'Иванов Иван Иванович');
 assert.equal(r.fields.taxIdentifier.v,'123456789');
 assert.equal(r.fields.bik.v,'EXAMUZ22XXX');
 assert.equal(r.fields.email.v,'partner@example.com');
 assert.equal(r.conflicts.account.length,2);
 assert.ok(r.conflicts.legalName.some(x=>x.v.includes('NORTH STARR')&&x.v.startsWith('Совместное предприятие')));
});

test('scanned Russian multi-line partner card has distinct bank, taxpayer and director fields',()=>{
 const r=extractClientFields([{name:'partner-card.pdf',segments:[{partnerCard:true,method:'ocr',locator:'1',text:'344103, Российская Федерация, г. Пример\nИНН/КПП 1234567890/123456789, ОГРН 1234567890123\nР/с 12345678901234567890 — в ПАО КБ «Пример», г. Пример\nк/с 00001111222233334444, БИК 012345678\ne-mail: test@example.invalid\nКАРТА ПАРТНЕРА\nПолное наименование Общество с ограниченной\nответственностью Топливная компания «ПРИМЕР»\nЮридический адрес 344103, г. Пример, ул. Тестова\nд. 1, офис 2\nПочтовый адрес: иной адрес\nТелефоны +7(900)111-22-33,\n+7(900)222-33-44\nГенеральный директор Иванов Иван\nИванович\nдействует на основании Устава'}]}]);
 assert.equal(r.fields.legalName.v,'Общество с ограниченной ответственностью Топливная компания «ПРИМЕР»');
 assert.equal(r.fields.registrationCountry.v,'Российская Федерация');
 assert.equal(r.fields.registrationIdentifier.v,'1234567890123');
 assert.equal(r.fields.taxIdentifier.v,'1234567890');
 assert.equal(r.fields.account.v,'12345678901234567890');
 assert.equal(r.fields.bik.v,'012345678');
 assert.equal(r.fields.director.v,'Иванов Иван Иванович');
 assert.equal(r.conflicts.phone.length,2);
 assert.ok(r.fields.registeredAddress.v.includes('д. 1, офис 2'));
});
test('unclassified scanned contract prose must not be used as KYC',()=>{
 const r=extractClientFields([{name:'contract.pdf',segments:[{method:'ocr',text:'company name: a clause of the agreement\nBank name: seller bank'}]}]);
 assert.deepEqual(r.fields,{});
});
test('canonical own number tolerates malformed OCR prefix only with same numeric segments and PDF',()=>{
 const make=(a,b)=>extractClientFields([{name:'sample-contract.pdf',segments:[{contractScan:true,section:'preamble',language:'en',method:'ocr',text:'CONTRACT No. '+a,locator:'1'},{contractScan:true,section:'preamble',language:'ru',method:'ocr',text:'КОНТРАКТ № '+b,locator:'1'}]}]);
 assert.equal(make('RONA-C999-CTR-2026-001','ВОМА-С999-СТЕ-2026-001').contractNumber.v,'RONA-C999-CTR-2026-001');
 assert.equal(make('RONA-C999-CTR-2026-001','ВОМА-С999-СТЕ-2026-002').contractNumberConflict,true);
});
