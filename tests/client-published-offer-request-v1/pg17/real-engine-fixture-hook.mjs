import {registerHooks} from 'node:module';
const url=new URL('./real-engine-fixture-adapter.mjs',import.meta.url).href;
registerHooks({resolve(specifier,context,next){if(specifier==='@electric-sql/pglite'||specifier==='@electric-sql/pglite/contrib/pgcrypto')return {url,shortCircuit:true};return next(specifier,context);}});
