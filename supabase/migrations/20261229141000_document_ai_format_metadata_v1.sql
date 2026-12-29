-- Recognized metadata only: DOCX/XLSX may contain a contract number.
-- Signed-contract authority is unchanged and remains PDF-only.
-- Agent website is a public contact suggestion; no IAM or entity write.
begin;
create or replace function portal_private.document_ai_finish_v1(p_id uuid,p_token uuid,p_status text,p_result jsonb)
 returns boolean language plpgsql security invoker set search_path=pg_catalog,portal_private as $$
declare r portal_private.document_ai_requests_v1%rowtype;
 k text; v jsonb; candidate jsonb; allowed text[]; maxlen integer;
begin
 select * into r from portal_private.document_ai_requests_v1 where id=p_id and lease_token=p_token and status='PROCESSING' and expires_at>now() and lease_until>now() for update;
 if not found then return false; end if;
 if p_status not in ('COMPLETE','FAILED') or p_result is null or jsonb_typeof(p_result)<>'object' or octet_length(p_result::text)>48000 then raise exception 'INVALID_AI_RESULT'; end if;
 if p_status='FAILED' then
   if p_result->>'error' not in ('AI_UNREADABLE','AI_UNAVAILABLE','AI_INVALID_SOURCE','AI_TIMEOUT','AI_UNSUPPORTED') or p_result->>'error' is null or exists(select 1 from jsonb_object_keys(p_result) k(key) where key<>'error') then raise exception 'INVALID_AI_RESULT'; end if;
 else
  if exists(select 1 from jsonb_object_keys(p_result) k(key) where key not in ('fields','conflicts','contractNumber','contractNumberConflict','kit','failures','partyKind')) then raise exception 'INVALID_AI_RESULT'; end if;
  if coalesce(jsonb_typeof(p_result->'fields'),'')<>'object' or coalesce(jsonb_typeof(p_result->'conflicts'),'')<>'object' or coalesce(jsonb_typeof(p_result->'contractNumberConflict'),'')<>'boolean' or coalesce(jsonb_typeof(p_result->'contractNumber'),'') not in ('null','object') then raise exception 'INVALID_AI_RESULT'; end if;
  if coalesce(p_result->'kit','[]'::jsonb)<>'[]'::jsonb or coalesce(p_result->'failures','[]'::jsonb)<>'[]'::jsonb then raise exception 'INVALID_AI_RESULT'; end if;
  if p_result?'partyKind' and (r.kind<>'agent' or coalesce(p_result->>'partyKind','') not in ('LEGAL_ENTITY','INDIVIDUAL')) then raise exception 'INVALID_AI_RESULT'; end if;
  allowed=case when r.kind='agent' then array['name','country','registration','tax','address','representative','phone','email','bank','account','bic','website'] else array['legalName','shortName','registrationCountry','registrationIdentifier','taxIdentifier','registeredAddress','director','phone','email','bank','account','bik','website'] end;
  for k,v in select key,value from jsonb_each(p_result->'fields') loop
   maxlen=case when k in ('country','registrationCountry','tax','taxIdentifier') then 80 when k='registrationIdentifier' then 100 when k in ('registration','account','phone','bic','bik') then 120 when k in ('address','registeredAddress','website') then 500 else 320 end;
   if not k=any(allowed) or (p_result->'conflicts')?k or not portal_private.document_ai_candidate_valid_v1(p_id,v,maxlen) then raise exception 'INVALID_AI_RESULT'; end if;
  end loop;
  for k,v in select key,value from jsonb_each(p_result->'conflicts') loop
   maxlen=case when k in ('country','registrationCountry','tax','taxIdentifier') then 80 when k='registrationIdentifier' then 100 when k in ('registration','account','phone','bic','bik') then 120 when k in ('address','registeredAddress','website') then 500 else 320 end;
   if not k=any(allowed) or jsonb_typeof(v)<>'array' then raise exception 'INVALID_AI_RESULT'; end if;
   if jsonb_array_length(v) not between 2 and 5 then raise exception 'INVALID_AI_RESULT'; end if;
   for candidate in select value from jsonb_array_elements(v) loop
    if not portal_private.document_ai_candidate_valid_v1(p_id,candidate,maxlen) then raise exception 'INVALID_AI_RESULT'; end if;
   end loop;
  end loop;
  if p_result->'contractNumber'<>'null'::jsonb and ((p_result->>'contractNumberConflict')::boolean or not portal_private.document_ai_candidate_valid_v1(p_id,p_result->'contractNumber',180,false)) then raise exception 'INVALID_AI_RESULT'; end if;
 end if;
 update portal_private.document_ai_requests_v1 set status=p_status,result=p_result,completed_at=now(),lease_token=null,lease_until=null where id=p_id;
 return true;
end $$;
revoke all on function portal_private.document_ai_finish_v1(uuid,uuid,text,jsonb) from public,anon,authenticated;
commit;
