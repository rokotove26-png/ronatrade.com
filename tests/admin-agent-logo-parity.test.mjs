import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const click=(ui,dataset)=>ui.event({type:'click',target:{closest(){return {dataset}}},preventDefault(){}});
test('agent dossier exactly shares client header actions and uses the authorized logo resource',async()=>{
 const x={id:'a1',agent_id:'S-1',agent_person_id:'AGP-1',kind:'LEGAL_ENTITY',name:'ООО «Тест»',profile:{logoAvailable:true,logoSourceReference:'COMPANY_DOCUMENT:1'},users:[],signed:true,clients:[]};
 let captured,refreshes=0;
 const ui=makeAgentRegister({read:async()=>({data:{agents:[x]}}),render(){refreshes++},companies:()=>[],open(){},back(){},esc,t:s=>s,pwText:s=>s,sharedLogoDialog(...a){captured=a}});
 await ui.load();click(ui,{arCard:x.id});let html=ui.dossier(),header=html.slice(0,html.indexOf('</header>'));
 assert.deepEqual([...header.matchAll(/data-ar="([^"]+)"/g)].map(m=>m[1]),['logo','edit','enter-agent']);assert.match(header,/src="\/portal\/admin-authority\/agents\/cards\/a1\/logo"/);assert.match(header,/COMPANY_DOCUMENT:1/);assert.match(ui.cabinet(),/src="\/portal\/admin-authority\/agents\/cards\/a1\/logo"/);
 click(ui,{ar:'logo'});assert.equal(captured[0].id,'a1');assert.equal(captured[1](),true);await captured[2]();assert.ok(refreshes>=2);
});
test('the client crop and source-confirmation dialog is reused with constrained card URL and refresh',()=>{
 const s=readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-clients.js',import.meta.url),'utf8');
 assert.match(s,/function logoDialog\(x,scope=null\)/);
 assert.match(s,/sharedLogoDialog:\(card,isCurrent,refresh\)=>logoDialog\(card,\{path:'\/agents\/cards\/'\+encodeURIComponent\(card.id\)\+'\/logo',isCurrent:\(\)=>active\(\)&&mode==='agent-card'&&isCurrent\(\),refresh\}\)/);
 assert.match(s,/if\(!preview\|\|!f.get\('confirmed'\)\|\|!stillCurrent\(\)\)throw Error\('LOGO_CONFIRMATION_REQUIRED'\)/);
 assert.match(s,/await read\(logoPath,\{png:preview,sourceKind:String\(f.get\('sourceKind'\)\),sourceReference:ref,confirmed:true\}\);await refreshLogo\(\)/);
});
