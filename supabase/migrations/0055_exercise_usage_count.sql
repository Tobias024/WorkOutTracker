-- SPDX-License-Identifier: AGPL-3.0-only
-- exercise_last_used() devuelve también `uses`: en cuántas sesiones hizo el
-- usuario cada ejercicio.
--
-- Por qué: el reemplazo de ejercicio durante el entreno ordena las opciones
-- por las más usadas, y sólo había la fecha del último uso. Contar acá evita
-- bajar el historial al cliente.
--
-- Agregar una columna a RETURNS TABLE obliga a drop + create, que pierde los
-- grants: se reponen igual que estaban (sólo authenticated; anon/public no).
-- Compatible con clientes viejos: sólo suma una columna.
--
-- Down: drop function exercise_last_used() y re-aplicar la de 0046.

begin;

drop function if exists public.exercise_last_used();

create function public.exercise_last_used()
returns table (exercise_id uuid, last_at timestamptz, uses integer)
language sql stable security invoker set search_path = public as $$
  select we.exercise_id, max(s.started_at) as last_at,
         count(distinct s.id)::integer as uses
  from workout_sessions s
  join workout_exercises we on we.session_id = s.id
  where s.user_id = (select auth.uid())
  group by we.exercise_id;
$$;

revoke execute on function public.exercise_last_used() from public, anon;
grant execute on function public.exercise_last_used() to authenticated;

commit;
