// @ts-nocheck
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { createAdminEntityControl } from "./admin-entity-control-v1.ts";
import {clientLoginAddress} from "./client-login-address.js";
import {createAgentCardService} from "./agent-card-service.mjs";
import { validLpgReferenceDto } from "../_shared/lpg-reference-dto-v2.mjs";

const DB = Deno.env.get("SUPABASE_DB_URL");
const SUPA_URL = Deno.env.get("SUPABASE_URL");
if (!DB || !SUPA_URL) throw new Error("runtime vars missing");
const sql = postgres(DB, { prepare: false, max: 1 });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LEGACY_AUTHORITY = `${SUPA_URL}/functions/v1/rona-admin-authority`;
const CONTRACT_ACTIVATION = `${SUPA_URL}/functions/v1/rona-admin-contract-activation`;

function runtimeKey(kind) {
  const legacy = kind === "pub" ? Deno.env.get("SUPABASE_ANON_KEY") : Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  const raw = Deno.env.get(kind === "pub" ? "SUPABASE_PUBLISHABLE_KEYS" : "SUPABASE_SECRET_KEYS");
  if (raw) {
    const parsed = JSON.parse(raw);
    if (parsed.default) return parsed.default;
  }
  throw new Error("key missing");
}

const service = createClient(SUPA_URL, runtimeKey("secret"), { auth: { persistSession: false, autoRefreshToken: false } });

function send(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}

function pathOf(req) {
  const p = new URL(req.url).pathname, marker = "/rona-admin-control-plane", i = p.indexOf(marker);
  return i >= 0 ? (p.slice(i + marker.length) || "/") : p;
}

function claims(token) {
  try {
    const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(p + "=".repeat((4 - p.length % 4) % 4)));
  } catch { return {}; }
}

async function adminContext(req) {
  const authorization = req.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice(7);
  const client = createClient(SUPA_URL, runtimeKey("pub"), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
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
  return { auth: data.user.id, user: String(rows[0].portal_user_id), name: String(rows[0].display_name || ""), sid, email: String(data.user.email || "").toLowerCase(), portalIdentity: String(data.user.app_metadata?.portal_identity || "") };
}

function requestIds(req) {
  const rh = req.headers.get("x-request-id"), ch = req.headers.get("x-correlation-id");
  return { requestId: rh && UUID_RE.test(rh) ? rh : crypto.randomUUID(), correlationId: ch && UUID_RE.test(ch) ? ch : null };
}

async function jsonBody(req) {
  try {
    const v = await req.json();
    if (!v || Array.isArray(v) || typeof v !== "object") throw new Error();
    return v;
  } catch { throw Object.assign(new Error("INVALID_JSON"), { status: 400 }); }
}

function requiredText(v, name, max = 240) {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw Object.assign(new Error(`INVALID_${name}`), { status: 400 });
  return v.trim();
}

function validatePassword(v) {
  if (typeof v !== "string" || !v.length || v.length > 128) throw Object.assign(new Error("INVALID_INITIAL_PASSWORD"), { status: 400 });
  const p = v;
  if (p.length < 10 || !/[a-zа-яё]/.test(p) || !/[A-ZА-ЯЁ]/.test(p) || !/[0-9]/.test(p) || !/[^A-Za-zА-Яа-яЁё0-9\s]/.test(p)) throw Object.assign(new Error("PASSWORD_POLICY_FAILED"), { status: 400 });
  return p;
}

async function assertPasswordPersisted(authId, password) {
  const rows = await sql`
    select coalesce(crypt(${password},encrypted_password)=encrypted_password,false) as ok
    from auth.users
    where id=${authId}::uuid
    limit 1
  `;
  if (rows.length !== 1 || rows[0].ok !== true) throw Object.assign(new Error("AUTH_PASSWORD_PERSISTENCE_FAILED"), { status: 502 });
}

function normalizeName(v) { return String(v || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("ru-RU").replace(/ё/g, "е"); }

async function audit(tx, ctx, action, entityType, entityId, req, metadata = {}) {
  const { requestId, correlationId } = requestIds(req);
  await tx`
    insert into portal_private.audit_events(actor_user_id,actor_role,action,entity_type,entity_id,request_id,correlation_id,metadata)
    values(${ctx.user}::uuid,'ADMIN',${action},${entityType},${entityId},${requestId}::uuid,${correlationId}::uuid,${sql.json(metadata)})
  `;
}

async function nonAdminUser(userId) {
  if (!UUID_RE.test(userId)) throw Object.assign(new Error("INVALID_USER_ID"), { status: 400 });
  const rows = await sql`
    select u.id,u.auth_user_id,u.status::text,u.lifecycle_state::text
    from portal_private.portal_users u
    where u.id=${userId}::uuid
      and not exists(select 1 from portal_private.portal_user_roles r where r.user_id=u.id and r.role='ADMIN'::portal_private.portal_role_enum and r.status='ACTIVE'::portal_private.binding_status_enum and r.revoked_at is null)
    limit 1
  `;
  if (!rows.length) throw Object.assign(new Error("USER_NOT_FOUND_OR_ADMIN_PROTECTED"), { status: 404 });
  return rows[0];
}

async function bindingEligible(contractId) {
  const rows = await sql`
    select ct.id contract_key,ct.client_key,cl.client_id,cl.legal_name,ct.contract_id
    from portal_private.contracts ct
    join portal_private.clients cl on cl.id=ct.client_key
    join portal_private.documents d on d.id=ct.current_signed_document_id
    join portal_private.document_versions dv on dv.id=d.current_version_id
    join portal_private.storage_objects so on so.document_version_key=dv.id and so.storage_state='VERIFIED'
    where ct.contract_id=${contractId} and ct.contract_status='ACTIVE' and ct.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
      and d.authority_state='CONFIRMED'::portal_private.authority_state_enum and d.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
      and dv.authority_state='CONFIRMED'::portal_private.authority_state_enum and dv.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
      and dv.is_current and dv.is_effective and ct.signed_contract_confirmed_at is not null and ct.signed_contract_confirmed_by is not null
      and exists(
        select 1 from portal_private.audit_events ae
        where ae.action='BILATERAL_CONTRACT_ATTACH_CONFIRMED' and ae.entity_type='CONTRACT' and ae.entity_id=ct.contract_id
          and ae.actor_user_id=ct.signed_contract_confirmed_by and ae.metadata->>'document_id'=d.document_id
          and lower(coalesce(ae.metadata->>'sha256',''))=lower(dv.sha256)
          and coalesce((ae.metadata->>'storage_verified')::boolean,false)
      )
    limit 1
  `;
  return rows[0] || null;
}

async function contractCandidate(contractId) {
  const rows = await sql`
    select ct.id contract_key,ct.client_key,ct.contract_id,ct.authority_state::text contract_authority,ct.lifecycle_state::text contract_lifecycle,
           cl.client_id,cl.legal_name,cl.authority_state::text client_authority,cl.lifecycle_state::text client_lifecycle
    from portal_private.contracts ct join portal_private.clients cl on cl.id=ct.client_key
    where ct.contract_id=${contractId}
    limit 1
  `;
  if (!rows.length) return null;
  const r = rows[0];
  if (["ARCHIVED","SUPERSEDED"].includes(String(r.contract_lifecycle)) || ["REJECTED","SUPERSEDED"].includes(String(r.contract_authority))) return null;
  if (String(r.client_lifecycle) !== "ACTIVE" || ["REJECTED","SUPERSEDED"].includes(String(r.client_authority))) return null;
  return r;
}

async function accessSnapshot() {
  const users = await sql`
    with pending_delete as (
      select distinct on (ae.entity_id)
             ae.entity_id::uuid as user_id,
             true as deletion_pending
      from portal_private.audit_events ae
      where ae.entity_type='PORTAL_USER'
        and ae.action='PORTAL_USER_DELETE_AUTH_FAILED_BY_ADMIN'
        and not exists(
          select 1
          from portal_private.audit_events ok
          where ok.entity_type='PORTAL_USER'
            and ok.entity_id=ae.entity_id
            and ok.action='PORTAL_USER_DELETED_BY_ADMIN'
            and ok.event_at>ae.event_at
        )
      order by ae.entity_id,ae.event_at desc
    )
    select u.id,u.login_name,u.display_name,u.status::text,u.last_auth_verified_at,
           coalesce(pd.deletion_pending,false) deletion_pending,
           coalesce(array_agg(distinct r.role::text) filter(where r.role is not null),'{}') roles
    from portal_private.portal_users u
    left join pending_delete pd on pd.user_id=u.id
    left join portal_private.portal_user_roles r
      on r.user_id=u.id
     and r.status='ACTIVE'::portal_private.binding_status_enum
     and r.revoked_at is null
    where left(coalesce(u.source_system,''),3)<>'QA_'
      and left(lower(coalesce(u.login_name,'')),3)<>'qa_'
      and left(lower(coalesce(u.login_name,'')),4)<>'g81_'
      and (
        coalesce(pd.deletion_pending,false)
        or exists(
          select 1
          from portal_private.portal_user_roles xr
          where xr.user_id=u.id
            and xr.role in ('CLIENT'::portal_private.portal_role_enum,'AGENT'::portal_private.portal_role_enum)
            and xr.status='ACTIVE'::portal_private.binding_status_enum
            and xr.revoked_at is null
        )
      )
      and not exists(
        select 1
        from portal_private.portal_user_roles ar
        where ar.user_id=u.id
          and ar.role='ADMIN'::portal_private.portal_role_enum
          and ar.status='ACTIVE'::portal_private.binding_status_enum
          and ar.revoked_at is null
      )
    group by u.id,u.login_name,u.display_name,u.status,u.last_auth_verified_at,pd.deletion_pending
    order by coalesce(pd.deletion_pending,false) desc,u.login_name nulls last
  `;
  const byUser = new Map();
  for (const u of users) {
    const roles = (u.roles || []).map(String);
    byUser.set(String(u.id), {
      id: String(u.id),
      name: String(u.display_name || ""),
      login: String(u.login_name || ""),
      role: roles.includes("AGENT") ? "Агент" : "Клиент",
      status: String(u.status),
      deletionPending: u.deletion_pending === true,
      online: false,
      last: u.last_auth_verified_at || null,
      bindings: []
    });
  }
  const cb = await sql`
    select b.id,b.user_id,cl.client_id,cl.legal_name,ct.contract_id,b.status::text,b.deal_scope_mode
    from portal_private.client_user_bindings b
    join portal_private.clients cl on cl.id=b.client_key
    join portal_private.contracts ct on ct.id=b.contract_key
    order by b.created_at
  `;
  for (const b of cb) {
    const u = byUser.get(String(b.user_id));
    if (u) u.bindings.push({ id: String(b.id), company: String(b.legal_name), clientId: String(b.client_id), contractId: String(b.contract_id), status: String(b.status), role: "Уполномоченный представитель", dealScopeMode: String(b.deal_scope_mode || "") });
  }
  const ab = await sql`
    select b.id,b.user_id,b.status::text,ap.agent_person_id,
           coalesce(ap.display_alias,ap.full_name,ap.agent_person_id) as agent_name,
           ale.agent_legal_entity_id,ale.legal_name
    from portal_private.agent_user_bindings b
    join portal_private.agent_persons ap on ap.id=b.agent_person_key
    left join portal_private.agent_legal_entities ale on ale.id=b.agent_legal_entity_key
    order by b.created_at
  `;
  for (const b of ab) {
    const u = byUser.get(String(b.user_id));
    if (u) u.bindings.push({
      id: String(b.id),
      company: b.legal_name ? String(b.legal_name) : String(b.agent_name || "Агент"),
      clientId: b.agent_legal_entity_id ? String(b.agent_legal_entity_id) : null,
      contractId: String(b.agent_person_id),
      status: String(b.status),
      role: "Агент",
      dealScopeMode: b.agent_legal_entity_id ? "AGENT_ENTITY_SCOPE" : "AGENT_PERSON_SCOPE"
    });
  }
  return [...byUser.values()];
}

async function agentIdentities(db = sql) {
  const rows = await db`
    select ap.id as agent_person_key,ap.agent_person_id,ap.display_alias,ap.full_name,ap.contact_email,ap.contact_phone,
           legacy.agent_legal_entity_key,legacy.agent_legal_entity_id,legacy.legal_name
    from portal_private.agent_persons ap
    left join lateral (
      select ale.id as agent_legal_entity_key,ale.agent_legal_entity_id,ale.legal_name
      from portal_private.agent_client_assignments aca
      join portal_private.agent_legal_entities ale on ale.id=aca.agent_legal_entity_key
      where aca.agent_person_key=ap.id
        and aca.agent_legal_entity_key is not null
        and ale.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
        and ale.authority_state not in ('REJECTED'::portal_private.authority_state_enum,'SUPERSEDED'::portal_private.authority_state_enum)
      order by (aca.status='ACTIVE'::portal_private.binding_status_enum) desc,aca.updated_at desc
      limit 1
    ) legacy on true
    where ap.lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum
      and ap.authority_state not in ('REJECTED'::portal_private.authority_state_enum,'SUPERSEDED'::portal_private.authority_state_enum)
    order by ap.agent_person_id
  `;
  return rows.map((r) => ({
    agentPersonKey: String(r.agent_person_key),
    agentPersonId: String(r.agent_person_id),
    displayAlias: String(r.display_alias || r.full_name || r.agent_person_id),
    fullName: r.full_name ? String(r.full_name) : null,
    contactEmail: r.contact_email ? String(r.contact_email) : null,
    contactPhone: r.contact_phone ? String(r.contact_phone) : null,
    legacyLegalEntity: r.agent_legal_entity_id ? {
      agentLegalEntityKey: String(r.agent_legal_entity_key),
      agentLegalEntityId: String(r.agent_legal_entity_id),
      legalName: String(r.legal_name)
    } : null
  }));
}

async function matchAgentIdentity(db, name, email, phone) {
  const identities = await agentIdentities(db);
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedPhone = String(phone || "").replace(/[^0-9+]/g, "");
  const byEmail = normalizedEmail
    ? identities.filter((p) => String(p.contactEmail || "").trim().toLowerCase() === normalizedEmail)
    : [];
  if (byEmail.length > 1) throw Object.assign(new Error("AGENT_IDENTITY_AMBIGUOUS"), { status: 409 });
  if (byEmail.length === 1) return byEmail[0];

  const normalizedName = normalizeName(name);
  const byName = identities.filter((p) =>
    [p.displayAlias, p.fullName].filter(Boolean).some((v) => normalizeName(v) === normalizedName)
  );
  if (byName.length > 1) throw Object.assign(new Error("AGENT_IDENTITY_AMBIGUOUS"), { status: 409 });
  if (byName.length === 1) {
    const candidate = byName[0];
    const existingEmail = String(candidate.contactEmail || "").trim().toLowerCase();
    const existingPhone = String(candidate.contactPhone || "").replace(/[^0-9+]/g, "");
    if ((existingEmail && normalizedEmail && existingEmail !== normalizedEmail) ||
        (existingPhone && normalizedPhone && existingPhone !== normalizedPhone)) {
      throw Object.assign(new Error("AGENT_IDENTITY_CONFLICT"), { status: 409 });
    }
    return candidate;
  }
  return null;
}

async function nextAgentPersonId(tx) {
  await tx`select pg_advisory_xact_lock(hashtext('portal_private.agent_person_identity_v2'))`;
  const year = String(new Date().getUTCFullYear());
  const prefix = `AGP-${year}-`;
  const rows = await tx`
    select agent_person_id
    from portal_private.agent_persons
    where agent_person_id like ${prefix + "%"}
  `;
  let max = 0;
  for (const row of rows) {
    const value = String(row.agent_person_id || "");
    const match = value.match(new RegExp("^AGP-" + year + "-([0-9]+)$"));
    if (match) max = Math.max(max, Number(match[1]) || 0);
  }
  return prefix + String(max + 1).padStart(3, "0");
}

async function resolveOrCreateAgentIdentity(tx, name, email, phone) {
  await tx`select pg_advisory_xact_lock(hashtext('portal_private.agent_identity_match_v2'))`;
  const existing = await matchAgentIdentity(tx, name, email, phone);
  if (existing) {
    await tx`
      update portal_private.agent_persons
      set full_name=coalesce(full_name,${name}),
          display_alias=coalesce(display_alias,${name}),
          contact_email=coalesce(contact_email,${email}),
          contact_phone=coalesce(contact_phone,${phone || null}),
          updated_at=now()
      where id=${existing.agentPersonKey}::uuid
    `;
    return { ...existing, created: false };
  }
  const agentPersonId = await nextAgentPersonId(tx);
  const rows = await tx`
    insert into portal_private.agent_persons(
      agent_person_id,full_name,display_alias,contact_email,contact_phone,
      source_system,source_version,source_timestamp,authority_state,lifecycle_state
    ) values(
      ${agentPersonId},${name},${name},${email},${phone || null},
      'ADMIN_PORTAL','AGENT_PERSON_IDENTITY_V2',now(),
      'CONFIRMED'::portal_private.authority_state_enum,
      'ACTIVE'::portal_private.lifecycle_state_enum
    )
    returning id as agent_person_key,agent_person_id,display_alias,full_name,contact_email,contact_phone
  `;
  const row = rows[0];
  return {
    agentPersonKey: String(row.agent_person_key),
    agentPersonId: String(row.agent_person_id),
    displayAlias: String(row.display_alias || row.full_name || row.agent_person_id),
    fullName: row.full_name ? String(row.full_name) : null,
    contactEmail: row.contact_email ? String(row.contact_email) : null,
    contactPhone: row.contact_phone ? String(row.contact_phone) : null,
    legacyLegalEntity: null,
    created: true
  };
}

async function assertAgentPortalAccessAvailable(tx, agentPersonKey) {
  const rows = await tx`
    select 1
    from portal_private.agent_user_bindings ub
    join portal_private.portal_users u on u.id=ub.user_id
    where ub.agent_person_key=${agentPersonKey}::uuid
      and ub.status='ACTIVE'::portal_private.binding_status_enum
      and ub.revoked_at is null
      and u.status='ACTIVE'::portal_private.portal_user_status_enum
      and exists(
        select 1 from portal_private.portal_user_roles r
        where r.user_id=u.id
          and r.role='AGENT'::portal_private.portal_role_enum
          and r.status='ACTIVE'::portal_private.binding_status_enum
          and r.revoked_at is null
      )
      and not exists(
        select 1 from portal_private.portal_user_roles ar
        where ar.user_id=u.id
          and ar.role='ADMIN'::portal_private.portal_role_enum
          and ar.status='ACTIVE'::portal_private.binding_status_enum
          and ar.revoked_at is null
      )
    limit 1
  `;
  if (rows.length) throw Object.assign(new Error("AGENT_PORTAL_USER_ALREADY_EXISTS"), { status: 409 });
}

async function assertLoginAvailable(login) {
  if ((await sql`select 1 from portal_private.portal_users where lower(login_name)=lower(${login}) limit 1`).length) throw Object.assign(new Error("LOGIN_ALREADY_EXISTS"), { status: 409 });
}

async function createAuthUser(email, password, login, name, extra = {}) {
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { rona_portal_login: login, rona_portal_display_name: name, ...extra } });
  if (error || !data?.user?.id) throw Object.assign(new Error("AUTH_USER_CREATE_FAILED"), { status: 502 });
  const authId = String(data.user.id);
  try {
    await assertPasswordPersisted(authId, password);
  } catch (e) {
    try { await service.auth.admin.deleteUser(authId); } catch (_) {}
    throw e;
  }
  return authId;
}

async function createClientUser(ctx, req, b) {
  const name = requiredText(b.name, "NAME", 200), login = requiredText(b.login, "LOGIN", 160), password = validatePassword(b.initialPassword);
  const contactEmail = String(b.email || "").trim().toLowerCase() || null;
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) throw Object.assign(new Error("INVALID_EMAIL"), {status:400});
  let email;
  try { email = contactEmail || await clientLoginAddress(login); } catch { throw Object.assign(new Error("INVALID_LOGIN"), {status:400}); }
  await assertLoginAvailable(login);
  const requested = Array.isArray(b.contractIds) ? [...new Set(b.contractIds.map(String).filter(Boolean))] : [];
  if (!requested.length) throw Object.assign(new Error("COMPANY_REQUIRED"), { status: 400 });
  const eligible = [], pending = [];
  for (const id of requested) {
    const ready = await bindingEligible(id);
    if (ready) eligible.push(ready);
    else {
      const candidate = await contractCandidate(id);
      if (!candidate) throw Object.assign(new Error("CONTRACT_CANDIDATE_NOT_FOUND"), { status: 404 });
      pending.push(candidate);
    }
  }
  const authId = await createAuthUser(email, password, login, name);
  try {
    return await sql.begin(async (tx) => {
      const userId = crypto.randomUUID();
      await tx`
        insert into portal_private.portal_users(id,auth_user_id,login_name,display_name,status,source_system,source_version,source_timestamp,authority_state,lifecycle_state,activated_at,last_auth_verified_at,must_change_password,password_change_required_at,password_changed_at)
        values(${userId}::uuid,${authId}::uuid,${login},${name},'ACTIVE'::portal_private.portal_user_status_enum,'ADMIN_PORTAL','ADMIN_EXCLUSIVE_CLIENT_V2',now(),'CONFIRMED'::portal_private.authority_state_enum,'ACTIVE'::portal_private.lifecycle_state_enum,now(),null,false,null,now())
      `;
      await tx`insert into portal_private.portal_user_roles(user_id,role,status,granted_by,reason) values(${userId}::uuid,'CLIENT'::portal_private.portal_role_enum,'ACTIVE'::portal_private.binding_status_enum,${ctx.user}::uuid,'Administrator created Client Portal account')`;
      for (const c of eligible) {
        await tx`
          insert into portal_private.client_user_bindings(user_id,client_key,contract_key,status,granted_by,reason,source_system,source_version,source_timestamp,authority_state,lifecycle_state,deal_scope_mode)
          values(${userId}::uuid,${c.client_key}::uuid,${c.contract_key}::uuid,'ACTIVE'::portal_private.binding_status_enum,${ctx.user}::uuid,${`Admin Portal: ${String(b.bindingRole || "Authorized representative")}`},'ADMIN_PORTAL','ADMIN_EXCLUSIVE_CLIENT_V2',now(),'CONFIRMED'::portal_private.authority_state_enum,'ACTIVE'::portal_private.lifecycle_state_enum,'ALL_CONTRACT_DEALS')
        `;
      }
      for (const c of pending) {
        await tx`
          insert into portal_private.client_user_bindings(user_id,client_key,contract_key,status,granted_by,reason,source_system,source_version,source_timestamp,authority_state,lifecycle_state,deal_scope_mode)
          values(${userId}::uuid,${c.client_key}::uuid,${c.contract_key}::uuid,'PENDING'::portal_private.binding_status_enum,${ctx.user}::uuid,'Admin Portal: account created before signed-contract confirmation; company data access remains fail-closed','ADMIN_PORTAL','ADMIN_EXCLUSIVE_CLIENT_V2',now(),'DRAFT'::portal_private.authority_state_enum,'ACTIVE'::portal_private.lifecycle_state_enum,'ALL_CONTRACT_DEALS')
        `;
      }
      await audit(tx, ctx, "CLIENT_PORTAL_USER_CREATED_BY_ADMIN", "PORTAL_USER", userId, req, {
        login, email:contactEmail, auth_identity_kind:contactEmail?"EMAIL":"INTERNAL_LOGIN", requested_contract_ids: requested, linked_contract_ids: eligible.map((x) => String(x.contract_id)), pending_contract_ids: pending.map((x) => String(x.contract_id)), password_admin_set: true, password_hash_verified: true, account_creation_independent_from_signed_pdf: true, pending_contract_access_fail_closed: true,
      });
      return { userId, linkedContractIds: eligible.map((x) => String(x.contract_id)), pendingContractIds: pending.map((x) => String(x.contract_id)) };
    });
  } catch (e) {
    try { await service.auth.admin.deleteUser(authId); } catch (_) {}
    throw e;
  }
}

async function createAgentUser(ctx, req, b, cardId = null) {
  const exact = cardId ? await agentCards.accessTarget(cardId) : null;
  if(exact)await agentCards.assertAccessAvailable(exact);
  const name = requiredText(exact ? exact.person_name : b.name, "NAME", 200),
        login = requiredText(b.login, "LOGIN", 160),
        email = requiredText(b.email, "EMAIL", 320).toLowerCase(),
        password = validatePassword(b.initialPassword),
        phone = String(b.phone || "").trim().slice(0, 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Object.assign(new Error("INVALID_EMAIL"), { status: 400 });
  await assertLoginAvailable(login);

  const authId = await createAuthUser(email, password, login, name);
  try {
    return await sql.begin(async (tx) => {
      let exactNow=null;
      if(cardId){await tx`select pg_advisory_xact_lock(hashtext('portal_private.agent_identity_match_v2'))`;exactNow=await agentCards.accessTarget(cardId,tx);await agentCards.assertAccessAvailable(exactNow,tx);if(exactNow.agent_person_key!==exact.agent_person_key||exactNow.agent_legal_entity_key!==exact.agent_legal_entity_key||exactNow.person_name!==exact.person_name)throw Object.assign(new Error('AGENT_CARD_CHANGED_RELOAD'),{status:409});}
      const identity = exactNow ? {agentPersonKey:exactNow.agent_person_key,agentPersonId:exactNow.agent_person_id,created:false} : await resolveOrCreateAgentIdentity(tx, name, email, phone);
      await assertAgentPortalAccessAvailable(tx, identity.agentPersonKey);

      const userId = crypto.randomUUID();
      await tx`
        insert into portal_private.portal_users(
          id,auth_user_id,login_name,display_name,status,source_system,source_version,source_timestamp,
          authority_state,lifecycle_state,activated_at,last_auth_verified_at,must_change_password,
          password_change_required_at,password_changed_at
        )
        values(
          ${userId}::uuid,${authId}::uuid,${login},${name},
          'ACTIVE'::portal_private.portal_user_status_enum,
          'ADMIN_PORTAL','AGENT_PERSON_IDENTITY_V2',now(),
          'CONFIRMED'::portal_private.authority_state_enum,
          'ACTIVE'::portal_private.lifecycle_state_enum,
          now(),null,false,null,now()
        )
      `;
      await tx`
        insert into portal_private.portal_user_roles(user_id,role,status,granted_by,reason)
        values(
          ${userId}::uuid,
          'AGENT'::portal_private.portal_role_enum,
          'ACTIVE'::portal_private.binding_status_enum,
          ${ctx.user}::uuid,
          'Administrator created Agent Portal identity'
        )
      `;
      await tx`
        insert into portal_private.agent_user_bindings(
          user_id,agent_person_key,agent_legal_entity_key,status,valid_from,granted_by,granted_at,reason,
          source_system,source_version,source_timestamp,authority_state,lifecycle_state
        )
        values(
          ${userId}::uuid,${identity.agentPersonKey}::uuid,${exactNow?.agent_legal_entity_key??null}::uuid,
          'ACTIVE'::portal_private.binding_status_enum,now(),${ctx.user}::uuid,now(),
          'Admin Portal: Agent Person identity access; company scope is assigned separately',
          'ADMIN_PORTAL','AGENT_PERSON_IDENTITY_V2',now(),
          'CONFIRMED'::portal_private.authority_state_enum,
          'ACTIVE'::portal_private.lifecycle_state_enum
        )
      `;
      await audit(tx, ctx, "AGENT_PORTAL_USER_CREATED_BY_ADMIN", "PORTAL_USER", userId, req, {
        login,
        email,
        agent_person_id: identity.agentPersonId,
        agent_identity_created: identity.created === true,
        ...(cardId?{agent_card_id:cardId,agent_legal_entity_id:exactNow?.agent_legal_entity_id??null}:{}),
        company_assignment_created: false,
        password_admin_set: true,
        password_hash_verified: true
      });
      return {
        userId,
        agentPersonId: identity.agentPersonId,
        agentIdentityCreated: identity.created === true,
        companyAssignmentsCreated: 0
      };
    });
  } catch (e) {
    try { await service.auth.admin.deleteUser(authId); } catch (_) {}
    throw e;
  }
}

async function createAccessUser(ctx, req) {
  const b = await jsonBody(req), role = String(b.role || "Клиент").trim();
  if (role === "Клиент" || role === "CLIENT") return createClientUser(ctx, req, b);
  if (role === "Агент" || role === "AGENT") return createAgentUser(ctx, req, b);
  throw Object.assign(new Error("UNSUPPORTED_PORTAL_ROLE"), { status: 400 });
}

async function setPassword(ctx, req, userId) {
  const user = await nonAdminUser(userId), b = await jsonBody(req), password = validatePassword(b.password);
  const { error } = await service.auth.admin.updateUserById(String(user.auth_user_id), { password });
  if (error) throw Object.assign(new Error("AUTH_PASSWORD_UPDATE_FAILED"), { status: 502 });
  await assertPasswordPersisted(String(user.auth_user_id), password);
  await sql.begin(async (tx) => {
    await tx`update portal_private.portal_users set must_change_password=false,password_change_required_at=null,password_changed_at=now(),updated_at=now() where id=${userId}::uuid`;
    await audit(tx, ctx, "PORTAL_USER_PASSWORD_SET_BY_ADMIN", "PORTAL_USER", userId, req, { password_admin_set: true, password_hash_verified: true });
  });
  return { userId, passwordUpdated: true, passwordHashVerified: true };
}

async function updateCardAgentAccess(ctx,req,cardId,userId,action){
  const b=await jsonBody(req);if(action==='password'){
    const password=validatePassword(b.password);await agentCards.accessUser(cardId,userId,'password');
    const user=await nonAdminUser(userId);const {error}=await service.auth.admin.updateUserById(String(user.auth_user_id),{password});
    if(error)throw Object.assign(new Error('AUTH_PASSWORD_UPDATE_FAILED'),{status:502});await assertPasswordPersisted(String(user.auth_user_id),password);
    await sql.begin(async tx=>{await agentCards.accessUser(cardId,userId,'password',tx);await tx`update portal_private.portal_users set must_change_password=false,password_change_required_at=null,password_changed_at=now(),updated_at=now() where id=${userId}::uuid`;await audit(tx,ctx,'PORTAL_USER_PASSWORD_SET_BY_ADMIN','PORTAL_USER',userId,req,{agent_card_id:cardId,password_admin_set:true,password_hash_verified:true});});return{userId,passwordUpdated:true,passwordHashVerified:true};
  }
  if(b.confirm!==true)throw Object.assign(new Error('AGENT_ACCESS_CONFIRMATION_REQUIRED'),{status:400});
  const status=action==='block'?'SUSPENDED':'ACTIVE';return await sql.begin(async tx=>{
    const user=await agentCards.accessUser(cardId,userId,action,tx);
    await tx`update portal_private.agent_user_bindings set status=${status}::portal_private.binding_status_enum,reason=${action==='block'?'Admin Portal: agent access suspended':'Admin Portal: agent access restored'},updated_at=now() where id=${user.binding_id}::uuid and user_id=${userId}::uuid`;
    await tx`update portal_private.portal_users set status=${status}::portal_private.portal_user_status_enum,lifecycle_state=${status}::portal_private.lifecycle_state_enum,suspended_at=case when ${action==='block'} then now() else null end,updated_at=now() where id=${userId}::uuid`;
    await audit(tx,ctx,action==='block'?'PORTAL_USER_BLOCKED_BY_ADMIN':'PORTAL_USER_UNBLOCKED_BY_ADMIN','PORTAL_USER',userId,req,{agent_card_id:cardId});return{userId,status};
  });
}

async function blockUser(ctx, req, userId) {
  await nonAdminUser(userId);
  await sql.begin(async (tx) => {
    await tx`update portal_private.client_user_bindings set status='SUSPENDED'::portal_private.binding_status_enum,reason='Admin Portal: user blocked',updated_at=now() where user_id=${userId}::uuid and status='ACTIVE'::portal_private.binding_status_enum and revoked_at is null`;
    await tx`update portal_private.agent_user_bindings set status='SUSPENDED'::portal_private.binding_status_enum,reason='Admin Portal: user blocked',updated_at=now() where user_id=${userId}::uuid and status='ACTIVE'::portal_private.binding_status_enum and revoked_at is null`;
    await tx`update portal_private.portal_users set status='SUSPENDED'::portal_private.portal_user_status_enum,lifecycle_state='SUSPENDED'::portal_private.lifecycle_state_enum,suspended_at=now(),updated_at=now() where id=${userId}::uuid`;
    await audit(tx, ctx, "PORTAL_USER_BLOCKED_BY_ADMIN", "PORTAL_USER", userId, req, {});
  });
  return { userId, status: "SUSPENDED" };
}

async function unblockUser(ctx, req, userId) {
  await nonAdminUser(userId);
  const pending = [];
  await sql.begin(async (tx) => {
    await tx`update portal_private.portal_users set status='ACTIVE'::portal_private.portal_user_status_enum,lifecycle_state='ACTIVE'::portal_private.lifecycle_state_enum,suspended_at=null,updated_at=now() where id=${userId}::uuid`;
    const suspended = await tx`select b.id,ct.contract_id from portal_private.client_user_bindings b join portal_private.contracts ct on ct.id=b.contract_key where b.user_id=${userId}::uuid and b.status='SUSPENDED'::portal_private.binding_status_enum and b.revoked_at is null`;
    for (const b of suspended) {
      const eligible = await bindingEligible(String(b.contract_id));
      if (eligible) await tx`update portal_private.client_user_bindings set status='ACTIVE'::portal_private.binding_status_enum,reason='Admin Portal: user unblocked',updated_at=now() where id=${b.id}::uuid`;
      else pending.push(String(b.contract_id));
    }
    await tx`update portal_private.agent_user_bindings set status='ACTIVE'::portal_private.binding_status_enum,reason='Admin Portal: user unblocked',updated_at=now() where user_id=${userId}::uuid and status='SUSPENDED'::portal_private.binding_status_enum and revoked_at is null`;
    await audit(tx, ctx, "PORTAL_USER_UNBLOCKED_BY_ADMIN", "PORTAL_USER", userId, req, { pending_contract_ids: pending });
  });
  return { userId, status: "ACTIVE", pendingContractIds: pending };
}

function authDeleteAlreadyGone(error) {
  const status = Number(error?.status || error?.statusCode || 0);
  const message = String(error?.message || error || "").toLowerCase();
  return status === 404 || message.includes("user not found") || message.includes("not found");
}

async function deleteUser(ctx, req, userId) {
  if (!UUID_RE.test(userId)) throw Object.assign(new Error("INVALID_USER_ID"), { status: 400 });
  if (userId === ctx.user) throw Object.assign(new Error("ADMIN_SELF_DELETE_DENIED"), { status: 409 });
  const body = await jsonBody(req);
  if (body.confirm !== true) throw Object.assign(new Error("DELETE_CONFIRMATION_REQUIRED"), { status: 400 });

  const snapshot = await sql.begin(async (tx) => {
    const rows = await tx`
      select id,auth_user_id,login_name,display_name,status::text,lifecycle_state::text
      from portal_private.portal_users
      where id=${userId}::uuid
      for update
    `;
    if (!rows.length) throw Object.assign(new Error("USER_NOT_FOUND"), { status: 404 });
    const user = rows[0];

    const adminRole = await tx`
      select 1
      from portal_private.portal_user_roles
      where user_id=${userId}::uuid
        and role='ADMIN'::portal_private.portal_role_enum
        and status='ACTIVE'::portal_private.binding_status_enum
        and revoked_at is null
      limit 1
    `;
    if (adminRole.length) throw Object.assign(new Error("USER_NOT_FOUND_OR_ADMIN_PROTECTED"), { status: 404 });

    const roleRows = await tx`
      select role::text
      from portal_private.portal_user_roles
      where user_id=${userId}::uuid
        and status='ACTIVE'::portal_private.binding_status_enum
        and revoked_at is null
      order by role::text
    `;
    const roles = roleRows.map((r) => String(r.role));

    await tx`
      update portal_private.portal_sessions_control
      set status='REVOKED'::portal_private.binding_status_enum,
          revoked_at=coalesce(revoked_at,now()),
          revoked_by=coalesce(revoked_by,${ctx.user}::uuid),
          reason='Admin Portal: user deleted',
          updated_at=now()
      where user_id=${userId}::uuid
        and status<>'REVOKED'::portal_private.binding_status_enum
    `;
    await tx`
      update portal_private.client_user_deal_grants
      set status='REVOKED'::portal_private.binding_status_enum,
          valid_to=coalesce(valid_to,now()),
          revoked_at=coalesce(revoked_at,now()),
          revoked_by=coalesce(revoked_by,${ctx.user}::uuid),
          reason='Admin Portal: user deleted',
          updated_at=now()
      where user_id=${userId}::uuid
        and status<>'REVOKED'::portal_private.binding_status_enum
    `;
    await tx`
      update portal_private.client_user_bindings
      set status='REVOKED'::portal_private.binding_status_enum,
          valid_to=coalesce(valid_to,now()),
          revoked_at=coalesce(revoked_at,now()),
          revoked_by=coalesce(revoked_by,${ctx.user}::uuid),
          reason='Admin Portal: user deleted',
          updated_at=now()
      where user_id=${userId}::uuid
        and status<>'REVOKED'::portal_private.binding_status_enum
    `;
    await tx`
      update portal_private.client_user_pending_company_bindings
      set status='REVOKED'::portal_private.binding_status_enum,
          revoked_at=coalesce(revoked_at,now()),
          revoked_by=coalesce(revoked_by,${ctx.user}::uuid),
          reason='Admin Portal: user deleted',
          updated_at=now()
      where user_id=${userId}::uuid
        and status<>'REVOKED'::portal_private.binding_status_enum
    `;
    await tx`
      update portal_private.agent_user_bindings
      set status='REVOKED'::portal_private.binding_status_enum,
          valid_to=coalesce(valid_to,now()),
          revoked_at=coalesce(revoked_at,now()),
          revoked_by=coalesce(revoked_by,${ctx.user}::uuid),
          reason='Admin Portal: user deleted',
          updated_at=now()
      where user_id=${userId}::uuid
        and status<>'REVOKED'::portal_private.binding_status_enum
    `;
    await tx`
      update portal_private.portal_user_roles
      set status='REVOKED'::portal_private.binding_status_enum,
          revoked_at=coalesce(revoked_at,now()),
          revoked_by=coalesce(revoked_by,${ctx.user}::uuid),
          reason='Admin Portal: user deleted',
          updated_at=now()
      where user_id=${userId}::uuid
        and status<>'REVOKED'::portal_private.binding_status_enum
    `;
    await tx`
      update portal_private.portal_users
      set status='REVOKED'::portal_private.portal_user_status_enum,
          lifecycle_state='ARCHIVED'::portal_private.lifecycle_state_enum,
          revoked_at=coalesce(revoked_at,now()),
          suspended_at=coalesce(suspended_at,now()),
          updated_at=now()
      where id=${userId}::uuid
    `;

    return {
      userId,
      authUserId: user.auth_user_id ? String(user.auth_user_id) : null,
      login: user.login_name ? String(user.login_name) : null,
      displayName: String(user.display_name || ""),
      roles,
    };
  });

  if (snapshot.authUserId) {
    await sql.begin(async (tx) => {
      await tx`
        update portal_private.portal_users
        set auth_user_id=null,
            updated_at=now()
        where id=${userId}::uuid
      `;
    });

    const { error } = await service.auth.admin.deleteUser(snapshot.authUserId);
    if (error && !authDeleteAlreadyGone(error)) {
      await sql.begin(async (tx) => {
        await tx`
          update portal_private.portal_users
          set auth_user_id=${snapshot.authUserId}::uuid,
              updated_at=now()
          where id=${userId}::uuid
        `;
        await audit(tx, ctx, "PORTAL_USER_DELETE_AUTH_FAILED_BY_ADMIN", "PORTAL_USER", userId, req, {
          login: snapshot.login,
          display_name: snapshot.displayName,
          roles: snapshot.roles,
          auth_user_deleted: false,
          auth_link_restored: true,
        });
      });
      throw Object.assign(new Error("AUTH_USER_DELETE_FAILED"), { status: 502 });
    }
  }

  await sql.begin(async (tx) => {
    await tx`
      update portal_private.portal_users
      set login_name=null,
          display_name='Удалённый пользователь',
          status='ARCHIVED'::portal_private.portal_user_status_enum,
          lifecycle_state='ARCHIVED'::portal_private.lifecycle_state_enum,
          revoked_at=coalesce(revoked_at,now()),
          must_change_password=false,
          password_change_required_at=null,
          updated_at=now()
      where id=${userId}::uuid
    `;
    await audit(tx, ctx, "PORTAL_USER_DELETED_BY_ADMIN", "PORTAL_USER", userId, req, {
      login: snapshot.login,
      display_name: snapshot.displayName,
      roles: snapshot.roles,
      auth_user_deleted: true,
      credentials_deleted: true,
      audit_tombstone_retained: true,
    });
  });

  const check = await sql`
    select
      u.id,
      u.auth_user_id,
      u.login_name,
      u.status::text,
      u.lifecycle_state::text,
      exists(
        select 1 from portal_private.portal_user_roles r
        where r.user_id=u.id and r.status='ACTIVE'::portal_private.binding_status_enum and r.revoked_at is null
      ) as active_role,
      exists(
        select 1 from portal_private.client_user_bindings b
        where b.user_id=u.id and b.status='ACTIVE'::portal_private.binding_status_enum and b.revoked_at is null
      ) as active_client_binding,
      exists(
        select 1 from portal_private.agent_user_bindings b
        where b.user_id=u.id and b.status='ACTIVE'::portal_private.binding_status_enum and b.revoked_at is null
      ) as active_agent_binding
    from portal_private.portal_users u
    where u.id=${userId}::uuid
    limit 1
  `;
  const state = check[0];
  if (!state || state.auth_user_id || state.login_name || state.status !== "ARCHIVED" || state.lifecycle_state !== "ARCHIVED" || state.active_role || state.active_client_binding || state.active_agent_binding) {
    throw Object.assign(new Error("USER_DELETE_POSTCONDITION_FAILED"), { status: 500 });
  }

  return {
    userId,
    deleted: true,
    credentialsDeleted: true,
    accessDeleted: true,
    auditTombstoneRetained: true,
  };
}

function forwardedHeaders(req) {
  const headers = new Headers();
  for (const name of ["authorization","content-type","accept","x-request-id","x-correlation-id","x-idempotency-key","x-current-document-id"]) {
    const v = req.headers.get(name);
    if (v) headers.set(name, v);
  }
  return headers;
}

async function forwardTo(req, base, path) {
  const url = new URL(req.url), init = { method: req.method, headers: forwardedHeaders(req) };
  if (!["GET","HEAD"].includes(req.method)) init.body = await req.clone().arrayBuffer();
  return fetch(`${base}${path}${url.search}`, init);
}

async function forwardLegacy(req, path) { return forwardTo(req, LEGACY_AUTHORITY, path); }
async function forwardContractActivation(req, path) {
  const response = await forwardTo(req, CONTRACT_ACTIVATION, path);
  const contentType = String(response.headers.get("content-type") || "").toLowerCase();

  if (contentType.includes("application/json")) {
    return response;
  }

  return send(response.status >= 400 && response.status < 600 ? response.status : 502, {
    ok: false,
    code: "CONTRACT_ACTIVATION_UPSTREAM_ERROR"
  });
}

async function bootstrap(req) {
  const upstream = await forwardLegacy(req, "/bootstrap"), body = await upstream.json().catch(() => ({}));
  if (!upstream.ok || body?.ok === false) throw Object.assign(new Error(String(body?.code || "LEGACY_BOOTSTRAP_FAILED")), { status: upstream.status || 502 });
  const data = body.data || {}, identities = await agentIdentities();
  data.accessUsers = await accessSnapshot();
  data.adminControlPlane = {
    mode: "ADMIN_EXCLUSIVE",
    passwordOwner: "ADMINISTRATOR",
    accountCreationIndependentFromContract: true,
    accountCreationIndependentFromSignedPdfGate: true,
    pendingContractAccessFailClosed: true,
    adminUploadActivatesContractAndPendingBindings: true,
    clientContractDownloadArchitecture: "CURRENT_CONFIRMED_PRIVATE_OBJECT_SHORT_LIVED_URL",
    agentIdentityModel: "AGENT_PERSON_INDEPENDENT_FROM_COMPANY_ASSIGNMENT_V2",
    agents: identities.map((p) => ({ agentPersonId: p.agentPersonId, displayAlias: p.displayAlias })),
  };
  return { ok: true, data };
}

const adminEntityControl=createAdminEntityControl({sql,service,audit,jsonBody});
const agentCards=createAgentCardService({sql,service,audit,nextAgentPersonId});

Deno.serve(async (req) => {
  if (!["GET","POST"].includes(req.method)) return send(405, { ok: false, code: "METHOD_NOT_ALLOWED" });
  const ctx = await adminContext(req);
  if (!ctx) return send(403, { ok: false, code: "ADMIN_SESSION_REQUIRED" });
  const path = pathOf(req);
  try {
    if(path==="/prices/lpg-market-reference"){
      if(req.method!=="GET")return send(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
      if(ctx.email!=="office_kg@ronaoil.com"||ctx.portalIdentity!=="OWNER_ADMIN")return send(403,{ok:false,code:"OWNER_REQUIRED"});
      if(new URL(req.url).search)return send(400,{ok:false,code:"INVALID_LPG_REFERENCE_SCOPE"});
      try{
        const rows=await sql`with a as (select portal_private.formula_price_draft_owner_v1(${ctx.user}::uuid,${ctx.auth}::uuid,${ctx.sid}::uuid) allowed) select allowed,case when allowed then portal_private.lpg_market_reference_current_v1() end data,case when allowed then (select version from public.rona_admin_operations_invalidation_v1 where domain='LPG_REFERENCE_PUBLICATIONS') end reference_version from a`;
        if(rows.length!==1||rows[0].allowed!==true)return send(403,{ok:false,code:"OWNER_REQUIRED"});
        if(!validLpgReferenceDto(rows[0].data))return send(404,{ok:false,code:"LPG_REFERENCE_UNAVAILABLE"});
        const referenceVersion=Number(rows[0].reference_version);if(!Number.isSafeInteger(referenceVersion)||referenceVersion<1)return send(503,{ok:false,code:'LPG_REFERENCE_UNAVAILABLE'});
        return send(200,{ok:true,data:rows[0].data,referenceVersion});
      }catch{return send(503,{ok:false,code:"LPG_REFERENCE_UNAVAILABLE"});}
    }
    if(path==="/prices/versions"){
      if(req.method!=="GET")return send(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
      if(ctx.email!=="office_kg@ronaoil.com"||ctx.portalIdentity!=="OWNER_ADMIN")return send(403,{ok:false,code:"OWNER_REQUIRED"});
      if(new URL(req.url).search)return send(400,{ok:false,code:"INVALID_PRICE_VERSION_SCOPE"});
      try{
        const rows=await sql`with a as (select portal_private.formula_price_draft_owner_v1(${ctx.user}::uuid,${ctx.auth}::uuid,${ctx.sid}::uuid) as allowed) select allowed,case when allowed then (select jsonb_agg(jsonb_build_object('domain',domain,'version',version::text,'updatedAt',updated_at) order by domain) from public.rona_admin_operations_invalidation_v1 where domain in ('PRICES','PRICE_PUBLICATIONS')) end as markers from a`;
        if(rows.length!==1||rows[0].allowed!==true)return send(403,{ok:false,code:"OWNER_REQUIRED"});
        const m=rows[0].markers;if(!Array.isArray(m)||m.length!==2)return send(503,{ok:false,code:"PRICE_VERSIONS_UNAVAILABLE"});
        const out:Record<string,{version:number,updatedAt:string}>={};
        for(const r of m){const k=r.domain==='PRICES'?'prices':r.domain==='PRICE_PUBLICATIONS'?'publications':null,v=Number(r.version);
          if(!k||out[k]||typeof r.version!=='string'||!(/^[1-9][0-9]*$/).test(r.version)||!Number.isSafeInteger(v)||v<1||typeof r.updatedAt!=='string'||!Number.isFinite(Date.parse(r.updatedAt)))return send(503,{ok:false,code:"PRICE_VERSIONS_UNAVAILABLE"});
          out[k]={version:v,updatedAt:r.updatedAt};}
        if(!out.prices||!out.publications)return send(503,{ok:false,code:"PRICE_VERSIONS_UNAVAILABLE"});
        return send(200,{ok:true,data:{source:'FORMULA_PRICE_VERSIONS_V1',prices:out.prices,publications:out.publications}});
      }catch{return send(503,{ok:false,code:"PRICE_VERSIONS_UNAVAILABLE"});}
    }
    if(path==="/prices/publication-preview"||path==="/prices/publish"){
      const preview=path.endsWith("publication-preview");
      if(req.method!==(preview?"GET":"POST"))return send(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
      if(ctx.email!=="office_kg@ronaoil.com"||ctx.portalIdentity!=="OWNER_ADMIN")return send(403,{ok:false,code:"OWNER_REQUIRED"});
      if(new URL(req.url).search)return send(400,{ok:false,code:"INVALID_PRICE_PUBLICATION"});
      const b=preview?null:await jsonBody(req);
      if(!preview&&(!b||Object.keys(b).length!==3||b.confirm!==true||typeof b.fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(b.fingerprint)||JSON.stringify(b.audience)!=='["CLIENT","AGENT"]'))return send(400,{ok:false,code:"INVALID_PRICE_PUBLICATION"});
      try{
        const rows=preview?await sql`select portal_private.formula_price_publication_preview_v1(${ctx.user}::uuid,${ctx.auth}::uuid,${ctx.sid}::uuid) as data`:
          await sql`select portal_private.formula_price_publish_v1(${b.fingerprint},${b.confirm},array['CLIENT','AGENT']::text[],${ctx.user}::uuid,${ctx.auth}::uuid,${ctx.sid}::uuid) as data`;
        if(rows.length!==1||rows[0].data?.source!==(preview?"FORMULA_PRICE_PUBLICATION_PREVIEW_V1":"FORMULA_PRICE_PUBLICATION_V1"))return send(503,{ok:false,code:"PRICE_PUBLICATION_UNAVAILABLE"});
        return send(200,{ok:true,data:rows[0].data});
      }catch(e){const code=String(e instanceof Error?e.message:e);
        if(code.includes("OWNER_REQUIRED"))return send(403,{ok:false,code:"OWNER_REQUIRED"});
        if(code.includes("PRICE_PUBLICATION_CHANGED"))return send(409,{ok:false,code:"PRICE_PUBLICATION_CHANGED"});
        if(code.includes("INVALID_PRICE_PUBLICATION"))return send(400,{ok:false,code:"INVALID_PRICE_PUBLICATION"});
        return send(503,{ok:false,code:"PRICE_PUBLICATION_UNAVAILABLE"});}
    }
    if(path.startsWith("/prices/quality-passport/")){
      if(req.method!=="GET")return send(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
      if(ctx.email!=="office_kg@ronaoil.com"||ctx.portalIdentity!=="OWNER_ADMIN")return send(403,{ok:false,code:"OWNER_REQUIRED"});
      const draftId=path.slice("/prices/quality-passport/".length);
      if(!UUID_RE.test(draftId)||new URL(req.url).search)return send(400,{ok:false,code:"INVALID_QUALITY_PASSPORT_SCOPE"});
      try{
        const rows=await sql`select portal_private.formula_price_passport_read_v1(${draftId}::uuid,${ctx.user}::uuid,${ctx.auth}::uuid,${ctx.sid}::uuid) as data`;
        const d=rows.length===1?rows[0].data:null;
        if(!d||typeof d.bytes64!=="string"||!Number.isInteger(d.expectedBytes)||d.expectedBytes<5||d.expectedBytes>16777216||!/^[a-f0-9]{64}$/.test(d.sha256))return send(503,{ok:false,code:"QUALITY_PASSPORT_UNAVAILABLE"});
        const bytes=Uint8Array.from(atob(d.bytes64.replace(/\s/g,"")),ch=>ch.charCodeAt(0));
        const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
        if(bytes.length!==d.expectedBytes||digest!==d.sha256||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")return send(409,{ok:false,code:"QUALITY_PASSPORT_CHECKSUM_MISMATCH"});
        const name=String(d.filename||"quality-passport.pdf").replace(/[\r\n\u0000-\u001f\u007f/\\]/g,"_").slice(0,220);
        const fallback=name.replace(/[^A-Za-z0-9._-]/g,"_")||"quality-passport.pdf";
        return new Response(bytes,{status:200,headers:{"content-type":"application/pdf","content-disposition":'inline; filename="'+fallback+'"; filename*=UTF-8\'\''+encodeURIComponent(name),"cache-control":"private,no-store","x-content-type-options":"nosniff","x-rona-pdf-sha256":digest}});
      }catch(e){
        const code=String(e instanceof Error?e.message:e);
        if(code.includes("OWNER_REQUIRED"))return send(403,{ok:false,code:"OWNER_REQUIRED"});
        if(code.includes("QUALITY_PASSPORT_NOT_CURRENT")||code.includes("QUALITY_PASSPORT_NOT_READY"))return send(409,{ok:false,code:"QUALITY_PASSPORT_NOT_CURRENT"});
        return send(503,{ok:false,code:"QUALITY_PASSPORT_UNAVAILABLE"});
      }
    }
    if(path==="/prices/formula-monitor"){
      if(req.method!=="GET")return send(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
      if(ctx.email!=="office_kg@ronaoil.com"||ctx.portalIdentity!=="OWNER_ADMIN")return send(403,{ok:false,code:"OWNER_REQUIRED"});
      try{
        const rows=await sql`select portal_private.formula_price_monitor_v1(${ctx.user}::uuid,${ctx.auth}::uuid,${ctx.sid}::uuid) as data`;
        if(rows.length!==1||rows[0].data?.source!=="FORMULA_DRAFT_MONITOR_V1"||!Array.isArray(rows[0].data.items)||!rows[0].data.monitors)
          return send(503,{ok:false,code:"FORMULA_PRICE_MONITOR_UNAVAILABLE"});
        return send(200,{ok:true,data:rows[0].data});
      }catch(e){
        if(String(e instanceof Error?e.message:e).includes("OWNER_REQUIRED"))return send(403,{ok:false,code:"OWNER_REQUIRED"});
        return send(503,{ok:false,code:"FORMULA_PRICE_MONITOR_UNAVAILABLE"});
      }
    }
    if(path==="/prices/formula-drafts"){
      if(req.method!=="GET")return send(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
      if(ctx.email!=="office_kg@ronaoil.com"||ctx.portalIdentity!=="OWNER_ADMIN")return send(403,{ok:false,code:"OWNER_REQUIRED"});
      try{
        const rows=await sql`select portal_private.formula_price_draft_list_v1(${ctx.user}::uuid,${ctx.auth}::uuid,${ctx.sid}::uuid) as data`;
        if(rows.length!==1||rows[0].data?.source!=="FORMULA_DRAFT_V1"||!Array.isArray(rows[0].data.items))
          return send(503,{ok:false,code:"FORMULA_PRICE_DRAFTS_UNAVAILABLE"});
        return send(200,{ok:true,data:rows[0].data});
      }catch(e){
        if(String(e instanceof Error?e.message:e).includes("OWNER_REQUIRED"))return send(403,{ok:false,code:"OWNER_REQUIRED"});
        return send(503,{ok:false,code:"FORMULA_PRICE_DRAFTS_UNAVAILABLE"});
      }
    }
    if(path==="/companies/risk-monitor/manual-suspend"){
      if(req.method!=="POST")return send(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
      if(ctx.email!=="office_kg@ronaoil.com"||ctx.portalIdentity!=="OWNER_ADMIN")return send(403,{ok:false,code:"OWNER_REQUIRED"});
      const b=await jsonBody(req);
      if(b.confirm!==true||!["client","agent"].includes(b.kind)||typeof b.id!=="string"||!b.id.trim()||b.id.length>200||
         typeof b.issueFingerprint!=="string"||!/^[a-f0-9]{64}$/.test(b.issueFingerprint)||Object.keys(b).length!==4)
        return send(400,{ok:false,code:"INVALID_RISK_ACCEPTANCE"});
      try{const rows=await sql`select portal_private.risk_monitor_manual_suspend_v8(${b.kind},${b.id},${b.issueFingerprint},${ctx.user}::uuid,${ctx.auth}::uuid,${ctx.sid}::uuid) as data`;
        if(rows.length!==1||!rows[0].data?.ok)return send(503,{ok:false,code:"RISK_ACCEPTANCE_UNAVAILABLE"});
        return send(200,{ok:true,data:rows[0].data});
      }catch(e){const code=String(e instanceof Error?e.message:e);
        if(code.includes("OWNER_REQUIRED"))return send(403,{ok:false,code:"OWNER_REQUIRED"});
        if(code.includes("RISK_ACCEPTANCE_CHANGED"))return send(409,{ok:false,code:"RISK_ACCEPTANCE_CHANGED"});
        return send(503,{ok:false,code:"RISK_ACCEPTANCE_UNAVAILABLE"});}
    }
    if(path==="/companies/risk-monitor/suspend"||path==="/companies/risk-monitor/resume"){
      if(req.method!=="POST")return send(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
      if(ctx.email!=="office_kg@ronaoil.com"||ctx.portalIdentity!=="OWNER_ADMIN")return send(403,{ok:false,code:"OWNER_REQUIRED"});
      const b=await jsonBody(req),decision=path.endsWith("/suspend")?"SUSPENDED":"RESUMED";
      if(b.confirm!==true||!["client","agent"].includes(b.kind)||typeof b.id!=="string"||!b.id.trim()||b.id.length>200||
         typeof b.issueFingerprint!=="string"||!/^[a-f0-9]{64}$/.test(b.issueFingerprint)||Object.keys(b).length!==4)
        return send(400,{ok:false,code:"INVALID_RISK_ACCEPTANCE"});
      try{const rows=await sql`select portal_private.risk_monitor_suspend_v5(${b.kind},${b.id},${b.issueFingerprint},${decision},${ctx.user}::uuid,${ctx.auth}::uuid,${ctx.sid}::uuid) as data`;
        if(rows.length!==1||!rows[0].data?.ok)return send(503,{ok:false,code:"RISK_ACCEPTANCE_UNAVAILABLE"});
        return send(200,{ok:true,data:rows[0].data});
      }catch(e){const code=String(e instanceof Error?e.message:e);
        if(code.includes("OWNER_REQUIRED"))return send(403,{ok:false,code:"OWNER_REQUIRED"});
        if(code.includes("RISK_ACCEPTANCE_CHANGED"))return send(409,{ok:false,code:"RISK_ACCEPTANCE_CHANGED"});
        return send(503,{ok:false,code:"RISK_ACCEPTANCE_UNAVAILABLE"});}
    }
    if(path==="/companies/risk-monitor/accept"){
      if(req.method!=="POST")return send(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
      if(ctx.email!=="office_kg@ronaoil.com"||ctx.portalIdentity!=="OWNER_ADMIN")return send(403,{ok:false,code:"OWNER_REQUIRED"});
      const b=await jsonBody(req);
      if(b.confirm!==true||!["client","agent"].includes(b.kind)||typeof b.id!=="string"||!b.id.trim()||b.id.length>200||
         typeof b.issueFingerprint!=="string"||!/^[a-f0-9]{64}$/.test(b.issueFingerprint)||Object.keys(b).length!==4)
        return send(400,{ok:false,code:"INVALID_RISK_ACCEPTANCE"});
      try{const rows=await sql`select portal_private.risk_monitor_accept_v5(${b.kind},${b.id},${b.issueFingerprint},${ctx.user}::uuid,${ctx.auth}::uuid,${ctx.sid}::uuid) as data`;
        if(rows.length!==1||!rows[0].data?.ok)return send(503,{ok:false,code:"RISK_ACCEPTANCE_UNAVAILABLE"});
        return send(200,{ok:true,data:rows[0].data});
      }catch(e){const code=String(e instanceof Error?e.message:e);
        if(code.includes("OWNER_REQUIRED"))return send(403,{ok:false,code:"OWNER_REQUIRED"});
        if(code.includes("RISK_ACCEPTANCE_CHANGED"))return send(409,{ok:false,code:"RISK_ACCEPTANCE_CHANGED"});
        return send(503,{ok:false,code:"RISK_ACCEPTANCE_UNAVAILABLE"});}
    }
    if(path==="/companies/risk-monitor"){
      if(req.method!=="GET")return send(405,{ok:false,code:"METHOD_NOT_ALLOWED"});
      // Same verified owner identity as the pinned owner-auth fallback; role alone is insufficient.
      if(ctx.email!=="office_kg@ronaoil.com"||ctx.portalIdentity!=="OWNER_ADMIN")return send(403,{ok:false,code:"OWNER_REQUIRED"});
      try{const rows=await sql`select portal_private.risk_monitor_projection_v5() as data`;
        if(rows.length!==1||!rows[0].data)return send(503,{ok:false,code:"RISK_MONITOR_UNAVAILABLE"});
        return send(200,{ok:true,data:rows[0].data});
      }catch{return send(503,{ok:false,code:"RISK_MONITOR_UNAVAILABLE"});}
    }
    if(path==="/agents/cards"||/^\/agents\/cards\//.test(path)){
      try {
        if(path==="/agents/cards"&&req.method==="GET")return send(200,{ok:true,data:{agents:await agentCards.register()}});
        if(path==="/agents/cards"&&req.method==="POST")return send(201,{ok:true,data:await agentCards.create(ctx,req)});
        const agentProfile=path.match(/^\/agents\/cards\/([0-9a-f-]+)\/profile$/i);
        if(agentProfile&&req.method==="POST")return send(200,{ok:true,data:await agentCards.updateProfile(ctx,req,agentProfile[1])});
        const agentAccessCreate=path.match(/^\/agents\/cards\/([0-9a-f-]+)\/access\/create$/i);
        if(agentAccessCreate&&req.method==="POST"){const b=await jsonBody(req);if(b.confirm!==true)return send(400,{ok:false,code:'AGENT_ACCESS_CONFIRMATION_REQUIRED'});return send(201,{ok:true,data:await createAgentUser(ctx,req,b,agentAccessCreate[1])});}
        const agentAccessAction=path.match(/^\/agents\/cards\/([0-9a-f-]+)\/access\/([0-9a-f-]+)\/(password|block|unblock)$/i);
        if(agentAccessAction&&req.method==="POST")return send(200,{ok:true,data:await updateCardAgentAccess(ctx,req,agentAccessAction[1],agentAccessAction[2],agentAccessAction[3].toLowerCase())});
        const agentLogo=path.match(/^\/agents\/cards\/([0-9a-f-]+)\/logo$/i);
        if(agentLogo&&req.method==="GET")return await agentCards.logo(ctx,req,agentLogo[1]);
        if(agentLogo&&req.method==="POST")return send(200,{ok:true,data:await agentCards.logo(ctx,req,agentLogo[1])});
        const agentDownload=path.match(/^\/agents\/cards\/([0-9a-f-]+)\/contract$/i);
        if(agentDownload&&req.method==="GET")return await agentCards.download(ctx,req,agentDownload[1]);
        return send(404,{ok:false,code:"AGENT_CARD_ROUTE_NOT_FOUND"});
      }catch(e){const status=Number(e?.status)||500;return send(status>=400&&status<500?status:500,{ok:false,code:status>=400&&status<500?String(e?.message||"INVALID_AGENT_CARD"):"AGENT_CARD_SERVER_ERROR"});}
    }
    const targetMatch=path.match(/^\/impersonation\/targets\/(company|agent)\/([^/]+)$/i);
    if(targetMatch&&req.method==="GET")return send(200,{ok:true,data:await adminEntityControl.targets(targetMatch[1].toUpperCase()==="COMPANY"?"COMPANY":"AGENT",decodeURIComponent(targetMatch[2]))});
    if(path==="/impersonation/start"&&req.method==="POST")return send(200,{ok:true,data:await adminEntityControl.start(ctx,req)});
    if(path==="/impersonation/resolve"&&req.method==="GET")return send(200,{ok:true,data:await adminEntityControl.resolve(ctx,req)});
    if(path==="/impersonation/end"&&req.method==="POST")return send(200,{ok:true,data:await adminEntityControl.end(ctx,req)});
    const retirementMatch=path.match(/^\/retirement\/(company|agent)\/([^/]+)\/(preview|execute)$/i);
    if(retirementMatch&&req.method==="POST"){
      const kind=retirementMatch[1].toUpperCase()==="COMPANY"?"COMPANY":"AGENT";
      const entityId=decodeURIComponent(retirementMatch[2]);
      const data=retirementMatch[3].toLowerCase()==="preview"
        ?await adminEntityControl.preview(ctx,req,kind,entityId)
        :await adminEntityControl.execute(ctx,req,kind,entityId);
      return send(200,{ok:true,data});
    }
    if (path === "/bootstrap" && req.method === "GET") return send(200, await bootstrap(req));
    if ((path === "/agent-readiness" || path === "/readiness") && req.method === "GET") {
      const identities = await agentIdentities();
      return send(200, { ok: true, data: { matrixReady: true, mode: "AGENT_PERSON_IDENTITY_V2", agents: identities.map((p) => ({ agentPersonId: p.agentPersonId, displayAlias: p.displayAlias })) } });
    }
    if (path === "/access/users" && req.method === "POST") return send(201, { ok: true, ...(await createAccessUser(ctx, req)) });
    const pw = path.match(/^\/access\/users\/([0-9a-f-]+)\/password$/i);
    if (pw && req.method === "POST") return send(200, { ok: true, ...(await setPassword(ctx, req, pw[1])) });
    const block = path.match(/^\/access\/users\/([0-9a-f-]+)\/block$/i);
    if (block && req.method === "POST") return send(200, { ok: true, ...(await blockUser(ctx, req, block[1])) });
    const unblock = path.match(/^\/access\/users\/([0-9a-f-]+)\/unblock$/i);
    if (unblock && req.method === "POST") return send(200, { ok: true, ...(await unblockUser(ctx, req, unblock[1])) });
    const remove = path.match(/^\/access\/users\/([0-9a-f-]+)\/delete$/i);
    if (remove && req.method === "POST") return send(200, { ok: true, ...(await deleteUser(ctx, req, remove[1])) });
    if (/^\/contracts\/[^/]+\/signed-document\/attach$/.test(path) && req.method === "POST") return await forwardContractActivation(req, path);
    if (/^\/contracts\//.test(path) || /^\/documents\//.test(path) || /^\/access\/users\/[0-9a-f-]+\/contracts/.test(path)) return await forwardLegacy(req, path);
    return send(404, { ok: false, code: "ROUTE_NOT_FOUND" });
  } catch (e) {
    console.error("rona-admin-control-plane error", e);
    const status = Number(e?.status || 500);
    return send(status >= 400 && status < 600 ? status : 500, { ok: false, code: String(e?.message || "SERVER_ERROR") });
  }
});
