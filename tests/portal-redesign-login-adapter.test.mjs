import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { redesignLoginView } from '../functions/portal/redesign-login-view.js';
const source=readFileSync('assets/portal-redesign/login-adapter.js','utf8');
function boot({search='',response={ok:true,status:200,body:{ok:true,redirect:'/portal/client'}},error=false}={}){
 const next={value:''}, calls=[];
 const ctx={window:{},document:{getElementById:()=>next},location:{origin:'https://ronaoil.com',search},URL,URLSearchParams,AbortController,setTimeout,clearTimeout,fetch:async(url,params)=>{calls.push({url,params});if(error)throw new Error('test');return{ok:response.ok,status:response.status,json:async()=>response.body}}};
 vm.runInNewContext(source,ctx);return{login:ctx.window.RONA_LOGIN,next,calls};
}
test('uses current identifier JSON contract, same origin and no credential persistence',async()=>{const {login,next,calls}=boot({search:'?next=%2Fportal%2Fclient'});assert.equal(next.value,'/portal/client');const v=await login({email:'qa-alias',password:'fake-password',next:next.value});assert.equal(v.to,'/portal/client');assert.equal(calls[0].url,'/portal/auth/login');assert.equal(calls[0].params.credentials,'same-origin');assert.deepEqual(JSON.parse(calls[0].params.body),{identifier:'qa-alias',password:'fake-password',next:'/portal/client'});assert.doesNotMatch(source,/localStorage|sessionStorage|console\./)});
test('bad login and role denied and backend failures do not redirect',async()=>{for(const [status,why] of [[401,'bad'],[403,'closed'],[503,'net']]){const {login}=boot({response:{ok:false,status,body:{ok:false}}});const r=await login({email:'qa',password:'fake'});assert.equal(r.ok,false);assert.equal(r.why,why)}});
test('rejects external targets and preserves established issued-session recovery',async()=>{let b=boot({search:'?next=https://example.com',response:{ok:true,status:200,body:{ok:true,redirect:'https://example.com'}}});assert.equal(b.next.value,'');assert.equal((await b.login({email:'qa',password:'fake'})).ok,false);b=boot({response:{ok:false,status:503,body:{ok:false,sessionIssued:true,redirect:'/portal/admin'}}});assert.equal((await b.login({email:'qa',password:'fake'})).to,'/portal/admin')});
test('canonical view retains fields, refuses demo and does not add password recovery',()=>{const html=redesignLoginView('bad');assert.match(html,/Неверный логин или пароль/);assert.match(html,/name="identifier"/);assert.match(html,/name="password"/);assert.match(html,/login-adapter\.js/);assert.doesNotMatch(html,/login-demo|password-reset|recovery/);assert.doesNotMatch(redesignLoginView('<script>'),/<body[^>]*<script>/)});
