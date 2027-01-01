import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {redesignLoginView,redesignEntryView} from '../functions/portal/redesign-login-view.js';
import {onRequest as canonicalHost} from '../functions/_middleware.js';
const read=p=>readFileSync(p,'utf8');
const marker="sessionStorage.setItem('rona-opening','1')";
const headScript=html=>[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes(marker));
test('all portal opening views set only the public opening marker, even on direct access',()=>{
 for(const html of [redesignEntryView(),redesignLoginView(),redesignLoginView('bad'),...['admin','client','agent'].map(r=>read('portal-src/ecosystem-v2/'+r+'.html'))]){
  const script=headScript(html);assert.ok(script);const stored=[];const document={documentElement:{classList:{add(){}} ,dataset:{}}};const ctx={sessionStorage:{setItem:(k,v)=>stored.push([k,v])},document,location:{hash:'',search:''},URLSearchParams};vm.runInNewContext(script,ctx);assert.deepEqual(stored,[['rona-opening','1']]);assert.doesNotThrow(()=>vm.runInNewContext(script,{...ctx,sessionStorage:{setItem(){throw Error('disabled')}}}));
 }
 assert.match(read('functions/portal/[[path]].js'),/STAFF_BRIDGE = `[^`]*sessionStorage\.setItem\('rona-opening','1'\)/);
});
test('portal does not show or bind a manual skip, existing animation deadlines remain',()=>{
 const login=redesignLoginView(),entry=redesignEntryView(),css=read('assets/portal-redesign/login.css'),js=read('assets/portal-redesign/login.js'),orb=read('assets/portal-redesign/orb.js');
 for(const h of [login,entry])assert.doesNotMatch(h,/class="skip"|>Пропустить<|>Skip<|>跳过</);
 assert.doesNotMatch(css,/\.skip\b/);assert.doesNotMatch(js,/\bskip\b|Escape|keydown/);assert.match(js,/const LAST = 6\.95/);assert.match(js,/setTimeout\(away, LAST \* 1000 \+ 40\)/);assert.match(js,/location\.assign\(url\), 1700/);assert.match(js,/location\.assign\(url\), 1980/);assert.match(orb,/END = 7\.85/);assert.match(orb,/setTimeout\(\(\)=>\{release\(\);end\(\);\},13000\)/);assert.match(entry,/content="14;url=\/portal\/login"/);
 for(const name of ['login.js','login.css']){const hash=createHash('sha256').update(read('assets/portal-redesign/'+name)).digest('hex').slice(0,16);assert.ok(login.includes('/assets/portal-redesign/'+name+'?v='+hash));}
});
test('existing www logout destination is canonicalized back to the same storage origin',async()=>{
 for(const role of ['admin','client','agent'])assert.match(read('portal-src/ecosystem-v2/'+role+'.html'),/id="exit"[^>]*data-to="https:\/\/www\.ronaoil\.com\/"/);
 const res=await canonicalHost({request:new Request('https://www.ronaoil.com/'),next:()=>{throw Error('must redirect')}});assert.equal(res.status,308);assert.equal(res.headers.get('location'),'https://ronaoil.com/');
});
