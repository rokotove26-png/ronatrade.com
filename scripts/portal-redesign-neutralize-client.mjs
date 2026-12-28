// Candidate-only, source-locked initial payload neutralization.
// The legacy DOM and function names stay intact. This is not a security
// authorization layer: only authenticated server projections can hydrate it.
const PENDING='__RONA_AUTHORITY_PENDING__';
function objectAt(s, start){
 let depth=0,quote='',esc=false;
 for(let i=start;i<s.length;i++){
  const c=s[i];if(quote){if(esc)esc=false;else if(c==='\\')esc=true;else if(c===quote)quote='';continue}
  if(c==='"'||c==="'"||c==='\x60'){quote=c;continue}
  if(c==='{'||c==='[')depth++;
  if(c==='}'||c===']'){if(!--depth)return [start,i+1]}
 }
 throw new Error('UNTERMINATED_SEEDED_LITERAL');
}
const empty=o=>Array.isArray(o)?[]:o&&typeof o==='object'?Object.fromEntries(Object.entries(o).map(([k,v])=>[k,empty(v)])):typeof o==='boolean'?false:typeof o==='number'?null:'';
const model={clientId:'',company:'',contractId:'',contractNo:'',contractDate:'',status:'',contractStateBlocked:true,applications:[],deals:[],documents:[],payments:[],closingStatus:'',closingRequirements:[],shipments:[],claims:[],actions:0};
const keyRE=/^(?:name|condition|invoice|addendum|client|company|clientId|contractId|contractNo|contractDate|id|deal|eventId|amount|qty|price|credited|creditedAt|balance|resourceDate|station|basis|version|date|detail|title|product|resource|resourceDate|next|tranche|plan|percent|closingStatus|closingRequirements)$/;
function collect(x,values,k=''){
 if(Array.isArray(x))for(const v of x)collect(v,values,k);
 else if(x&&typeof x==='object')for(const [a,b] of Object.entries(x))collect(b,values,a);
 else if(typeof x==='string'&&x.length>=2&&keyRE.test(k))values.add(x);
}
export function neutralizeClientInitialSource(source){
 let s=source;const values=new Set(),identities=new Set(),edits=[];
 const collectIdentities=(x,k='')=>{if(Array.isArray(x))x.forEach(v=>collectIdentities(v,k));else if(x&&typeof x==='object')Object.entries(x).forEach(([a,b])=>collectIdentities(b,a));else if(typeof x==='string'&&x.length>3&&/^(?:client|company)$/.test(k))identities.add(x)};
 // Each verified JSON literal has a known canonical variable name.
 for(const m of s.matchAll(/\b(?:const|let)\s+(DATA|CLIENT_CONTEXTS|currentData|contexts|safeContexts)\s*=\s*(?=\{)/g)){
  const [a,b]=objectAt(s,m.index+m[0].length);let original;try{original=JSON.parse(s.slice(a,b))}catch{continue}
  const name=m[1];if(name==='DATA'&&!original.contract)continue;
  if(['CLIENT_CONTEXTS','contexts','safeContexts'].includes(name)){
   if(!Object.values(original).some(v=>v?.clientId&&v?.contractId))continue;
   collect(original,values);collectIdentities(original);edits.push([a,b,JSON.stringify({[PENDING]:model})]);
  }else if(original.contract&&original.deal){collect(original,values);collectIdentities(original);edits.push([a,b,JSON.stringify(empty(original))])}
 }
 // The canonical reconciliation script reassigns DATA after the first
 // declarations. Neutralize that separate literal as well, or historical
 // business fields would be reintroduced before live context hydration.
 for(const m of s.matchAll(/Object\.assign\s*\(\s*DATA\s*,\s*(?=\{)/g)){
  const [a,b]=objectAt(s,m.index+m[0].length);const original=JSON.parse(s.slice(a,b));
  if(!original.contract||!original.deal)throw new Error('CLIENT_REASSIGNMENT_SHAPE_CHANGED');
  collect(original,values);collectIdentities(original);edits.push([a,b,JSON.stringify(empty(original))])
 }
 if(edits.length!==6)throw new Error('CLIENT_LEGACY_FIXTURE_COUNT_CHANGED:'+edits.length);
 for(const [a,b,r] of edits.sort((a,b)=>b[0]-a[0]))s=s.slice(0,a)+r+s.slice(b);
 for(const name of ['legacySignedContractHints','displayNames']){
  const m=new RegExp('\\bconst\\s+'+name+'\\s*=\\s*(?=\\{)').exec(s);
  if(!m)throw new Error('CLIENT_HINT_FIXTURE_MISSING_'+name);
  const [a,b]=objectAt(s,m.index+m[0].length);
  if(name==='displayNames'){const lit=s.slice(a,b);for(const m of lit.matchAll(/:\s*(['"])((?:\\.|(?!\1).)*)\1/gu)){const v=m[2].replace(/\\(['"\\])/g,'$1');if(v.length>3){identities.add(v);values.add(v)}}}
  s=s.slice(0,a)+'{}'+s.slice(b);
 }
 // Map fixed old contract IDs to the canonical existing authority-pending slot;
 // other record identifiers become empty placeholders, never a new deal.
 s=s.replace(/RONA-C\d{3}-CTR-\d{4}-\d{3,}/g,PENDING)
    .replace(/RONA-C\d{3}(?:-IN-\d{4}-\d{3,})?|DEAL-2026-\d{3}|PAYEV\d+/g,'');
 const firstScript=s.indexOf('<script',s.indexOf('</head>'));
 if(firstScript<0)throw new Error('CLIENT_FIRST_SCRIPT_MISSING');
 let markup=s.slice(0,firstScript),scripts=s.slice(firstScript);
 // Only replace literal seeded values, not the live JS logic or generic statuses.
 const publicPage=/^<section class="page(?: active)?" id="page-(?:prices|analytics|market-news)"/;
 const sorted=[...values].sort((a,b)=>b.length-a.length);
 const sanitizeText=text=>{
  for(const v of sorted){
   if(!v||/^[\d\s]+$/.test(v))continue;
   const enc=v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
   for(const source of new Set([v,enc])){
    if(v.length>=6||/\d/.test(v)&&v.length>=4)text=text.split(source).join('—');
    else if(text.trim()===source)text='—';
   }
  }
  if(/^(?:0|1|2)\s*$/.test(text.trim()))return '—';
  return text.replace(/^Оплачено$/,'—').replace(/Данные по состоянию на \d{2}\.\d{2}\.\d{4}/g,'Загрузка данных…').replace(/\b\d+ (?:компании|зарегистрировано|открыто)\b/g,'—');
 };
 // Never replace arbitrary values in CSS, image payloads, ID/class/route strings,
 // inline styles, or JavaScript. Only body text and data-bearing title/value attributes.
 const neutralizeMarkup=part=>{
  if(publicPage.test(part))return part;
  return part.replace(/(<[^>]+>)([^<]*)/g,(all,tag,txt)=>{
   if(/^<(?:style|script)\b/i.test(tag))return all;
   const next=tag.replace(/\b(title|data-(?:amount|qty|price|client|company|contract|deal|document|resource|invoice|station|date))="([^"]*)"/g,(m,k,v)=>k+'="'+(k==='title'?sanitizeText(v):(sorted.includes(v)&&v.length>=4?'—':v))+'"');
   return next+sanitizeText(txt);
  });
 };
 const bodyStart=markup.indexOf('</head>')+'</head>'.length;
 const head=markup.slice(0,bodyStart),body=markup.slice(bodyStart);
 markup=head+body.split(/(?=<section class="page(?: active)?" id="page-)/).map(neutralizeMarkup).join('');
 for(const v of [...values,...identities])if(identities.has(v)||/RONA-C\d|DEAL-\d{4}-|PAYEV\d|01\/РТ/iu.test(v)){
  scripts=scripts.split(v).join('AUTHORITY_PENDING_PLACEHOLDER');
 }
 scripts=scripts.replace(/document\.querySelectorAll\('body \*'\)\.forEach\(el=>\{if\(el\.children\.length===0&&el\.textContent\)\{el\.textContent=el\.textContent\.replace[^\n]*\n/g,'');
 scripts=scripts.replace(/const ps=document\.getElementById\('paymentStatus'\); if\(ps\)\{ps\.textContent='Оплачено';ps\.className='status green'\}/g,'');
 s=markup+scripts;
 // Remove residual literal identity spellings, including case and apostrophe
 // variants. Never hard-code historical company names in a public patch.
 for(const value of identities){
  const pat=value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/[‘’']/g,"[‘’']");
  s=s.replace(new RegExp(pat,'giu'),'AUTHORITY_PENDING_PLACEHOLDER')
 }
 if(/RONA-C\d{3}|DEAL-2026-\d{3}|PAYEV\d+/iu.test(s))throw new Error('CLIENT_FIXED_IDENTIFIER_REMAINS');
 return {html:s,seededObjectsNeutralized:edits.length,seedValuesScanned:values.size};
}
