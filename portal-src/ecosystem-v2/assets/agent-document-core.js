// Agent document extraction is separate from buyer/seller parsing.
// Only explicit agent-side detail blocks may contribute personal/business data.
const rules={
 name:/^(?:ФИО(?: агента)?|Фамилия, имя, отчество|Полное (?:юридическое )?наименование|Наименование(?: агента)?|Full name|Legal name|Name of agent)\s*[:：|]\s*(.+)$/iu,
 country:/^(?:Гражданство|Страна(?: регистрации)?|Citizenship|Country(?: of registration)?)\s*[:：|]\s*(.+)$/iu,
 tax:/^(?:ИНН|ПИН|TIN|Tax ID)\s*[:：|]\s*([\d -]{6,30})$/iu,
 registration:/^(?:Регистрационный номер|ОГРН|Registration (?:number|no\.?))\s*[:：|]\s*(.+)$/iu,
 address:/^(?:Адрес(?: регистрации)?|Юридический адрес|Registered address|Address)\s*[:：|]\s*(.+)$/iu,
 representative:/^(?:Директор|Представитель|Director|Representative)\s*[:：|]\s*(.+)$/iu,
 phone:/^(?:Телефон|Phone|Tel\.?)\s*[:：|]\s*(\+?[\d() -]{7,30})$/iu,
 email:/^(?:Электронная почта|Почта|E-?mail)\s*[:：|]\s*([^\s@]+@[^\s@]+\.[^\s@]+)$/iu,
 bank:/^(?:Банк|Bank)\s*[:：|]\s*(.+)$/iu,
 account:/^(?:Расч[её]тный сч[её]т|Р\/с|IBAN|Account(?: number)?)\s*[:：|]\s*([\w -]{5,90})$/iu,
 bic:/^(?:БИК|SWIFT|BIC)\s*[:：|]\s*([\w -]{5,35})$/iu
};
const clean=x=>String(x||'').normalize('NFKC').trim().replace(/\s+/gu,' ');
const own=x=>/\bRONA\s*TRADE\b|\bРОНА\s*ТРЕЙД\b/iu.test(x);
const agentHeading=/^\s*(?:АГЕНТ|AGENT)\s*(?:[:：|]\s*(.*))?$/iu;
const principalHeading=/^\s*(?:ПРИНЦИПАЛ|ПОРУЧИТЕЛЬ|ДОВЕРИТЕЛЬ|PRINCIPAL|MANDATOR)\s*(?:[:：|].*)?$/iu;
const number=/^(?:АГЕНТСКИЙ\s+ДОГОВОР|AGENCY\s+AGREEMENT|AGENCY\s+CONTRACT)\s*(?:№|NO\.?|NUMBER|#)\s*([\p{L}\p{N}][\p{L}\p{N}./_-]{2,80})\b/iu;
export function extractAgentFields(sources){
 const candidates={}, numbers=[];
 const add=(field,value,doc,seg)=>{const v=clean(value);if(!v||v.length>320||own(v))return;
  const entry={v,from:doc.name,locator:seg.locator||'',sure:false,method:seg.method||'text'};
  const list=candidates[field]??=[];if(!list.some(x=>x.v.toLowerCase()===v.toLowerCase()))list.push(entry);
 };
 for(const doc of sources||[])for(const seg of doc.segments||[]){
  let side=null;
  for(const raw of String(seg.text||'').split(/\r?\n/)){
   const line=clean(raw);if(!line)continue;
   const no=line.match(number);if(no&&!numbers.some(x=>x.v===no[1]))numbers.push({v:no[1],from:doc.name,locator:seg.locator||'',sure:false});
   if(principalHeading.test(line)){side='principal';continue;}
   const a=line.match(agentHeading);
   if(a){side='agent';if(a[1]&&!/^(?:в лице|hereinafter|действующ|acting|подпись|signature)\b/iu.test(a[1]))add('name',a[1],doc,seg);continue;}
   if(side!=='agent')continue;
   // Stop before prose or an unrelated heading, never accept merely a title or a sentence.
   if(/^(?:\d+[.)]|ПОДПИСИ\s+СТОРОН|SIGNATURES\s+OF\s+PARTIES|Стороны\s+согласовали)/iu.test(line)){side=null;continue;}
   if(line.includes('|')&&/(ПРИНЦИПАЛ|PRINCIPAL)/iu.test(line)){side=null;continue;}
   for(const [field,rx] of Object.entries(rules)){let m=line.match(rx);if(m)add(field,m[1],doc,seg);}
  }
 }
 const fields={},conflicts={};for(const [field,values] of Object.entries(candidates)){if(values.length===1)fields[field]=values[0];else conflicts[field]=values.slice(0,5);}
 return {fields,conflicts,contractNumber:numbers.length===1?numbers[0]:null,contractNumberConflict:numbers.length>1};
}
