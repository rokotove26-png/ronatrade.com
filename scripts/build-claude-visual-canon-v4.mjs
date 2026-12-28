import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// The approved Claude prototype is the sole visual authority. This stage is
// deliberately separate until both role implementations pass behavior parity.
const source = 'portal-src/claude-canon-v4';
const assets = 'assets/portal-canon-v4';
const manifestPath = 'dist/canonical-visual-integrity.json';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const approved = JSON.parse(await readFile(`${source}/visual-assets.sha256.json`, 'utf8'));
for (const [file, hash] of Object.entries(approved)) {
  const approvedFile = await readFile(`${assets}/${file}`);
  const emittedFile = await readFile(`dist/${assets}/${file}`);
  if (sha(approvedFile) !== hash || sha(emittedFile) !== hash) throw new Error(`APPROVED_VISUAL_ASSET_CHANGED:${file}`);
}
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const updates = [];
for (const role of ['admin','client']) {
  const path = `${source}/${role}-canon.html`;
  const html = await readFile(path, 'utf8');
  if (!html.includes('data-rona-visual-canon="claude-v4"')) throw new Error(`APPROVED_VISUAL_MARKER_MISSING:${role}`);
  for (const id of ['bg','map','gl','fx','pins','L','C','R','N','back','exit','T']) {
    if (!new RegExp(`\\bid=["']${id}["']`).test(html)) throw new Error(`APPROVED_LAYOUT_MISSING:${role}:${id}`);
  }
  const runtime=role==='admin'?'/portal/admin-canon-runtime.js':`/assets/portal-canon-v4/${role}-canon.js`;
  if (!html.includes('/assets/portal-canon-v4/app.css') || !html.includes(runtime)) throw new Error(`APPROVED_ENTRY_ASSETS_MISSING:${role}`);
  if (/portal-redesign\/portal-shell|portal-canonical\/background|states-demo\.js|login-demo\.js|class=["'][^"']*\bdemo\b/i.test(html)) throw new Error(`LEGACY_OR_DEMO_PRESENTATION:${role}`);
  for (const match of html.matchAll(/(?:src|href)=["'](\/assets\/portal-canon-v4\/[^"']+)["']/g)) await readFile(resolve('dist', `.${match[1].split('?')[0]}`));
  updates.push({role,html});
}
// Do not write either emitted portal until BOTH inputs and shared hashes pass.
let adminRuntime=await readFile(`${source}/admin-canon-runtime.js`,'utf8');
// Keep the pre-existing source-locked owner contract exception verbatim at
// protected build time; don't duplicate record identity/document hash in the
// new public source or expose those constants to the client cabinet.
const originalReward=await readFile('functions/portal/agent-rewards-v1-ui.js','utf8');
const exactGuard=originalReward.slice(originalReward.indexOf('function ownerSignedDs1ForManagement('),originalReward.indexOf('function documentTermMismatch('));
const signedDeal=exactGuard.match(/String\(deal\?\.dealId\)!=='([^']+)'/)?.[1];
const signedSha=exactGuard.match(/String\(addendum\.sha256\|\|''\)\.toLowerCase\(\)!=='([a-f0-9]{64})'/)?.[1];
if(!signedDeal||!signedSha||!/^[A-Z0-9-]+$/.test(signedDeal)||adminRuntime.split('__RONA_AUTH_DSID__').length!==4||adminRuntime.split('__RONA_AUTH_DSSHA__').length!==2)throw new Error('OWNER_SIGNED_DS_AUTHORITY_BINDING_MISMATCH');
adminRuntime=adminRuntime.replaceAll('__RONA_AUTH_DSID__',signedDeal).replaceAll('__RONA_AUTH_DSSHA__',signedSha);
await writeFile('dist/portal/admin-canon-runtime.js',adminRuntime);
for (const {role,html} of updates) {
  await writeFile(`dist/portal/${role}.html`, html);
  const bytes = Buffer.from(html,'utf8');
  manifest[`${role}_runtime`].emitted_sha256=sha(bytes);
  manifest[`${role}_runtime`].emitted_bytes=bytes.length;
  manifest[`${role}_runtime`].redesign={version:'claude-v4',scope:'EXACT_APPROVED_VISUAL_CANON_WITH_EXISTING_API_BINDINGS',source_ids_preserved:true};
}
await writeFile(manifestPath,JSON.stringify(manifest));
console.log('APPROVED_CLAUDE_VISUAL_CANON_BUILT');
