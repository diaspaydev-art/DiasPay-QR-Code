-- Lot C (T7), correctif de 0046 (appliquée, non modifiée) : l’ordre d’évaluation d’un AND n’est pas garanti par PostgreSQL.
-- _recent_sms_otp() ne lève plus jamais d’erreur (fenêtre absente : faux) ; c’est _step_up_required(), toujours évalué, qui
-- répond NOT_CONFIGURED quand un seuil s’applique sans fenêtre. Sans seuil (défaut), aucun réglage n’est lu au-delà du seuil :
-- un paiement ne peut pas être refusé parce que la fenêtre manque.

create or replace function _step_up_required(p_currency text, p_amount_minor bigint) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_threshold bigint; v_window int;
begin
  v_threshold := ((select value::jsonb from app_config where key = 'step_up_threshold') ->> upper(p_currency))::bigint;
  if v_threshold is null or p_amount_minor < v_threshold then return false; end if;
  v_window := (select value::int from app_config where key = 'step_up_window_seconds');
  if v_window is null or v_window <= 0 then perform _err('NOT_CONFIGURED', 'Fenêtre de l’authentification renforcée non configurée'); end if;
  return true;
end $$;

create or replace function _recent_sms_otp() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select value::int from app_config where key = 'step_up_window_seconds'), 0) > 0
     and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt()->'amr') = 'array' then auth.jwt()->'amr' else '[]'::jsonb end) e
                 where jsonb_typeof(e) = 'object' and e->>'method' = 'otp'
                   and (e->>'timestamp')::bigint >= extract(epoch from now())::bigint
                       - (select value::int from app_config where key = 'step_up_window_seconds'))
$$;

revoke all on function _step_up_required(text, bigint) from public, anon, authenticated;
revoke all on function _recent_sms_otp() from public, anon, authenticated;
