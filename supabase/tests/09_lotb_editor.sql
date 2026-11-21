-- VARIANTE POUR L’ÉDITEUR SQL DE SUPABASE, générée depuis 09_lotb.sql par scripts/sql-editor-variant.mjs : ne pas modifier.
-- Coller tout le fichier dans l’éditeur et exécuter : lire le message d’erreur final (RESULTAT ou ECHEC).
-- Test du lot B (connexion complète, téléphone obligatoire, enrôlement N1 et N2) : migrations 0036 et suivantes.
-- Même format que 08_lota.sql : utilisateurs fictifs, rôles réels (authenticated, anon), tout est annulé à la fin
-- (ROLLBACK), le résumé échoue au moindre FAIL. La RLS filtre en silence : un refus est vérifié par la valeur relue.
-- Identifiants des critères du livrable 13 entre crochets (C-06, V-03…).
-- Prérequis : 0001 à 0036 appliquées, app_config.mock_mode = 'true' (projet de développement).
begin;
create schema t;
create table t.results (n serial primary key, ok boolean not null, label text not null);
create function t.check(ok boolean, label text) returns void language plpgsql security definer as $$
begin
  insert into t.results(ok, label) values (coalesce(ok,false), label);
  raise notice '% : %', case when coalesce(ok,false) then 'PASS' else 'FAIL' end, label;
end $$;
create function t.login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  execute 'set local role authenticated';
end $$;
create function t.admin() returns void language plpgsql as $$ begin execute 'reset role'; end $$;
create function t.fails(sql text, label text) returns void language plpgsql as $$
declare ok boolean := false;
begin
  begin execute sql; exception when others then ok := true; end;
  perform t.check(ok, label);
end $$;
create function t.hint(sql text, expected text, label text) returns void language plpgsql as $$
declare h text; m text;
begin
  begin execute sql; exception when others then get stacked diagnostics h = pg_exception_hint, m = message_text; end;
  if h is distinct from expected then raise notice '   attendu %, obtenu % (%)', expected, coalesce(h, 'aucune erreur'), m; end if;
  perform t.check(h is not distinct from expected, label || ' [' || expected || ']');
end $$;
create function t.j(sql text) returns jsonb language plpgsql as $$
declare r jsonb; begin execute sql into r; return r; end $$;
create function t.n_updated(sql text) returns int language plpgsql as $$
declare n int; begin execute sql; get diagnostics n = row_count; return n; end $$;
create function t.ok(sql text, label text) returns void language plpgsql as $$
declare m text;
begin
  begin execute sql; exception when others then get stacked diagnostics m = message_text; end;
  if m is not null then raise notice '   erreur inattendue : %', m; end if;
  perform t.check(m is null, label);
end $$;
create table t.ids (k text primary key, v uuid);
create table t.res (k text primary key, v jsonb);
grant usage on schema t to anon, authenticated;
grant all on all tables in schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;

-- Comptes : un compte par numéro (comme une connexion par SMS) et un compte par e-mail, sans numéro.
insert into auth.users(id, phone) values
 ('fdb00000-0000-4000-8000-000000000001','33625580001'),   -- payeur, numéro vérifié
 ('fdb00000-0000-4000-8000-000000000006','33625580006'),   -- demandeur N1 (initiateur)
 ('fdb00000-0000-4000-8000-000000000007','33625580007'),   -- validateur non partie
 ('fdb00000-0000-4000-8000-000000000008','33625580008'),   -- particulier N0 (dossier refusé, hors mock_mode)
 ('fdb00000-0000-4000-8000-000000000009','33625580009');   -- validateur N1 qui demande lui-même le niveau N2
insert into auth.users(id, email) values
 ('fdb00000-0000-4000-8000-000000000011','lotb-mail-1@example.test'),   -- compte e-mail sans numéro
 ('fdb00000-0000-4000-8000-000000000012','lotb-mail-2@example.test'),   -- compte e-mail, numéro ajouté après coup
 ('fdb00000-0000-4000-8000-000000000013','lotb-staff@example.test');    -- validateur connecté par e-mail, sans numéro
update profiles set primary_role = 'REQUESTER', enrolment_level = 'N1', full_name = 'Demandeur B (test)' where id = 'fdb00000-0000-4000-8000-000000000006';
update profiles set platform_role = 'VALIDATOR', full_name = 'Validateur B (test)' where id = 'fdb00000-0000-4000-8000-000000000007';
update profiles set full_name = 'Payeur B (test)' where id = 'fdb00000-0000-4000-8000-000000000001';
update profiles set platform_role = 'VALIDATOR', full_name = 'Validateur e-mail (test)' where id = 'fdb00000-0000-4000-8000-000000000013';
update profiles set platform_role = 'VALIDATOR', enrolment_level = 'N1', full_name = 'Validateur demandeur (test)' where id = 'fdb00000-0000-4000-8000-000000000009';
-- Demande santé d’un demandeur N1, payeur désigné par son numéro (p_payer).
create function t.health_request(p_id uuid, p_payer text) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'vertical', 'HEALTH', 'creatorRole', 'REQUESTER', 'counterpartyPhone', p_payer,
    'amountMinor', '180000', 'currency', 'XAF', 'purpose', 'Soins (test B)', 'beneficiaryReference', 'RM-12',
    'desiredDate', to_char(current_date + 10, 'YYYY-MM-DD'), 'planType', 'SINGLE',
    'provider', jsonb_build_object('name', 'Clinique B (test)', 'invitedPhone', '+237625580002'),
    'tranches', jsonb_build_array(jsonb_build_object('label', 'Soins', 'amountMinor', '180000')))
$$;
grant execute on function t.health_request(uuid, text) to authenticated;
-- Pièces d’un dossier N1 (lot B) : carte d’identité recto et verso, ou passeport (page avec photo), et un selfie.
create function t.n1(p_uid uuid, p_type text default 'ID_CARD') returns jsonb language sql as $$
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind', k, 'documentType', case when k = 'ID_DOCUMENT' then p_type end, 'side', sd,
    'path', p_uid::text || '/n1-' || lower(k) || coalesce('-' || lower(sd), '') || '-' || substr(md5(random()::text), 1, 8) || '.jpg',
    'contentHash', encode(extensions.digest(k || coalesce(sd, '') || random()::text, 'sha256'), 'hex'), 'mimeType', 'image/jpeg', 'sizeBytes', 250000)))
  from (values ('ID_DOCUMENT', case when p_type = 'PASSPORT' then 'PHOTO_PAGE' else 'FRONT' end),
               ('ID_DOCUMENT', case when p_type = 'PASSPORT' then null else 'BACK' end), ('SELFIE', null)) v(k, sd)
  where not (k = 'ID_DOCUMENT' and sd is null)
$$;
create function t.consent(p_version text default 'identite-2026-11-21') returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('purpose', 'IDENTITY_VERIFICATION', 'version', p_version, 'locale', 'fr'))
$$;
create function t.file(p_uid uuid, p_name text) returns jsonb language sql as $$
  select jsonb_build_object('path', p_uid::text || '/' || p_name, 'contentHash', encode(extensions.digest(p_name || random()::text, 'sha256'), 'hex'),
                            'mimeType', 'image/jpeg', 'sizeBytes', 240000)
$$;
grant execute on function t.n1(uuid, text), t.consent(text), t.file(uuid, text) to authenticated;
-- Pièces d’un dossier N2 (lot B, T7) et informations de l’activité.
create function t.n2(p_uid uuid, variadic p_kinds text[] default array['BUSINESS_REGISTRATION','NIU_CERTIFICATE','ACTIVITY_PROOF']) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('kind', k, 'path', p_uid::text || '/n2-' || lower(k) || '-' || substr(md5(random()::text), 1, 8) || '.pdf',
    'contentHash', encode(extensions.digest(k || random()::text, 'sha256'), 'hex'), 'mimeType', 'application/pdf', 'sizeBytes', 90000))
  from unnest(p_kinds) k
$$;
create function t.biz(p_name text default 'Pharmacie du Littoral (test)') returns jsonb language sql as $$
  select jsonb_build_object('legalName', p_name, 'businessType', 'COMMERCE', 'rccm', 'RC/DLA/2026/B/0042', 'niu', 'M042026000042A')
$$;
grant execute on function t.n2(uuid, text[]), t.biz(text) to authenticated;


select t.check((select value from app_config where key = 'mock_mode') = 'true', 'prérequis : mock_mode = true');

-- ===================== T2 : réglages (0036) =====================
select t.check((select value from app_config where key = 'require_phone') = 'true', 'T2 : require_phone vaut true par défaut');
select t.check((select value from app_config where key = 'password_min_length') = '10', 'T2 : password_min_length = 10');
select t.login('fdb00000-0000-4000-8000-000000000011');
select t.check((select value from app_config where key = 'require_phone') = 'true', 'T2 : require_phone lisible par un utilisateur connecté');
select t.check(t.n_updated($$update app_config set value = 'false' where key = 'require_phone'$$) = 0
           or (select value from app_config where key = 'require_phone') = 'true', 'T2 : require_phone non modifiable par un utilisateur');
select t.admin();
select t.check((select value from app_config where key = 'require_phone') = 'true', 'T2 : require_phone relu inchangé');

-- ===================== T5 : numéro vérifié exigé pour agir comme partie (0037) =====================
-- Compte e-mail sans numéro : il consulte, il n’agit pas [C-06].
select t.login('fdb00000-0000-4000-8000-000000000011');
select t.hint($$select save_draft(jsonb_build_object('id', 'fdb10000-0000-4000-8000-000000000001', 'vertical', 'HEALTH', 'creatorRole', 'PAYER'))$$,
  'PHONE_REQUIRED', 'T5 : sans numéro, créer un brouillon est refusé');
select t.hint($$select claim_presentation_token('REF-INCONNUE-0000')$$, 'PHONE_REQUIRED', 'T5 : sans numéro, prendre un QR de présentation est refusé');
select t.hint($$select submit_enrolment('N1', '[{"kind":"ID_DOCUMENT","path":"fdb00000-0000-4000-8000-000000000011/a.jpg"}]'::jsonb)$$,
  'PHONE_REQUIRED', 'T5 : sans numéro, déposer un dossier d’enrôlement est refusé');
select t.hint($$select accept_and_pay(gen_random_uuid(), 'cle-idempotence-1', gen_random_uuid())$$, 'PHONE_REQUIRED', 'T5 : sans numéro, accepter et payer est refusé');
select t.hint($$select open_dispute(gen_random_uuid(), 'Prestation non réalisée', 'NOT_DELIVERED')$$, 'PHONE_REQUIRED', 'T5 : sans numéro, contester est refusé');
select t.ok($$select get_drafts()$$, 'T5 : sans numéro, consulter ses brouillons reste possible');
select t.ok($$select my_enrolment()$$, 'T5 : sans numéro, consulter son niveau reste possible');
select t.hint($$update profiles set phone = '33625580099' where id = 'fdb00000-0000-4000-8000-000000000011'$$,
  'PROFILE_PROTECTED', 'T5 : le titulaire ne peut pas s’attribuer un numéro');
select t.admin();
select t.check((select phone from profiles where id = 'fdb00000-0000-4000-8000-000000000011') is null, 'T5 : numéro du profil relu : toujours vide');

-- Réglage désactivé : la garde ne s’applique plus, sans retoucher le code [C-06].
update app_config set value = 'false' where key = 'require_phone';
select t.login('fdb00000-0000-4000-8000-000000000011');
select t.ok($$select save_draft(jsonb_build_object('id', 'fdb10000-0000-4000-8000-000000000002', 'vertical', 'HEALTH', 'creatorRole', 'PAYER'))$$,
  'T5 : require_phone = false : le brouillon est accepté sans numéro');
select t.admin();
update app_config set value = 'true' where key = 'require_phone';
select t.login('fdb00000-0000-4000-8000-000000000011');
select t.hint($$select save_draft(jsonb_build_object('id', 'fdb10000-0000-4000-8000-000000000003', 'vertical', 'HEALTH', 'creatorRole', 'PAYER'))$$,
  'PHONE_REQUIRED', 'T5 : require_phone remis à true : refusé de nouveau');
select t.ok($$select delete_draft('fdb10000-0000-4000-8000-000000000002')$$, 'T5 : retirer son propre brouillon reste possible sans numéro');
select t.admin();

-- Personnel connecté par e-mail, sans numéro : ses fonctions ne sont pas gardées.
select t.login('fdb00000-0000-4000-8000-000000000013');
select t.hint($$select transition_tx(gen_random_uuid(), 'CANCELLED', 'motif du test')$$, 'TX_NOT_FOUND',
  'T5 : transition_tx par le personnel sans numéro : pas de PHONE_REQUIRED (dossier inconnu)');
select t.admin();

-- Numéro ajouté après coup : profil recopié, invitation en attente rattachée [C-08].
select t.login('fdb00000-0000-4000-8000-000000000006');
select save_draft(t.health_request('fdb10000-0000-4000-8000-000000000010', '+33625580912'));
select t.admin();
select t.check((select user_id from transaction_parties where tx_id = 'fdb10000-0000-4000-8000-000000000010' and role = 'PAYER') is null,
  'T5 : invitation par un numéro sans compte : en attente');
update auth.users set phone = '33625580912', phone_confirmed_at = now() where id = 'fdb00000-0000-4000-8000-000000000012';   -- vérification (phone_change)
select t.check((select phone from profiles where id = 'fdb00000-0000-4000-8000-000000000012') = '33625580912', 'T5 : numéro vérifié recopié dans le profil');
select t.check((select user_id from transaction_parties where tx_id = 'fdb10000-0000-4000-8000-000000000010' and role = 'PAYER')
             = 'fdb00000-0000-4000-8000-000000000012', 'T5 : l’invitation en attente est rattachée au compte [C-08]');
select t.login('fdb00000-0000-4000-8000-000000000012');
select t.check(is_party('fdb10000-0000-4000-8000-000000000010'), 'T5 : le compte voit la demande qui l’attendait');
select t.ok($$select save_draft(jsonb_build_object('id', 'fdb10000-0000-4000-8000-000000000011', 'vertical', 'HEALTH', 'creatorRole', 'PAYER'))$$,
  'T5 : avec son numéro vérifié, le compte agit comme partie');
select t.admin();

-- Numéro déjà vérifié sur un autre compte : refusé, sans rien révéler de l’autre compte [C-07].
select t.fails($$update auth.users set phone = '33625580001' where id = 'fdb00000-0000-4000-8000-000000000011'$$,
  'T5 : numéro identique d’un autre compte refusé (unicité d’auth.users : Supabase répond phone_exists, traduit en PHONE_UNAVAILABLE)');
select t.hint($$update auth.users set phone = '+33 6 25 58 00 01' where id = 'fdb00000-0000-4000-8000-000000000011'$$,
  'PHONE_UNAVAILABLE', 'T5 : même numéro écrit autrement : refusé aussi');
select t.check((select phone from profiles where id = 'fdb00000-0000-4000-8000-000000000011') is null
           and (select phone from auth.users where id = 'fdb00000-0000-4000-8000-000000000011') is null,
  'T5 : relu : aucun numéro posé sur le compte');
do $$
declare m text;
begin
  begin update auth.users set phone = '+33 6 25 58 00 01' where id = 'fdb00000-0000-4000-8000-000000000011';
  exception when others then get stacked diagnostics m = message_text; end;
  perform t.check(m is not null and m not like '%Payeur%' and m not like '%fdb00000%' and m not like '%25 58 00 01%',
    'T5 : le message ne nomme ni l’autre compte ni le numéro');
end $$;

-- ===================== T6 : enrôlement N1 (0038) =====================
select t.check((select count(*) from consent_texts where purpose = 'IDENTITY_VERIFICATION' and version = 'identite-2026-11-21') = 2,
  'T6 : texte du consentement publié en français et en anglais');
select t.fails($$update consent_texts set body = 'autre texte modifié' where version = 'identite-2026-11-21'$$, 'T6 : un texte de consentement publié ne se modifie pas');
select t.login('fdb00000-0000-4000-8000-000000000001');
select t.check((select count(*) from consent_texts) >= 2, 'T6 : textes de consentement lisibles par un utilisateur connecté');
select t.fails($$insert into consents(profile_id, purpose, text_version, locale) values (auth.uid(), 'IDENTITY_VERIFICATION', 'identite-2026-11-21', 'fr')$$,
  'T6 : un consentement ne s’écrit pas directement (seulement par submit_enrolment)');
-- Règles de dépôt [V-02].
select t.hint($$select submit_enrolment('N1', t.n1(auth.uid()), '{}')$$, 'CONSENT_REQUIRED', 'T6 : sans consentement : refusé [V-02]');
select t.hint($$select submit_enrolment('N1', t.n1(auth.uid()), '{}', t.consent('version-inconnue'))$$, 'CONSENT_REQUIRED', 'T6 : version de consentement inconnue : refusée');
select t.hint($$select submit_enrolment('N1', (select jsonb_agg(x) from jsonb_array_elements(t.n1(auth.uid())) x where x->>'side' is distinct from 'BACK'), '{}', t.consent())$$,
  'DOCUMENT_REQUIRED', 'T6 : carte d’identité sans verso : refusée [V-02]');
select t.hint($$select submit_enrolment('N1', (select jsonb_agg(x) from jsonb_array_elements(t.n1(auth.uid())) x where x->>'kind' <> 'SELFIE'), '{}', t.consent())$$,
  'DOCUMENT_REQUIRED', 'T6 : sans selfie : refusé [V-02]');
select t.hint($$select submit_enrolment('N1', (select jsonb_agg(x - 'contentHash') from jsonb_array_elements(t.n1(auth.uid())) x), '{}', t.consent())$$,
  'HASH_REQUIRED', 'T6 : pièce sans empreinte : refusée');
select t.hint($$select submit_enrolment('N1', (select jsonb_agg(x || '{"sizeBytes": 10485761}') from jsonb_array_elements(t.n1(auth.uid())) x), '{}', t.consent())$$,
  'FILE_TOO_LARGE', 'T6 : pièce de plus de 10 Mo : refusée');
select t.hint($$select submit_enrolment('N1', (select jsonb_agg(x || '{"mimeType": "image/heic"}') from jsonb_array_elements(t.n1(auth.uid())) x), '{}', t.consent())$$,
  'FILE_TYPE', 'T6 : format autre que JPEG, PNG ou PDF : refusé');
select t.check(not exists (select 1 from enrolment_cases where profile_id = auth.uid()), 'T6 : aucun dossier créé par les dépôts refusés');

-- KYC simulé « verso à reprendre » : seule la pièce désignée est à reprendre, avec son motif [V-05].
select t.admin();
update app_config set value = 'RESUBMIT_BACK' where key = 'kyc_simulated_result';
select t.login('fdb00000-0000-4000-8000-000000000001');
insert into t.res values ('rs', (select submit_enrolment('N1', t.n1(auth.uid()), '{}', t.consent())));
select t.check((select v->>'status' from t.res where k = 'rs') = 'RESUBMIT_REQUESTED' and (select v->>'kycResult' from t.res where k = 'rs') = 'RESUBMIT',
  'T6 : KYC simulé : pièce à reprendre (RESUBMIT_REQUESTED)');
insert into t.res values ('me1', my_enrolment());
select t.check((select count(*) from jsonb_array_elements((select v from t.res where k = 'me1')->'case'->'documents') x
                 where x->>'side' = 'BACK' and x->>'status' = 'RESUBMIT' and length(x->>'reason') >= 3) = 1
           and (select count(*) from jsonb_array_elements((select v from t.res where k = 'me1')->'case'->'documents') x where x->>'status' = 'ACCEPTED') = 2,
  'T6 : suivi : verso à reprendre avec motif, recto et selfie acceptés');
select t.check(position('path' in (select v::text from t.res where k = 'me1')) = 0 and position('n1-' in (select v::text from t.res where k = 'me1')) = 0,
  'T6 : suivi : aucun chemin de stockage renvoyé au titulaire');
select t.check((select count(*) from consents where profile_id = auth.uid() and purpose = 'IDENTITY_VERIFICATION' and text_version = 'identite-2026-11-21'
                 and accepted_at is not null and case_id = ((select v from t.res where k = 'rs')->>'id')::uuid) = 1,
  'T6 : consentement enregistré avec son objet, la version du texte et la date [V-03]');
select t.check((select count(*) from notifications where user_id = auth.uid() and event = 'ENROLMENT_RESUBMIT'
                 and payload->>'side' = 'BACK' and length(payload->>'reason') >= 3) = 1,
  'T6 : alerte « pièce à reprendre » avec le motif');
select t.fails($$update enrolment_documents set status = 'ACCEPTED' where profile_id = auth.uid() and status = 'RESUBMIT'$$,
  'T6 : le titulaire ne change pas lui-même le statut d’une pièce (aucun droit d’écriture)');
select t.check((select count(*) from enrolment_documents where profile_id = auth.uid() and status = 'RESUBMIT') = 1, 'T6 : statut relu : toujours à reprendre');
insert into t.ids select 'front', id from enrolment_documents where profile_id = auth.uid() and side = 'FRONT';
insert into t.ids select 'back', id from enrolment_documents where profile_id = auth.uid() and side = 'BACK';
select t.hint($$select resubmit_enrolment_document((select v from t.ids where k = 'front'), t.file(auth.uid(), 'recto-bis.jpg'))$$,
  'DOCUMENT_NOT_RESUBMITTABLE', 'T6 : une pièce acceptée ne se reprend pas');
select t.hint($$select resubmit_enrolment_document((select v from t.ids where k = 'back'), t.file('fdb00000-0000-4000-8000-000000000008', 'verso.jpg'))$$,
  'VALIDATION', 'T6 : reprise hors de son propre dossier refusée');
select t.hint($$select submit_enrolment('N1', t.n1(auth.uid()), '{}', t.consent())$$, 'ENROLMENT_PENDING', 'T6 : dossier en reprise : pas de second dossier');
select t.login('fdb00000-0000-4000-8000-000000000008');
select t.hint($$select resubmit_enrolment_document((select v from t.ids where k = 'back'), t.file(auth.uid(), 'verso.jpg'))$$,
  'NOT_FOUND', 'T6 : un tiers ne reprend pas la pièce d’un autre');
select t.check(not exists (select 1 from consents where profile_id = 'fdb00000-0000-4000-8000-000000000001'), 'T6 : RLS : un tiers ne lit pas les consentements');
select t.login('fdb00000-0000-4000-8000-000000000001');
insert into t.res values ('me2', (select resubmit_enrolment_document((select v from t.ids where k = 'back'), t.file(auth.uid(), 'verso-net.jpg'))));
select t.check((select v->'case'->>'status' from t.res where k = 'me2') = 'APPROVED' and (select v->>'level' from t.res where k = 'me2') = 'N1',
  'T6 : verso repris : KYC simulé accepté, niveau N1 [V-06]');
select t.check((select status from enrolment_documents where id = (select v from t.ids where k = 'front')) = 'ACCEPTED'
           and (select status from enrolment_documents where id = (select v from t.ids where k = 'back')) = 'SUPERSEDED'
           and (select count(*) from enrolment_documents where replaces_id = (select v from t.ids where k = 'back') and status = 'ACCEPTED') = 1,
  'T6 : recto accepté conservé, ancien verso remplacé, nouveau verso accepté [V-05]');
select t.check((select array_agg(x->>'status' order by x->>'status') from jsonb_array_elements((select v from t.res where k = 'me2')->'case'->'documents') x)
             = array['ACCEPTED','ACCEPTED','ACCEPTED'], 'T6 : suivi après reprise : trois pièces acceptées, l’ancienne masquée');
select t.check((select count(*) from notifications where user_id = auth.uid() and event = 'ENROLMENT_APPROVED') = 1, 'T6 : alerte « identité vérifiée »');
select t.hint($$update profiles set full_name = 'Autre Nom' where id = auth.uid()$$, 'PROFILE_PROTECTED', 'T6 : nom figé à partir de N1 [V-06, C-09]');
select t.check((select full_name from profiles where id = auth.uid()) = 'Payeur B (test)', 'T6 : nom relu inchangé');
select t.check((select array_agg(event order by id) from enrolment_events where profile_id = auth.uid() and event <> 'DOCUMENT_VIEWED')
             = array['CONSENT_RECORDED','CASE_SUBMITTED','KYC_RESULT','CASE_RESUBMIT_REQUESTED','DOCUMENT_REPLACED','CASE_RESUBMITTED',
                     'KYC_RESULT','LEVEL_CHANGED','CASE_APPROVED'],
  'T6 : journal complet : consentement, dépôt, résultat, reprise, acceptation');

-- Passeport : la page avec photo suffit ; refus simulé avec motif ; hors mock_mode, aucune simulation [V-08].
select t.admin();
update app_config set value = 'REJECTED' where key = 'kyc_simulated_result';
select t.login('fdb00000-0000-4000-8000-000000000008');
insert into t.res values ('rj', (select submit_enrolment('N1', t.n1(auth.uid(), 'PASSPORT'), '{}', t.consent())));
select t.check((select v->>'status' from t.res where k = 'rj') = 'REJECTED' and length((select v->>'rejectionReason' from t.res where k = 'rj')) >= 3,
  'T6 : passeport (page avec photo) reçu ; refus simulé avec motif');
select t.check((select count(*) from notifications where user_id = auth.uid() and event = 'ENROLMENT_REJECTED' and length(payload->>'reason') >= 3) = 1,
  'T6 : alerte de refus avec le motif');
select t.admin();
update app_config set value = 'false' where key = 'mock_mode';
update app_config set value = 'APPROVED' where key = 'kyc_simulated_result';
select t.login('fdb00000-0000-4000-8000-000000000008');
insert into t.res values ('pr', (select submit_enrolment('N1', t.n1(auth.uid()), '{}', t.consent())));
select t.check((select v->>'status' from t.res where k = 'pr') = 'SUBMITTED' and (select v->>'kycResult' from t.res where k = 'pr') is null,
  'T6 : hors mock_mode : aucune simulation, le dossier attend l’adaptateur réel [V-08]');
select t.admin();
update app_config set value = 'true' where key = 'mock_mode';
select t.check(not has_function_privilege('authenticated', 'apply_kyc_result(uuid, text, text, text, text, uuid)', 'EXECUTE')
           and has_function_privilege('service_role', 'apply_kyc_result(uuid, text, text, text, text, uuid)', 'EXECUTE')
           and not has_function_privilege('authenticated', '_simulate_kyc(uuid)', 'EXECUTE')
           and not has_function_privilege('anon', 'resubmit_enrolment_document(uuid, jsonb)', 'EXECUTE')
           and not has_function_privilege('anon', 'submit_enrolment(text, jsonb, jsonb, jsonb)', 'EXECUTE'),
  'T6 : adaptateur et simulateur réservés au serveur ; rien pour anon');
-- Résultat de l’adaptateur réel (rôle service) : pièce à reprendre désignée.
select apply_kyc_result(((select v from t.res where k = 'pr')->>'id')::uuid, 'RESUBMIT', 'KYC-1', 'Selfie flou',
                        'PARTENAIRE', (select id from enrolment_documents where case_id = ((select v from t.res where k = 'pr')->>'id')::uuid and kind = 'SELFIE'));
select t.check((select status from enrolment_cases where id = ((select v from t.res where k = 'pr')->>'id')::uuid) = 'RESUBMIT_REQUESTED'
           and (select review_reason from enrolment_documents where case_id = ((select v from t.res where k = 'pr')->>'id')::uuid and kind = 'SELFIE') = 'Selfie flou',
  'T6 : adaptateur réel : RESUBMIT désigne une pièce et son motif');

-- ===================== T7 : enrôlement N2 et revue interne (0040) =====================
select t.login('fdb00000-0000-4000-8000-000000000006');   -- demandeur N1
select t.hint($$select submit_enrolment('N2', t.n2(auth.uid(), 'BUSINESS_REGISTRATION', 'ACTIVITY_PROOF'), t.biz(), t.consent())$$,
  'DOCUMENT_REQUIRED', 'T7 : N2 sans attestation NIU : refusé');
select t.hint($$select submit_enrolment('N2', t.n2(auth.uid()), t.biz() - 'niu', t.consent())$$, 'VALIDATION', 'T7 : N2 sans NIU : refusé');
select t.hint($$select submit_enrolment('N2', t.n2(auth.uid()), t.biz() || '{"businessType":"AUTRE"}', t.consent())$$, 'VALIDATION', 'T7 : type d’activité inconnu : refusé');
select t.hint($$select submit_enrolment('N2', t.n2(auth.uid()), t.biz() || '{"rccm":"<script>"}', t.consent())$$, 'VALIDATION', 'T7 : RCCM mal formé : refusé');
insert into t.res values ('b2', (select submit_enrolment('N2', t.n2(auth.uid()), t.biz(), t.consent())));
select t.check((select v->>'status' from t.res where k = 'b2') = 'SUBMITTED' and (select v->>'route' from t.res where k = 'b2') = 'MANUAL'
           and not ((select v from t.res where k = 'b2') ? 'kycResult'), 'T7 : N2 en revue interne (décision B-4), sans vérification automatique');
select t.hint($$select enrolment_queue()$$, 'VALIDATOR_ONLY', 'T7 : la file des enrôlements est réservée au personnel');
select t.login('fdb00000-0000-4000-8000-000000000009');   -- validateur qui demande lui-même N2
insert into t.res values ('own', (select submit_enrolment('N2', t.n2(auth.uid()), t.biz('Ets du validateur (test)'), t.consent())));
select t.check(not exists (select 1 from jsonb_array_elements(enrolment_queue()) x where x->>'id' = (select v->>'id' from t.res where k = 'own')),
  'T7 : la file d’un validateur ne montre pas son propre dossier');
select t.check(exists (select 1 from jsonb_array_elements(enrolment_queue()) x where x->>'id' = (select v->>'id' from t.res where k = 'b2')),
  'T7 : la file montre le dossier d’un autre');
select t.hint($$select claim_enrolment_case(((select v->>'id' from t.res where k = 'own'))::uuid)$$, 'SELF_REVIEW', 'T7 : un validateur partie ne prend pas son dossier en charge [V-07]');
select t.hint($$select enrolment_case_detail(((select v->>'id' from t.res where k = 'own'))::uuid)$$, 'SELF_REVIEW', 'T7 : ni n’en ouvre le détail');
select t.hint($$select decide_enrolment(((select v->>'id' from t.res where k = 'own'))::uuid, true)$$, 'SELF_REVIEW', 'T7 : ni ne décide [V-07]');

select t.login('fdb00000-0000-4000-8000-000000000007');   -- validateur non partie
select t.check((select (x->>'documents')::int = 3 and (x->>'documentsRequired')::int = 3 and x->>'legalName' = 'Pharmacie du Littoral (test)'
                  and x->>'businessType' = 'COMMERCE' and x->>'level' = 'N2' and x->>'applicantName' = 'Demandeur B (test)'
                  from jsonb_array_elements(enrolment_queue()) x where x->>'id' = (select v->>'id' from t.res where k = 'b2')),
  'T7 : file : demandeur, niveau, type, pièces 3 sur 3');
select t.hint($$select decide_enrolment(((select v->>'id' from t.res where k = 'b2'))::uuid, true)$$, 'NOT_CLAIMED', 'T7 : décision sans prise en charge refusée');
select t.hint($$select request_enrolment_document(((select v->>'id' from t.res where k = 'b2'))::uuid, gen_random_uuid(), 'motif')$$, 'NOT_CLAIMED',
  'T7 : demande de pièce sans prise en charge refusée');
select claim_enrolment_case(((select v->>'id' from t.res where k = 'b2'))::uuid);
insert into t.res values ('b2d', (select enrolment_case_detail(((select v->>'id' from t.res where k = 'b2'))::uuid)));
select t.check(jsonb_array_length((select v from t.res where k = 'b2d')->'documents') = 3 and position('n2-' in (select v::text from t.res where k = 'b2d')) = 0
           and (select v->'data'->>'rccm' from t.res where k = 'b2d') = 'RC/DLA/2026/B/0042',
  'T7 : détail : informations et pièces, sans chemin de stockage');
insert into t.ids select 'niu', id from enrolment_documents where case_id = ((select v->>'id' from t.res where k = 'b2'))::uuid and kind = 'NIU_CERTIFICATE';
select t.ok($$select get_enrolment_document_access((select v from t.ids where k = 'niu'))$$, 'T7 : le relecteur ouvre la pièce');
select t.login('fdb00000-0000-4000-8000-000000000009');
select t.hint($$select get_enrolment_document_access((select v from t.ids where k = 'niu'))$$, 'NOT_FOUND', 'T7 : un validateur qui n’est pas le relecteur n’ouvre pas la pièce');
select t.hint($$select request_enrolment_document(((select v->>'id' from t.res where k = 'b2'))::uuid, (select v from t.ids where k = 'niu'), 'Attestation illisible')$$,
  'ALREADY_CLAIMED', 'T7 : un autre validateur ne décide pas à la place du relecteur');
select t.login('fdb00000-0000-4000-8000-000000000007');
select t.check((select count(*) from enrolment_events where event = 'DOCUMENT_VIEWED' and actor_id = auth.uid()
                 and payload->>'document_id' = (select v::text from t.ids where k = 'niu') and payload->>'role' = 'REVIEWER') = 1,
  'T7 : ouverture de la pièce journalisée (relecteur) [V-04]');
select t.hint($$select request_enrolment_document(((select v->>'id' from t.res where k = 'b2'))::uuid, (select v from t.ids where k = 'niu'), 'x')$$,
  'REASON_REQUIRED', 'T7 : demande de pièce sans motif refusée');
select request_enrolment_document(((select v->>'id' from t.res where k = 'b2'))::uuid, (select v from t.ids where k = 'niu'), 'Attestation NIU illisible : renvoyez un scan net');
select t.check((select status from enrolment_cases where id = ((select v->>'id' from t.res where k = 'b2'))::uuid) = 'RESUBMIT_REQUESTED'
           and (select count(*) from enrolment_documents where case_id = ((select v->>'id' from t.res where k = 'b2'))::uuid and status = 'ACCEPTED') = 2,
  'T7 : pièce demandée : les deux autres conservées [V-07]');
select t.login('fdb00000-0000-4000-8000-000000000006');
select t.check((select count(*) from notifications where user_id = auth.uid() and event = 'ENROLMENT_RESUBMIT'
                 and payload->>'reason' = 'Attestation NIU illisible : renvoyez un scan net') = 1, 'T7 : alerte au demandeur avec le motif');
select resubmit_enrolment_document((select v from t.ids where k = 'niu'), t.file(auth.uid(), 'niu-net.pdf') || '{"mimeType":"application/pdf"}');
select t.check((select status from enrolment_cases where id = ((select v->>'id' from t.res where k = 'b2'))::uuid) = 'IN_REVIEW',
  'T7 : pièce renvoyée : le dossier revient au même relecteur');
select t.login('fdb00000-0000-4000-8000-000000000007');
select decide_enrolment(((select v->>'id' from t.res where k = 'b2'))::uuid, true);
select t.check((select enrolment_level from profiles where id = 'fdb00000-0000-4000-8000-000000000006') = 'N2'
           and exists (select 1 from enrolment_events where case_id = ((select v->>'id' from t.res where k = 'b2'))::uuid and event = 'CASE_APPROVED' and actor_id = auth.uid()),
  'T7 : N2 accordé par un validateur non partie, décision consignée [V-07]');
-- Refus avec motif (dossier du validateur demandeur, examiné par un autre).
select claim_enrolment_case(((select v->>'id' from t.res where k = 'own'))::uuid);
select t.hint($$select decide_enrolment(((select v->>'id' from t.res where k = 'own'))::uuid, false, '')$$, 'REASON_REQUIRED', 'T7 : refus sans motif refusé');
select decide_enrolment(((select v->>'id' from t.res where k = 'own'))::uuid, false, 'Activité sans rapport avec les pièces fournies');
select t.check((select status from enrolment_cases where id = ((select v->>'id' from t.res where k = 'own'))::uuid) = 'REJECTED'
           and (select enrolment_level from profiles where id = 'fdb00000-0000-4000-8000-000000000009') = 'N1',
  'T7 : N2 refusé avec motif : niveau inchangé [V-07]');
select t.admin();
select t.check(not has_function_privilege('anon', 'enrolment_queue()', 'EXECUTE') and not has_function_privilege('anon', 'enrolment_case_detail(uuid)', 'EXECUTE')
           and not has_function_privilege('anon', 'request_enrolment_document(uuid, uuid, text)', 'EXECUTE')
           and not has_function_privilege('authenticated', '_check_enrolment_data(text, jsonb)', 'EXECUTE'),
  'T7 : rien pour anon ; contrôle interne non exécutable');

-- Droits : rien pour anon ni pour authenticated sur les fonctions internes.
select t.check(not has_function_privilege('anon', '_require_phone(boolean)', 'EXECUTE')
           and not has_function_privilege('authenticated', '_require_phone(boolean)', 'EXECUTE')
           and not has_function_privilege('authenticated', '_attach_phone(uuid, text)', 'EXECUTE')
           and not has_function_privilege('authenticated', '_phone_verified(uuid)', 'EXECUTE'),
  'T5 : fonctions internes non exécutables par anon ni authenticated');
select t.check(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')),
  'T5 : aucune fonction du schéma public exécutable par anon');

-- ===================== Fin =====================
-- ---------- Résumé (éditeur SQL) ----------
-- Le résultat est rendu par une erreur, toujours levée : elle s’affiche dans l’éditeur et annule tout le test.
do $$
declare total int; bad int; failed text;
begin
  select count(*), count(*) filter (where not ok), string_agg(n || '. ' || label, ' | ' order by n) filter (where not ok)
    into total, bad, failed from t.results;
  if bad > 0 then raise exception 'ECHEC : % vérification(s) sur % : %', bad, total, failed; end if;
  raise exception 'RESULTAT : % vérifications, toutes réussies (test annulé : rien n’est conservé)', total;
end $$;
