import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../portal-src/ecosystem-v2/assets/admin-clients.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function contactValue('),source.indexOf('function historyLabel('));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const context={URL,esc,plain:x=>x==null||x===''?'—':esc(x),t:x=>x,encodeURIComponent};
vm.createContext(context);vm.runInContext(code,context);
const cv=context.contactValue;
test('company email is native mailto with unchanged display and source evidence',()=>{
 const x={profile:{publicContactProvenance:{email:{source_url:'https://example.com/contact'}}}};
 assert.match(cv(x,'office@example.com','email'),/^<a href="mailto:office@example.com" title="Источник публичных контактов: https:\/\/example\.com\/contact">office@example\.com<\/a>$/);
 assert.match(cv(x,'team+sales@example.com','email'),/href="mailto:team%2Bsales@example.com"/);
 assert.doesNotMatch(cv(x,'office@example.com','email'),/target=|subject=|body=|data-cr/);
});
test('malformed email stays ordinary escaped text; website continues ordinary safe HTTPS link',()=>{
 for(const bad of ['a@example.com?bcc=x@y.com','a@example.com\r\nBcc: other@example.com','mailto:a@example.com','a@example.com,other@example.com','<img src=x onerror=alert(1)>','a..b@example.com'])assert.doesNotMatch(cv({},bad,'email'),/href=/);
 assert.match(cv({},'https://example.com/','website'),/href="https:\/\/example\.com\/" target="_blank" rel="noopener noreferrer"/);
 assert.equal(cv({},'','email'),'—');
});
