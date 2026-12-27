import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';

const read = p => readFileSync(p,'utf8');
const langMap = {ru:'ru',en:'en',zh:'zh-Hans',ar:'ar'};
const paths = ['pages','investments','it','en','zh','ar'];
const walk = d => readdirSync(d,{withFileTypes:true}).flatMap(e => e.isDirectory() ? walk(join(d,e.name)) : [join(d,e.name)]);
const sourcePages = ['index.html', ...paths.flatMap(walk).filter(p=>p.endsWith('.html'))];

test('sitemap index enumerates all four actual public language maps, unique canonical URLs and reciprocal hreflang',()=>{
  const canon = new Map();
  for(const p of sourcePages){
    const s = read(p);
    const url = s.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    if(!url) continue; // redirect aliases, and non-indexable 404
    const map = Object.fromEntries([...s.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(m=>[m[1],m[2]]));
    assert.deepEqual(Object.keys(map).sort(),['ru','en','zh-Hans','ar','x-default'].sort(),p);
    if(canon.has(url))assert.deepEqual(map,canon.get(url),p);
    canon.set(url,map);
  }
  const sitemap = read('sitemap.xml');
  assert.match(sitemap,/^<\?xml version="1.0"/);
  assert.match(sitemap,/<sitemapindex xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
  assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]),Object.keys(langMap).map(l=>'https://ronaoil.com/sitemap-'+l+'.xml'));
  const got = new Set();
  for(const [l,hl] of Object.entries(langMap)){
    const xml = read('sitemap-'+l+'.xml');
    assert.match(xml,/<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9" xmlns:xhtml="http:\/\/www.w3.org\/1999\/xhtml">/);
    const rows=[...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)];
    assert.equal(rows.length,21,l);
    for(const [_,row] of rows){
      const url=row.match(/<loc>(.*?)<\/loc>/)[1];
      assert.ok(!got.has(url),url);got.add(url);
      assert.ok(canon.has(url),url);
      const alternate=Object.fromEntries([...row.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)" \/>/g)].map(m=>[m[1],m[2]]));
      assert.deepEqual(alternate,canon.get(url),url);assert.equal(alternate[hl],url);
      for(const alt of Object.values(alternate))assert.ok(canon.has(alt),alt);
      const path=new URL(url).pathname;
      assert.ok(!path.includes('/portal')&&!path.includes('/api')&&!path.includes('/404')&&!path.includes('/inner/'),path);
      assert.ok(existsSync(path.endsWith('/')?'.'+path+'index.html':'.'+path+'.html'),url);
    }
  }
  assert.equal(got.size,84);assert.deepEqual([...got].sort(),[...canon.keys()].sort());
});
test('robots retains only source-owned crawl policy and sitemap, no Cloudflare rule override',()=>{
  const robots=read('robots.txt');
  assert.match(robots,/^User-agent: \*\nAllow: \/\n/);
  assert.match(robots,/^Disallow: \/portal$/m);
  assert.match(robots,/^Disallow: \/api$/m);
  assert.match(robots,/^Sitemap: https:\/\/ronaoil\.com\/sitemap\.xml$/m);
  assert.doesNotMatch(robots,/Content-Signal|Cloudflare Managed Content|<html/i);
});
test('localised static 404 pages are emitted by public build, no redirect or protected route edits',()=>{
  const build=read('scripts/build-pages-direct-canonical.mjs');
  for(const f of ['404.html','robots.txt','sitemap.xml',...Object.keys(langMap).map(l=>'sitemap-'+l+'.xml')])assert.ok(build.includes("'"+f+"'"),f);
  for(const [l,hl] of Object.entries(langMap)){
    const src=l==='ru'?'404.html':l+'/404.html';
    const s=read(src);
    assert.ok(s.includes('lang="'+hl+'"'),src);
    assert.ok(s.includes('href="'+(l==='ru'?'/':'/'+l+'/')+'"'),src);
    assert.match(s,/<meta name="robots" content="noindex, follow">/);
    assert.doesNotMatch(s,/http-equiv="refresh"|<script|\/portal|\/api/i);
  }
});
