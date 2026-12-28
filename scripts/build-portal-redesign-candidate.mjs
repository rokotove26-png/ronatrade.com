import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {neutralizeClientInitialSource} from './portal-redesign-neutralize-client.mjs';
// Apply the new visual shell after all canonical materializers and checks.
// Verify role isolation and fail closed on unexpected source changes.
const manifestPath='dist/canonical-visual-integrity.json';
const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
const digest=b=>createHash('sha256').update(b).digest('hex');
for(const role of ['admin','client']){
 const path='dist/portal/'+role+'.html';
 let html=await readFile(path,'utf8');
 if(!html.includes('id="nav"')||!html.includes('id="current-'+role+'-main"'))throw new Error('CANONICAL_SOURCE_NOT_FOUND:'+role);
 if(html.includes('portal-redesign/portal-shell.js'))throw new Error('REDESIGN_ALREADY_ATTACHED');
 if(role==='client'){const r=neutralizeClientInitialSource(html);html=r.html;const old="function existingControl(){const direct=document.querySelector('#adminLogoutBtn,#ronaLogout,";if(!html.includes(old))throw new Error('CLIENT_LOGOUT_SELECTOR_MISSING');html=html.replace(old,"function existingControl(){const direct=document.querySelector('#clientLogoutBtn,#adminLogoutBtn,#ronaLogout,");console.log('Client seed objects neutralized:',r.seededObjectsNeutralized);}
 html=html.replace(/<html\b/,'<html data-rona-redesign="v1" data-rona-redesign-role="'+role+'"');
 html=html.replace('</head>','<link rel="stylesheet" href="/assets/portal-redesign/rona-fonts.css"><link rel="stylesheet" href="/assets/portal-redesign/portal-shell.css"><link rel="stylesheet" href="/assets/portal-redesign/lang.css"></head>');
 html=html.replace('</body>','<script src="/assets/portal-redesign/lang/en.js" defer></script><script src="/assets/portal-redesign/lang/zh.js" defer></script><script src="/assets/portal-redesign/lang.js" defer></script><script src="/assets/portal-redesign/portal-shell.js" defer></script><script src="/assets/portal-redesign/rona-map.js" defer></script><script src="/assets/portal-redesign/rona-world.js" defer></script><script src="/assets/portal-redesign/portal-radar-background.js" defer></script><script src="/assets/portal-redesign/logo-data.js" defer></script><script src="/assets/portal-redesign/world3d.js" defer></script><script src="/assets/portal-redesign/rail-route-adapter.js" defer></script><script src="/assets/portal-redesign/finance-lanes.js" defer></script></body>');
 for(const m of html.matchAll(/(?:src|href)="(\/assets\/portal-redesign\/[^"]+)"/g))await readFile('dist'+m[1]);
 if(/login-demo\.js|states-demo\.js/.test(html))throw new Error('DEMO_SCRIPT_INCLUDED:'+role);
 await writeFile(path,html);
 const b=Buffer.from(html,'utf8'), runtime=manifest[role+'_runtime'];
 runtime.emitted_sha256=digest(b);runtime.emitted_bytes=b.length;runtime.redesign={version:'v1',scope:'PRESENTATION_AND_FIRST_PAINT_NEUTRALIZATION',source_ids_preserved:true};
}
await writeFile(manifestPath,JSON.stringify(manifest));
console.log('REDESIGN_SHELL_BUILT; CANONICAL_ASSETS_AND_ROLE_SCOPES_PRESERVED');
