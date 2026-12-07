-- SPDX-License-Identifier: AGPL-3.0-only
-- Avisos de ranking ("subiste" / "te pasaron") alineados con el ranking que
-- ve el usuario.
--
-- Bug: el lunes llegaban "¡Subiste! Estás 1º… pasaste a Nacho" con todos en 0
-- en el ranking. Tres causas en detect_rank_overtakes:
--   1. Contaba una ventana móvil de 7 días (now() - 7 days, por created_at);
--      el ranking cuenta la semana de lunes a domingo (started_at). El lunes
--      el ranking arranca en 0 pero la ventana seguía sumando jueves/viernes,
--      y al "caerse" sesiones viejas de otros, uno subía sin entrenar.
--   2. Desempataba con row_number() por id: con todos empatados el puesto era
--      arbitrario por uuid. Ahora rank(): empate = mismo puesto, no "pasar".
--   3. Comparaba contra el puesto guardado aunque fuera de la semana anterior.
--      rank_state guarda ahora la semana; sólo se compara dentro de la misma.
-- Además cuenta "series" igual que el ranking (is_hard_set con el objetivo de
-- cada uno, no reps>=5 y rpe>=7 fijos), y sólo avisa si el usuario tiene
-- series esta semana: a quien está en 0 no "lo pasan" ni "pasa" a nadie.
--
-- Zona horaria fija (Argentina): corre en el cron/servidor sin la del usuario;
-- es la de todos los usuarios hoy. El ranking usa la del dispositivo.
--
-- Las filas existentes de rank_state quedan con week null: la primera corrida
-- tras esto no avisa nada (no hay puesto de esta semana con qué comparar).
--
-- Down: re-aplicar detect_rank_overtakes de 0051 y
--       alter table rank_state drop column week;

alter table rank_state add column if not exists week date;

create or replace function detect_rank_overtakes()
returns table (
  user_id uuid,
  kind text,
  other_name text,
  other_id uuid,
  new_rank integer
)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  c_tz constant text := 'America/Argentina/Buenos_Aires';
  v_week date := date_trunc('week', now() at time zone c_tz)::date;
  v_since timestamptz := date_trunc('week', now() at time zone c_tz) at time zone c_tz;
  r record;
  v_rank integer;
  v_prev integer;
  v_prev_week date;
  v_prev_ahead uuid;
  v_prev_ahead_vol numeric;
  v_myvol numeric;
  v_ahead uuid;
  v_name text;
begin
  for r in
    select p.id as uid from profiles p
    where exists (
      select 1 from friendships f
      where f.status = 'accepted'
        and (f.requester_id = p.id or f.addressee_id = p.id)
    )
  loop
    select rs.rank, rs.week, rs.ahead_id
      into v_prev, v_prev_week, v_prev_ahead
    from rank_state rs where rs.user_id = r.uid;

    with scope as (
      select id from friend_ids(r.uid) as t(id)
    ),
    vols as (
      select sc.id as id,
             coalesce(count(ws.id) filter (
               where ws.completed and not coalesce(ws.is_warmup, false)
                 and is_hard_set(ws.reps, ws.rpe, pr.training_profile)
             ), 0)::numeric as vol
      from scope sc
      join profiles pr on pr.id = sc.id
      left join workout_sessions ses
        on ses.user_id = sc.id and ses.started_at >= v_since
      left join workout_exercises we on we.session_id = ses.id
      left join workout_sets ws on ws.workout_exercise_id = we.id
      group by sc.id
    ),
    ranked as (
      select id, vol, rank() over (order by vol desc) as rnk from vols
    )
    select me.rnk, me.vol,
           -- El más cercano ESTRICTAMENTE arriba (un empate no está arriba).
           (select a.id from ranked a where a.vol > me.vol
             order by a.vol, a.id limit 1),
           (select a.vol from ranked a where a.id = v_prev_ahead)
      into v_rank, v_myvol, v_ahead, v_prev_ahead_vol
    from ranked me
    where me.id = r.uid;

    insert into rank_state (user_id, rank, ahead_id, week, updated_at)
    values (r.uid, v_rank, v_ahead, v_week, now())
    on conflict (user_id) do update
      set rank = excluded.rank, ahead_id = excluded.ahead_id,
          week = excluded.week, updated_at = now();

    if v_prev is not null and v_prev_week = v_week and coalesce(v_myvol, 0) > 0 then
      -- Bajaste: alguien quedó estrictamente arriba tuyo.
      if v_rank > v_prev and v_ahead is not null then
        select coalesce(display_name, username) into v_name from profiles where id = v_ahead;
        user_id := r.uid; kind := 'overtaken'; other_name := v_name;
        other_id := v_ahead; new_rank := v_rank;
        return next;
      -- Subiste: quien estaba adelante tuyo ahora quedó estrictamente abajo.
      elsif v_rank < v_prev and v_prev_ahead is not null
            and v_prev_ahead_vol is not null and v_prev_ahead_vol < v_myvol then
        select coalesce(display_name, username) into v_name from profiles where id = v_prev_ahead;
        user_id := r.uid; kind := 'gained'; other_name := v_name;
        other_id := v_prev_ahead; new_rank := v_rank;
        return next;
      end if;
    end if;
  end loop;
end $$;
