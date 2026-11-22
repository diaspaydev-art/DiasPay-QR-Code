-- Remet UN compte de test du lot B dans son état initial, sans toucher aux autres ni au mot de passe (développement seulement).
--   scripts/db.sh reset-account lotb.contrat@diaspay.test
-- Appelé par les suites (contrat, bout en bout) au début de chaque test qui suppose cet état : les suites ne dépendent plus
-- d’un `scripts/db.sh seed-staff` lancé juste avant, ni de l’ordre des tests. Même remise à zéro que seed-staff.sql pour ces
-- comptes (la liste et les numéros y sont repris à l’identique) : aucun numéro (ou celui prévu), niveau N0, aucun profil
-- complet, plus partie à aucune demande, dossier d’enrôlement ouvert clos (le journal d’enrôlement est immuable).
-- Refusé hors mock_mode et pour toute adresse hors de cette liste.
select set_config('reset.email', lower(:'email'), false) is not null as ok;
begin;

create temporary table reset_seed(id uuid, email text, phone text, full_name text) on commit drop;
insert into reset_seed
select * from (values
  ('d5000000-0000-4000-8000-000000000011'::uuid, 'lotb.contrat@diaspay.test', null::text, ''),
  ('d5000000-0000-4000-8000-000000000012'::uuid, 'lotb.e2e@diaspay.test',     null::text, ''),
  ('d5000000-0000-4000-8000-000000000013'::uuid, 'lotb.n1@diaspay.test',      '33639980023', 'Contrat N1 (test)')) v
where v.column2 = current_setting('reset.email');

do $$
begin
  if coalesce((select value from app_config where key = 'mock_mode'), 'false') <> 'true' then
    raise exception 'reset-test-account.sql refusé : app_config.mock_mode n’est pas ''true'' (projet de production ?)';
  end if;
  if not exists (select 1 from reset_seed) then
    raise exception 'reset-test-account.sql : % n’est pas un compte de test du lot B (lotb.contrat, lotb.e2e, lotb.n1)', current_setting('reset.email');
  end if;
  if not exists (select 1 from auth.users u join reset_seed s on s.id = u.id) then
    raise exception 'reset-test-account.sql : compte absent ; lancer d’abord scripts/db.sh seed-staff';
  end if;
end $$;

update transaction_parties set user_id = null where user_id in (select id from reset_seed);
update enrolment_cases set status = 'REJECTED', rejection_reason = 'Remise à zéro du compte de test', reviewed_at = now()
 where profile_id in (select id from reset_seed) and status not in ('APPROVED','REJECTED');
update auth.users u set phone = s.phone, phone_confirmed_at = case when s.phone is not null then coalesce(u.phone_confirmed_at, now()) end,
       phone_change = '', phone_change_token = '', phone_change_sent_at = null, updated_at = now()
from reset_seed s where u.id = s.id;
-- Compte sans numéro : aucune identité « phone » ne reste d’un essai précédent.
delete from auth.identities i using reset_seed s where i.user_id = s.id and i.provider = 'phone' and s.phone is null;
insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), s.id, s.id::text, 'phone', jsonb_build_object('sub', s.id::text, 'phone', s.phone, 'phone_verified', true, 'email_verified', false),
       null, now(), now()
from reset_seed s
where s.phone is not null and not exists (select 1 from auth.identities i where i.user_id = s.id and i.provider = 'phone');
update profiles p set full_name = s.full_name, country = case when s.phone is not null then 'FR' end,
       primary_role = case when s.phone is not null then 'PAYER' end, enrolment_level = 'N0', phone = s.phone, platform_role = 'USER'
from reset_seed s where p.id = s.id;

commit;
select email || ' remis à l’état initial' as reset from auth.users where email = current_setting('reset.email');
