import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {makeAgentRegister} from '../portal-src/ecosystem-v2/assets/agent-register-ui.js';
const src=readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-clients.js',import.meta.url),'utf8');
const foldSource=src.slice(src.indexOf('const collapsedDrawers='),src.indexOf('function sizeRegistryRails()'));
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const box=()=>{const ctx={esc,pwText:ru=>ru,riskPriority:()=>0,requestAnimationFrame:f=>f(),C:()=>null};vm.createContext(ctx);vm.runInContext(foldSource,ctx);return ctx;};
test('numbered drawers expose actual first/last initial only in alphabetic sort, and unique semantic controls',()=>{
 const ctx=box(),group=['А','Б','Э'],keys=['first','second','third'],letter=x=>x;
 const c=ctx.drawerMarkup('client',2,group,keys,letter,true,'<li>folder</li>'),a=ctx.drawerMarkup('agent',2,group,keys,letter,true,'<li>folder</li>');
 assert.match(c,/aria-controls="registry-client-2"/);assert.match(a,/aria-controls="registry-agent-2"/);assert.match(c,/Реестр 02/);assert.match(a,/Реестр 02/);assert.match(c,/class="drawer-range" aria-hidden="true" title="[^"]+">А–Э/);assert.match(a,/class="drawer-range" aria-hidden="true" title="[^"]+">А–Э/);
 assert.doesNotMatch(ctx.drawerMarkup('client',2,group,keys,letter,false,''),/class="drawer-range"/);
 assert.doesNotMatch(ctx.drawerMarkup('client',1,[],[],letter,true,''),/class="drawer-range"/);
 assert.match(ctx.drawerMarkup('agent',1,['Б','Б'],keys.slice(0,2),letter,true,''),/class="drawer-range" aria-hidden="true" title="[^"]+">Б</);assert.equal(ctx.drawerRange(['Т','Я','A','B','F'],letter,true),'Т–Я · A–F');
});
test('collapsed state is isolated per registry and exact group; folds remove keyboard access and persist through repaint',()=>{
 const ctx=box(),k=JSON.stringify(['client','same']),attrs=new Map([['aria-expanded','true']]),fattrs=new Map(),classes=new Set();
 const fold={inert:false,setAttribute:(k,v)=>fattrs.set(k,v),removeAttribute:k=>fattrs.delete(k)};const button={getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),closest:()=>node};const node={dataset:{registryDrawer:k},classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k),contains:k=>classes.has(k),add:k=>classes.add(k),remove:k=>classes.delete(k)},querySelector:s=>s==='.drawer-fold'?fold:button};ctx.toggleDrawer(button);assert.equal(attrs.get('aria-expanded'),'false');assert.equal(fold.inert,true);assert.equal(fattrs.get('aria-hidden'),'true');assert.ok(classes.has('drawer-collapsed'));assert.match(ctx.drawerMarkup('client',1,['A'],['same'],x=>x,true,''),/drawer-collapsed/);assert.doesNotMatch(ctx.drawerMarkup('agent',1,['A'],['same'],x=>x,true,''),/drawer-collapsed/);assert.doesNotMatch(ctx.drawerMarkup('client',1,['A'],['other'],x=>x,true,''),/drawer-collapsed/);
 ctx.revealDrawer({closest:()=>node});assert.equal(attrs.get('aria-expanded'),'true');assert.equal(fold.inert,false);assert.equal(fattrs.has('aria-hidden'),false);assert.equal(classes.has('drawer-collapsed'),false);
});
test('agent alphabetic grouping sorts the visible compact name, supports alternate sort and locale',async()=>{
 const agents=[{id:'a',kind:'LEGAL_ENTITY',name:'ООО «Бета»',country:'AA'},{id:'b',kind:'INDIVIDUAL',name:'«Альфа»',country:'ZZ'},{id:'c',kind:'INDIVIDUAL',name:'Aardvark',country:'BB'}];let groups=[];
 const ui=makeAgentRegister({read:async()=>({data:{agents}}),render(){},companies:()=>[],open(){},back(){},esc,t:x=>x,pwText:x=>x,drawerMarkup:(kind,n,g,ids,letter,alphabetical)=>{groups.push({kind,n,ids,initials:g.map(letter),alphabetical});return ''}});
 globalThis.window={RONA_LANG:{lang:'ru'}};try{await ui.load();ui.cabinet();assert.deepEqual(groups[0].ids,['b','a','c']);assert.deepEqual(groups[0].initials,['А','Б','A']);assert.equal(groups[0].alphabetical,true);groups=[];globalThis.window.RONA_LANG.lang='en';ui.cabinet();assert.deepEqual(groups[0].ids,['c','b','a']);assert.deepEqual(groups[0].initials,['A','А','Б']);}finally{delete globalThis.window;}
});
