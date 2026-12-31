begin;
-- Technical response projection only: no row, ACL, role, publication or binding mutations.
-- Preserve the exact verified original filename; never invent a name.
create or replace function portal_private.formula_price_published_passport_v1(p_role text,p_key text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,portal_private as $fn$
declare book jsonb; result jsonb; n integer;
begin
 if p_key is null or p_key!~'^[a-f0-9]{64}$' then return null;end if;
 book:=portal_private.formula_price_published_sales_v1(p_role);if book is null then return null;end if;
 with matched as materialized(
  select p.draft_id,p.sha from jsonb_array_elements(book->'items') o(offer) cross join lateral portal_private.formula_price_role_passport_candidate_v1(o.offer) p
  where portal_private.formula_price_role_passport_key_v1(book->'publishedAt',o.offer,p.sha)=p_key limit 2
 ) select count(*) into n from matched;
 if n<>1 then return null;end if;
 select jsonb_build_object('source','FORMULA_PRICE_PUBLISHED_PASSPORT_V1','bytes64',encode(b.pdf,'base64'),'sha256',b.sha256,'expectedBytes',b.expected_bytes,'filename',s.filename)
 into result from jsonb_array_elements(book->'items') o(offer) cross join lateral portal_private.formula_price_role_passport_candidate_v1(o.offer) p
 join portal_private.formula_price_passport_v1 b on b.draft_id=p.draft_id and b.sha256=p.sha
 join lateral portal_private.formula_price_passport_source_v1(b.registry_id,b.registry_version_id,b.sha256) s on true
 where portal_private.formula_price_role_passport_key_v1(book->'publishedAt',o.offer,p.sha)=p_key
 and b.source_drive_file_id=s.drive_file_id and b.source_drive_revision_id is not distinct from s.drive_revision_id
 and b.ready and octet_length(b.pdf)=b.expected_bytes and substring(b.pdf from 1 for 5)=convert_to('%PDF-','UTF8') and encode(sha256(b.pdf),'hex')=b.sha256;
 return result;
end $fn$;
commit;
