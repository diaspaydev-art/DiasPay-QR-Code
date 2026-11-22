-- Lot D (T4) : réponse à une question avec une pièce facultative (critère S-03 ; décision 1 du lot D).
--
-- add_info_document(p_tranche, …) : seule voie pour ajouter une pièce à une demande soumise.
--   - initiateur de l’opération seulement (autre partie : INITIATOR_ONLY ; étranger : TRANCHE_NOT_FOUND) ;
--   - demande en « Informations demandées » seulement (sinon DOCUMENT_LOCKED : les pièces restent immuables) ;
--   - empreinte SHA-256 obligatoire (HASH_REQUIRED, HASH_INVALID) ; JPEG, PNG ou PDF, 10 Mo au plus (FILE_TYPE, FILE_TOO_LARGE) ;
--   - 3 pièces au plus par question (TOO_MANY_FILES) ; chemin `<opération>/INFO_ANSWER/…` (VALIDATION sinon) ;
--   - pièce NOUVELLE rattachée à la demande (type INFO_ANSWER) : les pièces existantes ne sont jamais touchées ;
--   - journalisée (DOCUMENT_ADDED, ajouté à la liste blanche de la chronologie) ; réutilisation ailleurs : un nombre,
--     renvoyé et signalé au payeur (lot C, D-05), sans blocage.
-- L’insertion directe dans documents (politique docs_insert_info) est retirée. Côté stockage, la politique
-- dossiers_insert_info est remplacée par une règle plus stricte (initiateur, question en cours, chemin INFO_ANSWER) : elle
-- reste nécessaire pour signer l’adresse d’envoi du fichier ; la pièce n’existe pour DiasPay qu’une fois enregistrée par
-- add_info_document.

drop policy if exists docs_insert_info on documents;
drop policy if exists dossiers_insert_info on storage.objects;
create policy dossiers_insert_info_answer on storage.objects for insert to authenticated with check (
  bucket_id = 'dossiers' and (storage.foldername(name))[2] = 'INFO_ANSWER' and _is_initiator(_storage_tx(name))
  and exists (select 1 from tranches tr where tr.tx_id = _storage_tx(name) and tr.status = 'INFO_REQUESTED'));

create or replace function _timeline_events() returns text[] language sql immutable set search_path = public as $$
  select array['REQUEST_SUBMITTED','TOKEN_ISSUED','REQUEST_VIEWED','DOCUMENT_VIEWED','DOCUMENT_ADDED','INFO_REQUESTED','INFO_ANSWERED',
               'PLAN_ACCEPTED','REQUEST_ACCEPTED','PAYMENT_STARTED','PAYMENT_SUCCEEDED','PAYMENT_FAILED','REQUEST_PAID','REQUEST_REJECTED',
               'REQUEST_EXPIRED','TOKEN_REVOKED','TOKEN_REISSUED','DISPUTE_OPENED','DISPUTE_RESOLVED','OPERATION_SUSPENDED',
               'OPERATION_RESUMED','TX_VALIDATED','TX_CLOSED']
$$;
revoke all on function _timeline_events() from public, anon, authenticated;

create or replace function add_info_document(p_tranche uuid, p_path text, p_name text, p_mime text, p_size integer, p_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare tr tranches; v_hash text := _norm_hash(p_hash); v_since timestamptz; d documents; v_reuse int;
begin
  perform _require_phone();
  perform _require_user();
  select * into tr from tranches where id = p_tranche for update;
  if not found or not (is_party(tr.tx_id) or _is_initiator(tr.tx_id)) then perform _err('TRANCHE_NOT_FOUND', 'Tranche introuvable'); end if;
  if not _is_initiator(tr.tx_id) then perform _err('INITIATOR_ONLY', 'Réservé à l’initiateur de la demande'); end if;
  if tr.status <> 'INFO_REQUESTED' then perform _err('DOCUMENT_LOCKED', 'Pièces non modifiables : aucune question en cours sur cette demande'); end if;
  if p_hash is null or trim(p_hash) = '' then perform _err('HASH_REQUIRED', 'Empreinte de la pièce obligatoire'); end if;
  if v_hash is null or v_hash !~ '^[0-9a-f]{64}$' then perform _err('HASH_INVALID', 'Empreinte invalide (SHA-256 hexadécimal attendu)'); end if;
  if coalesce(p_mime, '') not in ('image/jpeg','image/png','application/pdf') then perform _err('FILE_TYPE', 'Format accepté : JPEG, PNG ou PDF'); end if;
  if coalesce(p_size, 0) <= 0 or p_size > 10 * 1024 * 1024 then perform _err('FILE_TOO_LARGE', 'Fichier vide ou de plus de 10 Mo'); end if;
  if _storage_tx(p_path) is distinct from tr.tx_id or (storage.foldername(p_path))[2] is distinct from 'INFO_ANSWER' then
    perform _err('VALIDATION', 'Chemin de pièce invalide');
  end if;
  -- 3 pièces au plus pour la question en cours (depuis la dernière question sur cette demande).
  v_since := (select max(created_at) from request_messages where tranche_id = tr.id and kind = 'INFO_REQUEST');
  if (select count(*) from documents where tranche_id = tr.id and kind = 'INFO_ANSWER' and deleted_at is null
        and created_at >= coalesce(v_since, '-infinity'::timestamptz)) >= 3 then
    perform _err('TOO_MANY_FILES', 'Au plus 3 pièces par réponse');
  end if;
  insert into documents(tx_id, tranche_id, kind, storage_path, mime_type, size_bytes, uploaded_by, file_name, content_hash, hash_algo)
  values (tr.tx_id, tr.id, 'INFO_ANSWER', p_path, p_mime, p_size, auth.uid(), nullif(trim(p_name), ''), v_hash, 'SHA-256') returning * into d;
  v_reuse := cardinality(_hash_reuse(v_hash, tr.tx_id));
  insert into audit_log(tx_id, tranche_id, actor_id, event, payload)
  values (tr.tx_id, tr.id, auth.uid(), 'DOCUMENT_ADDED', jsonb_build_object('document_id', d.id, 'kind', d.kind, 'reuse_count', v_reuse));
  return jsonb_build_object('id', d.id, 'kind', d.kind, 'name', coalesce(d.file_name, regexp_replace(d.storage_path, '^.*/', '')), 'mimeType', d.mime_type,
    'sizeBytes', d.size_bytes, 'contentHash', d.content_hash, 'trancheId', d.tranche_id, 'reuseCount', v_reuse,
    'uploadedAt', to_char(d.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
end $$;

revoke all on function add_info_document(uuid, text, text, text, integer, text) from public, anon;
grant execute on function add_info_document(uuid, text, text, text, integer, text) to authenticated;
