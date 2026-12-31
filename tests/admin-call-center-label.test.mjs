import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const root='portal-src/ecosystem-v2',src=root+'/assets';
const read=p=>fs.readFileSync(p,'utf8');
const versions=['admin-sections.js','lang/en.js','lang/zh.js'];
for(const [locale,expected] of [['ru','Колл-центр'],['en','Call center'],['zh','呼叫中心']]){
  test(`Admin ${locale} label keeps the existing radio/messages navigation identity`,()=>{
    const window={},context=vm.createContext({window,RONA_LANG:{lang:locale}});
    if(locale!=='ru')vm.runInContext(read(src+'/lang/'+locale+'.js'),context);
    context._t=k=>window.RONA_DICT?.[locale]?.[k]??k;
    vm.runInContext(read(src+'/admin-sections.js'),context);
    const {NAV}=window.RONA_ECOSYSTEM_SECTIONS;
    assert.equal(NAV.filter(([k])=>k==='radio').length,1);
    assert.equal(NAV.find(([k])=>k==='radio')[1],expected);
    assert.equal(NAV.length,12);
    assert.deepEqual(Array.from(NAV,([key])=>key),['home','people','prices','apps','deals','payments','rail','cash','bonus','radio','stats','news']);
    assert.equal(NAV[1][1],{ru:'Картотека',en:'Filing cabinet',zh:'档案柜'}[locale]);
    const stage=read(src+'/ecosystem-stage.js');
    assert.match(stage,/radio:'messages'/);
    assert.match(stage,/const titles=Object\.fromEntries\(NAV\.map\(\(\[k,t\]\)=>\[k,t\]\)\)/);
    assert.match(stage,/headline\(titles\[lens\]/);
    assert.match(stage,/data-page="\$\{routes\[k\]\}" title="\$\{t\}"/);
  });
}
test('current Admin shell cache keys bind exact label-only sources',()=>{
  const html=read(root+'/admin.html');
  for(const p of versions){
    const escaped=p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const version=html.match(new RegExp(escaped+'\\?v=([0-9a-f]+)'))?.[1];
    const sha=createHash('sha256').update(fs.readFileSync(src+'/'+p)).digest('hex');
    assert.ok(version&&sha.startsWith(version),p);
    if(fs.existsSync('dist/portal/admin.html'))assert.equal(read('dist/assets/portal-ecosystem-v2/'+p),read(src+'/'+p),p);
  }
});
