-- Comptes du personnel de TEST (bureau de contrôle) : adresse e-mail et mot de passe, rôle de plateforme.
-- JAMAIS en production : le script s’arrête si app_config.mock_mode n’est pas 'true'. Idempotent.
-- Mot de passe : variable psql « staff_password », lue dans .env.local à la racine (E2E_STAFF_PASSWORD) par
--   scripts/db.sh seed-staff
-- Les comptes sont écrits directement dans auth.users (SQL, hachage bcrypt comme Supabase Auth), pas par l’API
-- d’administration : la longueur minimale du projet (minimum_password_length, 10 depuis le lot B) n’est donc pas
-- appliquée par Supabase ici ; le script l’impose lui-même (12 au moins, et jamais moins que password_min_length).
-- Après l’écriture, chaque compte est relu : adresse confirmée, mot de passe vérifiable, identité e-mail, aucun
-- bannissement ; sinon le script échoue (rien n’est validé). scripts/db.sh essaie ensuite une vraie connexion.
-- En production, les comptes du personnel sont nominatifs, créés dans le tableau de bord Supabase
-- (Authentication > Users > Add user), puis reçoivent leur rôle par SQL : voir docs/backoffice.md.
-- Le résultat de set_config n’est jamais affiché (il contiendrait le mot de passe) : seulement « ok ».
select set_config('seed.staff_password', :'staff_password', false) is not null as ok;
begin;

do $$
begin
  if coalesce((select value from app_config where key = 'mock_mode'), 'false') <> 'true' then
    raise exception 'seed-staff.sql refusé : app_config.mock_mode n’est pas ''true'' (projet de production ?)';
  end if;
  if length(current_setting('seed.staff_password')) < greatest(12, coalesce((select value::int from app_config where key = 'password_min_length'), 0)) then
    raise exception 'E2E_STAFF_PASSWORD trop court : 12 caractères minimum (et au moins app_config.password_min_length) ; mot de passe non posé';
  end if;
end $$;

create temporary table staff_seed(id uuid, email text, phone text, full_name text, role text) on commit drop;
insert into staff_seed values
 ('d5000000-0000-4000-8000-000000000001', 'validateur.a@diaspay.test',      null,          'Validateur A (test)',          'VALIDATOR'),
 ('d5000000-0000-4000-8000-000000000002', 'validateur.b@diaspay.test',      null,          'Validateur B (test)',          'VALIDATOR'),
 ('d5000000-0000-4000-8000-000000000003', 'administrateur@diaspay.test',    null,          'Administratrice (test)',       'ADMIN'),
 -- Validateur qui est aussi payeur dans un dossier de test (invité par ce numéro, réservé aux tests automatisés).
 ('d5000000-0000-4000-8000-000000000004', 'validateur.partie@diaspay.test', '33639980014', 'Validateur partie (test)',     'VALIDATOR'),
 -- Utilisateur ordinaire avec un mot de passe : la connexion au bureau de contrôle doit lui être refusée.
 ('d5000000-0000-4000-8000-000000000005', 'utilisateur@diaspay.test',       null,          'Utilisateur ordinaire (test)', 'USER'),
 -- Lot B : comptes créés par e-mail, sans numéro (tests de contrat et de bout en bout de la connexion par e-mail et de
 -- l’étape du téléphone). Remis sans numéro, au niveau N0 et sans profil à chaque exécution (voir plus bas).
 ('d5000000-0000-4000-8000-000000000011', 'lotb.contrat@diaspay.test',      null,          '',                             'USER'),
 ('d5000000-0000-4000-8000-000000000012', 'lotb.e2e@diaspay.test',          null,          '',                             'USER'),
 -- Lot B (T6) : compte N0 avec numéro vérifié (test à code fixe), pour le dépôt N1 de la suite de contrat (connexion par SMS).
 ('d5000000-0000-4000-8000-000000000013', 'lotb.n1@diaspay.test',           '33639980023', 'Contrat N1 (test)',            'USER');

-- Création comme le fait Supabase Auth pour un compte e-mail confirmé (colonnes de jetons à '' et non NULL).
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, phone, phone_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', s.id, 'authenticated', 'authenticated', s.email,
       extensions.crypt(current_setting('seed.staff_password'), extensions.gen_salt('bf')), now(), s.phone, case when s.phone is not null then now() end,
       '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', s.full_name), now(), now(), '', '', '', ''
from staff_seed s
where not exists (select 1 from auth.users u where u.id = s.id or u.email = s.email);

-- Réexécution : nouveau mot de passe éventuel, e-mail confirmé.
update auth.users u set encrypted_password = extensions.crypt(current_setting('seed.staff_password'), extensions.gen_salt('bf')),
       email_confirmed_at = coalesce(u.email_confirmed_at, now()), updated_at = now()
from staff_seed s where u.id = s.id;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), s.id, s.id::text, 'email', jsonb_build_object('sub', s.id::text, 'email', s.email, 'email_verified', true, 'phone_verified', false),
       null, now(), now()
from staff_seed s
where not exists (select 1 from auth.identities i where i.user_id = s.id and i.provider = 'email');

-- Rôle de plateforme (le déclencheur guard_profile ne bloque que les rôles anon et authenticated).
update profiles p set full_name = s.full_name, platform_role = s.role::platform_role, country = 'CM', locale = 'fr'
from staff_seed s where p.id = s.id and s.email not like 'lotb.%';

-- Lot B : comptes e-mail remis à l’état « tout juste créés » (aucun numéro, aucun profil, niveau N0) : ils ne sont plus
-- parties d’aucune demande (l’invitation par téléphone reste, sans titulaire), et un dossier d’enrôlement ouvert est clos
-- (le journal d’enrôlement est immuable : rien n’est supprimé).
update transaction_parties set user_id = null where user_id in (select id from staff_seed where email like 'lotb.%');
update enrolment_cases set status = 'REJECTED', rejection_reason = 'Remise à zéro du compte de test', reviewed_at = now()
 where profile_id in (select id from staff_seed where email like 'lotb.%') and status not in ('APPROVED','REJECTED');
update auth.users u set phone = s.phone, phone_confirmed_at = case when s.phone is not null then coalesce(u.phone_confirmed_at, now()) end,
       phone_change = '', phone_change_token = '', updated_at = now()
from staff_seed s where u.id = s.id and s.email like 'lotb.%';
update profiles p set full_name = s.full_name, country = case when s.phone is not null then 'FR' end,
       primary_role = case when s.phone is not null then 'PAYER' end, enrolment_level = 'N0', phone = s.phone, platform_role = 'USER'
from staff_seed s where p.id = s.id and s.email like 'lotb.%';
-- La connexion par SMS du compte N1 doit trouver son identité « phone » (comme une inscription par SMS).
insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), s.id, s.id::text, 'phone', jsonb_build_object('sub', s.id::text, 'phone', s.phone, 'phone_verified', true, 'email_verified', false),
       null, now(), now()
from staff_seed s
where s.email like 'lotb.%' and s.phone is not null and not exists (select 1 from auth.identities i where i.user_id = s.id and i.provider = 'phone');

-- Relecture : tout compte inutilisable fait échouer le script (la transaction est annulée).
do $$
declare bad text;
begin
  select string_agg(s.email || ' (' || concat_ws(', ',
           case when u.id is null then 'absent' end,
           case when u.email_confirmed_at is null then 'adresse non confirmée' end,
           case when u.encrypted_password is distinct from extensions.crypt(current_setting('seed.staff_password'), u.encrypted_password)
                then 'mot de passe non posé' end,
           case when u.banned_until > now() then 'banni' end,
           case when u.deleted_at is not null then 'supprimé' end,
           case when not exists (select 1 from auth.identities i where i.user_id = s.id and i.provider = 'email') then 'identité e-mail absente' end
         ) || ')', '; ')
    into bad
    from staff_seed s left join auth.users u on u.id = s.id
   where u.id is null or u.email_confirmed_at is null or u.banned_until > now() or u.deleted_at is not null
      or u.encrypted_password is distinct from extensions.crypt(current_setting('seed.staff_password'), u.encrypted_password)
      or not exists (select 1 from auth.identities i where i.user_id = s.id and i.provider = 'email');
  if bad is not null then
    raise exception 'seed-staff : comptes inutilisables, rien n’est enregistré : %', bad;
  end if;
end $$;

commit;
select set_config('seed.staff_password', '', false) is not null as ok;
select email, full_name, platform_role from auth.users u join profiles p on p.id = u.id where u.email like '%@diaspay.test' order by email;
