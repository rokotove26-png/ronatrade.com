import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const src=readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-clients.js',import.meta.url),'utf8');
const foldSource=src.slice(src.indexOf('const openDrawers='),src.indexOf('function sizeRegistryRails()'));
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const box=()=>{const ctx={esc,pwText:ru=>ru,riskVisualStatus:()=> 'PENDING',requestAnimationFrame:f=>f(),C:()=>null};vm.createContext(ctx);vm.runInContext(foldSource,ctx);return ctx;};
test('source v2 register sizes and single mounted drawer per independent registry',()=>{
 const ctx=box();const sizes=vm.runInContext('[drawerSize(0),drawerSize(40),drawerSize(41),drawerSize(240),drawerSize(241),drawerSize(1200)]',ctx);assert.deepEqual(Array.from(sizes),[5,5,20,20,50,50]);
 const group=Array.from({length:11},(_,i)=>({id:String(i),client_id:'C'+i,name:'A'+i})),id=x=>x.id,letter=x=>x.name[0],markup=rows=>rows.map(x=>'<li data-native-card="'+x.id+'"></li>').join('');
 let html=ctx.nativeStack('client',group,id,letter,true,markup);assert.equal((html.match(/data-registry-toggle/g)||[]).length,3);assert.equal((html.match(/aria-expanded="true"/g)||[]).length,1);assert.equal((html.match(/data-native-card/g)||[]).length,5);
 vm.runInContext('openDrawers.client=1',ctx);html=ctx.nativeStack('client',group,id,letter,true,markup);assert.match(html,/data-box="client:1"[^>]*aria-expanded="true"/);assert.match(html,/data-native-card="5"/);assert.doesNotMatch(html,/data-native-card="0"/);
 assert.match(ctx.nativeStack('agent',group,id,letter,true,markup),/data-box="agent:0"[^>]*aria-expanded="true"/);
 vm.runInContext('openDrawers.client=-1',ctx);html=ctx.nativeStack('client',group,id,letter,true,markup);assert.doesNotMatch(html,/data-native-card|aria-expanded="true"/);assert.match(html,/class="stk shut"/);
 assert.equal(ctx.drawerRange(['Т','Я','A','B','F'],x=>x,true),'Т–Я · A–F');
});
test('source v2 1000-card registry mounts 50 rows, all other boxes remain semantic controls',()=>{
 const ctx=box(),group=Array.from({length:1000},(_,i)=>({id:String(i),name:'A'+i}));const html=ctx.nativeStack('agent',group,x=>x.id,x=>x.name[0],true,rows=>rows.map(x=>'<li data-native-card="'+x.id+'"></li>').join(''));assert.equal((html.match(/data-registry-toggle/g)||[]).length,20);assert.equal((html.match(/data-native-card/g)||[]).length,50);assert.match(html,/class="rack n4"/);assert.equal((html.match(/aria-expanded="true"/g)||[]).length,1);
});
test('agent alphabetic grouping sorts the visible compact name, supports alternate sort and locale',async()=>{
 const agents=[{id:'a',kind:'LEGAL_ENTITY',name:'ООО «Бета»',country:'AA'},{id:'b',kind:'INDIVIDUAL',name:'«Альфа»',country:'ZZ'},{id:'c',kind:'INDIVIDUAL',name:'Aardvark',country:'BB'}];let groups=[];
 const ui=makeAgentRegister({read:async()=>({data:{agents}}),render(){},companies:()=>[],open(){},back(){},esc,t:x=>x,pwText:x=>x,drawerMarkup:(kind,n,g,ids,letter,alphabetical)=>{groups.push({kind,n,ids,initials:g.map(letter),alphabetical});return ''}});
 globalThis.window={RONA_LANG:{lang:'ru'}};try{await ui.load();ui.cabinet();assert.deepEqual(groups[0].ids,['b','a','c']);assert.deepEqual(groups[0].initials,['А','Б','A']);assert.equal(groups[0].alphabetical,true);groups=[];globalThis.window.RONA_LANG.lang='en';ui.cabinet();assert.deepEqual(groups[0].ids,['c','b','a']);assert.deepEqual(groups[0].initials,['A','А','Б']);}finally{delete globalThis.window;}
});
