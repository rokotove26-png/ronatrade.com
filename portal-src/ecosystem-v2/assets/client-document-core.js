/* Generic, source-linked extraction for Admin client onboarding.
   No company-specific sample, no writes, no KYC approval. */
export const FIELD_RULES=[
 ['shortName',/сокращ[её]нн\p{L}* (?:назван|наименован)\p{L}*|кратк\p{L}* наименован\p{L}*|short (?:company )?name|abbreviated name|qisqa nomi|简称|الاسم المختصر|اسم مختصر|қисқа номи/iu],
 ['legalName',/полн\p{L}* (?:(?:юридическ|фирменн)\p{L}* )?(?:наименован\p{L}*|назван\p{L}*)|наименование (?:компании|организации|юридического лица)|full (?:legal |company )?name|legal (?:entity |company )?name|registered company name|company name|korxona nomi|to['’ʻ]?liq nomi|公司全称|企业名称|公司名称|الاسم القانوني|الاسم التجاري|اسم الشركة(?: الكامل)?|اسم المنشأة|اسم المؤسسة|اسم الكيان|اسم المستفيد|корхона номи|тўлиқ номи|名称\s*\(全称\)|企业全称|单位名称/iu],
 ['registrationCountry',/страна (?:государственной )?регистрации|country of (?:incorporation|registration)|registered country|ro['’ʻ]?yxatdan o['’ʻ]?tgan mamlakat|注册国家|注册地国家|دولة التسجيل|بلد التسجيل|دولة التأسيس|بلد التأسيس|рўйхатдан ўтган мамлакат|^(?:страна|country|دولة|国家)\s*(?=[:|：])/iu],
 ['registrationIdentifier',/регистрационн\p{L}* (?:номер|№)|номер (?:государственной )?регистрации|рег\.?\s*(?:номер|№)|registration (?:number|no\.?|id)|company reg(?:istration)?\.? no\.?|reg\.?\s*no\.?|ro['’ʻ]?yxat raqami|注册号|登记号|огрн|رقم التسجيل(?: التجاري)?|رقم السجل التجاري|رقم القيد|رقم الرخصة(?: التجارية)?|رخصة رقم|рўйхат рақами|统一社会信用代码/iu],
 ['taxIdentifier',/налогов\p{L}* (?:номер|идентификатор)|tax (?:identification |registration )?(?:number|id|identifier)|\bTIN\b|\bSTIR\b|(?<!\p{L})ИНН(?!\p{L})|税号|纳税人识别号|الرقم الضريبي|رقم التسجيل الضريبي|رقم التعريف الضريبي|رقم ضريبة القيمة المضافة|СТИР|纳税识别号|\bTRN\b/iu],
 ['registeredAddress',/юридическ\p{L}* адрес|адрес регистрации|registered (?:office )?address|legal address|yuridik manzil|注册地址|法定地址|العنوان المسجل|عنوان التسجيل|العنوان القانوني|عنوان الشركة|عنوان المنشأة|юридик манзил|住所|企业住所|^(?:адрес|address|العنوان|地址)\s*(?=[:|：])/iu],
 ['bank',/банк получателя|наименование банка|обслуживающ\p{L}* банк|beneficiary bank|bank name|bank nomi|开户行|银行名称|^банк(?=\s*[:|])|اسم البنك|بنك المستفيد|البنك المستفيد|банк номи|开户银行|^bank\s*(?=[:|：])|^البنك\s*(?=[:|：])/iu],
 ['account',/расч[её]тн\p{L}* сч[её]т|банковск\p{L}* сч[её]т|номер сч[её]та|account (?:number|no\.?|id)|\bIBAN\b|(?:hisob|hisobraqam) raqami|银行账号|账户号码|^(?:р\s*[/\\]\s*с|р\.\s*с\.?|сч[её]т)(?=\s*[:|])|رقم الحساب(?: المصرفي| البنكي)?|رقم الآيبان|رقم الايبان|ҳисоб рақами|账号|^(?:сч[её]т\s*(?:USD|EUR|RUB|KGS|UZS|AED|CNY)?|(?:USD|EUR|RUB|KGS|UZS|AED|CNY)\s+account|account)\s*(?=[:|：])/iu],
 ['bik',/\bSWIFT(?:\s*code)?\b|\bBIC(?:\s*code)?\b|(?<!\p{L})БИК(?!\p{L})|银行识别码|SWIFT代码|MFO|رمز السويفت|رمز البنك|رمز التعريف المصرفي|БМФО|银行代码/iu],
 ['director',/генеральн\p{L}* директор|руководитель компании|фио (?:директора|руководителя)|director(?:'s)? (?:full )?name|general director|chief executive officer|direktor(?:ning)? ismi|法定代表人|董事姓名|^директор(?=\s*[:|])|اسم المدير(?: العام)?|المدير العام|اسم الممثل القانوني|الممثل القانوني|اسم المفوض بالتوقيع|директорнинг исми|负责人|^director\s*(?=[:|：])|^المدير\s*(?=[:|：])/iu],
 ['phone',/(?<!\p{L})(?:телефон(?:ы)?|тел\.?)(?!\p{L})|\btelephone\b|\bphone\b|contact number|telefon|联系电话|手机号码|رقم الهاتف|الهاتف|رقم الجوال|هاتف|телефон рақами|联系方式/iu],
 ['website',/^(?:официальный\s+)?(?:веб[- ]?сайт|сайт|website|web site|company website|官方网站|公司网站|网站|الموقع الإلكتروني|موقع الشركة|veb-sayt|sayt)(?:\s*[/／]\s*(?:website|web site|сайт|网站))?\s*(?=[:|：])/iu],
 ['email',/электронная почта|e-?mail|почта(?=\s*[:|])|elektron pochta|电子邮箱|电子邮件|البريد الإلكتروني|البريد الالكتروني|عنوان البريد الإلكتروني|электрон почта|电子邮件地址/iu]
];
const norm=v=>String(v||'').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\u00a0/g,' ').replace(/\s+/g,' ').replace(/(?<=\p{Script=Han})\s+(?=\p{Script=Han})/gu,'').trim();
const clean=v=>norm(v).replace(/^[\s:：;；=|—–-]+|[\s;|]+$/g,'').trim();
const digits=v=>v.replace(/[٠-٩۰-۹]/g,c=>String((c.charCodeAt(0)>=0x6f0?c.charCodeAt(0)-0x6f0:c.charCodeAt(0)-0x660)));
const entity=v=>{const n=norm(v).toLocaleLowerCase();if(/^(?:российская федерация|россия|russian federation|russia)$/iu.test(n))return 'russia';if(/^(?:объедин[её]нные арабские эмираты|оаэ|united arab emirates|uae|الإمارات العربية المتحدة|阿联酋)$/iu.test(n))return 'uae';if(/^(?:кыргызская республика|киргизская республика|кыргызстан|kyrgyz republic|kyrgyzstan)$/iu.test(n))return 'kyrgyzstan';if(/^(?:узбекистан|uzbekistan|o['ʻ’]?zbekiston|乌兹别克斯坦|أوزبكستان)$/iu.test(n))return 'uzbekistan';return n.replace(/[^\p{L}\p{N}]+/gu,'');};
const own=v=>/rona\s*trade|рона\s*трейд/i.test(v);
const generic=v=>!v||/^(?:[-—–]+|нет|не применимо|n\/a|not applicable|please specify|укажите|заполните|заполнить(?:\s*\/\s*required)?|required|as registered|как в реестре(?:\s*\/\s*as registered)?|registry id|номер из реестра(?:\s*\/\s*registry id)?|business email|рабочая почта(?:\s*\/\s*business email)?|include country code|с кодом страны(?:\s*\/\s*include country code)?|по ситуации(?:\s*\/\s*if applicable)?|if applicable|yes|no|да|нет)$/i.test(v);
function values(field,v){
 v=clean(v);
 if(['registrationIdentifier','taxIdentifier','account','bik','phone'].includes(field))v=digits(v);
 if(generic(v)||v.length>700||own(v)&&['legalName','shortName'].includes(field))return '';
 if(field==='website'){
  const m=v.match(/^(?:https?:\/\/)?[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?::[0-9]{1,5})?(?:[^\s|]*)?/i);
  if(!m||m[0].includes('@'))return '';
  try{const u=new URL(/^https?:\/\//i.test(m[0])?m[0]:'https://'+m[0]);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&u.href.length<=500&&!/^(?:www\.)?ronaoil\.com$/i.test(u.hostname)?u.href:'';}catch{return '';}
 }
 if(field==='email')return (v.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)||[])[0]||'';
 if(field==='phone'){const m=v.match(/\+?\d[\d ()-]{6,24}\d/g);return m?.[0]?.trim()||'';}
 if(field==='taxIdentifier'||field==='registrationIdentifier'){const m=v.match(/^(?:[\p{L}]{1,5}[- ]?)?\d[\d\p{L}-]{3,79}(?:[./-]\d+)?(?=\s|$|[;,،])/u);return m?.[0]?.replace(/\s+/g,'')||'';}
 if(field==='account'){const m=v.match(/\b[A-Z]{2}\d{2}[A-Z0-9 ]{8,34}\b|\b\d[\d -]{8,39}\d\b/i);return m?.[0]?.replace(/\s+/g,'')||'';}
 if(field==='bik'){const m=v.match(/\b[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?\b|\b\d{5,12}\b/i);return m?.[0]||'';}
 if(field==='registrationCountry')return v.length<=80&&/\p{L}/u.test(v)?v:'';
 if(field==='director')return !/(?:GRAND[»”]|Limited Liability Company|hereinafter|именуем|в лице|acting on|действующ)/iu.test(v)&&v.length<=180&&/\p{L}/u.test(v)&&!/^\d+$/.test(v)?v:'';
 if(field==='legalName'||field==='shortName')return !/^(?:Общество с ограниченной ответственностью|Limited Liability Company|Joint Venture Limited Liability Company|ООО|ОсОО|ООО ТК)$/iu.test(v)&&!/\(Russian legal name\s*:?\s*$/iu.test(v)&&!/(?:с одной стороны|с другой стороны|сторон[ыа],?\s*и|on the (?:one|other) (?:hand|part)|hereinafter|именуем|represented by|в лице|действующ|acting on)/iu.test(v)&&v.length<=320&&/\p{L}/u.test(v)&&!/^(?:of the|the|of|name|entity|company|the company|legal|and|parties|наименование|название|компания|организация|организации|organisation|organization|покупатель|поставщик|buyer|supplier|seller|الاسم|الشركة)$/iu.test(v)&&!/^\s*(?:of|the|by|for|and|in|to)\s+(?:the|a|an|of|by|for|and|in|to)\b/iu.test(v)?v:'';
 if(field==='bank')return v.length<=320&&/\p{L}/u.test(v)?v:'';
 return v.length<=500?v:'';
}
const isLabel=s=>FIELD_RULES.some(([,r])=>r.test(s));
function rawCandidates(field,line,rx,next){
 const match=rx.exec(line);if(!match)return [];
 if(field==='registrationIdentifier'&&FIELD_RULES.find(([k])=>k==='taxIdentifier')[1].test(line.split('|')[0]))return [];
 if(field==='legalName'&&FIELD_RULES[0][1].test(line.split('|')[0]))return [];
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
 const tail=line.slice(match.index+match[0].length).replace(/^\s*\((?:TRN|TIN|STIR|ИНН|SWIFT|BIC|РНН)\)\s*[:：]?/iu,'');
 const cells=tail.split(/\s*\|\s*|\t+/).map(clean).filter(Boolean);
 const result=[];
 for(const raw of cells){if(isLabel(raw)&&!['registeredAddress','bank'].includes(field))continue;const v=values(field,raw);if(v)result.push(v);}
 if(!result.length){let raw=clean(tail.replace(/^\s*\/\s*[^:|]+[:|]/,''));if(!isLabel(raw)){const v=values(field,raw);if(v)result.push(v);}}
 if(!result.length&&next&&!isLabel(next)&&!clean(line.slice(0,match.index))&&!clean(tail)){const v=values(field,next);if(v)result.push(v);}
 return [...new Set(result)];
}
const marker={
 cert:/свидетельство о (?:государственной )?регистрации|certificate of (?:incorporation|registration)|state registration certificate|государственная регистрация|yuridik shaxs.*ro['’ʻ]?yxat|营业执照|登记证书|شهادة التسجيل|شهادة التأسيس|السجل التجاري|الرخصة التجارية|شهادة القيد|رўйхатдан ўтказилганлик гувоҳномаси|企业法人营业执照/iu,
 law:/\bcharter\b|articles of (?:association|incorporation)|(?<!\p{L})устав(?!\p{L})|ustav|公司章程|النظام الأساسي|عقد التأسيس|عقد تأسيس|устав|公司章程/iu,
 bank:/карточка реквизитов|банковские реквизиты|bank details|bank account information|bank requisites|beneficiary bank|开户信息|银行账户|البيانات المصرفية|التفاصيل البنكية|بيانات الحساب|معلومات الحساب البنكي|банк реквизитлари/iu,
 form:/анкета\s*(?:KYC|КУС|контрагента)|know your customer|customer due diligence|company questionnaire|\bKYC\b|客户调查问卷|اعرف عميلك|استبيان العميل|استبيان الشركة|客户尽职调查/iu,
 authority:/приказ о назначении|решение.*назначени|протокол.*назначени|appointment of (?:the )?director|director appointment|power of attorney|доверенность|任命|授权书|قرار التعيين|تفويض بالتوقيع|توكيل|授权委托书/iu,
 pass:/(?<!\p{L})паспорт(?!\p{L})|\bpassport\b|pasport|护照|جواز السفر|паспорт/iu,
 owners:/бенефициарн\p{L}* владельц\p{L}*|beneficial owner|ultimate beneficial owner|учредител\p{L}*|shareholder|股东|实际控制人|المستفيد الحقيقي|المالك المستفيد|المساهمون|股权结构/iu,
 fin:/финансов\p{L}* отч[её]т|financial statements|balance sheet|бухгалтерск\p{L}* баланс|利润表|财务报表|القوائم المالية|الميزانية العمومية|молиявий ҳисобот/iu,
 con:/контракт|договор поставки|sale contract|supply agreement|sales agreement|\bcontract\b|合同|عقد البيع|عقد التوريد|销售合同/iu
};
// Contracts are not questionnaires: legal prose contains labels without any field values.
const contractHead=/(?<!\p{L})(?:КОНТРАКТ|ДОГОВОР|CONTRACT|AGREEMENT)\s*(?:№|NO\.?|NUMBER|#)\s*[:.|]?\s*([\p{L}\p{N}][\p{L}\p{N}\-_.\/]{2,100})|(?:رقم العقد|合同编号)\s*[:：]?\s*([\p{L}\p{N}][\p{L}\p{N}\-_.\/]{2,100})/iu;
const buyerHeader=/^\s*(?:\d+(?:\.\d+)*\.?\s*)?[«"“]?(?:ПОКУПАТЕЛЬ|BUYER|CUSTOMER|المشتري|买方|XARIDOR)[»"”]?\s*(?:\/|[:：]|[—–])\s*(.*)$/iu;
const sellerHeader=/^\s*(?:\d+(?:\.\d+)*\.?\s*)?[«"“]?(?:ПОСТАВЩИК|ПРОДАВЕЦ|SUPPLIER|SELLER|البائع|المورد|卖方|YETKAZIB BERUVCHI)[»"”]?\s*(?:\/|[:：]|[—–])/iu;
const footer=/^[_\s«»"'—–-]{3,}$|^(?:[«"“]?поставщик[»"”]?\s*[«"“]?покупатель|[«"“]?supplier[»"”]?\s*[«"“]?buyer)|^(?:зарегистрировано|registered\s*\|\s*rona|rona-doc-)/iu;
// Scanned contract fields are accepted only from a separately verified buyer
// column or the buyer's preamble, never from unclassified surrounding prose.
// Contract preambles use the genitive after "в лице ... директора".
// Convert only identifiable three-part Russian names with an inflected
// patronymic; leave initials, non-Russian names and uncertain forms intact.
export function nominativeDirector(value){
 const v=norm(value).replace(/^[—–-]\s*/u,''),parts=v.split(' ');
 if(parts.length!==3||!parts.every(p=>/^[А-ЯЁа-яё]+(?:-[А-ЯЁа-яё]+)*$/u.test(p)))return v;
 const [surname,first,patronymic]=parts;
 const titleCase=(s,lower)=>s===s.toUpperCase()?lower.toUpperCase():s[0]===s[0].toUpperCase()?lower[0].toUpperCase()+lower.slice(1):lower;
 const irregularMale={павла:'павел',льва:'лев',петра:'пётр',игоря:'игорь',ильи:'илья',никиты:'никита',кузьмы:'кузьма',фомы:'фома',евгения:'евгений',дмитрия:'дмитрий',юрия:'юрий',василия:'василий',виталия:'виталий',сергея:'сергей',андрея:'андрей',алексея:'алексей',анатолия:'анатолий',артемия:'артемий',валерия:'валерий',геннадия:'геннадий'};
 const irregularFemale={любови:'любовь',нинели:'нинель',ольги:'ольга',марии:'мария',наталии:'наталия',софии:'софия',юлии:'юлия',лилии:'лилия',анастасии:'анастасия'};
 const n=first.toLowerCase(),sn=surname.toLowerCase(),pn=patronymic.toLowerCase();
 let sf=sn,f=n,pf=pn;
 if(/(?:овича|евича|ича)$/u.test(pn)){
  if(/(?:ова|ева|ина|ына)$/u.test(sn))sf=sn.slice(0,-1);
  else if(/(?:ского|цкого)$/u.test(sn))sf=sn.replace(/ого$/u,'ий');
  else return v;
  pf=pn.slice(0,-1);
  if(irregularMale[n])f=irregularMale[n];
  else if(n.endsWith('а')&&n.length>3)f=n.slice(0,-1);
  else if(n.endsWith('ия')&&n.length>4)f=n.slice(0,-1)+'й';
  else if(n.endsWith('ея')&&n.length>3)f=n.slice(0,-1)+'й';
  else return v;
 }else if(/(?:овны|евны|иничны|ичны)$/u.test(pn)){
  if(/(?:овой|евой|иной|ыной)$/u.test(sn))sf=sn.replace(/ой$/u,'а');
  else if(/(?:ской|цкой)$/u.test(sn))sf=sn.replace(/ой$/u,'ая');
  else return v;
  pf=pn.slice(0,-1)+'а';
  if(irregularFemale[n])f=irregularFemale[n];
  else if(n.endsWith('ы'))f=n.slice(0,-1)+'а';
  else if(n.endsWith('ии')||n.endsWith('ьи'))f=n.slice(0,-1)+'я';
  else if(/[гкхжчшщ]и$/u.test(n))f=n.slice(0,-1)+'а';
  else return v;
 }else return v;
 return [titleCase(surname,sf),titleCase(first,f),titleCase(patronymic,pf)].join(' ');
}
function scannedContractData(doc){
 const output=[],numbers=[];
 const add=(field,value,seg,score=20)=>{
  const v=values(field,value);if(v&&!(/@(?:www\.)?ronaoil\.com$/i.test(v)))output.push([field,{v,from:doc.name,locator:seg.locator||'',sure:false,score,method:'ocr'}]);
 };
 const party=/^[\s"'«»“”’.<>]*(?:BUYER|ПОКУПАТЕЛЬ|CUSTOMER|XARIDOR|买方|المشتري)[\s"'«»“”’:：|I<>]*$/iu;
 const boundary=/^(?:[«"'“]?SUPPLIER|SELLER|ПОСТАВЩИК|ПРОДАВЕЦ)\b|^(?:signed|signature|подпись|signature of|seal)\b/iu;
 const detail=/^(?:TIN|INN|ИНН|STIR|OKPO|ОКПО|Reg\.?\s*(?:No|Number)|Registration|Legal address|Registered address|Юридический адрес|Registration country|Country|Bank|Beneficiary bank|Банк|ACC|Account|Расч[её]тный сч[её]т|SWIFT|BIC|Phone|Tel\.?|Тел\.?|Email|E-mail|Электронная почта|КПП|KPP|MFO|Correspondent|Корреспондентский|Р\/С|Сч[её]т|RF ruble account)\b/iu;
 const label=(line)=>detail.test(line)||isLabel(line)||boundary.test(line);
 for(const seg of doc.segments||[]){
  if(!seg.contractScan)continue;
  const lines=String(seg.text||'').split(/\r?\n/).map(x=>norm(x)).filter(Boolean);
  if(seg.section==='preamble'){
   const txt=norm(seg.text),m=contractHead.exec(txt);
   if(m)numbers.push({v:m[1]||m[2],from:doc.name,locator:seg.locator||'1'});
   const buyer=txt.match(/(?:on the [oa]ne (?:hand|pa[rt]t)\s*,?\s*and|с одной стор[оа]н[ыи]\s*,?\s*и)\s+(.{10,650}?)(?:hereinafter\s+(?:referred to as\s+)?(?:the\s+)?[“"«']?buyer|именуем\p{L}* (?:далее|в дальнейшем)\s*[«"“]?покупатель)/iu);
   if(buyer){
    const sub=buyer[1],nm=sub.match(/^\s*(.+?)(?=\s*,?\s*represented by\b|\s*,?\s*в лице\b)/iu);
    if(seg.language==='ru'){
     const n=sub.match(/^\s*((?:(?:Совместное предприятие\s+)?(?:ОсОО|ООО|Общество с ограниченной ответственностью)|СП\s+ООО)\s*[«"“][^»"”]{2,180}[»"”])/iu);
     if(n){const name=n[1].replace(/\s*\([^)]{2,25}\)(?=[»"”]$)/u,'');add('legalName',name,seg,33);}
     const c=sub.match(/Кыргызская Республика|Киргизская Республика|Республика Узбекистан|Казахстан|Таджикистан/iu);if(c)add('registrationCountry',c[0],seg,29);
    }
    if(nm){let name=nm[1].replace(/[,;]\s*$/,'').replace(/\s*\((?:LLC|ООО|ОсОО)\s*["“«']?[^)]{1,35}\)\s*$/iu,'');const jv=/^Joint Venture Limited Liability Company\s*"/iu.test(name);if(jv&&(name.match(/"/g)||[]).length===1)name+='"';add('legalName',name,seg,jv?32:18);}
    const director=sub.match(/(?:represented by\s+(?:the\s+)?(?:general\s+)?director|в лице\s+(?:генерального\s+)?директора)\s+(.{4,180}?)(?=,|\s+acting\b|\s+действующ)/iu);
    if(director)add('director',nominativeDirector(director[1]),seg,seg.language==='ru'?32:25);
    const tail=txt.slice(buyer.index+buyer[0].length,buyer.index+buyer[0].length+230);
    const after=tail.match(/(?:represented by\s+(?:the\s+)?(?:general\s+)?(?:director|manager)|в лице\s+(?:генерального\s+)?директора)\s+(.{4,180}?)(?=,|\s+acting\b|\s+действующ|\s+с другой стороны)/iu);
    if(after)add('director',nominativeDirector(after[1]),seg,seg.language==='ru'?31:25);
   }
   if(seg.language==='en'){
    const after=txt.match(/(?:referred to as\s+(?:the\s+)?[“"«']?buyer[”"»']?\s*,?\s*represented by\s+(?:the\s+)?(?:general\s+)?(?:director|manager))\s+(.{4,180}?)(?=,|\s+on the other|\s+acting)/iu);
    if(after)add('director',after[1],seg,25);
   }
   if(seg.language==='ru'){
    const after=txt.match(/(?:именуем\p{L}*\s+(?:далее|в дальнейшем)\s*[«"“]?покупател\p{L}*[»"”]?\s*,?\s*в лице\s+(?:генерального\s+)?директора)\s+(.{4,180}?)(?=,|\s+с другой стороны|\s+действующ)/iu);
    if(after)add('director',nominativeDirector(after[1]),seg,31);
   }
   continue;
  }
  if(seg.section==='buyer-stacked' &&seg.side==='buyer'){
   labelledBusinessFields(lines,(field,value,score)=>add(field,value,seg,score),{language:seg.language});
   const at=lines.findIndex(v=>/^\s*\d+(?:\.\d+)*\.?\s+(?:BUYER|CUSTOMER)\s*[:：]\s*$/iu.test(v));
   if(at!==0)continue;
   if(lines[1]&&!/\(Russian legal name/iu.test(lines[1]))add('legalName',lines[1],seg,25);
   let bank=false;
   for(let i=at+2;i<lines.length;i++){
    const line=lines[i];
    if(/^\s*\d+(?:\.\d+)*\.?\s+(?:SIGNATURES|SELLER|SUPPLIER)\b/iu.test(line))break;
    if(/^\s*\d+(?:\.\d+)*\.?\s+(?:BUYER['’]?S|CUSTOMER['’]?S)\s+BANK DETAILS\s*[:：]?/iu.test(line)){bank=true;if(lines[i+1])add('bank',lines[i+1],seg,25);continue;}
    if(!bank){
     if(/^(?:Kyrgyz Republic|Kyrgyzstan|Republic of Uzbekistan|Uzbekistan|Kazakhstan|Republic of Kazakhstan|Tajikistan)$/iu.test(line)){add('registrationCountry',line,seg,25);if(lines[i+1]&&!/^(?:TIN|INN|Registration|Tel|E-mail)/iu.test(lines[i+1]))add('registeredAddress',line+', '+lines[i+1],seg,25);}
     if(/^(?:TIN|INN)(?:\s*\/\s*KPP)?\s*[:：;]?\s*(\d{6,16})(?:\/\d+)?$/iu.test(line)){add('taxIdentifier',line.match(/\d{6,16}/)[0],seg,25);}
     if(/^(?:Tel\.?|Telephone|Phone)\s*[:：;]?/iu.test(line))add('phone',line.replace(/^(?:Tel\.?|Telephone|Phone)\s*[:：;]?\s*/iu,''),seg,25);
     if(/^E-?mail\s*[:：;]/iu.test(line))add('email',line.replace(/^E-?mail\s*[:：;]\s*/iu,''),seg,25);
    }else{
     if(/^SWIFT\s*[:：;]/iu.test(line))add('bik',line.replace(/^SWIFT\s*[:：;]\s*/iu,''),seg,25);
     if(/^Account\s*[:：;]/iu.test(line))add('account',line.replace(/^Account\s*[:：;]\s*/iu,''),seg,25);
    }
   }continue;
  }
  if(seg.section!=='party-details'||seg.side!=='buyer')continue;
  const start=lines.findIndex(v=>party.test(v));if(start<0||start>4)continue;
  let i=start+1,names=[];
  while(i<lines.length&&names.length<4&&!label(lines[i])&&/\p{L}/u.test(lines[i])){names.push(lines[i++]);}
  if(names.length)add('legalName',names.join(' '),seg,25);
  let inBank=false,correspondent=false;
  for(;i<lines.length;i++){
   const line=lines[i];if(boundary.test(line))break;
   if(/^(?:Correspondent|Корреспондентский|Корр\.?\s*сч[её]т|Банк[- ]корреспондент|Intermediary)/iu.test(line)){correspondent=true;continue;}
   if(/^(?:Bank details|Банковские реквизиты|Bank\s*:|Банк\s*:|Beneficiary bank)/iu.test(line))inBank=true;
   if(/^(?:Bank TIN|ИНН банка|Bank address|Адрес банка|KPP|КПП|OKPO|ОКПО)/iu.test(line))continue;
   if(correspondent&&!/^(?:E-?mail|Тел\.?|Tel\.?|Phone|Электронная почта)/iu.test(line))continue;
   if(/^(?:TIN|INN|ИНН|STIR)\s*[:：;；]?\s*(\d{6,16})$/iu.test(line)&&!inBank){add('taxIdentifier',line.match(/\d{6,16}/)[0],seg,25);continue;}
   if(/^(?:Reg\.?\s*(?:No\.?|Number)|Registration number|Регистрационный (?:номер|№)|Рег\.?\s*№)\s*[:：;；]?\s*(.*)$/iu.test(line)&&!inBank){let v=line.replace(/^(?:Reg\.?\s*(?:No\.?|Number)|Registration number|Регистрационный (?:номер|№)|Рег\.?\s*№)\s*[:：;；]?\s*/iu,'');add('registrationIdentifier',v||lines[i+1]||'',seg,25);continue;}
   if(/^(?:Legal address|Registered(?: office)? address|Юридический адрес|Адрес регистрации)\s*[:：;；]?/iu.test(line)&&!inBank){
    let a=line.replace(/^(?:Legal address|Registered(?: office)? address|Юридический адрес|Адрес регистрации)\s*[:：;；]?\s*/iu,'');for(let j=i+1;j<Math.min(lines.length,i+5)&&!label(lines[j]);j++)a+=' '+lines[j];a=clean(a);if(a){
     add('registeredAddress',a,seg,25);
     const country=a.match(/^(?:Republic of\s+|Республика\s+|Респ\.\s*)?([\p{L}][\p{L}’' -]{2,45})(?=,|;)/u)?.[1]?.trim();
     if(country)add('registrationCountry',country,seg,25);
    }continue;
   }
   if(/^(?:Bank|Beneficiary bank|Банк)\s*[:：;；]/iu.test(line)){let a=line.replace(/^(?:Bank|Beneficiary bank|Банк)\s*[:：;；]\s*/iu,'');for(let j=i+1;j<Math.min(lines.length,i+3)&&!label(lines[j]);j++)a+=' '+lines[j];add('bank',a,seg,25);continue;}
   if(/^(?:RF ruble account|(?:USD|EUR|RUB|KGS|UZS) account|account(?: (?:number|no\.?))?|ACC|Сч[её]т(?: в рублях РФ)?|[РP]\/[СC])\s*[:：;；]?/iu.test(line)){inBank=true;let a=line.replace(/^(?:RF ruble account|(?:USD|EUR|RUB|KGS|UZS) account|account(?: (?:number|no\.?))?|ACC|Сч[её]т(?: в рублях РФ)?|[РP]\/[СC])\s*[:：;；]?\s*/iu,'');if(!a&&/^\d[\d ]+$/.test(lines[i+1]||''))a=lines[++i];if(/^\d[\d ]+$/.test(a)&&a.replace(/\D/g,'').length<20&&/^\d{4}$/.test(lines[i+1]||''))a+=' '+lines[++i];add('account',a,seg,25);continue;}
   if(inBank&&/^\d[\d ]{15,35}$/.test(line)){add('account',line,seg,25);continue;}
   if(inBank&&/\b(?:bank|hamkorbank)\b|банк|бан[кх]/iu.test(line)&&!label(line)){let a=line;if(lines[i+1]&&!label(lines[i+1])&&/regional|branch|филиал|БХО/iu.test(lines[i+1]))a+=' '+lines[++i];add('bank',a,seg,25);continue;}
   if(/^(?:SWIFT|BIC|БИК|MFO)\s*[:：;；]/iu.test(line)){add('bik',line.replace(/^(?:SWIFT|BIC|БИК|MFO)\s*[:：;；]\s*/iu,''),seg,/^SWIFT/iu.test(line)?29:25);continue;}
   if(/^(?:Tel\.?|Telephone|Phone|Тел\.?|Телефон)\s*[:：;；]?/iu.test(line)){add('phone',line.replace(/^(?:Tel\.?|Telephone|Phone|Тел\.?|Телефон)\s*[:：;；]?\s*/iu,''),seg,25);continue;}
   if(/^(?:E-?mail|Электронная почта)\s*[:：;；]/iu.test(line)){add('email',line.replace(/^(?:E-?mail|Электронная почта)\s*[:：;；]\s*/iu,''),seg,25);continue;}
  }
 }
 return {output,numbers};
}
function labelledBusinessFields(lines,add,{language='',card=false}={}){
 let corrBank=false;
 const boundary=/^(?:[«"“]?(?:SELLER|SUPPLIER|ПРОДАВЕЦ|ПОСТАВЩИК)|(?:\d+[.\d]*\s+)?(?:SIGNATURES|ПОДПИСИ))(?=\s|[:：.]|$)/iu;
 const label=/^(?:Полное наименование|Сокращ[её]нное наименование|Название|Company name|Full (?:legal )?name|Country of registration|Страна регистрации|Legal address|Юридический адрес|Postal address|Почтовый адрес|ИНН|TIN|INN|ОГРН|OGRN|ОКПО|OKPO|Reg(?:istration)?\.?|КПП|KPP|Расч[её]тный сч[её]т|Р\/с|Account|Корреспондентский сч[её]т|Кор\.?сч[её]т|К\/с|Correspondent|БИК|BIC|SWIFT|МФО|MFO|Банк|Bank|Генеральный директор|General Director|Директор|Телефон|Тел\.|Tel\.|Phone|E-?mail|Идентификатор|EDI ID|Действует|действующий|действует|подпись|signature)(?=\s|[:：|.,/]|$)/iu;
 const continuation=(i,n=3)=>{let a='';for(let j=i+1;j<Math.min(lines.length,i+n+1);j++){const z=lines[j];if(label.test(z)||boundary.test(z)||!/[\p{L}\p{N}]/u.test(z))break;a+=' '+z;}return a;};
 for(let i=0;i<lines.length;i++){
  const line=lines[i];if(!card&&boundary.test(line))break;
  if(card&&/^Генеральный директор(?:\s|$)/iu.test(line)&&/[\d©@&]/u.test(line))break;
  let m;
  if(m=line.match(/^(?:Полное (?:юридическое )?наименование|Full (?:legal )?name|Company name)\s*[:|]?\s*(.*)$/iu)){let v=m[1];if(!/[»”"]$/.test(v)&&/(?:ограниченной|ответственностью|company)$/iu.test(v))v+=continuation(i,3);add('legalName',v,language==='en'?30:card?39:36);continue;}
  if(m=line.match(/^(?:Сокращ[её]нное наименование|Краткое наименование|Short name)\s*[:|]?\s*(.*)$/iu)){add('shortName',m[1],32);continue;}
  if(m=line.match(/^(?:Country of registration|Страна регистрации)\s*[:|]?\s*(.+)$/iu)){add('registrationCountry',m[1],language==='en'?31:34);continue;}
  if(card&&/(?:Российская Федерация|Russian Federation|Республика Узбекистан|Uzbekistan|Кыргызская Республика|Kyrgyz Republic)/iu.test(line)&&/^(?:\d{5,6}[, ]|Юридический адрес|Legal address)/iu.test(line)){const c=line.match(/Российская Федерация|Russian Federation|Республика Узбекистан|Uzbekistan|Кыргызская Республика|Kyrgyz Republic/iu);if(c)add('registrationCountry',c[0],31);}
  if(m=line.match(/^(?:ИНН|TIN|INN)(?:\s*\/\s*(?:КПП|KPP))?\s*[:|]?\s*(\d{6,16})(?:\s*\/\s*\d+)?/iu)){add('taxIdentifier',m[1],32);}
  if(m=line.match(/(?:^|[,;]\s*)(?:ОГРН|OGRN|Registration (?:number|no\.?))\s*[:|]?\s*(\d{5,16})/iu))add('registrationIdentifier',m[1],32);
  if(m=line.match(/^(?:Юридический адрес|Legal address)\s*[:|]?\s*(.*)$/iu)){let v=m[1]+continuation(i,2);add('registeredAddress',v.replace(/\s*\|\s*$/,''),language==='en'?31:36);continue;}
  if(m=line.match(/^(?:Генеральный директор|General Director|Директор)\s*[:|]?\s*(.+)$/iu)){let v=m[1].split(/действующ|acting|\s*\(/iu)[0].trim();if(/^[А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+$/u.test(v)&&/^[А-ЯЁ][а-яё-]+(?:ович|евич|овна|евна|ич)$/u.test(lines[i+1]||''))v+=' '+lines[i+1];if(/^[\p{L}][\p{L}.'’-]*(?:\s+[\p{L}][\p{L}.'’-]*){1,4}$/u.test(v))add('director',nominativeDirector(v),language==='en'?27:34);continue;}
  if(m=line.match(/^(?:Телефон(?:ы)?|Тел\.?|Tel\.?|Phone)\s*[:|]?\s*(.*)$/iu)){const v=m[1]+( /^\+?\d[\d ()-]+$/.test(lines[i+1]||'')?' '+lines[i+1]:'');for(const t of v.matchAll(/\+?\d[\d ()-]{6,23}\d/g))add('phone',t[0],30);continue;}
  if(m=line.match(/^(?:E-?mail|Электронная почта)\s*[:|]?\s*(.+)$/iu)){add('email',m[1],32);continue;}
  if(/^(?:Correspondent bank|Банк[- ]корреспондент)/iu.test(line)){corrBank=true;continue;}
  if(/^(?:Correspondent account|Корреспондентский сч[её]т|Кор\.?сч[её]т|К\/с)/iu.test(line)){const b=line.match(/(?:,\s*|\s+)(?:БИК|BIC)\s*[:|]?\s*(\d{5,12})/iu);if(card&&b)add('bik',b[1],31);continue;}
  if(m=line.match(/^(?:Расч[её]тный сч[её]т|Account(?: number)?|[РP]\/[СC])\s*[:|]?\s*(\d[\d ]{8,28}\d)/iu)){if(!corrBank)add('account',m[1],32);const b=line.match(/(?:—|–|\sв\s)\s*(?:в\s+)?((?:ПАО|АО|ОАО|ЗАО|ООО)\s+[^,]{3,110})/iu);if(card&&b)add('bank',b[1],31);continue;}
  if(m=line.match(/^(?:БИК(?: банка)?|BIC|SWIFT)\s*[:|]?\s*([A-Z0-9]{5,12})/iu)){if(!corrBank)add('bik',m[1],32);continue;}
  if(m=line.match(/^(?:Банк|Bank)\s*[:|]\s*(.+)$/iu)){corrBank=false;add('bank',m[1]+continuation(i,1),language==='en'?31:35);continue;}
  if(card&&/^(?:ПАО|АО|ОАО|ЗАО)\s+(?:КБ|Банк)/iu.test(line))add('bank',line,31);
 }
}
function partnerCardData(doc){
 const output=[],numbers=[];
 for(const seg of doc.segments||[]){
  if(!seg.partnerCard||!/(?:КАРТА\s+ПАРТН[ЕЁ]РА|КАРТОЧКА\s+(?:ПАРТН[ЕЁ]РА|РЕКВИЗИТОВ)|PARTNER\s+CARD)/iu.test(seg.text))continue;
  const add=(field,value,score=26)=>{if(field==='legalName')value=value.replace(/^СП\s+ООО(?=\s*[«"“])/iu,'Совместное предприятие Общество с ограниченной ответственностью');const v=values(field,value);if(v)output.push([field,{v,from:doc.name,locator:seg.locator||'1',sure:false,score,method:'ocr'}]);};
  const lines=String(seg.text||'').split(/\r?\n/).map(norm).filter(Boolean);
  labelledBusinessFields(lines,add,{card:true});
  for(let i=0;i<lines.length;i++){
   const line=lines[i],m=line.match(/^(?:Названи[ея]|Наименование(?: компании)?|Company name)\s*[:|]?\s+(.+)$/iu);if(m){add('legalName',m[1],33);continue;}
   if(/^(?:СП\s+ООО|ООО|ОсОО|Общество с ограниченной ответственностью|Limited Liability Company|LLC|Joint Venture Limited Liability Company)\s*[«"“][^»"”]{2,180}[»"”]$/iu.test(line)){add('legalName',line,33);continue;}
   if(/^[А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+(?:ович|евич|овна|евна|ич)$/u.test(line)){add('director',line,32);continue;}
   const a=line.match(/^(?:Юридический адрес|Legal address)\s*[:|]?\s+(.+)$/iu);if(a){add('registeredAddress',a[1],30);const c=a[1].match(/^(?:Республика\s+|Republic of\s+)?(?:Узбекистан|Uzbekistan|Кыргызстан|Kyrgyzstan|Казахстан|Kazakhstan|Таджикистан|Tajikistan)/iu);if(c)add('registrationCountry',c[0]);continue;}
   const d=line.match(/^(?:Директор|Director)\s*[:|]?\s+(.+)$/iu);if(d){if(/^[\p{L}][\p{L}.'’-]*(?:\s+[\p{L}][\p{L}.'’-]*){1,4}$/u.test(d[1]))add('director',d[1],31);continue;}
   const t=line.match(/^(?:ИНН|TIN|STIR)\s*[:|]?\s*(\d{6,16})$/iu);if(t){add('taxIdentifier',t[1]);continue;}
   if(/^(?:E-?mail|Электронная почта)\s*[:|]?\s+/iu.test(line)){add('email',line.replace(/^(?:E-?mail|Электронная почта)\s*[:|]?\s*/iu,''));continue;}
   const bank=line.match(/^(?:Банковские(?: реквизиты)?|Bank details)\s*[:|]?\s+(.+?)(?=,?\s*(?:МФО|МФ0|MFO|ИНН|TIN|OK[ЭE]Д|ОКЭД)\s*[:.]|$)/iu);if(bank)add('bank',bank[1],30);
   for(const a of line.matchAll(/(?:[РPрp]\s*\/\s*[СCсc]|account)\s*[:|]\s*(\d[\d ]{8,30}\d)/giu))add('account',a[1],25);
   const swift=line.match(/\bSWIFT\s*[:|]\s*([A-Z0-9]{8,11})\b/iu);if(swift)add('bik',swift[1],30);
  }
 }
 return output.length?{output,numbers}:null;
}
function contractData(doc){
 if(doc.segments?.some(s=>s.contractScan))return scannedContractData(doc);
 const segs=doc.segments||[],all=segs.map(x=>x.text).join('\n');
 const titleSources=segs.slice(0,4).map(seg=>({seg,m:contractHead.exec(norm(seg.text))})).filter(x=>x.m);
 const head=titleSources[0]?.m;
 if(!head&&!/юридические адреса и реквизиты сторон|legal addresses and details of the parties|legal details of the parties/iu.test(all)){if(/(?:contract|договор|контракт)/iu.test(doc.name||'')&&!segs.some(x=>x.side==='buyer'))return {output:[],numbers:[]};return null;}
 const output=[],numbers=[];
 const add=(field,value,seg,score=15)=>{
  const v=values(field,value);if(v)output.push([field,{v,from:doc.name,locator:seg.locator||'',sure:seg.method!=='ocr',score,method:seg.method}]);
 };
 for(const {seg,m} of titleSources){const number=m[1]||m[2];if(number)numbers.push({v:number,from:doc.name,locator:seg.locator||'1',sure:seg.method!=='ocr',method:seg.method||'text'});}
 // The preamble defines the buyer and its full representative name. Never infer them from supplier or terms.
 for(const seg of segs.slice(0,4)){
  const txt=norm(seg.text);
  const a=txt.match(/(?:с одной стороны\s*,?\s*и|on the one part\s*,?\s*and|on the one hand\s*,?\s*and)\s+(.{12,900}?)(?:именуем\p{L}* далее\s*[«"“]?покупатель|hereinafter\s+(?:referred to as\s+)?(?:the\s+)?[«"“]?buyer)/iu);
  if(a){
   const sub=a[1],name=sub.match(/^\s*([^,;]{2,180})[,;]/u);
   if(name)add('legalName',name[1],seg,15);
   const person=sub.match(/(?:в лице\s+(?:генерального\s+)?директора|represented by\s+(?:the\s+)?(?:general\s+)?director)\s+(.{3,180}?)(?=\s+действующ|\s+acting\b|\s*,?\s+under\b|,|;)/iu);
   if(person)add('director',nominativeDirector(person[1]),seg,16);
   const reg=sub.match(/(?:регистрационный\s*(?:№|номер)|registration\s*(?:no\.?|number))\s*[:.]?\s*([\p{L}\p{N}\-./]{4,80})/iu);
   if(reg)add('registrationIdentifier',reg[1],seg,14);
  }
 }
 // Canonical two-column contracts carry the buyer details under an explicit party heading.
 for(const seg of segs){
  let active=seg.side==='buyer';const lines=String(seg.text||'').split(/\r?\n/).map(x=>norm(x)).filter(Boolean);
  for(let i=0;i<lines.length;i++){
   const line=lines[i],bh=buyerHeader.exec(line);
   if(bh){active=true;const name=(bh[1]||(!isLabel(lines[i+1]||'')&&!footer.test(lines[i+1]||'')?lines[i+1]||'':'')).split(/\s+(?:BUYER|ПОКУПАТЕЛЬ|买方|المشتري)\s*[/：:]/iu)[0].split('|')[0];if(!/^[«"“]?покупатель[»"”]?$|^buyer$/iu.test(name))add('legalName',name,seg,20);continue;}
   if(sellerHeader.test(line)){active=false;continue;}
   if(!active||footer.test(line)||/^(?:к\s*[/\\]\s*с|корр(?:еспондентский)?\.?\s*сч[её]т|corr\.?\s*account|correspondent account|intermediary bank)\b/iu.test(line))continue;
   if(/^(?:ПОКУПАТЕЛЬ|BUYER|ПОСТАВЩИК|SUPPLIER|SELLER)\s*$/iu.test(line)){active=false;continue;}
   // Details may be line-wrapped. Extend only addresses/banks with continuation text.
   for(const [field,rx] of FIELD_RULES){
    const m=rx.exec(line);if(!m||m.index>5)continue;
    let candidate=line;
    if(['registeredAddress','bank'].includes(field)){
     for(let j=i+1;j<Math.min(lines.length,i+4);j++){const n=lines[j];if(footer.test(n)||isLabel(n)||buyerHeader.test(n)||sellerHeader.test(n)||/^(?:лицензия|licen[cs]e|дата|issue date|ПОКУПАТЕЛЬ|BUYER|ПОСТАВЩИК|SUPPLIER)\b/iu.test(n))break;candidate+=' '+n;}
    }
    for(const v of rawCandidates(field,candidate,rx,undefined))add(field,v,seg,field==='legalName'?20:19);
   }
  }
 }
 return {output,numbers};
}
export function extractClientFields(sources,{existing={},role='client'}={}){
 const byField={}, found=new Set(), cautions=[],contractNumbers=[];
 for(const doc of sources){
  const segs=doc.segments||[]; const all=segs.map(x=>x.text).join('\n');
  Object.entries(marker).forEach(([k,re])=>{if(re.test(all))found.add(k);});
  const card=partnerCardData(doc);if(card&&card.output.some(([k])=>k==='bank'))found.add('bank');const parsed=card||contractData(doc);if(parsed){for(const [field,info] of parsed.output)(byField[field]??=[]).push(info);contractNumbers.push(...parsed.numbers);continue;}
  for(const seg of segs){
   if(role==='client'&&seg.side==='seller')continue;
   const lines=String(seg.text||'').split(/\r?\n/).map(x=>norm(x)).filter(Boolean);
   const partyRoles=/(?:покупатель|buyer|المشتري|买方|xaridor).*(?:поставщик|seller|البائع|المورد|卖方|yetkazib beruvchi)|(?:поставщик|seller|البائع|المورد|卖方|yetkazib beruvchi).*(?:покупатель|buyer|المشتري|买方|xaridor)/isu.test(seg.text);
   let party='other';
   for(let i=0;i<lines.length;i++){
    const line=lines[i],next=lines[i+1];
    if(/^\s*(?:["«»']|\s)*(?:поставщик|продавец|seller|supplier|البائع|المورد|卖方|yetkazib beruvchi)(?:["«»']|\s|:|\||$)/iu.test(line))party='seller';
    if(/^\s*(?:["«»']|\s)*(?:покупатель|buyer|المشتري|买方|xaridor|customer)(?:["«»']|\s|:|\||$)/iu.test(line))party='buyer';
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
  const unique=new Map();for(const c of cs){const k=entity(field==='bank'?c.v.split(',')[0]:c.v),p=unique.get(k);if(!p||p.score<c.score)unique.set(k,c);}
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
 const numberIdentity=v=>entity(String(v||'').replace(/^(\d+\/)(?:РТ|PT|RT)(?=-\d+-\d+$)/iu,'$1RT'));const uniqueNumbers=new Map();for(const candidate of contractNumbers){const k=numberIdentity(candidate.v),old=uniqueNumbers.get(k);if(!old||/\.pdf$/i.test(candidate.from)&&!/\.pdf$/i.test(old.from))uniqueNumbers.set(k,candidate);}let numberSet=[...uniqueNumbers.values()];
 // Own registered numbers have a rigid prefix and numeric segments. If both
 // OCR columns of the SAME PDF agree on every numeric segment, prefer the
 // structurally valid original Latin identifier over a malformed OCR prefix.
 // Different numeric segments or different source PDFs remain conflicts.
 if(numberSet.length>1){const canon=numberSet.filter(x=>/^RONA-C\d{3}-CTR-\d{4}-\d{3}$/i.test(x.v));const nums=x=>(x.v.match(/\d+/g)||[]).join('/');if(canon.length===1&&numberSet.every(x=>x.from===canon[0].from&&nums(x)===nums(canon[0])&&(/^[\p{L}]{4}-[\p{L}]\d{3}-[\p{L}]{3}-\d{4}-\d{3}$/u.test(x.v))))numberSet=canon;}
 return {fields,conflicts,kit,cautions,contractNumber:numberSet.length===1?numberSet[0]:null,contractNumberConflict:numberSet.length>1};
}
