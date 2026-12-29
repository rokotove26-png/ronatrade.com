// Internal non-deliverable authentication identity. Never a company contact.
export async function clientLoginAddress(login) {
  const name=String(login??'').trim().toLowerCase();
  if (!name || name.length>160 || /[@\u0000-\u001f\u007f]/u.test(name)) throw new Error('INVALID_LOGIN');
  const bytes=new TextEncoder().encode(name);
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  return 'rona-client-'+hex.slice(0,48)+'@example.invalid';
}
