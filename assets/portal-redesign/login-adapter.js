(() => {
  'use strict';
  const allowed = new Set(['/portal/admin','/portal/client','/portal/staff','/portal/agent','/portal/select']);
  const target = value => {
    try { const u = new URL(String(value || ''), location.origin); return u.origin === location.origin && allowed.has(u.pathname) && !u.search && !u.hash ? u.pathname : null; }
    catch { return null; }
  };
  const n = document.getElementById('next');
  n.value = target(new URLSearchParams(location.search).get('next')) || '';
  // Same-origin, HttpOnly cookie authentication. No storage, telemetry or logging of credentials.
  window.RONA_LOGIN = async ({ email, password, next }) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    try {
      const r = await fetch('/portal/auth/login', { method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({identifier:email,password,next:target(next)||''}) });
      const data = await r.json().catch(() => null);
      const to = target(data?.redirect);
      if (r.ok && data?.ok === true && to) return {ok:true,to};
      // Preserve the established backend's issued-session recovery contract without treating arbitrary errors as success.
      if (r.status === 503 && data?.sessionIssued === true && to) return {ok:true,to};
      return {ok:false,why:r.status===401||r.status===400?'bad':r.status===403?'closed':'net'};
    } catch { return {ok:false,why:'net'}; }
    finally { clearTimeout(timeout); }
  };
})();
