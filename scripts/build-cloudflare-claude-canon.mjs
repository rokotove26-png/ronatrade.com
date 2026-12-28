import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
// Cloudflare sets CF_PAGES and CF_PAGES_BRANCH on Git-integrated builds. The
// legacy build retains every historical gate; production emits approved canon
// only after that stage passes. Other CI still inspects the historical artifact.
if(process.env.CF_PAGES!=='1'||process.env.CF_PAGES_BRANCH!=='release/public-go-live-v1.1'){
 console.log('Historical build complete; approved final candidate via npm run build:canon.');
}else{
 for(const args of [['scripts/build-claude-visual-canon-v4.mjs'],['--test','tests/claude-canon-v4-emitted.test.mjs','tests/claude-visual-canon-security.test.mjs',...readdirSync('tests/road-transport-v1').filter(n=>n.endsWith('.test.mjs')).map(n=>'tests/road-transport-v1/'+n)],['scripts/build-ecosystem-v2-stage.mjs'],['--test','tests/ecosystem-v2-stage.test.mjs','tests/client-document-core.test.mjs']]){
  const r=spawnSync(process.execPath,args,{stdio:'inherit'});if(r.status!==0)process.exit(r.status||1);
 }
}
