import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const root='portal-src/ecosystem-v2',src=root+'/assets';
const read=p=>fs.readFileSync(p,'utf8');
for(const role of ['client','agent']){
  const file=role+'-canonical-live.js', source=read(src+'/'+file);
  test(`${role}: navigation and section title use the same localized label, not a new route`,()=>{
    const nav=source.match(/\['msgs',([^\]]+)\]/)?.[1];
    const title=source.match(/X\.msgs = \{ name: ([^,]+), sub:/)?.[1];
    assert.ok(nav&&title);assert.equal(nav,title);
    for(const [lang,label] of [['ru','Колл-центр'],['en','Call center'],['zh','呼叫中心']])assert.equal(vm.runInNewContext(nav,{RONA_LANG:{lang}}),label);
    assert.match(source,/for \(const k in X\) TITLE\[k\] = \[X\[k\]\.name, X\[k\]\.sub\]/);
    assert.match(source,/data-go="\$\{k\}"/);
    assert.match(source,/X\.msgs = \{ name: [^,]+, sub: _t\("Переписка(?: с RONA Trade|, поручения и уведомления RONA)"\)/);
    assert.match(source,/_t\("Новое сообщение"\)/);assert.match(source,/_t\("Сообщение"\)/);assert.match(source,/_t\("Отправить"\)/);
    if(role==='agent')assert.match(source,/messages:'msgs'/);
  });
  test(`${role}: versioned shell and emitted source bind the exact current script`,()=>{
    const html=read(root+'/'+role+'.html');const version=html.match(new RegExp(file.replace('.','\\.')+'\\?v=([0-9a-f]{16})'))?.[1];
    assert.equal(version,createHash('sha256').update(source).digest('hex').slice(0,16));
    assert.doesNotMatch(html,new RegExp(role+'-sections\\.js'));
    if(fs.existsSync('dist/portal/'+role+'.html')){assert.equal(read('dist/portal/'+role+'.html'),html);assert.equal(read('dist/assets/portal-ecosystem-v2/'+file),source);}
  });
}
