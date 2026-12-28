/* Generic, source-linked extraction for Admin client onboarding.
   No company-specific sample, no writes, no KYC approval. */
export const FIELD_RULES=[
 ['shortName',/сокращ[её]нн\p{L}* назван\p{L}*|кратк\p{L}* наименован\p{L}*|short (?:company )?name|abbreviated name|qisqa nomi|简称/iu],
 ['legalName',/полн\p{L}* (?:(?:юридическ|фирменн)\p{L}* )?(?:наименован\p{L}*|назван\p{L}*)|наименование (?:компании|организации|юридического лица)|full (?:legal |company )?name|legal (?:entity |company )?name|registered company name|company name|korxona nomi|to['’ʻ]?liq nomi|公司全称|企业名称|公司名称/iu],
 ['registrationCountry',/страна (?:государственной )?регистрации|country of (?:incorporation|registration)|registered country|ro['’ʻ]?yxatdan o['’ʻ]?tgan mamlakat|注册国家|注册地国家/iu],
 ['registrationIdentifier',/регистрационн\p{L}* (?:номер|№)|номер (?:государственной )?регистрации|рег\.?\s*(?:номер|№)|registration (?:number|no\.?|id)|company reg(?:istration)?\.? no\.?|reg\.?\s*no\.?|ro['’ʻ]?yxat raqami|注册号|登记号|огрн/iu],
 ['taxIdentifier',/налогов\p{L}* (?:номер|идентификатор)|tax (?:identification |registration )?(?:number|id|identifier)|\bTIN\b|\bSTIR\b|(?<!\p{L})ИНН(?!\p{L})|税号|纳税人识别号/iu],
 ['registeredAddress',/юридическ\p{L}* адрес|адрес регистрации|registered (?:office )?address|legal address|yuridik manzil|注册地址|法定地址/iu],
 ['bank',/банк получателя|наименование банка|обслуживающ\p{L}* банк|beneficiary bank|bank name|bank nomi|开户行|银行名称|^банк(?=\s*[:|])/iu],
 ['account',/расч[её]тн\p{L}* сч[её]т|банковск\p{L}* сч[её]т|номер сч[её]та|account (?:number|no\.?|id)|\bIBAN\b|(?:hisob|hisobraqam) raqami|银行账号|账户号码|^сч[её]т(?=\s*[:|])/iu],
 ['bik',/\bSWIFT(?:\s*code)?\b|\bBIC(?:\s*code)?\b|(?<!\p{L})БИК(?!\p{L})|银行识别码|SWIFT代码|MFO/iu],
 ['director',/генеральн\p{L}* директор|руководитель компании|фио (?:директора|руководителя)|director(?:'s)? (?:full )?name|general director|chief executive officer|direktor(?:ning)? ismi|法定代表人|董事姓名|^директор(?=\s*[:|])/iu],
 ['phone',/(?<!\p{L})(?:телефон|тел\.?)(?!\p{L})|\btelephone\b|\bphone\b|contact number|telefon|联系电话|手机号码/iu],
 ['email',/электронная почта|e-?mail|почта(?=\s*[:|])|elektron pochta|电子邮箱|电子邮件/iu]
];
const norm=v=>String(v||'').replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim();
const clean=v=>norm(v).replace(/^[\s:;=|—–-]+|[\s;|]+$/g,'').trim();
const entity=v=>norm(v).toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
const own=v=>/rona\s*trade|рона\s*трейд/i.test(v);
const generic=v=>!v||/^(?:[-—–]+|нет|не применимо|n\/a|not applicable|please specify|укажите|заполните|заполнить(?:\s*\/\s*required)?|required|as registered|как в реестре(?:\s*\/\s*as registered)?|registry id|номер из реестра(?:\s*\/\s*registry id)?|business email|рабочая почта(?:\s*\/\s*business email)?|include country code|с кодом страны(?:\s*\/\s*include country code)?|по ситуации(?:\s*\/\s*if applicable)?|if applicable|yes|no|да|нет)$/i.test(v);
function values(field,v){
 v=clean(v);
 if(generic(v)||v.length>700||own(v)&&['legalName','shortName'].includes(field))return '';
 if(field==='email')return (v.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)||[])[0]||'';
 if(field==='phone'){const m=v.match(/\+?\d[\d ()-]{6,24}\d/g);return m?.[0]?.trim()||'';}
 if(field==='taxIdentifier'||field==='registrationIdentifier'){const m=v.match(/(?:[\p{L}]{1,5}[- ]?)?\d[\d\p{L}-]{3,79}(?:[./-]\d+)?/u);return m?.[0]?.replace(/\s+/g,'')||'';}
 if(field==='account'){const m=v.match(/\b[A-Z]{2}\d{2}[A-Z0-9 ]{8,34}\b|\b\d[\d -]{8,39}\d\b/i);return m?.[0]?.replace(/\s+/g,'')||'';}
 if(field==='bik'){const m=v.match(/\b[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?\b|\b\d{5,12}\b/i);return m?.[0]||'';}
 if(field==='registrationCountry')return v.length<=80&&/\p{L}/u.test(v)?v:'';
 if(field==='director')return v.length<=180&&/\p{L}/u.test(v)&&!/^\d+$/.test(v)?v:'';
 if(field==='legalName'||field==='shortName')return v.length<=320&&/\p{L}/u.test(v)?v:'';
 if(field==='bank')return v.length<=320&&/\p{L}/u.test(v)?v:'';
 return v.length<=500?v:'';
}
const isLabel=s=>FIELD_RULES.some(([,r])=>r.test(s));
function rawCandidates(field,line,rx,next){
 const match=rx.exec(line);if(!match)return [];
 if(line.includes('|')){
  const parts=line.split('|'),idx=parts.findIndex(p=>rx.test(p));
  if(idx>=0&&idx<parts.length-1){
   // The next actual cell is the value; a blank value is never substituted by later guidance/status cells.
   const cell=parts[idx+1];if(!clean(cell))return [];
   if(isLabel(cell)&&!['registeredAddress','bank'].includes(field))return [];
   const v=values(field,cell);return v?[v]:[];
  }
 }
 // Structured questionnaires use columns; ignore bilingual labels without an answer.
 const tail=line.slice(match.index+match[0].length);
 const cells=tail.split(/\s*\|\s*|\t+/).map(clean).filter(Boolean);
 const result=[];
 for(const raw of cells){if(isLabel(raw)&&!['registeredAddress','bank'].includes(field))continue;const v=values(field,raw);if(v)result.push(v);}
 if(!result.length){let raw=clean(tail.replace(/^\s*\/\s*[^:|]+[:|]/,''));if(!isLabel(raw)){const v=values(field,raw);if(v)result.push(v);}}
 if(!result.length&&next&&!isLabel(next)){const v=values(field,next);if(v)result.push(v);}
 return [...new Set(result)];
}
const marker={
 cert:/свидетельство о (?:государственной )?регистрации|certificate of (?:incorporation|registration)|state registration certificate|государственная регистрация|yuridik shaxs.*ro['’ʻ]?yxat|营业执照|登记证书/iu,
 law:/\bcharter\b|articles of (?:association|incorporation)|(?<!\p{L})устав(?!\p{L})|ustav|公司章程/iu,
 bank:/карточка реквизитов|банковские реквизиты|bank details|bank account information|bank requisites|beneficiary bank|开户信息|银行账户/iu,
 form:/анкета\s*(?:KYC|КУС|контрагента)|know your customer|customer due diligence|company questionnaire|\bKYC\b|客户调查问卷/iu,
 authority:/приказ о назначении|решение.*назначени|протокол.*назначени|appointment of (?:the )?director|director appointment|power of attorney|доверенность|任命|授权书/iu,
 pass:/(?<!\p{L})паспорт(?!\p{L})|\bpassport\b|pasport|护照/iu,
 owners:/бенефициарн\p{L}* владельц\p{L}*|beneficial owner|ultimate beneficial owner|учредител\p{L}*|shareholder|股东|实际控制人/iu,
 fin:/финансов\p{L}* отч[её]т|financial statements|balance sheet|бухгалтерск\p{L}* баланс|利润表|财务报表/iu,
 con:/контракт|договор поставки|sale contract|supply agreement|sales agreement|\bcontract\b|合同/iu
};
export function extractClientFields(sources,{existing={},role='client'}={}){
 const byField={}, found=new Set(), cautions=[];
 for(const doc of sources){
  const segs=doc.segments||[]; const all=segs.map(x=>x.text).join('\n');
  Object.entries(marker).forEach(([k,re])=>{if(re.test(all))found.add(k);});
  for(const seg of segs){
   if(role==='client'&&seg.side==='seller')continue;
   const lines=String(seg.text||'').split(/\r?\n/).map(x=>norm(x)).filter(Boolean);
   const partyRoles=/(?:покупатель|buyer).*(?:поставщик|seller)|(?:поставщик|seller).*(?:покупатель|buyer)/isu.test(seg.text);
   let party='other';
   for(let i=0;i<lines.length;i++){
    const line=lines[i],next=lines[i+1];
    if(/^\s*(?:["«»']|\s)*(?:поставщик|продавец|seller|supplier)(?:["«»']|\s|:|\||$)/iu.test(line))party='seller';
    if(/^\s*(?:["«»']|\s)*(?:покупатель|buyer|customer)(?:["«»']|\s|:|\||$)/iu.test(line))party='buyer';
    if(partyRoles&&party==='seller'&&role==='client')continue;
    if(/банк[- ]?корреспондент|correspondent bank|bank correspondent|bank tin|инн банка|налоговый номер банка|TIN банка|КПП банка/iu.test(line))continue;
    if(own(line)&&/^(?:.*\|)?\s*(?:ООО|ОсОО|LLC|RONATrade|RONA Trade)/iu.test(line)&&party!=='buyer')continue;
    for(const [field,rx] of FIELD_RULES){
      for(const v of rawCandidates(field,line,rx,next)){
        const score=(seg.method==='structured'?8:seg.method==='text'?6:4)+(party==='buyer'?2:0)+(seg.side==='buyer'?4:0);
        const info={v,from:doc.name,locator:seg.locator||'',sure:seg.method!=='ocr',score,method:seg.method};
        (byField[field]??=[]).push(info);
      }
    }
   }
  }
 }
 const fields={}, conflicts={};
 for(const [field,cs] of Object.entries(byField)){
  const unique=new Map();for(const c of cs){const k=entity(c.v),p=unique.get(k);if(!p||p.score<c.score)unique.set(k,c);}
  const best=[...unique.values()].sort((a,b)=>b.score-a.score);
  if(!best.length)continue;
  if(best.length>1&&best[0].score-best[1].score<3){conflicts[field]=best.slice(0,4);continue;}
  const chosen=best[0];fields[field]={v:chosen.v,from:chosen.from,locator:chosen.locator,sure:chosen.sure&&best.length===1,method:chosen.method};
 }
 // A checked slot means its informational evidence was read, not authenticity or formal KYC approval.
 // No filename-based changes and no acceptance of incomplete groups or unresolved conflicts.
 const has=(...ks)=>ks.every(k=>fields[k]&&!conflicts[k]), either=(...ks)=>ks.some(k=>fields[k]&&!conflicts[k]);
 const kit=[];
 if(found.has('cert')&&has('legalName','registrationCountry')&&either('registrationIdentifier','taxIdentifier'))kit.push('cert');
 if(found.has('law')&&has('legalName')&&either('registeredAddress','registrationIdentifier'))kit.push('law');
 if(found.has('bank')&&has('bank','account','bik'))kit.push('bank');
 if(found.has('form')&&has('legalName','registrationCountry','registeredAddress','director')&&either('taxIdentifier','registrationIdentifier'))kit.push('form');
 if(found.has('authority')&&has('director'))kit.push('authority');
 // Passport/ownership/financial/contract authenticity requires human/document registry verification.
 if(Object.keys(conflicts).length)cautions.push('CONFLICTING_VALUES');
 return {fields,conflicts,kit,cautions};
}
