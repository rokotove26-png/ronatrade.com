import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';

const languages=['','en/','zh/','ar/'];
const number='+1 (943) 205-9281';
const uri='tel:+19432059281';

for(const prefix of languages){
  const file=prefix+'pages/contacts.html';
  test(`${prefix||'ru/'} Contacts lists the new phone alongside the existing numbers`,()=>{
    const source=readFileSync(file,'utf8');
    const targets=[source];
    if(existsSync('dist/'+file))targets.push(readFileSync('dist/'+file,'utf8'));
    for(const html of targets){
      const address=html.match(/<address class="con rv">([\s\S]*?)<\/address>/)?.[1];
      assert.ok(address,'missing public Contacts address');
      const phones=[...address.matchAll(/<a href="(tel:\+\d+)"(?: dir="ltr")?>([^<]+)<\/a>/g)];
      assert.ok(phones.length>=4,'existing phone links must be retained');
      assert.equal(new Set(phones.map(x=>x[1])).size,phones.length,'duplicate public telephone link');
      assert.equal(phones.filter(x=>x[1]===uri).length,1);
      assert.equal(phones.find(x=>x[1]===uri)[2],number);
      assert.match(address,/<a href="tel:\+19432059281" dir="ltr">\+1 \(943\) 205-9281<\/a><a data-mail=/);
      assert.equal((html.match(/tel:\+19432059281/g)||[]).length,1,'number must be in the contact block only');
    }
  });
}
