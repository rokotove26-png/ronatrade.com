import {scheduleDocumentAiWake} from "./document-ai-wake-dispatch.mjs";
import {documentAiIntake,isDocumentAiPath} from "./document-ai-intake.mjs";
import {clientLoginAddress} from "./client-login-address.js";
// @ts-nocheck
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import {validateCompanyLogo} from "./company-logo.js";
import {validatedWebsite, contactProvenanceAfterManualEdit} from "./client-contact.js";

type AdminContext = { auth: string; user: string; name: string; sid: string };
declare global { var EdgeRuntime: { waitUntil: (work: Promise<unknown>) => void } | undefined; }

const DB = Deno.env.get("SUPABASE_DB_URL");
const SUPA_URL = Deno.env.get("SUPABASE_URL");
if (!DB || !SUPA_URL) throw new Error("runtime vars missing");
const sql = postgres(DB, { prepare: false, max: 1 });
const BUCKET = "rona-portal-private";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PDF_MAX = 50 * 1024 * 1024;
const CIS_COUNTRIES = new Set(["Россия","Беларусь","Казахстан","Армения","Азербайджан","Кыргызстан","Таджикистан","Узбекистан","Туркменистан","Молдова"]);

function runtimeKey(kind: "pub" | "secret") {
  const legacy = kind === "pub" ? Deno.env.get("SUPABASE_ANON_KEY") : Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  const raw = Deno.env.get(kind === "pub" ? "SUPABASE_PUBLISHABLE_KEYS" : "SUPABASE_SECRET_KEYS");
  if (raw) { const parsed = JSON.parse(raw); if (parsed.default) return parsed.default; }
  throw new Error("key missing");
}
const service = createClient(SUPA_URL, runtimeKey("secret"), { auth: { persistSession: false, autoRefreshToken: false } });

function send(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
function pathOf(req: Request) {
  const p = new URL(req.url).pathname, marker = "/rona-admin-client-authority", i = p.indexOf(marker);
  return i >= 0 ? (p.slice(i + marker.length) || "/") : p;
}
function claims(token: string) {
  try { const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(atob(p + "=".repeat((4 - p.length % 4) % 4))); }
  catch { return {}; }
}
async function adminContext(req: Request) {
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice(7);
  const client = createClient(SUPA_URL!, runtimeKey("pub"), { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: authorization } } });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  const sid = claims(token).session_id;
  if (typeof sid !== "string" || !UUID_RE.test(sid)) return null;
  const rows = await sql`
    select a.portal_user_id,a.display_name,a.roles,s.not_after
    from portal_private.resolve_portal_auth(${data.user.id}::uuid,${sid}) a
    join auth.sessions s on s.id=${sid}::uuid and s.user_id=${data.user.id}::uuid
    where a.session_allowed and (s.not_after is null or s.not_after>now())
  `;
  if (rows.length !== 1 || !(rows[0].roles || []).map(String).includes("ADMIN")) return null;
  return { auth: data.user.id, user: String(rows[0].portal_user_id), name: String(rows[0].display_name || ""), sid };
}
function requestIds(req: Request) {
  const rh = req.headers.get("x-request-id"), ch = req.headers.get("x-correlation-id");
  return { requestId: rh && UUID_RE.test(rh) ? rh : crypto.randomUUID(), correlationId: ch && UUID_RE.test(ch) ? ch : null };
}
async function audit(tx: any, ctx: AdminContext, action: string, entityType: string, entityId: string, req: Request, metadata = {}) {
  const { requestId, correlationId } = requestIds(req);
  await tx`insert into portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,request_id,correlation_id,metadata)
    values(${ctx.user}::uuid,'ADMIN',${action},${entityType},${entityId},${requestId}::uuid,${correlationId}::uuid,${sql.json(metadata)})`;
  return requestId;
}
async function jsonBody(req: Request) {
  try { const v = await req.json(); if (!v || Array.isArray(v) || typeof v !== "object") throw new Error(); return v; }
  catch { throw Object.assign(new Error("INVALID_JSON"), { status: 400 }); }
}
function requiredText(v: unknown, name: string, max = 240) {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw Object.assign(new Error(`INVALID_${name}`), { status: 400 });
  return v.trim();
}
function companyIdentity(v: unknown) {
  return (String(v || "").toLocaleLowerCase("ru-RU").match(/[\p{L}\p{N}]+/gu) || []).join("");
}
// Exact legal stem equivalence only: standard language variants of LLC are
// discarded, never fuzzy matching different names or changing historic identity.
function legalStem(v: unknown) {
 let n=String(v||"").normalize("NFKC").trim().replace(/^[\s"'«»“”]+|[\s"'«»“”]+$/g,"");
 n=n.replace(/^(?:обществ[оа]\s+с\s+ограниченной\s+ответственностью|limited\s+liability\s+company|llc|ооо|осоо|mchj)(?=[\s"'«»“”.,-]|$)[\s"'«»“”.,-]*/iu,"").replace(/[\s"'«»“”.,-]+(?:llc|ооо|осоо|mchj|limited\s+liability\s+company)$/iu,"");
 n=n.replace(/^[\s"'«»“”]+|[\s"'«»“”]+$/g,"");
 // Optional Latin-script alias appended to a Cyrillic legal name; the
 // exact primary name and independently verified contract are still required.
 if(/\p{Script=Cyrillic}/u.test(n))n=n.replace(/\s*\([A-Za-z][A-Za-z0-9 .’'-]{1,60}\)\s*$/u,"");
 return companyIdentity(n);
}
function historicContractKey(v: unknown) {
 return String(v||"").normalize("NFKC").trim().toUpperCase().replace(/\s+/g,"").replace(/^(\d+\/)(?:РТ|PT|RT)(?=-\d+-\d+$)/u,"$1RT");
}
function countryKey(v: unknown){
 const k=companyIdentity(v);
 if(/^(?:кыргызскаяреспублика|киргизскаяреспублика|кыргызстан|kyrgyzrepublic|kyrgyzstan)$/u.test(k))return "kyrgyzstan";
 return /^(?:узбекистан|республикаузбекистан|uzbekistan|republicofuzbekistan)$/u.test(k)?"uzbekistan":k;
}
function validatePassword(v: unknown) {
  const p = requiredText(v, "INITIAL_PASSWORD", 128);
  if (p.length < 10 || !/[a-zа-яё]/.test(p) || !/[A-ZА-ЯЁ]/.test(p) || !/[0-9]/.test(p) || !/[^A-Za-zА-Яа-яЁё0-9]/.test(p)) throw Object.assign(new Error("PASSWORD_POLICY_FAILED"), { status: 400 });
  return p;
}
function safeFilename(name: unknown) {
  const base = String(name || "signed-contract.pdf").split(/[\\/]/).pop() || "signed-contract.pdf";
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 120);
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned || "signed-contract"}.pdf`;
}
async function sha256Hex(bytes: BufferSource) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
}
async function assertSignedPdfSourceNotRevoked(contractId: string, sha256: string, query = sql) {
  const rows = await query`
    select 1
    from portal_private.audit_events ae
    where ae.action='SIGNED_CONTRACT_AUTHORITY_REVOKED_SOURCE_MISMATCH'
      and ae.entity_type='CONTRACT'
      and ae.entity_id=${String(contractId)}
      and lower(coalesce(ae.metadata->>'sha256',''))=lower(${String(sha256)})
    limit 1
  `;
  if (rows.length) throw Object.assign(new Error("SIGNED_PDF_SOURCE_REVOKED"), { status: 409 });
}

async function resolveSourceCandidate(selectionId: unknown, clientIdHint = "") {
  const id = requiredText(selectionId, "CONTRACT_ID", 160), client = String(clientIdHint || "").trim();
  const rows = await sql`
    select ct.id contract_key,ct.contract_id,ct.contract_status,ct.current_external_contract_number,
           ct.authority_state::text contract_authority,ct.lifecycle_state::text contract_lifecycle,
           ct.current_signed_document_id,ct.signed_contract_confirmed_at,ct.signed_contract_confirmed_by,
           cl.id client_key,cl.client_id,cl.legal_name,cl.authority_state::text client_authority,cl.lifecycle_state::text client_lifecycle
    from portal_private.contracts ct
    join portal_private.clients cl on cl.id=ct.client_key
    where (ct.contract_id=${id} or cl.client_id=${id})
      and (${client}='' or cl.client_id=${client})
      and ct.authority_state not in ('REJECTED'::portal_private.authority_state_enum,'SUPERSEDED'::portal_private.authority_state_enum)
      and ct.lifecycle_state not in ('ARCHIVED'::portal_private.lifecycle_state_enum,'SUPERSEDED'::portal_private.lifecycle_state_enum)
      and cl.authority_state not in ('REJECTED'::portal_private.authority_state_enum,'SUPERSEDED'::portal_private.authority_state_enum)
      and cl.lifecycle_state not in ('ARCHIVED'::portal_private.lifecycle_state_enum,'SUPERSEDED'::portal_private.lifecycle_state_enum)
    order by case when ct.contract_id=${id} then 0 else 1 end,ct.updated_at desc
    limit 2
  `;
  if (!rows.length) throw Object.assign(new Error("EXECUTIVE_SOURCE_CONTRACT_REQUIRED"), { status: 409 });
  if (rows.length > 1 && String(rows[0].contract_id) !== id) throw Object.assign(new Error("SOURCE_CONTRACT_AMBIGUOUS"), { status: 409 });
  return rows[0];
}
async function bindingEligible(contractId: string) {
  const rows = await sql`
    select ct.id contract_key,ct.client_key,cl.client_id,cl.legal_name,ct.contract_id
    from portal_private.contracts ct join portal_private.clients cl on cl.id=ct.client_key
    join portal_private.documents d on d.id=ct.current_signed_document_id
    join portal_private.document_versions dv on dv.id=d.current_version_id
    join portal_private.storage_objects so on so.document_version_key=dv.id and so.storage_state='VERIFIED'
    where ct.contract_id=${contractId} and ct.contract_status='ACTIVE'
      and ct.authority_state='CONFIRMED'::portal_private.authority_state_enum
      and ct.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
      and d.authority_state='CONFIRMED'::portal_private.authority_state_enum and d.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
      and dv.authority_state='CONFIRMED'::portal_private.authority_state_enum and dv.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
      and dv.is_current and dv.is_effective and ct.signed_contract_confirmed_at is not null and ct.signed_contract_confirmed_by is not null
      and exists(select 1 from portal_private.audit_events ae where ae.action='BILATERAL_CONTRACT_ATTACH_CONFIRMED' and ae.entity_type='CONTRACT'
        and ae.entity_id=ct.contract_id and ae.actor_user_id=ct.signed_contract_confirmed_by
        and ae.metadata->>'document_id'=d.document_id and lower(coalesce(ae.metadata->>'sha256',''))=lower(dv.sha256)
        and coalesce((ae.metadata->>'storage_verified')::boolean,false))
    limit 1
  `;
  return rows[0] || null;
}
async function assertLoginAvailable(login: string) {
  if ((await sql`select 1 from portal_private.portal_users where lower(login_name)=lower(${login}) limit 1`).length) throw Object.assign(new Error("LOGIN_ALREADY_EXISTS"), { status: 409 });
}
async function createClientUser(ctx: AdminContext, req: Request) {
  const b = await jsonBody(req);
  const role = String(b.role || "Клиент").trim();
  if (!new Set(["Клиент","CLIENT"]).has(role)) throw Object.assign(new Error("CLIENT_ROLE_ONLY"), { status: 400 });
  const name = requiredText(b.name, "NAME", 200), login = requiredText(b.login, "LOGIN", 160), password = validatePassword(b.initialPassword);
  const contactEmail = String(b.email || "").trim().toLowerCase() || null;
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) throw Object.assign(new Error("INVALID_EMAIL"), { status: 400 });
  let email;
  try { email = contactEmail || await clientLoginAddress(login); } catch { throw Object.assign(new Error("INVALID_LOGIN"), {status:400}); }
  const phone = String(b.phone || "").trim() || null;
  const requestedRaw = Array.isArray(b.contractIds) ? [...new Set(b.contractIds.map(String).filter(Boolean))] : [];
  if (!requestedRaw.length) throw Object.assign(new Error("COMPANY_REQUIRED"), { status: 400 });
  const requested: any[] = [], eligible: any[] = [], pending: any[] = [];
  for (const raw of requestedRaw) {
    const c = await resolveSourceCandidate(raw);
    if (!requested.some(x => String(x.contract_id) === String(c.contract_id))) requested.push(c);
  }
  for (const c of requested) {
    const ready = await bindingEligible(String(c.contract_id));
    if (ready) eligible.push(ready); else pending.push(c);
  }
  await assertLoginAvailable(login);
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { rona_portal_login: login, rona_portal_display_name: name } });
  if (error || !data?.user?.id) throw Object.assign(new Error("AUTH_USER_CREATE_FAILED"), { status: 502 });
  const authId = String(data.user.id);
  try {
    return await sql.begin(async tx => {
      const userId = crypto.randomUUID();
      await tx`insert into portal_private.portal_users(id,auth_user_id,login_name,display_name,status,source_system,source_version,source_timestamp,authority_state,lifecycle_state,activated_at,last_auth_verified_at,must_change_password,password_change_required_at,password_changed_at)
        values(${userId}::uuid,${authId}::uuid,${login},${name},'ACTIVE'::portal_private.portal_user_status_enum,'ADMIN_PORTAL','ADMIN_EXCLUSIVE_CLIENT_V2',now(),'CONFIRMED'::portal_private.authority_state_enum,'ACTIVE'::portal_private.lifecycle_state_enum,now(),null,false,null,now())`;
      await tx`insert into portal_private.portal_user_roles(user_id,role,status,granted_by,reason)
        values(${userId}::uuid,'CLIENT'::portal_private.portal_role_enum,'ACTIVE'::portal_private.binding_status_enum,${ctx.user}::uuid,'Administrator created Client Portal account')`;
      for (const c of eligible) {
        await tx`insert into portal_private.client_user_bindings(user_id,client_key,contract_key,status,granted_by,reason,source_system,source_version,source_timestamp,authority_state,lifecycle_state,deal_scope_mode)
          values(${userId}::uuid,${c.client_key}::uuid,${c.contract_key}::uuid,'ACTIVE'::portal_private.binding_status_enum,${ctx.user}::uuid,${`Admin Portal: ${String(b.bindingRole || "Authorized representative")}`},'ADMIN_PORTAL','ADMIN_EXCLUSIVE_CLIENT_V2',now(),'CONFIRMED'::portal_private.authority_state_enum,'ACTIVE'::portal_private.lifecycle_state_enum,'ALL_CONTRACT_DEALS')`;
      }
      const seenClients = new Set();
      for (const c of pending) {
        const clientKey = String(c.client_key);
        if (seenClients.has(clientKey)) continue;
        seenClients.add(clientKey);
        await tx`insert into portal_private.client_user_pending_company_bindings(user_id,client_key,requested_contract_key,status,representation_role,contact_email,contact_phone,granted_by,reason,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
          values(${userId}::uuid,${clientKey}::uuid,${c.contract_key}::uuid,'PENDING'::portal_private.binding_status_enum,${String(b.bindingRole || "Уполномоченный представитель")},${contactEmail},${phone},${ctx.user}::uuid,'Admin Portal: account created before signed-contract confirmation; company data access remains fail-closed','ADMIN_PORTAL','ADMIN_EXCLUSIVE_CLIENT_V2',now(),'CONFIRMED'::portal_private.authority_state_enum,'ACTIVE'::portal_private.lifecycle_state_enum)`;
      }
      await audit(tx, ctx, "CLIENT_PORTAL_USER_CREATED_BY_ADMIN", "PORTAL_USER", userId, req, { login, email:contactEmail, auth_identity_kind:contactEmail?"EMAIL":"INTERNAL_LOGIN", requested_contract_ids: requested.map(x=>String(x.contract_id)), linked_contract_ids: eligible.map(x=>String(x.contract_id)), pending_contract_ids: pending.map(x=>String(x.contract_id)), password_admin_set: true, account_creation_independent_from_signed_pdf: true, pending_contract_access_fail_closed: true });
      return { userId, linkedContractIds: eligible.map(x=>String(x.contract_id)), pendingContractIds: pending.map(x=>String(x.contract_id)) };
    });
  } catch (e) { try { await service.auth.admin.deleteUser(authId); } catch {} throw e; }
}

async function createCompany(ctx: AdminContext, req: Request) {
  const b = await jsonBody(req);
  const legalName = requiredText(b.legalName, "LEGAL_NAME", 320);
  const taxIdentifier = requiredText(b.taxIdentifier, "TAX_IDENTIFIER", 80).replace(/\s+/g, "");
  const registrationCountry = requiredText(b.registrationCountry, "REGISTRATION_COUNTRY", 80);
  const signedPdfSha256 = requiredText(b.signedPdfSha256, "SIGNED_PDF_SHA256", 64).toLowerCase();
  if (!CIS_COUNTRIES.has(registrationCountry)) throw Object.assign(new Error("REGISTRATION_COUNTRY_NOT_ALLOWED"), { status: 400 });
  if (!/^[0-9A-Za-zА-Яа-яЁё-]{4,80}$/.test(taxIdentifier)) throw Object.assign(new Error("INVALID_TAX_IDENTIFIER"), { status: 400 });
  if (!/^[0-9a-f]{64}$/.test(signedPdfSha256)) throw Object.assign(new Error("INVALID_SIGNED_PDF_SHA256"), { status: 400 });

  return await sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(hashtext('RONA_ADMIN_REGISTERED_CONTRACT_LINK_V1'))`;

    // Contract identity is owned by the canonical Operations/contract registry.
    // Admin Add Company may enrich the company card, but must never mint a new
    // Contract ID or external contract number.
    const candidates = await tx`
      select cl.id client_key,cl.client_id,cl.legal_name,cl.tax_identifier,cl.registration_country,
             ct.id contract_key,ct.contract_id,ct.current_external_contract_number,ct.contract_status,
             ct.authority_state::text contract_authority,ct.lifecycle_state::text contract_lifecycle,
             ct.source_system contract_source_system,ct.source_version contract_source_version,
             exists(
               select 1
               from portal_private.documents d
               join portal_private.document_versions dv on dv.document_key=d.id
               where d.contract_key=ct.id
                 and lower(coalesce(dv.sha256,''))=${signedPdfSha256}
                 and dv.authority_state not in ('REJECTED'::portal_private.authority_state_enum,'SUPERSEDED'::portal_private.authority_state_enum)
                 and dv.lifecycle_state not in ('ARCHIVED'::portal_private.lifecycle_state_enum,'SUPERSEDED'::portal_private.lifecycle_state_enum)
             ) pdf_hash_match
      from portal_private.clients cl
      join portal_private.contracts ct on ct.client_key=cl.id
      where (
          exists(
            select 1
            from portal_private.documents d
            join portal_private.document_versions dv on dv.document_key=d.id
            where d.contract_key=ct.id
              and lower(coalesce(dv.sha256,''))=${signedPdfSha256}
          )
          or lower(coalesce(cl.tax_identifier,''))=lower(${taxIdentifier})
          or lower(regexp_replace(btrim(cl.legal_name),'[^[:alnum:]]','','g'))=
             lower(regexp_replace(btrim(${legalName}),'[^[:alnum:]]','','g'))
        )
        and cl.authority_state not in ('REJECTED'::portal_private.authority_state_enum,'SUPERSEDED'::portal_private.authority_state_enum)
        and cl.lifecycle_state not in ('ARCHIVED'::portal_private.lifecycle_state_enum,'SUPERSEDED'::portal_private.lifecycle_state_enum)
        and ct.authority_state not in ('REJECTED'::portal_private.authority_state_enum,'SUPERSEDED'::portal_private.authority_state_enum)
        and ct.lifecycle_state not in ('ARCHIVED'::portal_private.lifecycle_state_enum,'SUPERSEDED'::portal_private.lifecycle_state_enum)
        and coalesce(btrim(ct.current_external_contract_number),'')<>''
        and ct.contract_status not in ('CANCELLED','EXPIRED','REVOKED','ARCHIVED')
        and ct.contract_id ~ '^RONA-C[0-9]+-CTR-'
      order by
        case when exists(
          select 1
          from portal_private.documents d
          join portal_private.document_versions dv on dv.document_key=d.id
          where d.contract_key=ct.id and lower(coalesce(dv.sha256,''))=${signedPdfSha256}
        ) then 0 else 1 end,
        case when lower(coalesce(cl.tax_identifier,''))=lower(${taxIdentifier}) and coalesce(cl.tax_identifier,'')<>'' then 0 else 1 end,
        case when ct.contract_status='ACTIVE' then 0 else 1 end,
        ct.updated_at desc
      limit 3
      for update of cl,ct
    `;

    if (!candidates.length) throw Object.assign(new Error("REGISTERED_CONTRACT_NOT_FOUND"), { status: 409 });
    const hashMatched = candidates.filter(x => x.pdf_hash_match === true);
    const resolved = hashMatched.length ? hashMatched : candidates;
    const canonical = resolved[0];
    const distinctContracts = new Set(resolved.map(x => String(x.contract_id)));
    const distinctClients = new Set(resolved.map(x => String(x.client_id)));
    if (distinctContracts.size !== 1 || distinctClients.size !== 1) throw Object.assign(new Error("REGISTERED_CONTRACT_AMBIGUOUS"), { status: 409 });

    await assertSignedPdfSourceNotRevoked(String(canonical.contract_id), signedPdfSha256, tx);
    const registeredNumber = String(canonical.current_external_contract_number || "").trim();
    if (!registeredNumber) throw Object.assign(new Error("REGISTERED_CONTRACT_NUMBER_MISSING"), { status: 409 });

    const existingTax = String(canonical.tax_identifier || "").replace(/\s+/g, "");
    const taxMatches = !!existingTax && existingTax.toLocaleLowerCase("ru-RU") === taxIdentifier.toLocaleLowerCase("ru-RU");
    const nameMatches = companyIdentity(canonical.legal_name) === companyIdentity(legalName);
    if ((existingTax && !taxMatches) || (!taxMatches && !nameMatches)) {
      throw Object.assign(new Error("REGISTERED_CLIENT_IDENTITY_CONFLICT"), { status: 409 });
    }

    const duplicateTax = await tx`
      select client_id from portal_private.clients
      where id<>${canonical.client_key}::uuid
        and lower(coalesce(tax_identifier,''))=lower(${taxIdentifier})
        and authority_state not in ('REJECTED'::portal_private.authority_state_enum,'SUPERSEDED'::portal_private.authority_state_enum)
        and lifecycle_state not in ('ARCHIVED'::portal_private.lifecycle_state_enum,'SUPERSEDED'::portal_private.lifecycle_state_enum)
      limit 1
    `;
    if (duplicateTax.length) throw Object.assign(new Error("CLIENT_TAX_IDENTIFIER_ALREADY_EXISTS"), { status: 409 });

    const duplicateName = await tx`
      select client_id from portal_private.clients
      where id<>${canonical.client_key}::uuid
        and lower(regexp_replace(btrim(legal_name),'\\s+',' ','g'))=
            lower(regexp_replace(btrim(${legalName}),'\\s+',' ','g'))
        and authority_state not in ('REJECTED'::portal_private.authority_state_enum,'SUPERSEDED'::portal_private.authority_state_enum)
        and lifecycle_state not in ('ARCHIVED'::portal_private.lifecycle_state_enum,'SUPERSEDED'::portal_private.lifecycle_state_enum)
      limit 1
    `;
    if (duplicateName.length) throw Object.assign(new Error("CLIENT_ALREADY_EXISTS"), { status: 409 });

    // Only fill missing company metadata. Canonical identifiers and registry
    // provenance remain unchanged.
    await tx`
      update portal_private.clients
      set tax_identifier=case when coalesce(btrim(tax_identifier),'')='' then ${taxIdentifier} else tax_identifier end,
          registration_country=case when coalesce(btrim(registration_country),'')='' then ${registrationCountry} else registration_country end,
          updated_at=now()
      where id=${canonical.client_key}::uuid
    `;

    await audit(tx, ctx, "ADMIN_CLIENT_LINKED_TO_REGISTERED_CONTRACT", "CLIENT", String(canonical.client_id), req, {
      contract_id: String(canonical.contract_id),
      external_contract_number: registeredNumber,
      registry_source_system: String(canonical.contract_source_system || ""),
      registry_source_version: String(canonical.contract_source_version || ""),
      registration_country: registrationCountry,
      tax_identifier_added: !existingTax,
      contract_identity_origin: "OPERATIONS_CONTRACT_REGISTRY",
      signed_pdf_sha256: signedPdfSha256,
      pdf_hash_matched: canonical.pdf_hash_match === true,
      synthetic_contract_allocation: false
    });

    return {
      clientId: String(canonical.client_id),
      contractId: String(canonical.contract_id),
      externalContractNumber: registeredNumber,
      contractStatus: String(canonical.contract_status),
      registeredContractLinked: true,
      contractIdentityOrigin: "OPERATIONS_CONTRACT_REGISTRY",
      signedDocumentRequired: true
    };
  });
}

async function parseSignedPdfForm(req: Request) {
  let form; try { form = await req.formData(); } catch { throw Object.assign(new Error("INVALID_MULTIPART"), { status: 400 }); }
  const file = form.get("file");
  if (!(file instanceof File)) throw Object.assign(new Error("PDF_REQUIRED"), { status: 400 });
  if (file.size <= 0 || file.size > PDF_MAX) throw Object.assign(new Error("PDF_SIZE_INVALID"), { status: 400 });
  if (!/\.pdf$/i.test(file.name || "") || (file.type && file.type !== "application/pdf")) throw Object.assign(new Error("PDF_TYPE_INVALID"), { status: 400 });
  const bytes = await file.arrayBuffer();
  if (new TextDecoder().decode(bytes.slice(0,5)) !== "%PDF-") throw Object.assign(new Error("PDF_SIGNATURE_INVALID"), { status: 400 });
  const clientId = requiredText(form.get("clientId"), "CLIENT_ID", 80);
  const claimsSigned = String(form.get("adminClaimsBilateralSigned") || "").toLowerCase() === "true";
  let attestation: { confirmed?: boolean; type?: string } = {}; try { attestation = JSON.parse(String(form.get("adminAttestation") || "{}")); } catch { throw Object.assign(new Error("ATTESTATION_INVALID"), { status: 400 }); }
  if (!claimsSigned || attestation?.confirmed !== true || String(attestation?.type || "") !== "BILATERAL_SIGNED_CONTRACT_ATTESTATION") throw Object.assign(new Error("BILATERAL_ATTESTATION_REQUIRED"), { status: 400 });
  return { file, bytes, clientId, attestation, contractNumber:String(form.get('contractNumber')||'').trim(), registryNumber:String(form.get('registryNumber')||'').trim(), sha256: await sha256Hex(bytes) };
}
async function rawStorageObjectId(objectName: string) {
  const rows = await sql`select id from storage.objects where bucket_id=${BUCKET} and name=${objectName} limit 1`;
  return rows[0]?.id ? String(rows[0].id) : null;
}
async function uploadRawPdf(contract: any, parsed: any) {
  const objectName = `contracts/${contract.client_id}/${contract.contract_id}/${crypto.randomUUID()}-${safeFilename(parsed.file.name)}`;
  const { error } = await service.storage.from(BUCKET).upload(objectName, new Uint8Array(parsed.bytes), { contentType: "application/pdf", upsert: false, cacheControl: "3600" });
  if (error) throw Object.assign(new Error("STORAGE_UPLOAD_FAILED"), { status: 502 });
  const rawId = await rawStorageObjectId(objectName);
  if (!rawId) { try { await service.storage.from(BUCKET).remove([objectName]); } catch {} throw Object.assign(new Error("STORAGE_OBJECT_ID_MISSING"), { status: 502 }); }
  return { objectName, rawId };
}
async function cleanupRaw(objectName: string) { try { await service.storage.from(BUCKET).remove([objectName]); } catch {} }
async function alreadyConfirmed(contract: any) {
  if (!contract.current_signed_document_id || !contract.signed_contract_confirmed_at || !contract.signed_contract_confirmed_by) return false;
  const rows = await sql`select 1 from portal_private.documents d join portal_private.document_versions dv on dv.id=d.current_version_id join portal_private.storage_objects so on so.document_version_key=dv.id and so.storage_state='VERIFIED' where d.id=${contract.current_signed_document_id}::uuid and dv.is_current and dv.is_effective limit 1`;
  return rows.length === 1;
}
async function activatePendingBindings(tx: any, ctx: AdminContext, req: Request, contract: any) {
  let activated = 0;

  const direct = await tx`
    select b.id,b.user_id
    from portal_private.client_user_bindings b
    join portal_private.portal_users u on u.id=b.user_id
    where b.client_key=${contract.client_key}::uuid
      and b.contract_key=${contract.contract_key}::uuid
      and b.status='PENDING'::portal_private.binding_status_enum
      and b.revoked_at is null
      and u.status='ACTIVE'::portal_private.portal_user_status_enum
      and u.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
      and exists(
        select 1 from portal_private.portal_user_roles r
        where r.user_id=u.id
          and r.role='CLIENT'::portal_private.portal_role_enum
          and r.status='ACTIVE'::portal_private.binding_status_enum
          and r.revoked_at is null
      )
    for update of b
  `;
  for (const b of direct) {
    await tx`
      update portal_private.client_user_bindings
      set status='ACTIVE'::portal_private.binding_status_enum,
          authority_state='CONFIRMED'::portal_private.authority_state_enum,
          lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum,
          reason='Activated after Administrator confirmed signed contract',
          updated_at=now()
      where id=${b.id}::uuid
    `;
    activated++;
  }

  const rows = await tx`
    select p.id,p.user_id,p.representation_role
    from portal_private.client_user_pending_company_bindings p
    join portal_private.portal_users u on u.id=p.user_id
    where p.client_key=${contract.client_key}::uuid and p.status='PENDING'::portal_private.binding_status_enum and p.revoked_at is null
      and (p.requested_contract_key is null or p.requested_contract_key=${contract.contract_key}::uuid)
      and u.status='ACTIVE'::portal_private.portal_user_status_enum and u.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
      and exists(select 1 from portal_private.portal_user_roles r where r.user_id=u.id and r.role='CLIENT'::portal_private.portal_role_enum and r.status='ACTIVE'::portal_private.binding_status_enum and r.revoked_at is null)
    for update of p
  `;
  for (const p of rows) {
    const live = await tx`select id from portal_private.client_user_bindings where user_id=${p.user_id}::uuid and client_key=${contract.client_key}::uuid and contract_key=${contract.contract_key}::uuid and status in ('PENDING'::portal_private.binding_status_enum,'ACTIVE'::portal_private.binding_status_enum,'SUSPENDED'::portal_private.binding_status_enum) limit 1`;
    if (!live.length) {
      await tx`insert into portal_private.client_user_bindings(user_id,client_key,contract_key,status,granted_by,reason,source_system,source_version,source_timestamp,authority_state,lifecycle_state,deal_scope_mode)
        values(${p.user_id}::uuid,${contract.client_key}::uuid,${contract.contract_key}::uuid,'ACTIVE'::portal_private.binding_status_enum,${ctx.user}::uuid,${`Admin Portal: ${String(p.representation_role || "Уполномоченный представитель")}; activated after signed contract confirmation`},'ADMIN_PORTAL','ADMIN_CONTRACT_ACTIVATION_V2',now(),'CONFIRMED'::portal_private.authority_state_enum,'ACTIVE'::portal_private.lifecycle_state_enum,'ALL_CONTRACT_DEALS')`;
      activated++;
    }
    await tx`update portal_private.client_user_pending_company_bindings set status='ACTIVE'::portal_private.binding_status_enum,reason='Activated after Administrator confirmed signed contract',updated_at=now() where id=${p.id}::uuid`;
  }
  if (activated) await audit(tx, ctx, "PENDING_CLIENT_ACCESS_ACTIVATED_AFTER_CONTRACT", "CONTRACT", String(contract.contract_id), req, { activated_bindings: activated, direct_pending_bindings_supported: true });
  return activated;
}
async function attachAndActivateContract(ctx: AdminContext, req: Request, selectionId: string) {
  const parsed = await parseSignedPdfForm(req);
  const contract = await resolveSourceCandidate(selectionId, parsed.clientId);
  await assertSignedPdfSourceNotRevoked(String(contract.contract_id), parsed.sha256);
  if (await alreadyConfirmed(contract)) throw Object.assign(new Error("SIGNED_PDF_ALREADY_CONFIRMED"), { status: 409 });
  const raw = await uploadRawPdf(contract, parsed);
  try {
    const result = await sql.begin(async tx => {
      const locked = await tx`select ct.id contract_key,ct.contract_id,ct.client_key,cl.client_id,cl.legal_name from portal_private.contracts ct join portal_private.clients cl on cl.id=ct.client_key where ct.id=${contract.contract_key}::uuid for update of ct,cl`;
      if (locked.length !== 1) throw Object.assign(new Error("EXECUTIVE_SOURCE_CONTRACT_REQUIRED"), { status: 409 });
      const c = locked[0];
      let docs = await tx`select id,document_id,current_version_id from portal_private.documents where client_key=${c.client_key}::uuid and contract_key=${c.contract_key}::uuid and (document_id=${c.contract_id} or upper(document_type) in ('КОНТРАКТ','SIGNED_BILATERAL_CONTRACT')) order by (document_id=${c.contract_id}) desc,updated_at desc limit 1 for update`;
      let documentKey, documentId;
      if (!docs.length) {
        documentKey = crypto.randomUUID(); documentId = String(c.contract_id);
        await tx`insert into portal_private.documents(id,document_id,document_type,client_key,contract_key,authoritative_filename,current_version_id,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
          values(${documentKey}::uuid,${documentId},'КОНТРАКТ',${c.client_key}::uuid,${c.contract_key}::uuid,${parsed.file.name},null,'ADMIN_PORTAL','ADMIN_CONTRACT_ACTIVATION_V2',now(),'CONFIRMED'::portal_private.authority_state_enum,'ACTIVE'::portal_private.lifecycle_state_enum)`;
      } else { documentKey = String(docs[0].id); documentId = String(docs[0].document_id); }
      const maxRows = await tx`select coalesce(max(version_number),0) max_version from portal_private.document_versions where document_key=${documentKey}::uuid`;
      const nextVersion = Number(maxRows[0]?.max_version || 0) + 1, newVersionId = crypto.randomUUID();
      await tx`update portal_private.document_versions set is_current=false,is_effective=false where document_key=${documentKey}::uuid and is_current`;
      await tx`insert into portal_private.document_versions(id,document_key,version_number,authoritative_filename,sha256,storage_path,uploaded_by,is_current,is_effective,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
        values(${newVersionId}::uuid,${documentKey}::uuid,${nextVersion},${parsed.file.name},${parsed.sha256},${raw.objectName},${ctx.user}::uuid,true,true,'ADMIN_PORTAL',${`ADMIN_SIGNED_CONTRACT_V${nextVersion}`},now(),'CONFIRMED'::portal_private.authority_state_enum,'ACTIVE'::portal_private.lifecycle_state_enum)`;
      await tx`update portal_private.document_versions set superseded_by=${newVersionId}::uuid,authority_state='SUPERSEDED'::portal_private.authority_state_enum,lifecycle_state='SUPERSEDED'::portal_private.lifecycle_state_enum where document_key=${documentKey}::uuid and id<>${newVersionId}::uuid and is_current=false and superseded_by is null`;
      await tx`update portal_private.storage_objects set storage_state='SUPERSEDED',updated_at=now() where document_version_key in (select id from portal_private.document_versions where document_key=${documentKey}::uuid and id<>${newVersionId}::uuid) and storage_state in ('RESERVED','UPLOADED','VERIFIED')`;
      await tx`update portal_private.documents set authoritative_filename=${parsed.file.name},current_version_id=${newVersionId}::uuid,authority_state='CONFIRMED'::portal_private.authority_state_enum,lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum,updated_at=now() where id=${documentKey}::uuid`;
      await tx`insert into portal_private.storage_objects(bucket_id,object_name,storage_object_id,object_kind,client_key,contract_key,document_version_key,content_type,byte_size,sha256,storage_state,created_by,verified_by,verified_at)
        values(${BUCKET},${raw.objectName},${raw.rawId}::uuid,'DOCUMENT',${c.client_key}::uuid,${c.contract_key}::uuid,${newVersionId}::uuid,'application/pdf',${parsed.file.size},${parsed.sha256},'VERIFIED',${ctx.user}::uuid,${ctx.user}::uuid,now())`;
      await tx`update portal_private.clients set authority_state='CONFIRMED'::portal_private.authority_state_enum,lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum,updated_at=now() where id=${c.client_key}::uuid`;
      await tx`update portal_private.contracts set contract_status='ACTIVE',authority_state='CONFIRMED'::portal_private.authority_state_enum,lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum,current_signed_document_id=${documentKey}::uuid,signed_contract_confirmed_at=now(),signed_contract_confirmed_by=${ctx.user}::uuid,updated_at=now() where id=${c.contract_key}::uuid`;
      await audit(tx, ctx, "ADMIN_CONTRACT_AUTHORITY_ACTIVATED", "CONTRACT", String(c.contract_id), req, { client_id: String(c.client_id), source_first: true, document_id: documentId, sha256: parsed.sha256 });
      await audit(tx, ctx, "BILATERAL_CONTRACT_ATTACH_CONFIRMED", "CONTRACT", String(c.contract_id), req, { document_id: documentId, sha256: parsed.sha256, storage_verified: true, source_first_activation: true });
      await audit(tx, ctx, "SIGNED_CONTRACT_STORAGE_REGISTERED", "DOCUMENT", documentId, req, { contract_id: String(c.contract_id), client_id: String(c.client_id), sha256: parsed.sha256, object_name: raw.objectName, attestation_type: parsed.attestation.type });
      const activatedBindings = await activatePendingBindings(tx, ctx, req, { ...c, contract_key: String(c.contract_key), client_key: String(c.client_key), contract_id: String(c.contract_id) });
      return { clientId: String(c.client_id), contractId: String(c.contract_id), documentId, version: String(nextVersion), sha256: parsed.sha256, serverConfirmed: true, bilateralSignedConfirmed: true, clientDownloadAllowed: true, activatedPendingBindings: activatedBindings };
    });
    return result;
  } catch (e) { await cleanupRaw(raw.objectName); throw e; }
}




const buyerContractKind=(t: unknown)=>/(?:contract|agreement|договор|контракт)/iu.test(String(t))&&!/(?:agency|agent|агентск)/iu.test(String(t));
const registryUnsigned=(v: unknown)=>/(?:BUYER[_ -]UNSIGNED|WITHOUT_BUYER_SIGNATURE|SELLER[_ -]FACSIMILE[_ -]ONLY|BUYER[_ -]PENDING)/i.test(String(v||""))&&!/BILATERAL_SIGNATURES_VISIBLE|BILATERAL_SIGNED|BOTH_PARTIES_SIGNED/i.test(String(v||""));
function numberFromRegistry(r: any){return String(r.external_number||String(r.authoritative_filename||"").match(/RONA-C[0-9]+-CTR-[0-9]{4}-[0-9]{3,}/i)?.[0]||"").trim();}
async function registeredClientContractList(clientId: string){
 const clients=await sql`select legal_name,registration_identifier,tax_identifier from portal_private.clients where client_id=${clientId} and authority_state not in ('REJECTED','SUPERSEDED') and lifecycle_state not in ('ARCHIVED','SUPERSEDED')`;
 if(clients.length!==1)throw Object.assign(new Error("CLIENT_NOT_FOUND"),{status:404});
 const c=clients[0],name=companyIdentity(c.legal_name),reg=companyIdentity(c.registration_identifier),tax=companyIdentity(c.tax_identifier);
 const rows=await sql`select r.registry_number,r.title,r.document_type,r.counterparty,r.counterparty_code,r.external_number,r.authoritative_filename,r.document_date,v.source_ref,
  exists(select 1 from portal_private.registered_contract_pdf_cache_v1 cache where cache.registry_version_id=v.id and cache.ready and cache.sha256=r.sha256) as pdf_available
  from portal_private.assistant_document_register_v1 r join lateral(select vv.id,vv.sha256,vv.source_ref from portal_private.assistant_document_versions_v1 vv where vv.document_registry_id=r.id order by vv.version_number desc limit 1) v on true
  where r.status='REGISTERED' and r.linked_entity_id is null and r.sha256 is not null and lower(r.sha256)=lower(v.sha256)
  and (lower(regexp_replace(coalesce(r.counterparty,''),'[^[:alnum:]]','','g'))=${name} or nullif(lower(regexp_replace(coalesce(r.counterparty_code,''),'[^[:alnum:]]','','g')),'') in (nullif(${reg},''),nullif(${tax},'')))
  order by r.document_date desc nulls last,r.registry_number desc limit 100`;
 return rows.filter(r=>buyerContractKind(r.document_type)&&/\.pdf$/i.test(r.authoritative_filename||"")).map(r=>({registryNumber:r.registry_number,number:numberFromRegistry(r),date:r.document_date,filename:r.authoritative_filename,pdfAvailable:r.pdf_available===true,unsigned:registryUnsigned(r.source_ref)}));
}
async function parsedRegisteredSelection(req: Request,clientId: string){
 if(!String(req.headers.get("content-type")||"").includes('application/json'))return parseSignedPdfForm(req);
 const b=await jsonBody(req),registryNumber=requiredText(b.registryNumber,"REGISTRY_NUMBER",80),contractNumber=requiredText(b.contractNumber,"EXTERNAL_CONTRACT_NUMBER",160);
 if(b.adminClaimsBilateralSigned!==true||b.adminAttestation?.confirmed!==true||b.adminAttestation?.type!=="BILATERAL_SIGNED_CONTRACT_ATTESTATION")throw Object.assign(new Error("BILATERAL_ATTESTATION_REQUIRED"),{status:400});
 const rows=await sql`select r.authoritative_filename,r.sha256,encode(c.pdf,'base64') bytes64 from portal_private.assistant_document_register_v1 r join lateral(select vv.id,vv.sha256 from portal_private.assistant_document_versions_v1 vv where vv.document_registry_id=r.id order by vv.version_number desc limit 1) v on true join portal_private.registered_contract_pdf_cache_v1 c on c.registry_version_id=v.id and c.registry_id=r.id where r.registry_number=${registryNumber} and r.status='REGISTERED' and c.ready and c.sha256=r.sha256 and lower(v.sha256)=lower(r.sha256)`;
 if(rows.length!==1)throw Object.assign(new Error("REGISTERED_PDF_NOT_READY"),{status:409});
 const row=rows[0],bytes=Uint8Array.from(atob(row.bytes64),ch=>ch.charCodeAt(0)),hash=await sha256Hex(bytes);
 if(hash!==row.sha256||bytes.length>PDF_MAX||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")throw Object.assign(new Error("REGISTERED_PDF_CHECKSUM_MISMATCH"),{status:409});
 return {file:new File([bytes],row.authoritative_filename,{type:'application/pdf'}),bytes:bytes.buffer,clientId,attestation:b.adminAttestation,contractNumber,registryNumber,sha256:hash};
}
// Owner-authorized import of an already registered current PDF into the selected client.
// The registry's immutable file hash and counterparty are mandatory; mere OCR is not authority.
async function registeredClientContract(ctx: AdminContext,req: Request,clientId: string) {
 const parsed=await parsedRegisteredSelection(req,clientId);
 if(parsed.clientId!==clientId)throw Object.assign(new Error("CLIENT_SCOPE_MISMATCH"),{status:409});
 const number=requiredText(parsed.contractNumber,"EXTERNAL_CONTRACT_NUMBER",160);
 if(!/^[\p{L}\p{N}][\p{L}\p{N}\s._\/—–-]{1,159}$/u.test(number))throw Object.assign(new Error("INVALID_CONTRACT_NUMBER"),{status:400});
 const err=(message: string,status=409)=>Object.assign(new Error(message),{status});
 const source=await sql`select r.id registry_key,r.registry_number,r.document_type,r.counterparty,r.counterparty_code,r.external_number,r.authoritative_filename,r.linked_entity_type,r.linked_entity_id,r.document_date,v.id version_key,v.version_number,v.source_ref
 from portal_private.assistant_document_register_v1 r join lateral(select * from portal_private.assistant_document_versions_v1 vv where vv.document_registry_id=r.id order by vv.version_number desc limit 1) v on true
 where r.status='REGISTERED' and lower(r.sha256)=${parsed.sha256} and lower(v.sha256)=${parsed.sha256} and (${parsed.registryNumber}='' or r.registry_number=${parsed.registryNumber})`;
 if(source.length!==1)throw err(source.length?"REGISTERED_DOCUMENT_AMBIGUOUS":"CURRENT_REGISTERED_PDF_NOT_FOUND");
 const a=source[0],filename=String(a.authoritative_filename||"");
 if(!/\.(pdf)$/i.test(filename)||!buyerContractKind(a.document_type))throw err("REGISTERED_SUPPLY_CONTRACT_REQUIRED");
 // A current version with explicit buyer-unsigned evidence is not a bilateral contract.
 if(registryUnsigned(a.source_ref))throw err("CURRENT_REGISTERED_VERSION_UNSIGNED");
 if(a.external_number&&String(a.external_number).trim()!==number)throw err("REGISTERED_CONTRACT_NUMBER_MISMATCH");
 if(!a.external_number&&(!companyIdentity(number)||![filename,a.source_ref].some(v=>companyIdentity(v).includes(companyIdentity(number)))))throw err("REGISTERED_CONTRACT_NUMBER_UNVERIFIED");
 const c0=await sql`select cl.id,cl.client_id,cl.legal_name,cl.registration_identifier,cl.tax_identifier from portal_private.clients cl where cl.client_id=${clientId} and cl.authority_state not in ('REJECTED','SUPERSEDED') and cl.lifecycle_state not in ('ARCHIVED','SUPERSEDED')`;
 if(c0.length!==1)throw err("CLIENT_NOT_FOUND",404);
 // The actual counterparty name or an identical registration ID is required independently of OCR.
 const partyMatches=(cl: any)=>!!a.counterparty&&companyIdentity(a.counterparty)===companyIdentity(cl.legal_name)||!!a.counterparty_code&&[cl.registration_identifier,cl.tax_identifier].filter(Boolean).some(x=>companyIdentity(x)===companyIdentity(a.counterparty_code));
 if(!partyMatches(c0[0]))throw err("REGISTERED_CONTRACT_PARTY_MISMATCH");
 const before=await sql`select ct.contract_id,ct.client_key,dv.sha256 from portal_private.contracts ct left join portal_private.documents d on d.id=ct.current_signed_document_id left join portal_private.document_versions dv on dv.id=d.current_version_id where ct.current_external_contract_number=${number}`;
 if(before.length){if(before.length===1&&String(before[0].client_key)===String(c0[0].id)&&before[0].sha256===parsed.sha256)return {clientId,contractId:before[0].contract_id,externalContractNumber:number,documentId:a.registry_number,duplicate:true};throw err("CONTRACT_NUMBER_ALREADY_REGISTERED");}
 // The object lives in the same private bucket, under the source registry number; canonical filename preserved.
 const payload={...parsed,file:new File([parsed.bytes],filename,{type:"application/pdf"})};
 const raw=await uploadRawPdf({client_id:clientId,contract_id:a.registry_number},payload);
 try {
  return await sql.begin(async tx=>{
   await tx`select pg_advisory_xact_lock(hashtext('RONA_ADMIN_REGISTERED_CLIENT_CONTRACT_V1'))`;
   const current=await tx`select r.id,r.registry_number,r.linked_entity_type,r.linked_entity_id,r.sha256,v.id version_key from portal_private.assistant_document_register_v1 r join lateral(select vv.id,vv.sha256 from portal_private.assistant_document_versions_v1 vv where vv.document_registry_id=r.id order by vv.version_number desc limit 1) v on true where r.id=${a.registry_key}::uuid and r.status='REGISTERED' and lower(r.sha256)=${parsed.sha256} and lower(v.sha256)=${parsed.sha256} for update of r`;
   if(current.length!==1||String(current[0].version_key)!==String(a.version_key))throw err("REGISTERED_PDF_CHANGED");
   const q=await tx`select id,client_id,legal_name,registration_identifier,tax_identifier from portal_private.clients where client_id=${clientId} and authority_state not in ('REJECTED','SUPERSEDED') and lifecycle_state not in ('ARCHIVED','SUPERSEDED') for update`;
   if(q.length!==1||!partyMatches(q[0]))throw err("REGISTERED_CONTRACT_PARTY_MISMATCH");
   const c=q[0],dupe=await tx`select 1 from portal_private.contracts where current_external_contract_number=${number}`;
   if(dupe.length)throw err("CONTRACT_NUMBER_ALREADY_REGISTERED");
   if(current[0].linked_entity_id)throw err("REGISTERED_DOCUMENT_ALREADY_LINKED");
   const date=new Date(a.document_date||Date.now());if(!Number.isFinite(date.getTime()))throw err("REGISTERED_CONTRACT_DATE_INVALID");const year=String(date.getUTCFullYear());
   const prefix=clientId+"-CTR-"+year+"-";
   // Only the internal relation ID is allocated. The external contract number is copied byte-for-byte.
   const last=await tx`select coalesce(max(substring(contract_id from '[0-9]+$')::bigint),0) n from portal_private.contracts where contract_id like ${prefix+"%"} and contract_id ~ '-[0-9]+$'`;
   const contractId=prefix+String(Number(last[0].n)+1).padStart(3,"0");
   await assertSignedPdfSourceNotRevoked(contractId,parsed.sha256,tx);
   await assertSignedPdfSourceNotRevoked(number,parsed.sha256,tx);
   const docKey=crypto.randomUUID(),versionKey=crypto.randomUUID();
   const exists=await tx`select 1 from portal_private.documents where document_id=${a.registry_number}`;
   if(exists.length)throw err("REGISTERED_DOCUMENT_ALREADY_LINKED");
   const inserted=await tx`insert into portal_private.contracts(contract_id,client_key,current_external_contract_number,contract_status,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
    values(${contractId},${c.id}::uuid,${number},'ACTIVE','ASSISTANT_DOCUMENT_REGISTRY',${a.registry_number+':V'+a.version_number},now(),'CONFIRMED','ACTIVE') returning id`;
   const contractKey=inserted[0].id;
   await tx`insert into portal_private.documents(id,document_id,document_type,client_key,contract_key,authoritative_filename,current_version_id,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
    values(${docKey}::uuid,${a.registry_number},'КОНТРАКТ',${c.id}::uuid,${contractKey}::uuid,${filename},null,'ASSISTANT_DOCUMENT_REGISTRY',${a.registry_number+':V'+a.version_number},now(),'CONFIRMED','ACTIVE')`;
   await tx`insert into portal_private.document_versions(id,document_key,version_number,authoritative_filename,sha256,storage_path,uploaded_by,is_current,is_effective,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
    values(${versionKey}::uuid,${docKey}::uuid,1,${filename},${parsed.sha256},${raw.objectName},${ctx.user}::uuid,true,true,'ASSISTANT_DOCUMENT_REGISTRY',${a.registry_number+':V'+a.version_number},now(),'CONFIRMED','ACTIVE')`;
   await tx`update portal_private.documents set current_version_id=${versionKey}::uuid,updated_at=now() where id=${docKey}::uuid`;
   await tx`insert into portal_private.storage_objects(bucket_id,object_name,storage_object_id,object_kind,client_key,contract_key,document_version_key,content_type,byte_size,sha256,storage_state,created_by,verified_by,verified_at)
    values(${BUCKET},${raw.objectName},${raw.rawId}::uuid,'DOCUMENT',${c.id}::uuid,${contractKey}::uuid,${versionKey}::uuid,'application/pdf',${parsed.file.size},${parsed.sha256},'VERIFIED',${ctx.user}::uuid,${ctx.user}::uuid,now())`;
   await tx`insert into portal_private.contract_external_references(contract_key,reference_value,reference_type,source_document_id,source_note,authority_state,created_by)
    values(${contractKey}::uuid,${number},'CURRENT',${docKey}::uuid,${'Exact current registered PDF '+a.registry_number},'CONFIRMED',${ctx.user}::uuid)`;
   await tx`update portal_private.contracts set current_signed_document_id=${docKey}::uuid,signed_contract_confirmed_at=now(),signed_contract_confirmed_by=${ctx.user}::uuid,updated_at=now() where id=${contractKey}::uuid`;
   await tx`update portal_private.clients set authority_state='CONFIRMED',lifecycle_state='ACTIVE',updated_at=now() where id=${c.id}::uuid`;
   await tx`update portal_private.assistant_document_register_v1 set linked_entity_type='CONTRACT',linked_entity_id=${contractId},updated_at=now() where id=${a.registry_key}::uuid`;
   await audit(tx,ctx,"ADMIN_REGISTERED_CLIENT_CONTRACT_LINKED","CONTRACT",contractId,req,{client_id:clientId,source_registry_number:a.registry_number,source_version:a.version_number,external_number:number,sha256:parsed.sha256,access_changed:false});
   await audit(tx,ctx,"BILATERAL_CONTRACT_ATTACH_CONFIRMED","CONTRACT",contractId,req,{document_id:a.registry_number,sha256:parsed.sha256,storage_verified:true,source_first_activation:true,source_registry_number:a.registry_number,access_changed:false});
   await audit(tx,ctx,"SIGNED_CONTRACT_STORAGE_REGISTERED","DOCUMENT",a.registry_number,req,{contract_id:contractId,client_id:clientId,sha256:parsed.sha256,object_name:raw.objectName,attestation_type:parsed.attestation.type});
   await tx`delete from portal_private.registered_contract_pdf_cache_v1 where registry_version_id=${a.version_key}::uuid and sha256=${parsed.sha256}`;
   // No user, binding, agent, or deal is created or activated as a side effect.
   return {clientId,contractId,externalContractNumber:number,documentId:a.registry_number,sha256:parsed.sha256,serverConfirmed:true,bilateralSignedConfirmed:true,clientDownloadAllowed:true,activatedPendingBindings:0};
  });
 }catch(e){await cleanupRaw(raw.objectName);throw e;}
}
// Owner-approved 29 Dec: a company exists independently of a contract or login.
// This path is deliberately separate from signed-contract activation.
async function companyRegister() {
  return await sql`
    select cl.client_id, cl.legal_name, cl.tax_identifier, cl.registration_identifier,
           cl.registration_country, cl.registered_address, cl.authority_state::text, cl.lifecycle_state::text,
           (select jsonb_build_object('shortName',p.short_name,'bank',p.bank_name,'account',p.bank_account,'bik',p.bank_bic,'director',p.director_name,'phone',p.contact_phone,'email',p.contact_email,'website',p.website_url,'publicContactProvenance',p.public_contact_provenance,'evidence',p.extraction_evidence,'logoAvailable',exists(select 1 from portal_private.client_card_logos l where l.client_key=p.client_key),'logoSourceReference',(select l.source_reference from portal_private.client_card_logos l where l.client_key=p.client_key)) from portal_private.client_card_profiles p where p.client_key=cl.id) profile,
           coalesce((select jsonb_agg(jsonb_build_object('action',h.action,'at',h.event_at) order by h.event_at desc) from (select ae.action,ae.event_at from portal_private.audit_events ae where ae.entity_type='CLIENT' and ae.entity_id=cl.client_id and ae.event_at>=workspace.visible_since order by ae.event_at desc limit 4) h),'[]'::jsonb) history,

           coalesce((select jsonb_agg(jsonb_build_object('id',ct.contract_id,'number',ct.current_external_contract_number,'status',ct.contract_status,'signed',ct.signed_contract_confirmed_at is not null) order by ct.created_at desc)
             from portal_private.contracts ct where ct.client_key=cl.id and ct.authority_state not in ('REJECTED','SUPERSEDED') and ct.lifecycle_state not in ('ARCHIVED','SUPERSEDED')),'[]'::jsonb) contracts,
           coalesce((select jsonb_agg(jsonb_build_object('id',ap.agent_person_id,'name',ap.full_name) order by ap.full_name)
             from portal_private.agent_client_assignments a join portal_private.agent_persons ap on ap.id=a.agent_person_key
             where a.client_key=cl.id and a.status='ACTIVE' and a.lifecycle_state='ACTIVE' and a.valid_to is null and a.created_at>=workspace.visible_since and nullif(btrim(ap.full_name),'') is not null),'[]'::jsonb) agents,
           coalesce((select jsonb_agg(jsonb_build_object('id',a.application_id,'status',a.status) order by a.created_at desc)
             from portal_private.client_applications a where a.client_key=cl.id and a.authority_state not in ('REJECTED','SUPERSEDED') and a.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and a.created_at>=workspace.visible_since and upper(a.status::text) not in ('CANCELLED','CANCELED','ANNULLED')),'[]'::jsonb) applications,
           coalesce((select jsonb_agg(jsonb_build_object('id',d.deal_id,'status',d.business_status) order by d.created_at desc)
             from portal_private.deals d where d.client_key=cl.id and d.authority_state not in ('REJECTED','SUPERSEDED') and d.lifecycle_state not in ('ARCHIVED','SUPERSEDED') and d.created_at>=workspace.visible_since and upper(d.business_status::text) not in ('CANCELLED','CANCELED','ANNULLED')),'[]'::jsonb) deals,
           coalesce((select jsonb_agg(distinct jsonb_build_object('id',u.id,'name',u.display_name,'login',u.login_name,'status',b.status::text,'contractId',(select ct.contract_id from portal_private.contracts ct where ct.id=b.contract_key)))
             from portal_private.client_user_bindings b join portal_private.portal_users u on u.id=b.user_id
             where b.client_key=cl.id and b.status='ACTIVE' and b.lifecycle_state='ACTIVE'),'[]'::jsonb) users
    from portal_private.clients cl cross join lateral (select coalesce(min(ae.event_at),now()) visible_since from portal_private.audit_events ae where ae.entity_type='CLIENT' and ae.entity_id=cl.client_id and ae.action in ('ADMIN_COMPANY_DRAFT_CREATED','ADMIN_COMPANY_RESTORED_IN_NEW_REGISTER')) workspace where cl.authority_state not in ('REJECTED','SUPERSEDED') and cl.lifecycle_state not in ('ARCHIVED','SUPERSEDED')
      and exists(select 1 from portal_private.client_card_profiles p where p.client_key=cl.id)
    order by cl.legal_name,cl.client_id`;
}

function validatedProfile(b: Record<string, any>) {
 const o=(k: string,m: number)=>b[k]==null||b[k]===""?null:requiredText(b[k],k.toUpperCase(),m);
 return {shortName:o("shortName",320),bank:o("bank",320),account:o("account",120),bik:o("bik",120),director:o("director",320),phone:o("phone",120),email:o("email",320),website:validatedWebsite(b.website)};
}

function validatedEvidence(b: Record<string, any>,ctx: AdminContext) {
 const e=b.documentEvidence;if(e==null)return null;
 if(typeof e!=="object"||Array.isArray(e)||JSON.stringify(e).length>30000)throw Object.assign(new Error("INVALID_DOCUMENT_EVIDENCE"),{status:400});
 const allowed=["shortName","legalName","registrationCountry","registrationIdentifier","taxIdentifier","registeredAddress","bank","account","bik","director","phone","email","website"];
 const fields: Record<string, any>={};
 for(const k of allowed){const o=e.fields?.[k];if(!o||typeof o!=="object")continue;
  const from=typeof o.from==="string"?o.from.split(/[\\/]/).pop().slice(0,320):"",locator=typeof o.locator==="string"?o.locator.slice(0,100):"";
  if(!from&&!o.manual)continue;
  let externalSourceUrl=null;try{const u=new URL(String(o.externalSourceUrl||""));if(u.protocol==="https:"&&!u.username&&!u.password&&u.href.length<=500)externalSourceUrl=u.href;}catch{}
  fields[k]={from,locator,sure:o.sure===true,manual:o.manual===true,...(externalSourceUrl?{externalSourceUrl}:{})};
 }
 const filled=(...ks: string[])=>ks.every(k=>typeof b[k]==="string"&&!!b[k].trim());
 const either=(...ks: string[])=>ks.some(k=>filled(k));
 const accepted=new Set(Array.isArray(e.kit)?e.kit:[]);
 const kit: string[]=[];
 if(accepted.has("cert")&&filled("legalName","registrationCountry")&&either("registrationIdentifier","taxIdentifier"))kit.push("cert");
 if(accepted.has("law")&&filled("legalName")&&either("registeredAddress","registrationIdentifier"))kit.push("law");
 if(accepted.has("bank")&&filled("bank","account","bik"))kit.push("bank");
 if(accepted.has("form")&&filled("legalName","registrationCountry","registeredAddress","director")&&either("registrationIdentifier","taxIdentifier"))kit.push("form");
 if(accepted.has("authority")&&filled("director"))kit.push("authority");
 const allSlots=["cert","law","bank","form","authority","pass","owners","fin","con"];
 const waived=e.controlClosed===true?allSlots.filter(k=>!kit.includes(k)):[];
 return {fields,kit,waived,controlClosed:e.controlClosed===true,controlClosedAt:e.controlClosed===true?new Date().toISOString():null,controlClosedBy:e.controlClosed===true?ctx.user:null,mode:"ADMIN_INFORMATIONAL_ONLY"};
}
async function saveCardProfile(tx: any,ctx: AdminContext,clientKey: string,b: Record<string, any>) {
 const p=validatedProfile(b),evidence=validatedEvidence(b,ctx);
 const old=(await tx`select contact_phone phone,contact_email email,website_url website,public_contact_provenance provenance from portal_private.client_card_profiles where client_key=${clientKey}::uuid for update`)[0];
 // Old API callers omit website; preserve it rather than erasing it.
 if(old&&!Object.prototype.hasOwnProperty.call(b,"website"))p.website=old.website;
 const provenance=contactProvenanceAfterManualEdit(old,p);

 await tx`insert into portal_private.client_card_profiles(client_key,short_name,bank_name,bank_account,bank_bic,director_name,contact_phone,contact_email,website_url,public_contact_provenance,updated_by,extraction_evidence)
 values(${clientKey}::uuid,${p.shortName},${p.bank},${p.account},${p.bik},${p.director},${p.phone},${p.email},${p.website},${sql.json(provenance as Parameters<typeof sql.json>[0])},${ctx.user}::uuid,coalesce(${evidence?sql.json(evidence):null}::jsonb,'{}'::jsonb))
 on conflict (client_key) do update set short_name=excluded.short_name,bank_name=excluded.bank_name,bank_account=excluded.bank_account,bank_bic=excluded.bank_bic,director_name=excluded.director_name,contact_phone=excluded.contact_phone,contact_email=excluded.contact_email,website_url=excluded.website_url,public_contact_provenance=excluded.public_contact_provenance,updated_by=excluded.updated_by,extraction_evidence=case when ${evidence!==null} then excluded.extraction_evidence else portal_private.client_card_profiles.extraction_evidence end,updated_at=now()`;
}
async function editCardProfile(ctx: AdminContext,req: Request,clientId: string) {
 const b=await jsonBody(req), legalName=requiredText(b.legalName,"LEGAL_NAME",320),country=requiredText(b.registrationCountry,"REGISTRATION_COUNTRY",80);
 const opt=(x: any,n: string,m: number)=>x==null||x===""?null:requiredText(x,n,m);
 const tax=opt(b.taxIdentifier,"TAX_IDENTIFIER",80)?.replace(/\s+/g,"")||null,reg=opt(b.registrationIdentifier,"REGISTRATION_IDENTIFIER",100),addr=opt(b.registeredAddress,"REGISTERED_ADDRESS",500);
 return sql.begin(async tx=>{
  await tx`lock table portal_private.clients in share row exclusive mode`;
  const source=await tx`select cl.id,cl.legal_name,cl.tax_identifier,cl.registration_identifier,exists(select 1 from portal_private.contracts c where c.client_key=cl.id) linked from portal_private.clients cl where cl.client_id=${clientId} and cl.authority_state not in ('REJECTED','SUPERSEDED') and cl.lifecycle_state not in ('ARCHIVED','SUPERSEDED') for update`;
  if(source.length!==1)throw Object.assign(new Error("CLIENT_NOT_FOUND"),{status:404});
  const cur=source[0];
  if(cur.linked&&(companyIdentity(cur.legal_name)!==companyIdentity(legalName)||(cur.tax_identifier&&String(cur.tax_identifier).replace(/\s+/g,"")!==tax)||(cur.registration_identifier&&cur.registration_identifier!==reg)))throw Object.assign(new Error("REGISTERED_CLIENT_IDENTITY_CONFLICT"),{status:409});
  const others=await tx`select legal_name,tax_identifier,registration_identifier from portal_private.clients where id<>${cur.id}::uuid and authority_state not in ('REJECTED','SUPERSEDED') and lifecycle_state not in ('ARCHIVED','SUPERSEDED')`;
  if(others.some(x=>companyIdentity(x.legal_name)===companyIdentity(legalName)||(tax&&String(x.tax_identifier||"").replace(/\s+/g,"").toLowerCase()===tax.toLowerCase())||(reg&&String(x.registration_identifier||"").toLowerCase()===reg.toLowerCase())))throw Object.assign(new Error("CLIENT_ALREADY_EXISTS"),{status:409});
  await tx`update portal_private.clients set legal_name=${legalName},tax_identifier=${tax},registration_identifier=${reg},registration_country=${country},registered_address=${addr},updated_at=now() where id=${cur.id}::uuid`;
  await saveCardProfile(tx,ctx,cur.id,b);
  await audit(tx,ctx,"ADMIN_COMPANY_PROFILE_UPDATED","CLIENT",clientId,req,{access_changed:false,contract_changed:false});
  return {clientId,duplicate:false};
 });
}
async function createDraftCompany(ctx: AdminContext,req: Request) {
  const b=await jsonBody(req), legalName=requiredText(b.legalName,"LEGAL_NAME",320),
    country=requiredText(b.registrationCountry,"REGISTRATION_COUNTRY",80);
  const optional=(x: any,n: string,m: number)=>x==null||x===""?null:requiredText(x,n,m);
  const tax=optional(b.taxIdentifier,"TAX_IDENTIFIER",80)?.replace(/\s+/g,"")||null;
  const reg=optional(b.registrationIdentifier,"REGISTRATION_IDENTIFIER",100);
  const addr=optional(b.registeredAddress,"REGISTERED_ADDRESS",500);
  if(!companyIdentity(legalName))throw Object.assign(new Error("INVALID_LEGAL_NAME"),{status:400});
  return sql.begin(async tx=>{
    // Serialize the short allocator and duplicate check against other client writes.
    await tx`lock table portal_private.clients in share row exclusive mode`;
    const rows=await tx`select id,client_id,legal_name,tax_identifier,registration_identifier,registration_country,registered_address,exists(select 1 from portal_private.client_card_profiles p where p.client_key=clients.id) visible from portal_private.clients where authority_state not in ('REJECTED','SUPERSEDED') and lifecycle_state not in ('ARCHIVED','SUPERSEDED')`;
    const sameCountry=(x: any)=>!x.registration_country||countryKey(x.registration_country)===countryKey(country);
    let duplicate=rows.find(x=>(tax&&String(x.tax_identifier||"").replace(/\s+/g,"").toLowerCase()===tax.toLowerCase())||companyIdentity(x.legal_name)===companyIdentity(legalName)||(sameCountry(x)&&reg&&String(x.registration_identifier||"").toLowerCase()===reg.toLowerCase()));
    let historicAliasConfirmed=false;
    if(!duplicate){
      const stem=legalStem(legalName), candidates=rows.filter(x=>stem&&sameCountry(x)&&legalStem(x.legal_name)===stem);
      if(candidates.length){
        // A historical name alias must also match the same verified signed
        // contract number, explicitly confirmed by the administrator.
        if(candidates.length!==1||!b.confirmedContractNumber||b.bilateralContractConfirmed!==true)throw Object.assign(new Error("REGISTERED_CLIENT_IDENTITY_CONFLICT"),{status:409});
        const expected=historicContractKey(b.confirmedContractNumber);
        const signed=await tx`select ct.current_external_contract_number from portal_private.contracts ct join portal_private.documents d on d.id=ct.current_signed_document_id join portal_private.document_versions dv on dv.id=d.current_version_id join portal_private.storage_objects so on so.document_version_key=dv.id and so.storage_state='VERIFIED' where ct.client_key=${candidates[0].id}::uuid and ct.contract_status='ACTIVE' and ct.lifecycle_state='ACTIVE' and ct.signed_contract_confirmed_at is not null and dv.is_current and dv.is_effective and d.authority_state='CONFIRMED' and dv.authority_state='CONFIRMED'`;
        if(!expected||!signed.some(c=>historicContractKey(c.current_external_contract_number)===expected))throw Object.assign(new Error("REGISTERED_CLIENT_IDENTITY_CONFLICT"),{status:409});
        duplicate=candidates[0];historicAliasConfirmed=true;
      }
    }
    if(duplicate){
      if(duplicate.visible)return {clientId:String(duplicate.client_id),duplicate:true};
      if((!historicAliasConfirmed&&companyIdentity(duplicate.legal_name)!==companyIdentity(legalName))||
         (duplicate.tax_identifier&&tax&&String(duplicate.tax_identifier).replace(/\s+/g,"").toLowerCase()!==tax.toLowerCase())||
         (duplicate.registration_identifier&&reg&&String(duplicate.registration_identifier).toLowerCase()!==reg.toLowerCase()))
        throw Object.assign(new Error("REGISTERED_CLIENT_IDENTITY_CONFLICT"),{status:409});
      // User explicitly restores the historical identity in the new workspace, never creates a second company or rewrites history.
      await tx`update portal_private.clients set tax_identifier=coalesce(tax_identifier,${tax}),registration_identifier=coalesce(registration_identifier,${reg}),registration_country=coalesce(registration_country,${country}),registered_address=coalesce(registered_address,${addr}),updated_at=now() where id=${duplicate.id}::uuid`;
      await saveCardProfile(tx,ctx,duplicate.id,b);
      await audit(tx,ctx,"ADMIN_COMPANY_RESTORED_IN_NEW_REGISTER","CLIENT",String(duplicate.client_id),req,{historical_records_preserved:true,contract_created:false,access_created:false});
      return {clientId:String(duplicate.client_id),duplicate:false,restored:true};
    }
    const seq=await tx`select coalesce(max(substring(client_id from 7)::bigint),0)+1 n from portal_private.clients where client_id ~ '^RONA-C[0-9]+$'`;
    const clientId="RONA-C"+String(seq[0].n).padStart(3,"0");
    const created=await tx`insert into portal_private.clients(client_id,legal_name,tax_identifier,registration_identifier,registration_country,registered_address,source_system,source_version,source_timestamp,authority_state,lifecycle_state)
      values(${clientId},${legalName},${tax},${reg},${country},${addr},'ADMIN_PORTAL','ADMIN_COMPANY_DRAFT_V1',now(),'DRAFT','DRAFT') returning id`;
    await saveCardProfile(tx,ctx,created[0].id,b);
    await audit(tx,ctx,"ADMIN_COMPANY_DRAFT_CREATED","CLIENT",clientId,req,{contract_created:false,access_created:false});
    return {clientId,duplicate:false};
  });
}


async function downloadCompanyContract(clientId: string,contractId: string) {
 const rows=await sql`select d.authoritative_filename,v.authoritative_filename version_filename,v.storage_path
 from portal_private.contracts c join portal_private.clients cl on cl.id=c.client_key
 join portal_private.documents d on d.id=c.current_signed_document_id and d.contract_key=c.id and d.client_key=cl.id
 join portal_private.document_versions v on v.id=d.current_version_id and v.document_key=d.id
 where cl.client_id=${clientId} and c.contract_id=${contractId} and c.signed_contract_confirmed_at is not null and v.is_current and v.is_effective
 and v.authority_state not in ('REJECTED','SUPERSEDED') and v.lifecycle_state not in ('ARCHIVED','SUPERSEDED')`;
 if(rows.length!==1||!rows[0].storage_path)throw Object.assign(new Error("SIGNED_PDF_NOT_FOUND"),{status:404});
 const {data,error}=await service.storage.from(BUCKET).download(rows[0].storage_path);
 if(error||!data)throw Object.assign(new Error("SIGNED_PDF_UNAVAILABLE"),{status:502});
 const name=String(rows[0].version_filename||rows[0].authoritative_filename||"signed-contract.pdf").replace(/[\r\n]/g,"");
 const fallback=name.replace(/[^A-Za-z0-9._-]/g,"_");
 return new Response(data,{status:200,headers:{"content-type":"application/pdf","content-disposition":'attachment; filename="'+fallback+'"; filename*=UTF-8\'\''+encodeURIComponent(name),"cache-control":"private,no-store","x-content-type-options":"nosniff"}});
}

async function companyLogo(ctx: AdminContext,req: Request,clientId: string) {
 if(req.method==="GET"){
  const rows=await sql`select encode(l.png,'base64') image from portal_private.client_card_logos l join portal_private.clients c on c.id=l.client_key where c.client_id=${clientId} and c.authority_state not in ('REJECTED','SUPERSEDED') and c.lifecycle_state not in ('ARCHIVED','SUPERSEDED')`;
  if(rows.length!==1)throw Object.assign(new Error("LOGO_NOT_FOUND"),{status:404});
  return new Response(Uint8Array.from(atob(rows[0].image),c=>c.charCodeAt(0)),{headers:{"content-type":"image/png","cache-control":"private,no-store","x-content-type-options":"nosniff","cross-origin-resource-policy":"same-origin"}});
 }
 if(Number(req.headers.get("content-length")||0)>355000)throw Object.assign(new Error("LOGO_TOO_LARGE"),{status:413});const raw=await req.text();if(raw.length>355000)throw Object.assign(new Error("LOGO_TOO_LARGE"),{status:413});
 let b;try{b=JSON.parse(raw)}catch{throw Object.assign(new Error("INVALID_LOGO_REQUEST"),{status:400})}
 if(!b||b.confirmed!==true||!["COMPANY_DOCUMENT","OFFICIAL_WEBSITE","COMPANY_SUPPLIED"].includes(b.sourceKind))throw Object.assign(new Error("LOGO_CONFIRMATION_REQUIRED"),{status:400});
 const reference=requiredText(b.sourceReference,"LOGO_SOURCE",500);
 if(b.sourceKind==="OFFICIAL_WEBSITE"){let u;try{u=new URL(reference)}catch{throw Object.assign(new Error("INVALID_WEBSITE_REFERENCE"),{status:400})}if(u.protocol!=="https:"||u.username||u.password)throw Object.assign(new Error("INVALID_WEBSITE_REFERENCE"),{status:400});}
 const image=await validateCompanyLogo(b.png),sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",image.bytes)),x=>x.toString(16).padStart(2,"0")).join("");
 return sql.begin(async tx=>{
  const r=await tx`select c.id from portal_private.clients c join portal_private.client_card_profiles p on p.client_key=c.id where c.client_id=${clientId} and c.authority_state not in ('REJECTED','SUPERSEDED') and c.lifecycle_state not in ('ARCHIVED','SUPERSEDED') for update of c`;
  if(r.length!==1)throw Object.assign(new Error("CLIENT_NOT_FOUND"),{status:404});
  await tx`insert into portal_private.client_card_logos(client_key,png,sha256,source_kind,source_reference,confirmed_by) values(${r[0].id}::uuid,decode(${b.png},'base64'),${sha},${b.sourceKind},${reference},${ctx.user}::uuid) on conflict(client_key) do update set png=excluded.png,sha256=excluded.sha256,source_kind=excluded.source_kind,source_reference=excluded.source_reference,confirmed_by=excluded.confirmed_by,confirmed_at=now(),verification_origin='ADMIN_CONFIRMED',official_asset_url=null`;
  await audit(tx,ctx,"ADMIN_COMPANY_LOGO_CONFIRMED","CLIENT",clientId,req,{sha256:sha,source_kind:b.sourceKind,access_changed:false,kyc_changed:false});
  return send(200,{ok:true,data:{clientId,sha256:sha}});
 });
}
async function externalCompanyCheck(ctx: AdminContext,req: Request,requestId: string | null=null){
 if(req.method==="POST"&&!requestId){
  const b=await jsonBody(req),name=requiredText(b.legalName,"LEGAL_NAME",320),country=requiredText(b.registrationCountry,"REGISTRATION_COUNTRY",80);
  const optional=(v: unknown,k: string,max: number)=>v==null||v===""?null:requiredText(v,k,max);
  const tax=optional(b.taxIdentifier,"TAX_IDENTIFIER",80),reg=optional(b.registrationIdentifier,"REGISTRATION_IDENTIFIER",100);
  if(name.length<2||!/[\p{L}]/u.test(name))throw Object.assign(new Error("INVALID_LEGAL_NAME"),{status:400});
  return sql.begin(async tx=>{
   await tx`select pg_advisory_xact_lock(hashtext(${'external-company-check:'+ctx.user}))`;
   const old=await tx`select id,status,result from portal_private.client_external_check_requests_v1 where requested_by=${ctx.user}::uuid and legal_name=${name} and registration_country=${country} and tax_identifier is not distinct from ${tax} and registration_identifier is not distinct from ${reg} and expires_at>now() and status in ('PENDING','PROCESSING','COMPLETE','NO_MATCH') order by requested_at desc limit 1`;
   if(old.length)return {requestId:String(old[0].id),status:old[0].status,result:old[0].result};
   const pending=await tx`select count(*)::int n from portal_private.client_external_check_requests_v1 where requested_by=${ctx.user}::uuid and requested_at>now()-interval '10 minutes'`;
   if(pending[0].n>=6)throw Object.assign(new Error("EXTERNAL_CHECK_LIMIT"),{status:429});
   const rows=await tx`insert into portal_private.client_external_check_requests_v1(requested_by,legal_name,registration_country,tax_identifier,registration_identifier) values(${ctx.user}::uuid,${name},${country},${tax},${reg}) returning id,status`;
   return {requestId:String(rows[0].id),status:rows[0].status};
  });
 }
 if(req.method==="GET"&&requestId&&UUID_RE.test(requestId)){
  const rows=await sql`select id,status,result,expires_at<=now() expired from portal_private.client_external_check_requests_v1 where id=${requestId}::uuid and requested_by=${ctx.user}::uuid`;
  if(!rows.length)throw Object.assign(new Error("EXTERNAL_CHECK_NOT_FOUND"),{status:404});
  const r=rows[0];return {requestId:String(r.id),status:r.expired?"EXPIRED":r.status,result:r.expired?{}:r.result};
 }
 throw Object.assign(new Error("INVALID_EXTERNAL_CHECK"),{status:400});
}
Deno.serve(async req => {
  if (!["GET","POST"].includes(req.method)) return send(405, { ok: false, code: "METHOD_NOT_ALLOWED" });
  const ctx = await adminContext(req); if (!ctx) return send(403, { ok: false, code: "ADMIN_SESSION_REQUIRED" });
  const path = pathOf(req);
  try {
    if(isDocumentAiPath(path)){
      try{
      const data=await documentAiIntake(sql,ctx,req,path);
      const waitUntil=typeof globalThis.EdgeRuntime?.waitUntil==="function"?globalThis.EdgeRuntime.waitUntil.bind(globalThis.EdgeRuntime):undefined;
      scheduleDocumentAiWake({sql,projectUrl:SUPA_URL,path,method:req.method,data,waitUntil} as Parameters<typeof scheduleDocumentAiWake>[0]);
      return send(req.method==="POST"?202:200,{ok:true,data});
      }
      catch(e: any){const status=Number(e?.status||500),code=String(e?.message||"");return send(status>=400&&status<600?status:500,{ok:false,code:/^AI_[A-Z_]{1,60}$|^(?:ADMIN_SESSION_REQUIRED|METHOD_NOT_ALLOWED)$/.test(code)?code:"AI_INTAKE_FAILED"});}
    }
    if(path==="/companies/external-check"&&req.method==="POST"){
      const data=await externalCompanyCheck(ctx,req);
      const waitUntil=typeof globalThis.EdgeRuntime?.waitUntil==="function"?globalThis.EdgeRuntime.waitUntil.bind(globalThis.EdgeRuntime):undefined;
      scheduleDocumentAiWake({sql,projectUrl:SUPA_URL,path,method:req.method,data,waitUntil} as Parameters<typeof scheduleDocumentAiWake>[0]);
      return send(202,{ok:true,data});
    }
    const external=path.match(/^\/companies\/external-check\/([0-9a-f-]+)$/i);if(external&&req.method==="GET")return send(200,{ok:true,data:await externalCompanyCheck(ctx,req,external[1])});
    const logo=path.match(/^\/companies\/([^/]+)\/logo$/);if(logo)return await companyLogo(ctx,req,decodeURIComponent(logo[1]));
    if(req.method==="GET"&&path==="/companies/register")return send(200,{ok:true,data:{clients:await companyRegister()}});
    const download=path.match(/^\/companies\/([^/]+)\/contracts\/([^/]+)\/download$/);
    if(req.method==="GET"&&download)return await downloadCompanyContract(decodeURIComponent(download[1]),decodeURIComponent(download[2]));
    const registryChoices=path.match(/^\/companies\/([^/]+)\/contracts\/registered$/);
    if(req.method==="GET"&&registryChoices)return send(200,{ok:true,data:{contracts:await registeredClientContractList(decodeURIComponent(registryChoices[1]))}});
    if(req.method!=="POST")return send(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
    if(path==="/companies/draft")return send(201,{ok:true,company:await createDraftCompany(ctx,req)});
    const registeredContract=path.match(/^\/companies\/([^/]+)\/contracts\/registered$/);
    if(registeredContract)return send(201,{ok:true,data:await registeredClientContract(ctx,req,decodeURIComponent(registeredContract[1]))});
    const profile=path.match(/^\/companies\/([^/]+)\/profile$/);
    if(profile)return send(200,{ok:true,company:await editCardProfile(ctx,req,decodeURIComponent(profile[1]))});
    if (path === "/access/users") return send(201, { ok: true, ...(await createClientUser(ctx, req)) });
    if (path === "/companies") return send(201, { ok: true, company: await createCompany(ctx, req) });
    const attach = path.match(/^\/contracts\/([^/]+)\/signed-document\/attach$/);
    if (attach) return send(200, { ok: true, document: await attachAndActivateContract(ctx, req, decodeURIComponent(attach[1])) });
    return send(404, { ok: false, code: "ROUTE_NOT_FOUND" });
  } catch (e: any) {
    console.error("rona-admin-client-authority error", e);
    const status = Number(e?.status || 500);
    return send(status >= 400 && status < 600 ? status : 500, { ok: false, code: String(e?.message || "SERVER_ERROR") });
  }
});
