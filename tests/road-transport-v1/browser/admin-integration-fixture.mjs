import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
// Test-only in-memory activation of the retained business bindings against a
// synthetic HTTP fixture. Never used by a deployed page or any production test.
export async function adminIntegrationFixture(file){
 const raw=await readFile(file,'utf8');
 const gate=/const CONNECTED_SECTIONS = new Set\(\[[^\]]*\]\);/g;
 assert.equal([...raw.matchAll(gate)].length,1,'must find exact compile-time stage gate');
 return Buffer.from(raw.replace(gate,"const CONNECTED_SECTIONS = new Set(['home','prices','apps','deals','documents','payments','rail','cash','people','bonus','radio','stats','news']);"));
}
