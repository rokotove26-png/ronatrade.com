import {nominativeDirector} from './client-document-core.js?v=a9f44cf5fb87123f';
const collapseRepeats=x=>{let tokens=String(x||'').split(/\s+/u).filter(Boolean);for(let n=12;n>=1;n--){for(let i=0;i+2*n<=tokens.length;){if(tokens.slice(i,i+n).join(' ').toLowerCase()===tokens.slice(i+n,i+2*n).join(' ').toLowerCase()){tokens.splice(i+n,n);}else i++;}}return tokens.join(' ').replace(/\s+,/gu,',').replace(/\s+\)/gu,')').replace(/\(\s+/gu,'(');};
const tidy=x=>String(x||'').normalize('NFKC').replace(/[\u00ad\u200b]/g,'').trim().replace(/\s+/gu,' ');
const words=x=>tidy(x).replace(/П\s+Р\s+И\s+Н\s+Ц\s+И\s+П\s+А\s+Л/giu,'ПРИНЦИПАЛ').replace(/А\s+Г\s+Е\s+Н\s+Т/giu,'АГЕНТ').replace(/P\s+R\s+I\s+N\s+C\s+I\s+P\s+A\s+L/giu,'PRINCIPAL').replace(/A\s+G\s+E\s+N\s+T/giu,'AGENT');
const own=x=>/\bRONA\s*TRADE\b|\bРОНА\s*ТРЕЙД\b/iu.test(x);
const rx=(lab)=>new RegExp('^(?:'+lab+')(?:\\s*[:：|]\\s*|\\s+)(.+)$','iu');
const rules=[
 ['name',rx('ФИО(?: агента)?|Фамилия, имя, отчество|Полное (?:юридическое )?наименование|Наименование(?: агента)?|Full name|Legal name|Company name|Name of agent')],
 ['country',rx('Гражданство|Страна(?: регистрации)?|Citizenship|Country(?: of registration)?')],
 ['tax',rx('ИНН|ПИН|TIN|Tax ID')],
 ['registration',rx('Регистрационный (?:номер|№)|ОГРН|Registration (?:number|no\\.?)')],
 ['address',rx('Адрес(?: регистрации)?|Юридический адрес|Registered address|Address')],
 ['representative',rx('Директор|Представитель|Director|Representative')],
 ['phone',rx('Телефон|Telephone|Phone|Tel\\.?')],
 ['email',rx('Электронная почта|Почта|E-?mail(?: address)?')],
 ['website',rx('Официальный сайт|Веб[- ]?сайт|Сайт|Company website|Website|Web site')],
 ['bank',rx('Наименование банка|Банк получателя|Банк|Beneficiary bank|Bank name|Bank')],
 ['account',rx('Расч[её]тный сч[её]т|Р/с|Сч[её]т(?: (?:USD|RUB|KGS|UZS|EUR|CNY))?|IBAN|(?:USD|RUB|KGS|UZS|EUR|CNY) account|Account(?: number)?')],
 ['bic',rx('БИК|SWIFT|BIC')],
];
const principal=/^\s*(?:ПРИНЦИПАЛ|ПОРУЧИТЕЛЬ|ДОВЕРИТЕЛЬ|PRINCIPAL|MANDATOR)\s*(?:[·•:：|].*|\/\s*PRINCIPAL|$)/iu;
const agent=/^\s*(?:(?:РЕКВИЗИТЫ|ДАННЫЕ)\s+АГЕНТА|AGENT\s+(?:DETAILS|INFORMATION)|АГЕНТ|AGENT)\s*(?:[·•:：|]\s*(.*)|$)/iu;
const signature=/^(?:ПРИНЦИПАЛ\s*\/\s*PRINCIPAL|АГЕНТ\s*\/\s*AGENT|Подпис[ьи]|Signature|_+|М\.\s*П\.|L\.\s*S\.)/iu;
const pageFooter=/^(?:.*\b(?:стр\.|page)\s*\d+\s*(?:из|of)\s*\d+.*|(?:АГЕНТ|AGENT)\s*[·•]\s*(?:AGENT|АГЕНТ))$/iu;
const ownReg=/^RONA-DOC-/i;
const isLegal=v=>/^(?:Общество с ограниченной ответственностью|ОсОО|ООО|АО|LLC|Limited Liability Company|Joint Venture|MChJ|.+\bLLC)$/iu.test(tidy(v).replace(/[«»"“”].*$/u,'').trim())||/^(?:ООО|ОсОО|АО|LLC|Limited Liability Company|Общество с ограниченной ответственностью)\s+/iu.test(v)||/\bLLC$/i.test(v);
const roleMarker=/АГЕНТСКИЙ\s+ДОГОВОР|AGENCY\s+(?:AGREEMENT|CONTRACT)/iu;
const questionnaireMarker=/(?:анкета\s+агента|карточка\s+агента|реквизиты\s+агента|agent\s+(?:kyc\s+)?(?:questionnaire|details|card)|kyc\s+questionnaire|анкета\s+контрагента|карточка\s+контрагента)/iu;
const contractNumberLabel=/^(?:номер\s+(?:агентского\s+)?договора|№\s*(?:агентского\s+)?договора|(?:agency\s+)?(?:agreement|contract)\s+(?:number|no\.?))\s*[:：|]\s*([\p{L}\p{N}][\p{L}\p{N}./_-]{2,80})$/iu;
const sectionEnd=/^(?:\d+(?:\.\d+)*[.)]\s*|ПОДПИСИ\s+СТОРОН|SIGNATURES OF PARTIES|ПРИЛОЖЕНИЕ\s*№|ANNEX\s*NO|Стороны согласовали)/iu;
const countryRx=/(?:Республика Узбекистан|Узбекистан|Кыргызская Республика|Кыргызстан|Российская Федерация|Россия|Республика Казахстан|Казахстан|Таджикистан|Республика Таджикистан|Объедин[её]нные Арабские Эмираты|Republic of Uzbekistan|Uzbekistan|Kyrgyz Republic|Kyrgyzstan|Russian Federation|Russia|Kazakhstan|Tajikistan|United Arab Emirates)/iu;
const countryNorm=v=>/узбекистан|uzbekistan/iu.test(v)?'Узбекистан':/кыргыз|kyrgyz/iu.test(v)?'Кыргызская Республика':/росси|russia/iu.test(v)?'Российская Федерация':/казахстан|kazakhstan/iu.test(v)?'Казахстан':/таджикистан|tajikistan/iu.test(v)?'Таджикистан':/эмират|united arab emirates/iu.test(v)?'Объединённые Арабские Эмираты':v;
function identifyLabel(line){if(/^(?:Банк[- ]?корреспондент|Correspondent|RUB correspondent|МФО|MFO|ОКПО|OKPO)/iu.test(line))return {skip:true};for(const [field,r] of rules){const m=line.match(r);if(m)return {field,value:m[1]};}return null;}
function normalize(field,value){let v=tidy(value).replace(/^\|\s*|\s*\|$/gu,'');if(!v||v.length>500||own(v))return null;
 if(field==='name')v=v.replace(/(?<![\p{L}\p{N}])(?:[A-ZА-ЯЁ0-9]\s+){2,}[A-ZА-ЯЁ0-9](?![\p{L}\p{N}])/gu,m=>m.replace(/\s+/gu,'')).replace(/«\s+/gu,'«').replace(/\s+»/gu,'»');
 if(field==='tax'||field==='account'){v=v.replace(/\s+/gu,'');if(field==='tax'&&!/^\d{6,20}$/u.test(v))return null;if(field==='account'&&!/^[A-Z\d-]{8,50}$/iu.test(v))return null;}
 if(field==='bic'){v=v.replace(/\s+/gu,'');if(!/^(?:[A-Z\d]{8}|[A-Z\d]{11}|\d{9})$/iu.test(v))return null;}
 if(field==='phone'&&!/^\+?[\d() -]{7,30}$/u.test(v))return null;
 if(field==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(v))return null;
 if(field==='website'){
  if(/[\u0000-\u0020\u007f\\]/u.test(v))return null;
  try{const u=new URL(/^https?:\/\//i.test(v)?v:'https://'+v);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||!u.hostname.includes('.')||u.hostname==='localhost'||u.hostname.endsWith('.localhost')||u.href.length>500)return null;return u.href;}catch{return null;}
 }
 if(field==='country')v=countryNorm(v);
 if(field==='representative'&&/[А-Яа-яЁё]/u.test(v))v=nominativeDirector(v);
 return v;
}
const ident=(field,v)=>field==='phone'?v.replace(/\D/g,''):String(v).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
export function extractAgentFields(sources){
 const candidates={}, numbers=[];
 const add=(field,value,doc,seg,score=10)=>{const v=normalize(field,value);if(!v)return;const ru=/[А-Яа-яЁё]/u.test(v);const entry={v,from:doc.name,locator:seg.locator||'',sure:seg.method!=='ocr'&&score>=22,method:seg.method||'text',score:score+(seg.language==='ru'||ru?1:0)};
 const list=candidates[field]??=[];const key=ident(field,v),previous=list.find(x=>ident(field,x.v)===key);if(!previous)list.push(entry);else if(entry.score>previous.score)Object.assign(previous,entry);};
 const addNo=(v,doc,seg)=>{v=tidy(v).replace(/^[.:#№| ]+|[.;,| ]+$/g,'');if(!/^[\p{L}\p{N}][\p{L}\p{N}./_-]{2,80}$/u.test(v)||ownReg.test(v))return;const entry={v,from:doc.name,locator:seg.locator||'',sure:seg.method!=='ocr',method:seg.method||'text'},i=numbers.findIndex(n=>n.v.toUpperCase()===v.toUpperCase());if(i<0)numbers.push(entry);else if(/\.pdf$/i.test(entry.from)&&!/\.pdf$/i.test(numbers[i].from))numbers[i]=entry;};
 for(const doc of sources||[])for(const seg of doc.segments||[]){
  const lines=String(seg.text||'').split(/\r?\n/).map(words).filter(Boolean);
  // A standalone explicitly titled questionnaire may describe one agent.
  // Never treat a mixed parties contract or principal-only document as a card.
  const structured=seg.method==='structured';
  const standalone=structured&&questionnaireMarker.test(lines.slice(0,8).join(' '))&&!roleMarker.test(lines.join(' '))&&!lines.some(x=>principal.test(x)||/^(?:поставщик|продавец|seller|supplier|покупатель|buyer)\s*[:|]/iu.test(x))&&lines.some(x=>{const l=identifyLabel(x);return l?.field==='name'&&!!normalize('name',l.value);});
  let side=standalone?'agent':null,detailLabelSeen=false,correspondent=false;
  // Contract preamble: only the named party immediately preceding its explicit designation "Agent".
  if(String(seg.locator||'1')==='1'||structured){
   const join=collapseRepeats(lines.join(' ').replace(/\s*\|\s*/gu,' '));
   const titleLine=lines.findIndex(x=>roleMarker.test(x)&&!pageFooter.test(x));
   if(titleLine>=0)for(let i=titleLine;i<Math.min(lines.length,titleLine+5);i++){const m=lines[i].replace(/\s*\|\s*/gu,' ').match(/(?:^|(?:АГЕНТСКИЙ\s+ДОГОВОР|AGENCY\s+(?:AGREEMENT|CONTRACT))\s*)(?:№|NO\.?|NUMBER|#)\s*([\p{L}\p{N}][\p{L}\p{N}./_-]{2,80})/iu);if(m)addNo(m[1],doc,seg);}
   // Bounded preamble, not clause text or annexes.
   const ru=join.match(/с\s+одной\s+стороны,?\s+и\s+(.{2,550}?)\s+далее\s*[«"“]?Агент[»"”]?/iu);
   if(ru){const party=ru[1];const m=party.match(/^(.+?),\s*((?:Республика\s+)?(?:Узбекистан|Кыргызская Республика|Кыргызстан|Российская Федерация|Россия|Казахстан|Республика Казахстан|Таджикистан|Республика Таджикистан|Объедин[её]нные Арабские Эмираты))\s*,\s*в\s+лице\s+(?:генерального\s+)?директора\s+(.+?),\s*действующ/iu);
    if(m){add('name',m[1],doc,seg,19);add('country',m[2],doc,seg,20);add('representative',m[3],doc,seg,21);}
    else {let person=party.match(/^(?:гражданин(?:ка)?\s+(.+?),\s*)?([А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+\s+[А-ЯЁ][а-яё-]+)(?:,|\s+паспорт|\s+действующ)/u);if(person){add('name',person[2],doc,seg,19);if(person[1]&&countryRx.test(person[1]))add('country',person[1].match(countryRx)[0],doc,seg,20);}}
   }
   const en=join.match(/on\s+the\s+one\s+hand,?\s+and\s+(.{2,500}?)\s+hereinafter\s+(?:the\s+)?[“"']?Agent/iu);
   if(en){const m=en[1].match(/^(.+?),\s*((?:Republic of )?(?:Uzbekistan|Kyrgyz Republic|Kyrgyzstan|Russian Federation|Russia|Kazakhstan|Tajikistan|United Arab Emirates))\s*,\s*represented\s+by\s+(?:General\s+)?Director\s+(.+?),\s*acting/iu);if(m){add('name',m[1],doc,seg,16);add('country',m[2],doc,seg,20);add('representative',m[3],doc,seg,16);}}
  }
  for(let i=0;i<lines.length;i++){
   const line=lines[i];if(pageFooter.test(line))continue;
   if(standalone){const number=line.match(contractNumberLabel);if(number)addNo(number[1],doc,seg);}
   if(signature.test(line)){side=null;detailLabelSeen=false;correspondent=false;continue;}
   if(principal.test(line)){side='principal';detailLabelSeen=false;correspondent=false;continue;}
   const a=line.match(agent);
   if(a){side=a[1]&&own(a[1])?null:'agent';detailLabelSeen=false;correspondent=false;if(!side)continue;if(a[1]&&!/^(?:AGENT|АГЕНТ|в лице|hereinafter|действующ|acting|подпись|signature)\b/iu.test(a[1])&&(!isLegal(a[1])?/[A-ZА-ЯЁ]/u.test(a[1]):true))add('name',a[1],doc,seg,isLegal(a[1])?22:14);continue;}
   if(side!=='agent')continue;
   if(sectionEnd.test(line)){side=null;continue;}
   if(/^(?:Банк[- ]?корреспондент|(?:RUB|USD|EUR)?\s*correspondent)/iu.test(line)){correspondent=true;continue;}const label=identifyLabel(line);if(!label||label.skip)continue;if(label.field==='name'&&own(label.value)){side=null;continue;}if(correspondent&&label.field==='bic')continue;if(label.field!=='bic')correspondent=false;
   let value=label.value;
   if(['address','bank'].includes(label.field)){for(let j=i+1;j<Math.min(lines.length,i+4);j++){const n=lines[j];if(identifyLabel(n)||agent.test(n)||principal.test(n)||signature.test(n)||pageFooter.test(n)||sectionEnd.test(n))break;value+=' '+n;}}
   add(label.field,value,doc,seg,seg.language==='ru'?24:seg.language==='en'?20:22);
   if(label.field==='address'){const c=value.match(countryRx);if(c)add('country',c[0],doc,seg,24);}
   detailLabelSeen=true;
  }
 }
 const fields={},conflicts={};for(const [field,vv] of Object.entries(candidates)){
  const values=vv.sort((a,b)=>b.score-a.score);if(!values.length)continue;
  // Prefer a clearly identified Russian party/address over translated equivalents in the same bilingual agreement.
  // Never suppress a distinct financial or identification number, or conflicting same-language evidence.
  const transliterable=['name','address','representative','bank'].includes(field);
  const cyrillic=values.filter(x=>/[А-Яа-яЁё]/u.test(x.v));
  const top=transliterable&&cyrillic.length?cyrillic[0]:values[0];
  const comparable=transliterable&&cyrillic.length?cyrillic:values;
  const strongest=comparable.filter(x=>x.score>=top.score-(transliterable?2:100));
  if(strongest.length>1)conflicts[field]=strongest.slice(0,5).map(({score,...x})=>x);
  else {const {score,...x}=top;fields[field]=x;}
 }
 const number=numbers.length===1?numbers[0]:null;if(number&&(!fields.name||fields.name.from!==number.from))number.sure=false;
 return {fields,conflicts,contractNumber:number,contractNumberConflict:numbers.length>1};
}
