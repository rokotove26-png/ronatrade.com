import {publishedPassportResponse} from './published-price-assets-v1.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join('|')===[...k].sort().join('|');
export const directAgentCp=c=>!!c&&c.impersonation===null&&Array.isArray(c.roles)&&c.roles.includes('AGENT')&&uuid(c.user)&&c.user===c.actorUser&&uuid(c.auth)&&c.auth===c.actorAuth&&uuid(c.sid);
// Trusted Edge context only. Opaque token/tab resolution precedes this
// narrow route eligibility; SQL independently revalidates the live binding.
export const impersonatedAgentCp=c=>!!c&&Array.isArray(c.roles)&&c.roles.includes('AGENT')&&Array.isArray(c.actorRoles)&&c.actorRoles.includes('ADMIN')&&uuid(c.actorUser)&&uuid(c.actorAuth)&&c.auth===c.actorAuth&&uuid(c.sid)&&uuid(c.user)&&c.impersonation?.effectiveRole==='AGENT'&&uuid(c.impersonation.id)&&uuid(c.impersonation.targetAgentPersonKey)&&c.impersonation.targetClientKey===null&&c.impersonation.effectiveUserId===c.user&&['ADMIN_ENTITY','PORTAL_USER'].includes(c.impersonation.subjectMode)&&(c.impersonation.subjectMode!=='ADMIN_ENTITY'||c.user===c.actorUser);
export const allowedAgentCp=c=>directAgentCp(c)||impersonatedAgentCp(c);

const fields=['product','producer','originCountryCode','destinationCountryCode','destination','border','basis','currency','unit','transport','minimumWagons','formula','fixedPrice','validFrom','validTo','buyerPayments','paymentDeadlineBankingDays'];
const stamp=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
function name(s,n){if(typeof s!=='string'||s.length>n*2||/[\p{Cc}\p{Cf}<>]/u.test(s))return null;const t=s.normalize('NFC').trim().replace(/\s+/gu,' ');return t.length>=2&&t.length<=n&&/\p{L}/u.test(t)?t:null;}
export function personalAgentCpInput(b){
 if(!exact(b,['company','title','name','requestId','publishedAt','offer'])||!uuid(b.requestId)||!stamp(b.publishedAt)||!exact(b.offer,fields)||JSON.stringify(b.offer).length>16000)return null;
 const company=name(b.company,180),title=name(b.title,100),recipient=name(b.name,140);
 if(!company||!title||!recipient)return null;
 return {...b,company,title,name:recipient};
}
// Bind the validated ISO publication stamp as text. postgres.js Date serialization
// for OID 1184 truncates to milliseconds; PostgreSQL keeps original microseconds.
// The offer is already JSON-encoded, so text binding also prevents the OID 3802
// serializer from encoding that JSON string again before parsing it in PostgreSQL.
export async function submitPersonalAgentCp(db,c,b){if(!allowedAgentCp(c)||!(b=personalAgentCpInput(b)))return null;const i=c.impersonation;const rows=i?await db`select portal_private.agent_cp_impersonated_request_v1(${c.actorUser}::uuid,${c.actorAuth}::uuid,${c.sid}::uuid,${i.id}::uuid,${i.targetAgentPersonKey}::uuid,${i.effectiveUserId}::uuid,${b.requestId}::uuid,${b.publishedAt}::text::timestamptz,${JSON.stringify(b.offer)}::text::jsonb,${b.company},${b.title},${b.name}) data`:await db`select portal_private.agent_cp_request_v1(${c.user}::uuid,${c.auth}::uuid,${c.sid}::uuid,${b.requestId}::uuid,${b.publishedAt}::text::timestamptz,${JSON.stringify(b.offer)}::text::jsonb,${b.company},${b.title},${b.name}) data`;return rows.length===1&&rows[0].data?.source==='AGENT_CP_REQUEST_V1'&&sha(rows[0].data.key)&&rows[0].data.state==='ACCEPTED'?rows[0].data:null;}
/** @param {string|null} [key] */
export async function readPersonalAgentCp(db,c,key=null){if(!allowedAgentCp(c)||key!==null&&!sha(key))return null;const i=c.impersonation;const rows=i?(key===null?await db`select portal_private.agent_cp_impersonated_list_v1(${c.actorUser}::uuid,${c.actorAuth}::uuid,${c.sid}::uuid,${i.id}::uuid,${i.targetAgentPersonKey}::uuid,${i.effectiveUserId}::uuid) data`:await db`select portal_private.agent_cp_impersonated_file_v1(${c.actorUser}::uuid,${c.actorAuth}::uuid,${c.sid}::uuid,${i.id}::uuid,${i.targetAgentPersonKey}::uuid,${i.effectiveUserId}::uuid,${key}) data`):key===null?await db`select portal_private.agent_cp_list_v1(${c.user}::uuid,${c.auth}::uuid,${c.sid}::uuid) data`:await db`select portal_private.agent_cp_file_v1(${c.user}::uuid,${c.auth}::uuid,${c.sid}::uuid,${key}) data`;const d=rows.length===1?rows[0].data:null;if(key!==null)return d?.source==='FORMULA_PRICE_PUBLISHED_PASSPORT_V1'?d:null;if(!(d?.source==='AGENT_CP_LIST_V1'&&(d.publishedAt===null||stamp(d.publishedAt))&&Array.isArray(d.items)&&d.items.length<=1000))return null;
 const keys=['key','offer','filename','company','title','name'];
 // Deployment compatibility: the old exact DTO may precede the additive read-only
 // migration. Deploy Edge first, then migration, then the revision-aware UI.
 if(!d.items.every(x=>(exact(x,keys)||exact(x,[...keys,'noticeRevision'])&&(x.noticeRevision==='original'||sha(x.noticeRevision)))&&sha(x.key)&&exact(x.offer,fields)&&typeof x.filename==='string'&&name(x.company,180)&&name(x.title,100)&&name(x.name,140))||new Set(d.items.map(x=>x.key)).size!==d.items.length)return null;
 // Preserve an absent field: legacy SQL cannot prove original vs corrected.
 return d;}
export const personalAgentCpPdf=publishedPassportResponse;
