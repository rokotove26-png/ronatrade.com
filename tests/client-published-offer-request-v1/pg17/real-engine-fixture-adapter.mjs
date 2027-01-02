// Test-only adapter to run the unchanged PGlite-shaped fixture tests on real
// PostgreSQL 17. Always creates fresh isolated loopback clusters. Requires
// explicit local engine, library and pinned node-postgres module paths; never
// reads a DB URL, connection credentials or an existing database cluster.
import {mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
const abs=n=>{const p=process.env[n];if(!p||!isAbsolute(p))throw Error('Explicit local QA path required: '+n);return p;};
const base=abs('RONA_QA_PG_TMPDIR'),bin=abs('RONA_QA_PG_BIN_DIR'),lib=abs('RONA_QA_PG_LIB_DIR'),driver=abs('RONA_QA_PG_DRIVER_MODULE');
if(process.env.RONA_QA_DISPOSABLE_ONLY!=='SYNTHETIC_PG17')throw Error('DISPOSABLE_DATABASE_REQUIRED');
const {default:pg}=await import(pathToFileURL(driver).href);
const env={...process.env,LD_LIBRARY_PATH:lib};
const engine=n=>join(bin,n);if(!/^postgres \(PostgreSQL\) 17\./.test(execFileSync(engine('postgres'),['--version'],{env,encoding:'utf8'})))throw Error('POSTGRES_17_REQUIRED');
let i=0;const instances=new Set();pg.types.setTypeParser(20,v=>Number(v));
function stop(dir){try{execFileSync(engine('pg_ctl'),['-D',dir,'-m','fast','stop'],{env,stdio:'ignore'});}catch{}try{rmSync(dir,{recursive:true,force:true});}catch{}}
process.on('exit',()=>{for(const dir of instances)stop(dir)});
export const pgcrypto={};
export class PGlite{
 constructor(){this.dir=mkdtempSync(join(base,'exact-fixture-'));this.port=55500+(i++%100);execFileSync(engine('initdb'),['-D',this.dir,'-U','postgres','--auth=trust','--encoding=UTF8','--locale=C','--no-instructions'],{env,stdio:'ignore'});execFileSync(engine('pg_ctl'),['-D',this.dir,'-l',join(this.dir,'server.log'),'-o',`-p ${this.port} -h 127.0.0.1 -c unix_socket_directories=''`,'-w','start'],{env,stdio:'ignore'});instances.add(this.dir);this.db=new pg.Client({host:'127.0.0.1',port:this.port,database:'postgres',user:'postgres',connectionTimeoutMillis:5000});this.ready=this.db.connect();this.db.connection.stream.unref();}
 async exec(s){await this.ready;return this.db.query(s);}
 async query(s,p=[]){await this.ready;return this.db.query(s,p);}
 async close(){try{await this.db.end();}finally{stop(this.dir);instances.delete(this.dir);}}
}
