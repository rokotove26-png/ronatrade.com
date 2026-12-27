(()=>{'use strict';
 if(!['https://ronaoil.com','https://www.ronaoil.com'].includes(location.origin))return;
 const prefix='#rona-call-test=';
 if(!location.hash.startsWith(prefix))return;
 let bearer=location.hash.slice(prefix.length);
 history.replaceState(null,'',location.pathname+location.search);
 if(!/^[A-Za-z0-9_-]{8,128}$|^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(bearer)||bearer.length>4096)return;
 // No storage. Transfer once into the public widget module; provider verifies the bearer before creating a call.
 document.addEventListener('rona-online-call-take-test',e=>{if(typeof e.detail==='function')e.detail(bearer);bearer=null},{once:true});
})();
