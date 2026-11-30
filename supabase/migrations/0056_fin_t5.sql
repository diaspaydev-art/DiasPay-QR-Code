-- Finition avant le pilote (T5) : écran « Signalements » du bureau de contrôle (maquette « Bureau signalements » ;
-- critère B-04 : un validateur suspend une opération signalée ; tant qu’elle est suspendue, aucun paiement ni libération).
--
-- 1. Deux sources de signalements (décision Q4 a), calculées à la lecture, jamais recopiées :
--    - ACCOUNT : activité suspecte d’un compte (security_events SUSPICIOUS_ACTIVITY, 0008 : trop de références inconnues
--      en une heure). Identifiant « ACC-<id de l’événement> ».
--    - DOCUMENT : pièce réutilisée par un autre demandeur : une pièce d’une opération soumise a la même empreinte qu’une
--      pièce plus ancienne d’une autre opération soumise, d’un autre initiateur (même règle que _hash_reuse, 0009, restreinte
--      à un autre demandeur ; pièces des témoins exclues). Identifiant « DOC-<id de la pièce la plus récente> ».
-- 2. signal_decisions : décisions du bureau, en ajout seul (journal des signalements) : SUSPENDED, DISMISSED, LIFTED, avec
--    motif obligatoire. Pour un signalement d’opération, chaque décision est aussi écrite au journal d’audit de l’opération
--    (OPERATION_SUSPENDED et OPERATION_RESUMED par _set_tx_status ; SIGNAL_DISMISSED), sans alerte aux parties.
-- 3. signal_queue() : signalements à traiter (ouverts, ou opération suspendue à lever), pour un validateur ; les actions
--    permises sont calculées ici (l’écran n’applique aucune règle).
-- 4. decide_signal(signal, action, motif) : SUSPEND (opération active seulement), DISMISS (« Classer sans suite »), LIFT
--    (« Lever la suspension », décision Q4 c). Un compte : « Classer sans suite » seulement (décision Q4 b). Tout validateur,
--    jamais sur son propre compte ni sur un dossier dont il est partie (décision Q4 d, VALIDATOR_IS_PARTY).
-- Aucun code d’erreur nouveau : NOT_FOUND, VALIDATION, REASON_REQUIRED, ALREADY_DECIDED, VALIDATOR_IS_PARTY, TX_NOT_ACTIVE,
-- TRANSITION_UNKNOWN, DISPUTE_OPEN, VALIDATOR_ONLY.

create table if not exists signal_decisions (
  id          bigint generated always as identity primary key,
  signal      text not null check (signal ~ '^(ACC-[0-9]+|DOC-[0-9a-f-]{36})$'),
  action      text not null check (action in ('SUSPENDED','DISMISSED','LIFTED')),
  reason      text not null check (length(trim(reason)) >= 3),
  tx_id       uuid references transactions(id),
  decided_by  uuid not null references profiles(id),
  created_at  timestamptz not null default now()
);
create index if not exists signal_decisions_signal on signal_decisions(signal, id);
alter table signal_decisions enable row level security;
drop policy if exists signal_decisions_staff_read on signal_decisions;
create policy signal_decisions_staff_read on signal_decisions for select using (is_validator());
revoke insert, update, delete on signal_decisions from anon, authenticated;

create or replace function _signal_decisions_immutable() returns trigger language plpgsql as $$
begin raise exception 'signal_decisions est en ajout seul'; end $$;
drop trigger if exists signal_decisions_immutable on signal_decisions;
create trigger signal_decisions_immutable before update or delete on signal_decisions
  for each row execute function _signal_decisions_immutable();

-- Pièces réutilisées par un autre demandeur : la pièce signalée (la plus récente), son opération, la première opération
-- antérieure qui porte la même empreinte, et leur nombre.
create or replace function _reused_documents() returns table (
  document_id uuid, tx_id uuid, kind text, created_at timestamptz, other_tx uuid, other_count int)
language sql stable security definer set search_path = public as $$
  select d.id, d.tx_id, d.kind, d.created_at,
         (array_agg(o.tx_id order by o.created_at, o.id))[1],
         count(distinct o.tx_id)::int
    from documents d
    join transactions t on t.id = d.tx_id
    join documents o on o.content_hash = d.content_hash and o.tx_id <> d.tx_id and o.deleted_at is null
                    and o.kind <> 'WITNESS_EVIDENCE' and (o.created_at, o.id) < (d.created_at, d.id)
    join transactions ot on ot.id = o.tx_id
   where d.content_hash is not null and d.deleted_at is null and d.kind <> 'WITNESS_EVIDENCE'
     and t.status <> 'DRAFT' and ot.status <> 'DRAFT'
     and coalesce(ot.initiator_id, ot.created_by) is distinct from coalesce(t.initiator_id, t.created_by)
   group by d.id, d.tx_id, d.kind, d.created_at
$$;

-- État d’un signalement d’après ses décisions : OPEN (aucune), SUSPENDED (opération suspendue par le bureau, à lever),
-- CLOSED (classé sans suite, suspension levée, ou opération reprise par un autre chemin).
create or replace function _signal_state(p_signal text, p_tx uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when x.action is null then 'OPEN'
    when x.action = 'SUSPENDED' and (select status from transactions where id = p_tx) = 'SUSPENDED' then 'SUSPENDED'
    else 'CLOSED' end
  from (select (select action from signal_decisions where signal = p_signal order by id desc limit 1) as action) x
$$;

create or replace function _signal_decisions_json(p_signal text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'action', s.action, 'reason', s.reason, 'byName', _staff_name(s.decided_by), 'byMe', s.decided_by = auth.uid(),
           'at', to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) order by s.id), '[]'::jsonb)
    from signal_decisions s where s.signal = p_signal
$$;

create or replace function signal_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform _require_validator();
  return coalesce((
    select jsonb_agg(x.j order by x.since desc) from (
      -- Activité suspecte d’un compte.
      select e.created_at as since, jsonb_build_object(
               'id', 'ACC-' || e.id, 'source', 'ACCOUNT', 'kind', coalesce(e.detail->>'reason', 'SUSPICIOUS_ACTIVITY'),
               'state', _signal_state('ACC-' || e.id, null),
               'since', to_char(e.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
               'accountRef', left(replace(e.user_id::text, '-', ''), 8),
               'count', coalesce((e.detail->>'count')::int, 0), 'window', e.detail->>'window',
               'isParty', e.user_id = auth.uid(),
               'actions', case when e.user_id = auth.uid() or _signal_state('ACC-' || e.id, null) <> 'OPEN' then '[]'::jsonb
                               else '["DISMISS"]'::jsonb end,
               'decisions', _signal_decisions_json('ACC-' || e.id)) as j
        from security_events e
       where e.kind = 'SUSPICIOUS_ACTIVITY' and e.user_id is not null
         and _signal_state('ACC-' || e.id, null) <> 'CLOSED'
      union all
      -- Pièce réutilisée par un autre demandeur.
      select r.created_at, jsonb_build_object(
               'id', 'DOC-' || r.document_id, 'source', 'DOCUMENT', 'kind', 'DOCUMENT_REUSED',
               'state', _signal_state('DOC-' || r.document_id, r.tx_id),
               'since', to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
               'txId', r.tx_id, 'reference', _tx_ref(r.tx_id), 'txStatus', t.status, 'documentKind', r.kind,
               'otherReference', _tx_ref(r.other_tx), 'otherCount', r.other_count,
               'vertical', t.vertical, 'purpose', t.purpose,
               'isParty', is_party(r.tx_id),
               'actions', case
                 when is_party(r.tx_id) then '[]'::jsonb
                 when _signal_state('DOC-' || r.document_id, r.tx_id) = 'SUSPENDED' then '["LIFT"]'::jsonb
                 when t.status = 'ACTIVE' then '["SUSPEND","DISMISS"]'::jsonb
                 else '["DISMISS"]'::jsonb end,
               'decisions', _signal_decisions_json('DOC-' || r.document_id))
        from _reused_documents() r join transactions t on t.id = r.tx_id
       where _signal_state('DOC-' || r.document_id, r.tx_id) <> 'CLOSED'
    ) x
  ), '[]'::jsonb);
end $$;

create or replace function decide_signal(p_signal text, p_action text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_me uuid; v_reason text := trim(coalesce(p_reason, '')); v_user uuid; v_tx uuid; v_state text; t transactions;
begin
  v_me := _require_validator();
  if p_action not in ('SUSPEND','DISMISS','LIFT') then perform _err('VALIDATION', 'Action inconnue', p_action); end if;
  if length(v_reason) < 3 then perform _err('REASON_REQUIRED', 'Motif obligatoire'); end if;
  perform pg_advisory_xact_lock(hashtext('signal:' || coalesce(p_signal, '')));
  if p_signal ~ '^ACC-[0-9]+$' then
    select user_id into v_user from security_events where id = substr(p_signal, 5)::bigint and kind = 'SUSPICIOUS_ACTIVITY';
    if v_user is null then perform _err('NOT_FOUND', 'Signalement introuvable'); end if;
    if v_user = v_me then perform _err('VALIDATOR_IS_PARTY', 'Un validateur ne peut pas traiter un signalement sur son propre compte'); end if;
    if p_action <> 'DISMISS' then perform _err('VALIDATION', 'Un signalement de compte se classe sans suite seulement'); end if;
    if _signal_state(p_signal, null) <> 'OPEN' then perform _err('ALREADY_DECIDED', 'Signalement déjà traité'); end if;
    insert into signal_decisions(signal, action, reason, decided_by) values (p_signal, 'DISMISSED', v_reason, v_me);
  elsif p_signal ~ '^DOC-[0-9a-f-]{36}$' then
    select r.tx_id into v_tx from _reused_documents() r where r.document_id = substr(p_signal, 5)::uuid;
    if v_tx is null then perform _err('NOT_FOUND', 'Signalement introuvable'); end if;
    if is_party(v_tx) then perform _err('VALIDATOR_IS_PARTY', 'Un validateur ne peut pas agir sur un dossier dont il est partie'); end if;
    v_state := _signal_state(p_signal, v_tx);
    select * into t from transactions where id = v_tx for update;
    if p_action = 'LIFT' then
      if v_state <> 'SUSPENDED' then perform _err('TRANSITION_UNKNOWN', 'L’opération n’est pas suspendue par ce signalement'); end if;
      if exists (select 1 from tranches where tx_id = v_tx and on_hold) then perform _err('DISPUTE_OPEN', 'Un litige avant paiement est en cours'); end if;
      perform _set_tx_status(v_tx, 'ACTIVE', v_me, 'OPERATION_RESUMED', jsonb_build_object('reason', v_reason, 'signal', p_signal));
      insert into signal_decisions(signal, action, reason, tx_id, decided_by) values (p_signal, 'LIFTED', v_reason, v_tx, v_me);
    else
      if v_state <> 'OPEN' then perform _err('ALREADY_DECIDED', 'Signalement déjà traité'); end if;
      if p_action = 'SUSPEND' then
        if t.status <> 'ACTIVE' then perform _err('TX_NOT_ACTIVE', 'L’opération n’est pas active'); end if;
        perform _set_tx_status(v_tx, 'SUSPENDED', v_me, 'OPERATION_SUSPENDED', jsonb_build_object('reason', v_reason, 'signal', p_signal));
        insert into signal_decisions(signal, action, reason, tx_id, decided_by) values (p_signal, 'SUSPENDED', v_reason, v_tx, v_me);
      else
        insert into audit_log(tx_id, actor_id, event, payload)
        values (v_tx, v_me, 'SIGNAL_DISMISSED', jsonb_build_object('reason', v_reason, 'signal', p_signal));
        insert into signal_decisions(signal, action, reason, tx_id, decided_by) values (p_signal, 'DISMISSED', v_reason, v_tx, v_me);
      end if;
    end if;
  else
    perform _err('NOT_FOUND', 'Signalement introuvable');
  end if;
  return jsonb_build_object('signal', p_signal, 'state', _signal_state(p_signal, v_tx), 'decisions', _signal_decisions_json(p_signal));
end $$;

revoke all on function _signal_decisions_immutable(), _reused_documents(), _signal_state(text, uuid), _signal_decisions_json(text)
  from public, anon, authenticated;
revoke all on function signal_queue(), decide_signal(text, text, text) from public, anon;
grant execute on function signal_queue(), decide_signal(text, text, text) to authenticated;
revoke all on signal_decisions from anon;
grant select on signal_decisions to authenticated;
