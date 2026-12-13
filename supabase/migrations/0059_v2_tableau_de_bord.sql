-- Refonte v2, T8 : tableau de bord du bureau de contrôle (maquette W-00), en lecture seule.
--
-- Quatre fonctions, toutes « stable », « security definer », search_path fixé, réservées au personnel (contrôle de rôle
-- dans la fonction, comme les écrans) ; revoke pour public et anon, execute pour authenticated seulement :
--   bo_dashboard(du, au, module)  indicateurs de la période (validateurs) ; litiges : administrateurs seulement (comme
--                                 bo_disputes), sinon « disputes » vaut null et l’écran affiche « — » ;
--   bo_dashboard_queues()         files de travail avec ancienneté, lues dans les vues et fonctions des écrans
--                                 (bo_dossiers, bo_evidence_queue, enrolment_queue, signal_queue ; bo_disputes pour les
--                                 administrateurs, sinon null) : mêmes droits que les écrans ;
--   bo_dashboard_activity(n)      dernières lignes du journal d’audit (événement, date, référence courte), validateurs ;
--   bo_dashboard_services(du, au) mode simulé, second facteur exigé, vérification de la chaîne du journal (verify_audit)
--                                 sur les opérations touchées dans la période, plafonnée ; le reste n’existe pas (« — »).
--
-- Aucune donnée n’est créée ni modifiée (hors trois réglages et des index). Aucun solde : « montant réglé » est le total des
-- paiements confirmés de la plateforme, une ligne par devise, jamais additionné entre devises.
--
-- Réglages (app_config, paramètres ouverts) : dashboard_timezone (découpage par jour, défaut Africa/Douala),
-- dashboard_max_days (plafond de la période, défaut 92 jours), dashboard_chain_check_max (opérations vérifiées, défaut 200).
--
-- Index (filtres par date ; noms ci-dessous, lus par EXPLAIN) :
--   audit_log_event_created            audit_log(event, created_at)          soumissions, décisions, délai, série
--   payment_attempts_status_completed  payment_attempts(status, completed_at) paiements confirmés, montant réglé, série
--   payment_attempts_created           payment_attempts(created_at)          tentatives par moyen, taux de réussite
--   request_messages_kind_created      request_messages(kind, created_at)    demandes d’informations
--   enrolment_events_event_created     enrolment_events(event, created_at)   nouveaux comptes N1
--   disputes_status                    disputes(status)                      litiges ouverts
-- Les jointures passent par les clés primaires (transactions, tranches) et transaction_parties(tx_id, user_id, role).

insert into app_config(key, value) values
  ('dashboard_timezone', 'Africa/Douala'),
  ('dashboard_max_days', '92'),
  ('dashboard_chain_check_max', '200')
on conflict (key) do nothing;

create index if not exists audit_log_event_created on audit_log(event, created_at);
create index if not exists payment_attempts_status_completed on payment_attempts(status, completed_at);
create index if not exists payment_attempts_created on payment_attempts(created_at);
create index if not exists request_messages_kind_created on request_messages(kind, created_at);
create index if not exists enrolment_events_event_created on enrolment_events(event, created_at);
create index if not exists disputes_status on disputes(status);

-- Fenêtre d’une période : fuseau du réglage (repli Africa/Douala s’il est inconnu), bornes du jour local, plafond.
-- Par défaut : les 14 derniers jours, aujourd’hui compris. Interne : aucun droit pour les rôles de l’API.
create or replace function _dashboard_window(p_from date, p_to date,
  out tz text, out d_from date, out d_to date, out t_from timestamptz, out t_to timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_max int;
begin
  tz := coalesce((select value from app_config where key = 'dashboard_timezone'), 'Africa/Douala');
  if not exists (select 1 from pg_timezone_names where name = tz) then tz := 'Africa/Douala'; end if;
  v_max := greatest(1, coalesce(nullif((select value from app_config where key = 'dashboard_max_days'), '')::int, 92));
  d_to := coalesce(p_to, (now() at time zone tz)::date);
  d_from := coalesce(p_from, d_to - 13);
  if d_from > d_to or (d_to - d_from + 1) > v_max then
    perform _err('PERIOD_INVALID', 'Période invalide ou plus longue que le plafond (' || v_max || ' jours)');
  end if;
  t_from := (d_from::timestamp) at time zone tz;
  t_to := ((d_to + 1)::timestamp) at time zone tz;
end $$;

create or replace function bo_dashboard(p_from date default null, p_to date default null, p_module text default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w record; v_admin boolean; r jsonb;
begin
  perform _require_validator();
  v_admin := is_admin();
  select * into w from _dashboard_window(p_from, p_to);

  with
  sub as (   -- soumissions (REQUEST_SUBMITTED : les retours à SUBMITTED portent d’autres événements)
    select a.created_at from audit_log a join transactions tx on tx.id = a.tx_id
     where a.event = 'REQUEST_SUBMITTED' and a.created_at >= w.t_from and a.created_at < w.t_to
       and (p_module is null or tx.vertical = p_module)),
  paid as (
    select pa.completed_at, pa.currency, pa.amount_minor from payment_attempts pa join transactions tx on tx.id = pa.tx_id
     where pa.status = 'CONFIRMED' and pa.completed_at >= w.t_from and pa.completed_at < w.t_to
       and (p_module is null or tx.vertical = p_module)),
  att as (
    select pa.method, pa.status from payment_attempts pa join transactions tx on tx.id = pa.tx_id
     where pa.created_at >= w.t_from and pa.created_at < w.t_to and (p_module is null or tx.vertical = p_module)),
  dec as (   -- décisions du payeur (journal) : acceptation et paiement, refus, question, contestation
    select a.tranche_id, a.event, a.created_at from audit_log a
      join transaction_parties tp on tp.tx_id = a.tx_id and tp.user_id = a.actor_id and tp.role = 'PAYER'
      join transactions tx on tx.id = a.tx_id
     where a.event in ('REQUEST_ACCEPTED', 'REQUEST_REJECTED', 'INFO_REQUESTED', 'DISPUTE_OPENED') and a.tranche_id is not null
       and (p_module is null or tx.vertical = p_module)),
  first_dec as (   -- première décision de chaque demande, après sa réception par le payeur
    select d.tranche_id, min(d.created_at) as at from dec d join tranches tr on tr.id = d.tranche_id
     where tr.first_viewed_at is not null and d.created_at >= tr.first_viewed_at group by d.tranche_id),
  delay as (
    select extract(epoch from (f.at - tr.first_viewed_at)) / 3600.0 as hours from first_dec f join tranches tr on tr.id = f.tranche_id
     where f.at >= w.t_from and f.at < w.t_to),
  days as (select generate_series(w.d_from, w.d_to, interval '1 day')::date as day)
  select jsonb_build_object(
    'period', jsonb_build_object('from', w.d_from, 'to', w.d_to, 'timezone', w.tz, 'days', w.d_to - w.d_from + 1),
    'module', p_module,
    'submitted', (select count(*) from sub),
    'paymentsConfirmed', (select count(*) from paid),
    'attempts', (select jsonb_build_object('confirmed', count(*) filter (where status = 'CONFIRMED'),
                                           'failed', count(*) filter (where status = 'FAILED')) from att),
    'settled', coalesce((select jsonb_agg(jsonb_build_object('currency', currency, 'amountMinor', total, 'count', n) order by currency)
                           from (select currency::text as currency, sum(amount_minor) as total, count(*) as n from paid group by currency) s), '[]'::jsonb),
    'decisionDelay', (select jsonb_build_object('medianHours', round((percentile_cont(0.5) within group (order by hours))::numeric, 1),
                                                'sample', count(*)) from delay),
    'infoRequests', (select count(*) from request_messages rm join transactions tx on tx.id = rm.tx_id
                      where rm.kind = 'INFO_REQUEST' and rm.created_at >= w.t_from and rm.created_at < w.t_to
                        and (p_module is null or tx.vertical = p_module)),
    'newN1', (select count(*) from enrolment_events e
               where e.event = 'LEVEL_CHANGED' and e.payload ->> 'to' = 'N1' and e.created_at >= w.t_from and e.created_at < w.t_to),
    'disputes', case when v_admin then (
        select jsonb_build_object('open', count(*) filter (where d.status <> 'RESOLVED'),
                                  'openAfterPayment', count(*) filter (where d.status <> 'RESOLVED' and not d.before_payment),
                                  'openedInPeriod', count(*) filter (where d.opened_at >= w.t_from and d.opened_at < w.t_to))
          from disputes d join transactions tx on tx.id = d.tx_id where p_module is null or tx.vertical = p_module)
      else null end,
    'byModule', coalesce((select jsonb_agg(jsonb_build_object('code', m.code, 'label', m.label_fr, 'submitted', coalesce(c.n, 0))
                                           order by coalesce(c.n, 0) desc, m.display_order)
                            from request_modules m
                            left join (select tx.vertical, count(*) as n from audit_log a join transactions tx on tx.id = a.tx_id
                                        where a.event = 'REQUEST_SUBMITTED' and a.created_at >= w.t_from and a.created_at < w.t_to
                                        group by tx.vertical) c on c.vertical = m.code
                           where m.enabled or coalesce(c.n, 0) > 0), '[]'::jsonb),
    'payerDecisions', (select jsonb_build_object(
                          'accepted', count(*) filter (where event = 'REQUEST_ACCEPTED'),
                          'rejected', count(*) filter (where event = 'REQUEST_REJECTED'),
                          'info', count(*) filter (where event = 'INFO_REQUESTED'),
                          'disputed', count(*) filter (where event = 'DISPUTE_OPENED'))
                         from dec where created_at >= w.t_from and created_at < w.t_to),
    'byMethod', coalesce((select jsonb_agg(jsonb_build_object('method', method, 'confirmed', ok, 'failed', ko, 'pending', wait) order by method)
                            from (select method, count(*) filter (where status = 'CONFIRMED') as ok, count(*) filter (where status = 'FAILED') as ko,
                                         count(*) filter (where status in ('INITIATED', 'PENDING')) as wait from att group by method) s), '[]'::jsonb),
    'series', (select jsonb_agg(jsonb_build_object('day', d.day,
                  'submitted', (select count(*) from sub where (sub.created_at at time zone w.tz)::date = d.day),
                  'paid', (select count(*) from paid where (paid.completed_at at time zone w.tz)::date = d.day)) order by d.day)
                 from days d)
  ) into r;
  return r;
end $$;

-- Files de travail : nombre et date du plus ancien élément, lus avec les droits des écrans. Litiges : administrateurs.
create or replace function bo_dashboard_queues() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_enr jsonb; v_sig jsonb;
begin
  perform _require_validator();
  v_enr := enrolment_queue();
  v_sig := signal_queue();
  return jsonb_build_array(
    (select jsonb_build_object('queue', 'dossiers', 'count', count(*), 'oldest', min(submitted_at)) from bo_dossiers),
    (select jsonb_build_object('queue', 'preuves', 'count', count(*), 'oldest', min(submitted_at)) from bo_evidence_queue),
    jsonb_build_object('queue', 'enrolements', 'count', jsonb_array_length(coalesce(v_enr, '[]'::jsonb)),
      'oldest', (select min((e ->> 'submittedAt')::timestamptz) from jsonb_array_elements(coalesce(v_enr, '[]'::jsonb)) e)),
    jsonb_build_object('queue', 'signalements', 'count', jsonb_array_length(coalesce(v_sig, '[]'::jsonb)),
      'oldest', (select min((s ->> 'since')::timestamptz) from jsonb_array_elements(coalesce(v_sig, '[]'::jsonb)) s)),
    case when is_admin()
      then (select jsonb_build_object('queue', 'litiges', 'count', count(*), 'oldest', min(opened_at)) from bo_disputes where status <> 'RESOLVED')
      else jsonb_build_object('queue', 'litiges', 'count', null, 'oldest', null) end
  );
end $$;

-- Activité récente du journal d’audit : événement, date et référence courte de l’opération (aucune donnée personnelle).
create or replace function bo_dashboard_activity(p_limit int default 10) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require_validator();
  return coalesce((select jsonb_agg(jsonb_build_object('event', a.event, 'at', a.created_at, 'reference', _tx_ref(a.tx_id)) order by a.id desc)
                     from (select id, event, created_at, tx_id from audit_log order by id desc limit least(greatest(coalesce(p_limit, 10), 1), 50)) a), '[]'::jsonb);
end $$;

-- État des services : seuls les réglages et la chaîne du journal existent ; le reste est « non disponible » côté écran.
create or replace function bo_dashboard_services(p_from date default null, p_to date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w record; v_cap int; v_checked int := 0; v_invalid int := 0; v_tx uuid;
begin
  perform _require_validator();
  select * into w from _dashboard_window(p_from, p_to);
  v_cap := greatest(1, coalesce(nullif((select value from app_config where key = 'dashboard_chain_check_max'), '')::int, 200));
  for v_tx in select tx_id from audit_log where created_at >= w.t_from and created_at < w.t_to
              group by tx_id order by max(id) desc limit v_cap loop
    v_checked := v_checked + 1;
    if not verify_audit(v_tx) then v_invalid := v_invalid + 1; end if;
  end loop;
  return jsonb_build_object(
    'mockMode', coalesce((select value from app_config where key = 'mock_mode'), 'false') = 'true',
    'requireStaffMfa', coalesce((select value from app_config where key = 'require_staff_mfa'), 'false') = 'true',
    'auditChain', jsonb_build_object('checked', v_checked, 'invalid', v_invalid, 'cap', v_cap));
end $$;

revoke all on function _dashboard_window(date, date) from public, anon, authenticated;
revoke all on function bo_dashboard(date, date, text) from public, anon;
revoke all on function bo_dashboard_queues() from public, anon;
revoke all on function bo_dashboard_activity(int) from public, anon;
revoke all on function bo_dashboard_services(date, date) from public, anon;
grant execute on function bo_dashboard(date, date, text) to authenticated;
grant execute on function bo_dashboard_queues() to authenticated;
grant execute on function bo_dashboard_activity(int) to authenticated;
grant execute on function bo_dashboard_services(date, date) to authenticated;
