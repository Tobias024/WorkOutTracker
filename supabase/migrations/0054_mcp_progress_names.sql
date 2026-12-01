-- SPDX-License-Identifier: AGPL-3.0-only
-- mcp_get_progress devuelve también slug y name de cada ejercicio.
--
-- Por qué: sólo traía exercise_id, y la IA conectada resolvía los nombres
-- cruzando con las rutinas. Un ejercicio hecho que no está en ninguna rutina
-- le quedaba como un UUID suelto, y la única forma de nombrarlo era bajar el
-- catálogo entero (~900 ejercicios) con list_exercises.
--
-- Cambiar las columnas de RETURNS TABLE no se puede con create or replace:
-- hay que dropear y recrear, y con eso se pierden los grants, que se reponen
-- igual que estaban (anon/authenticated: la autoridad es el token, que valida
-- mcp_authenticate adentro). Todo en una transacción para que no haya un
-- instante sin la función.
--
-- Down: drop function mcp_get_progress(text) y re-aplicar la de 0047.

begin;

drop function if exists mcp_get_progress(text);

create function mcp_get_progress(p_access_token text)
returns table (
  exercise_id uuid,
  slug text,
  name text,
  best_e1rm numeric,
  last_weight numeric,
  last_reps integer,
  last_date date,
  times integer
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_user uuid := mcp_authenticate(p_access_token);
begin
  return query
    with sets as (
      select we.exercise_id as ex_id, ws as ws_row, ws.weight, ws.reps, ws.set_number,
             coalesce(s.started_at, s.created_at) as occurred_at
      from workout_sessions s
      join workout_exercises we on we.session_id = s.id
      join workout_sets ws on ws.workout_exercise_id = we.id and ws.completed
      where s.user_id = v_user
    ),
    agg as (
      select ex_id, max(set_estimate_1rm(ws_row)) as best_e1rm, count(*) as times
      from sets
      group by ex_id
    ),
    last_per_ex as (
      select distinct on (ex_id) ex_id, weight as last_weight, reps as last_reps,
             occurred_at::date as last_date
      from sets
      order by ex_id, occurred_at desc, set_number desc
    )
    select agg.ex_id, e.slug, e.name, agg.best_e1rm, last_per_ex.last_weight,
           last_per_ex.last_reps, last_per_ex.last_date, agg.times::integer
    from agg
    join last_per_ex using (ex_id)
    left join exercises e on e.id = agg.ex_id
    order by agg.times desc;
end $$;

grant execute on function mcp_get_progress(text) to anon, authenticated;

commit;
