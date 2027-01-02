-- SPDX-License-Identifier: AGPL-3.0-only
-- Compartir un entreno terminado por link, visible SIN cuenta (/w/<código>).
--
-- share_code lo genera el cliente (nanoid), igual que routines.share_code:
-- la policy de workout_sessions ya deja al dueño actualizar su fila.
--
-- workout_share_preview se puede llamar sin sesión (el destinatario puede no
-- tener la app). Expone sólo lo que se ve en la pantalla pública: nombre,
-- fecha, duración, nombre visible del dueño y las series COMPLETADAS con
-- reps/peso/tiempo/distancia. Nunca notas, comentarios, RPE, peso corporal
-- ni el resto del perfil. Sesiones sin terminar no se comparten.
--
-- Down: drop function workout_share_preview(text);
--       alter table workout_sessions drop column share_code;

alter table workout_sessions add column if not exists share_code text unique;

create or replace function public.workout_share_preview(p_code text)
returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'name', s.name,
    'started_at', s.started_at,
    'ended_at', s.ended_at,
    'duration_seconds', s.duration_seconds,
    'owner', coalesce(p.display_name, p.username),
    'exercises', coalesce((
      select json_agg(json_build_object(
        'name', e.name,
        'image', e.images[1],
        'metric_kind', e.metric_kind,
        'sets', (
          select json_agg(json_build_object(
            'reps', ws.reps,
            'weight', ws.weight,
            'duration_seconds', ws.duration_seconds,
            'distance_m', ws.distance_m,
            'is_warmup', coalesce(ws.is_warmup, false),
            'drops', ws.drops
          ) order by ws.set_number)
          from workout_sets ws
          where ws.workout_exercise_id = we.id and ws.completed
        )
      ) order by we.position)
      from workout_exercises we
      join exercises e on e.id = we.exercise_id
      where we.session_id = s.id
        and exists (
          select 1 from workout_sets ws2
          where ws2.workout_exercise_id = we.id and ws2.completed
        )
    ), '[]'::json)
  )
  from workout_sessions s
  join profiles p on p.id = s.user_id
  where s.share_code = p_code and s.ended_at is not null
  limit 1;
$$;

grant execute on function public.workout_share_preview(text) to anon, authenticated;
