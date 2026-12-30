import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
const css='assets/v2/contacts-messengers.css',qr='assets/v2/img/telegram-ronatrade-qr.png';
const validQr='7dba8456b42957a8747c7e6c497259b265600b2ac2858d8ae8fda6e979ecbf58';
test('site QR is the exact verified, isolated white-card PNG, not a screenshot',()=>{
 const b=readFileSync(qr);assert.equal(hash(b),validQr);
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(b.readUInt32BE(16),414);assert.equal(b.readUInt32BE(20),447);
 if(existsSync('dist/'+qr))assert.equal(hash(readFileSync('dist/'+qr)),validQr);
});
for(const prefix of ['','en/','zh/','ar/'])test((prefix||'ru/')+' contact links are exact and preserve all existing telephone links',()=>{
 const f=prefix+'pages/contacts.html';
 for(const path of [f,...(existsSync('dist/'+f)?['dist/'+f]:[])]){
  const html=readFileSync(path,'utf8');
  const address=html.match(/<address class="con rv">([\s\S]*?)<\/address>/)?.[1];assert.ok(address,path);
  assert.deepEqual([...address.matchAll(/href="(tel:\+\d+)"/g)].map(x=>x[1]),['tel:+996778883388','tel:+79857182539','tel:+79103499463','tel:+19432059281']);
  assert.match(address,/<div class="contact-phone-messenger"><a href="tel:\+79857182539">\+7 \(985\) 718-25-39<\/a><a class="contact-messenger-wa" href="https:\/\/wa\.me\/79857182539" target="_blank" rel="noopener noreferrer" aria-label="[^"]+">/);
  assert.equal((address.match(/\+7 \(985\) 718-25-39/g)||[]).length,1);
  assert.equal((html.match(/href="https:\/\/wa\.me\/79857182539"/g)||[]).length,1);
  assert.equal((html.match(/href="https:\/\/t\.me\/RonaTrade"/g)||[]).length,1);
  assert.match(address,/<a class="contact-telegram" href="https:\/\/t\.me\/RonaTrade" target="_blank" rel="noopener noreferrer" aria-label="[^"]+">/);
  assert.match(address,/<strong class="contact-telegram-handle" dir="ltr">@RonaTrade<\/strong>/);
  assert.match(address,/<img src="\/assets\/v2\/img\/telegram-ronatrade-qr\.png" width="414" height="447" alt="[^"]+">|<img src="\/assets\/v2\/img\/telegram-ronatrade-qr\.png" width="414" height="447" alt="[^"]+" loading="eager" decoding="async">/);
  assert.match(address,/<a href="tel:\+19432059281" dir="ltr">\+1 \(943\) 205-9281<\/a><a data-mail=/);
  assert.match(address,/<a data-mail="[^"]+"[^>]*>[^<]+<\/a><a class="contact-telegram"[\s\S]*?<\/a><p><b>/);
  assert.ok(html.includes('contacts-messengers.css?v='+hash(readFileSync(css)).slice(0,16)));
 }
});

test('only the duplicate inline control is suppressed on Contacts',()=>{
 const s=readFileSync(css,'utf8');
 assert.match(s,/\.p-contacts \.con>\.rona-online-call--inline\{display:none!important\}/);
 assert.doesNotMatch(s,/rona-online-call--floating|rona-online-call-modal|grid-column:2/);
});
