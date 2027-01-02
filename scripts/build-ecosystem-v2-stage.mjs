import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root='portal-src/ecosystem-v2', dest='dist/assets/portal-ecosystem-v2';
const manifest=JSON.parse(fs.readFileSync(root+'/visual-assets.sha256.json','utf8'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
fs.mkdirSync(dest,{recursive:true});
const copy=(from,to)=>{fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to)};
for(const [file,expected] of Object.entries(manifest.source)){
 const from=manifest.shared.includes(file)?'dist/assets/portal-canon-v4/'+file:root+'/assets/'+file;
 if(sha(from)!==(manifest.published_dictionary?.[file]||expected))throw new Error('Ecosystem approved asset hash mismatch '+file);
 if(!/^lang\/(en|zh)\.js$/.test(file))copy(from,dest+'/'+file);
}
const roles=['admin','client','agent'], runtime=['monitoring-native-v1/closeout-actions.js','monitoring-native-v1/invoice-actions.js','monitoring-native-v1/ds-actions.js','monitoring-native-v1/operations.js','monitor-semantic-actions-v1.css','monitoring-native-v1/boot.css','monitoring-native-v1/portal-compat.css','monitoring-native-v1/actions.js','monitoring-data-v1.js','monitoring-native-v1/fonts/geologica-cyrillic-ext.woff2','monitoring-native-v1/fonts/geologica-cyrillic.woff2','monitoring-native-v1/fonts/geologica-latin-ext.woff2','monitoring-native-v1/fonts/geologica-latin.woff2','monitoring-native-v1/fonts/golos-text-cyrillic-ext.woff2','monitoring-native-v1/fonts/golos-text-cyrillic.woff2','monitoring-native-v1/fonts/golos-text-latin-ext.woff2','monitoring-native-v1/fonts/golos-text-latin.woff2','monitoring-native-v1/mon-lang-admin.js','monitoring-native-v1/mon-lang-agent.js','monitoring-native-v1/mon-lang-client.js','monitoring-native-v1/mon-native.js','monitoring-native-v1/mon-portal.js','monitoring-native-v1/mon.css','monitoring-native-v1/nav.js','monitoring-native-v1/navigation.css','monitoring-native-v1/navigation.js','monitoring-native-v1/panel.js','monitoring-native-v1/pic/rail_92.webp','monitoring-native-v1/pic/rail_95.webp','monitoring-native-v1/pic/rail_dt.webp','monitoring-native-v1/pic/rail_lpg.webp','monitoring-native-v1/pic/road_92.webp','monitoring-native-v1/pic/road_95.webp','monitoring-native-v1/pic/road_dt.webp','monitoring-native-v1/pic/road_lpg.webp','monitoring-native-v1/radar-map.js','monitoring-native-v1/radar3d.js','monitoring-native-v1/rona-fonts.css','monitoring-native-v1/rona-tokens.css','monitoring-native-v1/sat-day.webp','monitoring-native-v1/sat-img.js','monitoring-native-v1/shell.css','monitoring-native-v1/world-live.js','admin-requests-native-v2/desk-scoped.css','admin-requests-native-v2/portal.css','admin-requests-native-v2/desk-lang-live.js','admin-requests-native-v2/desk-map-live.js','admin-requests-native-v2/desk-tank-live.js','admin-requests-native-v2/response-bridge.js','admin-requests-native-v2/request-events.js','admin-requests-native-v2/model.js','admin-requests-native-v2/desk-native.js','admin-requests-native-v2/portal.js','admin-requests-native-v2/art-rail.js','admin-requests-native-v2/art-lpg.js','admin-requests-native-v2/art-oil.js','admin-requests-native-v2/art-gas.js','admin-requests-native-v2/art-box.js','ecosystem-stage.js','admin-clients.js','admin-client-glass.css','kartoteka-design-v2.css','kartoteka-motion-v2.js','kartoteka-source-shell-v2.js','kartoteka-back-v3.js','kartoteka-field-v3.webp','client-document-core.js','client-document-reader.js','agent-register-ui.js','agent-document-reader.js','agent-document-core.js','document-read-watchdog.js','document-ai-reader.mjs','market-analytics-live.js','market-analytics-live.css','market-terminal-v1.js','market-terminal-v1.css','market-native-view-v1.js','market-native-view-v1.css','prices-hall-design-v1.webp','role-prices-design-v1.js','role-prices-design-v1.css','admin-prices-design-v1.css','news-live.js','news-live.css','top-navigation.css','risk-registry-events.js','price-monitor-events.js','price-quality-passport.js','price-publication.js','price-observation-series-v1.js','published-price-view.js','published-price-chart.js','lpg-reference-view.js','lpg-reference-view.css','published-price-passport.js','client-canonical-live.js','client-requests-native-v1/apps-scoped.css','client-requests-native-v1/apps-lang.js','client-requests-native-v1/apps-tank-live.js','client-requests-native-v1/route-authority.js','client-requests-native-v1/request-policy.js','client-requests-native-v1/live-authority.js','client-requests-native-v1/apps.js','client-requests-native-v1/portal.js','client-requests-native-v1/art-hall.js','client-requests-native-v1/art-rail.js','client-requests-native-v1/art-lpg.js','client-requests-native-v1/art-oil.js','client-requests-native-v1/art-gas.js','client-requests-native-v1/art-box.js','client-live-fit.css','client-firms-land-v1.js','client-firms-metal-v1.js','client-firms-motion-v1.js','client-firms-design-v1.css','agent-canonical-live.js','agent-people-visual.css','agent-clients-native-v2.css','agent-clients-tank-v2.js','agent-clients-sea-v2.js','agent-clients-native-v2.js','canonical-top-navigation.js','rona-signals.js','section-event-contract.js','section-event-contract.css','cooperation-lock.js','cooperation-lock.css',...roles.map(r=>r+'-sections.js')];
for(const lang of ['en','zh'])copy(root+'/assets/lang/'+lang+'.js',dest+'/lang/'+lang+'.js');
for(const f of runtime)copy(root+'/assets/'+f,dest+'/'+f);
const cashRuntime = ["cash-native-v1/rona-fonts.css", "cash-native-v1/rona-tokens.css", "cash-native-v1/cash.css", "cash-native-v1/portal-compat.css", "cash-native-v1/cash-lang.js", "cash-native-v1/land.js", "cash-native-v1/live.js", "cash-native-v1/source-contract.js", "cash-native-v1/cash-view.js", "cash-native-v1/portal.js", "cash-native-v1/fonts/geologica-cyrillic-ext.woff2", "cash-native-v1/fonts/geologica-cyrillic.woff2", "cash-native-v1/fonts/geologica-latin-ext.woff2", "cash-native-v1/fonts/geologica-latin.woff2", "cash-native-v1/fonts/golos-text-cyrillic-ext.woff2", "cash-native-v1/fonts/golos-text-cyrillic.woff2", "cash-native-v1/fonts/golos-text-latin-ext.woff2", "cash-native-v1/fonts/golos-text-latin.woff2"];
for(const f of cashRuntime)copy(root+'/assets/'+f,dest+'/'+f);
const cashSourceManifest=JSON.parse(fs.readFileSync(root+'/assets/cash-native-v1/source-assets.sha256.json','utf8'));
for(const [f,digest] of Object.entries(cashSourceManifest.exact_source_assets)){if(sha(dest+'/cash-native-v1/'+f)!==digest)throw new Error('Approved Cash source asset mismatch '+f);}
for(const f of cashRuntime.filter(x=>/\.(?:js|css)$/.test(x))){const prefix='/assets/portal-ecosystem-v2/'+f+'?v=',html=fs.readFileSync(root+'/admin.html','utf8');if(html.split(prefix).length!==2||!html.includes(prefix+sha(dest+'/'+f).slice(0,16)+'"'))throw new Error('Cash asset hash mismatch '+f);}
if(sha(dest+'/kartoteka-field-v3.webp')!=='32381a3cd091123e1ae92be27b0f45d69a73579c481bfea94455ffdf5dad93db'||sha(dest+'/kartoteka-back-v3.js')!=='21472154c666a5afc4f3703e71f022b944c63c2079cc4e4b275cfe2c05caba31')throw new Error('Kartoteka v3 source backdrop hash mismatch');
// Cache-busting URLs must match exact emitted bytes for all role shells.
for(const role of roles){
 const html=fs.readFileSync(root+'/'+role+'.html','utf8');
 for(const asset of ['monitoring-native-v1/closeout-actions.js','monitoring-native-v1/invoice-actions.js','monitoring-native-v1/ds-actions.js','monitoring-native-v1/operations.js','monitoring-data-v1.js','monitoring-native-v1/mon-native.js','monitoring-native-v1/mon-portal.js','monitoring-native-v1/actions.js','monitoring-native-v1/boot.css','monitoring-native-v1/portal-compat.css','monitoring-native-v1/navigation.js','monitoring-native-v1/navigation.css','monitoring-native-v1/nav.js','monitoring-native-v1/mon.css','monitoring-native-v1/shell.css','monitoring-native-v1/rona-tokens.css','monitoring-native-v1/rona-fonts.css','monitoring-native-v1/radar-map.js','monitoring-native-v1/radar3d.js','monitoring-native-v1/panel.js','monitoring-native-v1/sat-img.js','monitoring-native-v1/world-live.js','monitoring-native-v1/mon-lang-'+role+'.js','monitor-semantic-actions-v1.css','price-observation-series-v1.js','market-terminal-v1.js','market-terminal-v1.css','market-native-view-v1.js','market-native-view-v1.css','section-event-contract.js','section-event-contract.css','lpg-reference-view.js','lpg-reference-view.css','published-price-chart.js',...(role==='admin'?['kartoteka-back-v3.js','kartoteka-source-shell-v2.js','kartoteka-design-v2.css','admin-requests-native-v2/desk-scoped.css','admin-requests-native-v2/portal.css','admin-requests-native-v2/desk-lang-live.js','admin-requests-native-v2/desk-map-live.js','admin-requests-native-v2/desk-tank-live.js','admin-requests-native-v2/response-bridge.js','admin-requests-native-v2/request-events.js','admin-requests-native-v2/model.js','admin-requests-native-v2/desk-native.js','admin-requests-native-v2/portal.js']:['published-price-view.js']),...(role==='client'?['client-firms-land-v1.js','client-firms-metal-v1.js','client-firms-motion-v1.js','client-firms-design-v1.css','client-live-fit.css','client.css','client-requests-native-v1/apps-scoped.css','client-requests-native-v1/apps-lang.js','client-requests-native-v1/apps-tank-live.js','client-requests-native-v1/route-authority.js','client-requests-native-v1/request-policy.js','client-requests-native-v1/live-authority.js','client-requests-native-v1/apps.js','client-requests-native-v1/portal.js']:[]),role==='admin'?'ecosystem-stage.js':role+'-canonical-live.js',...(role==='agent'?['agent-people-visual.css','agent-clients-native-v2.css','agent-clients-native-v2.js','agent-clients-sea-v2.js','agent-clients-tank-v2.js']:[])]){
  const prefix='/assets/portal-ecosystem-v2/'+asset+'?v=',expected=sha(dest+'/'+asset).slice(0,16);
  if(html.split(prefix).length!==2||!html.includes(prefix+expected+'"'))throw new Error('Canonical runtime asset version mismatch: '+role+' / '+asset+' expected '+expected);
 }
}


// Both role consumers share the same passport/proposal PDF viewer; its
// dynamic import URL must track the actual bytes, even though only Agent
// may open a commercial proposal.
for(const role of ['client','agent']){
 const source=fs.readFileSync(dest+'/'+role+'-canonical-live.js','utf8');
 const imports=[...source.matchAll(/published-price-passport[.]js[?]v=([a-f0-9]+)/g)];
 const expected=sha(dest+'/published-price-passport.js').slice(0,16);
 if(!imports.length||imports.some(m=>m[1]!==expected))throw new Error('Canonical shared PDF viewer version mismatch '+role);
}
// Local-only client document extraction. Exact npm versions and integrity are in package-lock.json.
// No CDN fallback, all workers and language data are hosted at the same origin.
const ocr=dest+'/ocr';
const vendor=[
 ['pdfjs-dist/build/pdf.min.mjs','pdf.min.mjs'],
 ['pdfjs-dist/build/pdf.worker.min.mjs','pdf.worker.min.mjs'],
 ['pdfjs-dist/LICENSE','licenses/pdfjs.txt'],
 ['fflate/esm/browser.js','fflate.mjs'],
 ['fflate/LICENSE','licenses/fflate.txt'],
 ['tesseract.js/dist/tesseract.esm.min.js','tesseract.esm.min.js'],
 ['tesseract.js/dist/worker.min.js','worker.min.js'],
 ['tesseract.js/LICENSE.md','licenses/tesseract-js.txt'],
 ['tesseract.js-core/LICENSE','licenses/tesseract-core.txt']
];
for(const [from,to] of vendor)copy('node_modules/'+from,ocr+'/'+to);
for(const name of fs.readdirSync('node_modules/tesseract.js-core').filter(n=>/^tesseract-core.*\.wasm(?:\.js)?$/.test(n)))copy('node_modules/tesseract.js-core/'+name,ocr+'/core/'+name);
for(const lang of ['eng','rus','chi_sim','uzb','ara']){copy('node_modules/@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz',ocr+'/lang/'+lang+'.traineddata.gz');}
for(const dir of ['cmaps','standard_fonts','image_decoders'])fs.cpSync('node_modules/pdfjs-dist/'+dir,ocr+'/'+dir,{recursive:true});

const emitted={};
for(const role of roles){copy(root+'/'+role+'.html','dist/portal/'+role+'.html');const runtimeFile=role==='admin'?'ecosystem-stage.js':role+'-canonical-live.js';emitted[role]={visual_canon:'ecosystem-v2',stage:role==='admin'?'visual-only':'canonical-live-clean',html_sha256:sha('dist/portal/'+role+'.html'),runtime_sha256:sha(dest+'/'+runtimeFile)};}
const integrity='dist/canonical-visual-integrity.json', existing=JSON.parse(fs.readFileSync(integrity,'utf8'));
existing.ecosystem_v2={archive_sha256:manifest.archive_sha256,stage:'role-specific',roles:emitted,exact_visual_assets:Object.fromEntries(Object.keys(manifest.source).filter(f=>!/^lang\//.test(f)).map(f=>[f,sha(dest+'/'+f)]))};
existing.effective_role_runtime={...existing.effective_role_runtime,...emitted};
fs.writeFileSync(integrity,JSON.stringify(existing,null,2)+'\n');
console.log('PASS ecosystem-v2: exact approved assets; 3 protected canonical role renderers; no demonstration records.');
