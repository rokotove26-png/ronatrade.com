export const error=(code,status=400)=>Object.assign(new Error(code),{status});
export function validatedAgentWebsite(value){
 if(value==null||value==="")return null;
 if(typeof value!=="string"||value.length>500||/[\u0000-\u0020\u007f\\]/u.test(value.trim()))throw error("INVALID_WEBSITE");
 const raw=value.trim();if(!raw)return null;const explicit=/^https?:\/\//i.test(raw);
 if(!explicit&&!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?::[0-9]{1,5})?(?:[/?#].*)?$/i.test(raw))throw error("INVALID_WEBSITE");
 let u;try{u=new URL(explicit?raw:"https://"+raw);}catch{throw error("INVALID_WEBSITE");}
 if(!["https:","http:"].includes(u.protocol)||u.username||u.password||!u.hostname||u.hostname==="localhost"||u.hostname.endsWith(".localhost")||!u.hostname.includes(".")||u.href.length>500)throw error("INVALID_WEBSITE");
 return u.href;
}
export function validateAgentCard(raw,hasFile){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw error('INVALID_AGENT_CARD');
 const val=(k,max,required=false)=>{const v=raw[k]??'';if(typeof v!=='string'||v.length>max||/[\u0000-\u001f]/u.test(v))throw error('INVALID_'+k.toUpperCase());const s=v.trim();if(required&&!s)throw error('REQUIRED_'+k.toUpperCase());return s||null};
 const kind=raw.kind;if(!['INDIVIDUAL','LEGAL_ENTITY'].includes(kind))throw error('AGENT_KIND_REQUIRED');
 const out={kind,name:val('name',320,true),country:val('country',80,true),tax:val('tax',80),registration:val('registration',120),address:val('address',500),representative:val('representative',320,kind==='LEGAL_ENTITY'),email:val('email',320),website:validatedAgentWebsite(val('website',500)),phone:val('phone',120),bank:val('bank',320),account:val('account',120),bic:val('bic',120),contractNumber:val('contractNumber',180,hasFile),signed:raw.signed===true};
 if(/RONA\s*TRADE|РОНА\s*ТРЕЙД/iu.test(out.name))throw error('AGENT_CANNOT_BE_RONA');
 if(out.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email))throw error('INVALID_EMAIL');
 if(kind==='INDIVIDUAL'&&out.representative)throw error('INDIVIDUAL_REPRESENTATIVE_UNEXPECTED');
 if(kind==='LEGAL_ENTITY'&&!out.tax&&!out.registration)throw error('LEGAL_ENTITY_IDENTIFIER_REQUIRED');
 if(hasFile!==out.signed)throw error('BILATERAL_CONTRACT_CONFIRMATION_REQUIRED');
 if(raw.clients!=null&&(!Array.isArray(raw.clients)||raw.clients.length>100||raw.clients.some(x=>!x||typeof x.id!=='string'||!/^RONA-C\d{3,}$/.test(x.id)||typeof x.percent!=='number'||!Number.isFinite(x.percent)||x.percent<0||x.percent>100||Math.abs(x.percent*1000-Math.round(x.percent*1000))>0.000001)))throw error('INVALID_CLIENT_SELECTION_OR_PERCENT');
 if(new Set((raw.clients||[]).map(x=>x.id)).size!==(raw.clients||[]).length)throw error('DUPLICATE_CLIENT_SELECTION');
 out.clients=(raw.clients||[]).map(x=>({id:x.id,percent:x.percent}));
 if(out.clients.length&&!hasFile)throw error('SIGNED_CONTRACT_REQUIRED_FOR_ASSIGNMENTS');
 return out;
}

// Profile corrections only. The document, identity kind, signature and assignment
// are separate authoritative records; no generic JSON merge from the caller.
export const AGENT_PROFILE_EDIT_FIELDS=Object.freeze({name:320,country:80,tax:80,registration:120,representative:320,address:500,email:320,website:500,phone:120,bank:320,account:120,bic:120,contractNumber:180});
export const AGENT_IDENTITY_EDIT_FIELDS=Object.freeze(['name','country','tax','registration','representative']);
export function validateAgentProfilePatch(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!['expectedRevision','fields','directoryChanges','confirmDirectory'].includes(k))||typeof raw.expectedRevision!=='string'||raw.expectedRevision.length>80||!Number.isFinite(Date.parse(raw.expectedRevision)))throw error('INVALID_AGENT_PROFILE_REVISION');
 const f=raw.fields;if(!f||typeof f!=='object'||Array.isArray(f)||Object.keys(f).some(k=>!Object.hasOwn(AGENT_PROFILE_EDIT_FIELDS,k)))throw error('INVALID_AGENT_PROFILE_FIELDS');
 const fields={};for(const [k,v] of Object.entries(f)){if(typeof v!=='string'||v.length>AGENT_PROFILE_EDIT_FIELDS[k]||/[\u0000-\u001f]/u.test(v))throw error('INVALID_'+k.toUpperCase());const x=v.trim();if(['name','country','representative'].includes(k)&&!x)throw error('REQUIRED_'+k.toUpperCase());fields[k]=x||null;}
 if(fields.name&&/RONA\s*TRADE|РОНА\s*ТРЕЙД/iu.test(fields.name))throw error('AGENT_CANNOT_BE_RONA');
 if(fields.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email))throw error('INVALID_EMAIL');
 if(Object.hasOwn(fields,'website'))fields.website=validatedAgentWebsite(fields.website);
 const changes=raw.directoryChanges;if(changes!==undefined){if(raw.confirmDirectory!==true)throw error('AGENT_DIRECTORY_CONFIRMATION_REQUIRED');if(!Array.isArray(changes)||changes.length>100||changes.some(x=>!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!['id','percent'].includes(k))||typeof x.id!=='string'||!/^RONA-C\d{3,}$/.test(x.id)||(x.percent!==null&&(typeof x.percent!=='number'||!Number.isFinite(x.percent)||x.percent<0||x.percent>100||Math.abs(x.percent*1000-Math.round(x.percent*1000))>0.000001)))||new Set(changes.map(x=>x.id)).size!==changes.length)throw error('INVALID_CLIENT_SELECTION_OR_PERCENT');}
 return{expectedRevision:raw.expectedRevision,fields,directoryChanges:changes||[]};
}
