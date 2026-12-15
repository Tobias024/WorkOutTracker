-- SPDX-License-Identifier: AGPL-3.0-only
-- Actividades: deportes fuera del gym (kayak, fútbol, escalada…) como un
-- registro propio, NO una sesión de workout_sessions.
--
-- Por qué tabla aparte: todo lo que cuenta filas de workout_sessions (sesiones
-- y duración promedio de amigos, bloqueo de sesión activa, "Seguir
-- entrenando") asume un entreno de gym. Una actividad ahí contaría sola en
-- todo eso. Acá no suma a volumen, 1RM, músculos ni series.
--
-- Decisión del usuario: un día con actividad SÍ es un día entrenado. Por eso
-- cuentan, y sólo eso: la frecuencia del ranking (scoreboard_stats
-- 'frequency'), los días entrenados del perfil de un amigo (friend_metrics
-- frequency_days) y la racha de logros (check_streak_milestones).
--
-- Las tres funciones se recrean desde su texto vivo (verificado por hash
-- contra pg_proc.prosrc: 0051 / 0042 / 0042) con reemplazos puntuales; create
-- or replace conserva firmas y grants.
--
-- Down: drop function refresh_streak_milestones(); re-aplicar
--       record_session_achievements (0051), scoreboard_stats y friend_metrics
--       (0042); drop function check_streak_milestones(uuid); drop table activities;

create table if not exists activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references profiles (id) on delete cascade,
  -- Clave del catálogo del cliente (src/lib/sports.ts). Sin lista fija acá:
  -- sumar un deporte no requiere migración.
  sport text not null check (sport ~ '^[a-z_]{2,30}$'),
  started_at timestamptz not null default now(),
  duration_seconds integer not null check (duration_seconds > 0 and duration_seconds <= 86400),
  distance_m integer check (distance_m is null or distance_m > 0),
  rpe smallint check (rpe is null or rpe between 1 and 10),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists activities_user_started_idx on activities (user_id, started_at desc);

alter table activities enable row level security;

drop policy if exists activities_all on activities;
create policy activities_all on activities to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Racha: días consecutivos con sesión o actividad, hacia atrás desde el último
-- día entrenado. Misma regla que tenía record_session_achievements (fecha
-- UTC de created_at en sesiones; started_at en actividades).
create or replace function check_streak_milestones(p_user uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_streak int := 0;
  v_threshold int;
  v_cur date;
begin
  select max(d) into v_cur from (
    select s.created_at::date as d from workout_sessions s where s.user_id = p_user
    union all
    select a.started_at::date from activities a where a.user_id = p_user
  ) t;
  while v_cur is not null and (
    exists (select 1 from workout_sessions s
            where s.user_id = p_user and s.created_at::date = v_cur)
    or exists (select 1 from activities a
               where a.user_id = p_user and a.started_at::date = v_cur)
  ) loop
    v_streak := v_streak + 1;
    v_cur := v_cur - 1;
  end loop;

  foreach v_threshold in array array[7, 30, 100] loop
    if v_streak >= v_threshold and not exists (
      select 1 from achievements
      where user_id = p_user and kind = 'streak_milestone'
        and (payload->>'days')::int = v_threshold
    ) then
      insert into achievements (user_id, kind, payload)
      values (p_user, 'streak_milestone', jsonb_build_object('days', v_threshold));
    end if;
  end loop;
end $$;

-- Interna: recibe un user_id, así que no puede quedar expuesta por PostgREST.
revoke execute on function check_streak_milestones(uuid) from public, anon, authenticated;

-- Para el cliente, después de registrar una actividad (no hay "terminar
-- sesión" que dispare record_session_achievements).
create or replace function refresh_streak_milestones()
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'No autenticado'; end if;
  perform check_streak_milestones(auth.uid());
end $$;

revoke execute on function refresh_streak_milestones() from public, anon;
grant execute on function refresh_streak_milestones() to authenticated;

create or replace function record_session_achievements(p_session_id uuid)
returns table (exercise_id uuid, weight numeric, orm numeric, prev_orm numeric)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_me uuid := auth.uid();
  v_created timestamptz;
  v_week_vol numeric;
  v_prev_max_week numeric;
  v_streak int;
  v_threshold int;
  v_cur date;
begin
  if v_me is null then raise exception 'No autenticado'; end if;

  select s.user_id, s.created_at into v_me, v_created
  from workout_sessions s where s.id = p_session_id;
  if v_me is null or v_me <> auth.uid() then
    raise exception 'Sesión no encontrada o ajena';
  end if;
  v_me := auth.uid();

  -- Re-cálculo idempotente: borra los logros por-sesión de esta sesión y recrea.
  delete from achievements
  where user_id = v_me
    and kind in ('e1rm_pr', 'volume_pr_week')
    and (payload->>'session_id')::uuid = p_session_id;

  -- ── e1RM PRs ──
  return query
  with session_best as (
    select we.exercise_id as ex_id, max(set_estimate_1rm(ws)) as orm,
           max(set_max_weight(ws)) as w
    from workout_exercises we
    join workout_sets ws on ws.workout_exercise_id = we.id
      and ws.completed and not coalesce(ws.is_warmup, false)
    where we.session_id = p_session_id
    group by we.exercise_id
  ),
  prior_best as (
    select we.exercise_id as ex_id, coalesce(max(set_estimate_1rm(ws)), 0) as orm
    from workout_sessions s
    join workout_exercises we on we.session_id = s.id
    join workout_sets ws on ws.workout_exercise_id = we.id
      and ws.completed and not coalesce(ws.is_warmup, false)
    where s.user_id = v_me and s.created_at < v_created
    group by we.exercise_id
  ),
  prs as (
    select sb.ex_id, sb.w, sb.orm, coalesce(pb.orm, 0) as prev
    from session_best sb
    left join prior_best pb on pb.ex_id = sb.ex_id
    where sb.orm > 0 and coalesce(pb.orm, 0) > 0 and sb.orm > coalesce(pb.orm, 0)
  ),
  ins as (
    insert into achievements (user_id, kind, payload)
    select v_me, 'e1rm_pr', jsonb_build_object(
      'session_id', p_session_id, 'exercise_id', ex_id,
      'weight', w, 'orm', orm, 'prev_orm', prev)
    from prs
    returning (payload->>'exercise_id')::uuid as ex_id,
              (payload->>'weight')::numeric as w,
              (payload->>'orm')::numeric as orm,
              (payload->>'prev_orm')::numeric as prev
  )
  select ex_id, w, orm, prev from ins;

  -- ── récord de volumen semanal ──
  select coalesce(sum(set_volume(ws)), 0) into v_week_vol
  from workout_sessions s
  join workout_exercises we on we.session_id = s.id
  join workout_sets ws on ws.workout_exercise_id = we.id
    and ws.completed and not coalesce(ws.is_warmup, false)
  where s.user_id = v_me
    and date_trunc('week', s.created_at) = date_trunc('week', v_created);

  select coalesce(max(wv), 0) into v_prev_max_week from (
    select date_trunc('week', s.created_at) as wk, sum(set_volume(ws)) as wv
    from workout_sessions s
    join workout_exercises we on we.session_id = s.id
    join workout_sets ws on ws.workout_exercise_id = we.id
      and ws.completed and not coalesce(ws.is_warmup, false)
    where s.user_id = v_me
      and date_trunc('week', s.created_at) < date_trunc('week', v_created)
    group by 1
  ) t;

  if v_week_vol > 0 and v_prev_max_week > 0 and v_week_vol > v_prev_max_week then
    insert into achievements (user_id, kind, payload)
    values (v_me, 'volume_pr_week', jsonb_build_object(
      'session_id', p_session_id, 'volume', v_week_vol, 'prev', v_prev_max_week));
  end if;

  -- ── hitos de racha: días con sesión o actividad (0057) ──
  perform check_streak_milestones(v_me);
end $$;

create or replace function scoreboard_stats(
  p_metric text,
  p_since timestamptz,
  p_exercise_id uuid default null,
  p_sex text default null,
  p_until timestamptz default null,
  p_tz text default 'UTC'
)
returns table (user_id uuid, username text, display_name text, value numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_metric = 'volume' then
    return query
      select p.id, p.username, p.display_name,
             coalesce(sum(set_volume(ws)), 0)::numeric as value
      from profiles p
      join friend_ids(auth.uid()) f(id) on f.id = p.id
      left join workout_sessions s on s.user_id = p.id and s.started_at >= p_since and s.started_at < coalesce(p_until, now())
      left join workout_exercises we on we.session_id = s.id
      left join workout_sets ws on ws.workout_exercise_id = we.id
        and ws.completed and not coalesce(ws.is_warmup, false)
      where p_sex is null or p.sex = p_sex
      group by p.id, p.username, p.display_name
      order by value desc;

  elsif p_metric = 'hard_sets' then
    return query
      select p.id, p.username, p.display_name,
             coalesce(count(ws.id) filter (
               where ws.completed and not coalesce(ws.is_warmup, false)
                 and is_hard_set(ws.reps, ws.rpe, p.training_profile)
             ), 0)::numeric as value
      from profiles p
      join friend_ids(auth.uid()) f(id) on f.id = p.id
      left join workout_sessions s on s.user_id = p.id and s.started_at >= p_since and s.started_at < coalesce(p_until, now())
      left join workout_exercises we on we.session_id = s.id
      left join workout_sets ws on ws.workout_exercise_id = we.id
      where p_sex is null or p.sex = p_sex
      group by p.id, p.username, p.display_name
      order by value desc;

  elsif p_metric = 'frequency' then
    return query
      select p.id, p.username, p.display_name,
             count(distinct date_trunc('day', s.started_at at time zone p_tz))::numeric as value
      from profiles p
      join friend_ids(auth.uid()) f(id) on f.id = p.id
      -- Un día con actividad (deporte) también es un día entrenado (0057).
      left join (
        select ws0.user_id, ws0.started_at from workout_sessions ws0
        union all
        select a0.user_id, a0.started_at from activities a0
      ) s on s.user_id = p.id and s.started_at >= p_since and s.started_at < coalesce(p_until, now())
      where p_sex is null or p.sex = p_sex
      group by p.id, p.username, p.display_name
      order by value desc;

  elsif p_metric = 'weight' then
    return query
      select p.id, p.username, p.display_name,
             coalesce(max(set_max_weight(ws)), 0)::numeric as value
      from profiles p
      join friend_ids(auth.uid()) f(id) on f.id = p.id
      left join workout_sessions s on s.user_id = p.id and s.started_at >= p_since and s.started_at < coalesce(p_until, now())
      left join workout_exercises we on we.session_id = s.id
        and (we.exercise_id = p_exercise_id or we.replaced_from_exercise_id = p_exercise_id)
      left join workout_sets ws on ws.workout_exercise_id = we.id
        and ws.completed and not coalesce(ws.is_warmup, false)
      where p_sex is null or p.sex = p_sex
      group by p.id, p.username, p.display_name
      order by value desc;

  elsif p_metric = 'strength' then
    if p_exercise_id is null then
      raise exception 'p_exercise_id es requerido para la métrica strength';
    end if;
    return query
      select p.id, p.username, p.display_name,
             coalesce(max(set_estimate_1rm(ws)), 0)::numeric as value
      from profiles p
      join friend_ids(auth.uid()) f(id) on f.id = p.id
      left join workout_sessions s on s.user_id = p.id and s.started_at >= p_since and s.started_at < coalesce(p_until, now())
      left join workout_exercises we on we.session_id = s.id
        and (we.exercise_id = p_exercise_id or we.replaced_from_exercise_id = p_exercise_id)
      left join workout_sets ws on ws.workout_exercise_id = we.id
        and ws.completed and not coalesce(ws.is_warmup, false)
      where p_sex is null or p.sex = p_sex
      group by p.id, p.username, p.display_name
      order by value desc;

  elsif p_metric = 'strength_bw' then
    if p_exercise_id is null then
      raise exception 'p_exercise_id es requerido para la métrica strength_bw';
    end if;
    return query
      select p.id, p.username, p.display_name,
             case when bw.w is null or bw.w = 0 then 0
               else round(coalesce(max(set_estimate_1rm(ws)), 0) / bw.w, 2) end as value
      from profiles p
      join friend_ids(auth.uid()) f(id) on f.id = p.id
      left join lateral (
        select ws2.body_weight_kg as w from workout_sessions ws2
        where ws2.user_id = p.id and ws2.body_weight_kg is not null
        order by ws2.created_at desc limit 1
      ) bw on true
      left join workout_sessions s on s.user_id = p.id and s.started_at >= p_since and s.started_at < coalesce(p_until, now())
      left join workout_exercises we on we.session_id = s.id
        and (we.exercise_id = p_exercise_id or we.replaced_from_exercise_id = p_exercise_id)
      left join workout_sets ws on ws.workout_exercise_id = we.id
        and ws.completed and not coalesce(ws.is_warmup, false)
      where p_sex is null or p.sex = p_sex
      group by p.id, p.username, p.display_name, bw.w
      order by value desc;

  elsif p_metric = 'strength_rel' then
    return query
      with per_ex as (
        select p.id as uid, we.exercise_id as ex,
               max(set_estimate_1rm(ws)) as best
        from profiles p
        join friend_ids(auth.uid()) f(id) on f.id = p.id
        join workout_sessions s on s.user_id = p.id
          and s.started_at >= p_since and s.started_at < coalesce(p_until, now())
        join workout_exercises we on we.session_id = s.id
        join workout_sets ws on ws.workout_exercise_id = we.id
          and ws.completed and not coalesce(ws.is_warmup, false)
        group by p.id, we.exercise_id
        having max(set_estimate_1rm(ws)) > 0
      )
      select p.id, p.username, p.display_name,
             case when p.weight_kg is null or p.weight_kg = 0 then 0
               else round(coalesce(avg(pe.best), 0) / p.weight_kg, 2) end as value
      from profiles p
      join friend_ids(auth.uid()) f(id) on f.id = p.id
      left join per_ex pe on pe.uid = p.id
      where p_sex is null or p.sex = p_sex
      group by p.id, p.username, p.display_name, p.weight_kg
      order by value desc;

  elsif p_metric = 'reps' then
    return query
      select p.id, p.username, p.display_name,
             coalesce(sum(
               (select sum((d->>'reps')::numeric)
                from jsonb_array_elements(
                  coalesce(ws.drops, jsonb_build_array(jsonb_build_object('reps', ws.reps, 'weight', ws.weight)))
                ) d
                where d->>'reps' is not null)
             ), 0)::numeric as value
      from profiles p
      join friend_ids(auth.uid()) f(id) on f.id = p.id
      left join workout_sessions s on s.user_id = p.id and s.started_at >= p_since and s.started_at < coalesce(p_until, now())
      left join workout_exercises we on we.session_id = s.id
      left join workout_sets ws on ws.workout_exercise_id = we.id
        and ws.completed and not coalesce(ws.is_warmup, false)
      where p_sex is null or p.sex = p_sex
      group by p.id, p.username, p.display_name
      order by value desc;

  else
    raise exception 'Métrica inválida: %', p_metric;
  end if;
end $$;

create or replace function friend_metrics(
  p_friend_id uuid,
  p_since timestamptz,
  p_tz text default 'UTC'
)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_allowed boolean;
  v_result json;
  v_profile text;
begin
  if v_me is null then raise exception 'No autenticado'; end if;

  select (p_friend_id = v_me) or exists (
    select 1 from friendships f
    where f.status = 'accepted'
      and ((f.requester_id = v_me and f.addressee_id = p_friend_id)
        or (f.addressee_id = v_me and f.requester_id = p_friend_id))
  ) into v_allowed;

  if not v_allowed then
    raise exception 'No autorizado: % no es tu amigo', p_friend_id;
  end if;

  v_profile := training_profile_of(p_friend_id);

  select json_build_object(
    'total_volume', coalesce((
      select sum(set_volume(ws))
      from workout_sessions s
      join workout_exercises we on we.session_id = s.id
      join workout_sets ws on ws.workout_exercise_id = we.id
        and ws.completed and not coalesce(ws.is_warmup, false)
      where s.user_id = p_friend_id and s.started_at >= p_since
    ), 0),
    'session_count', (
      select count(*) from workout_sessions s
      where s.user_id = p_friend_id and s.started_at >= p_since
    ),
    'frequency_days', (
      select count(distinct date_trunc('day', s.started_at at time zone p_tz))
      from (
        select ws0.user_id, ws0.started_at from workout_sessions ws0
        union all
        select a0.user_id, a0.started_at from activities a0
      ) s
      where s.user_id = p_friend_id and s.started_at >= p_since
    ),
    'hard_sets', coalesce((
      select count(*) filter (
        where ws.completed and not coalesce(ws.is_warmup, false)
          and is_hard_set(ws.reps, ws.rpe, v_profile)
      )
      from workout_sessions s
      join workout_exercises we on we.session_id = s.id
      join workout_sets ws on ws.workout_exercise_id = we.id
      where s.user_id = p_friend_id and s.started_at >= p_since
    ), 0),
    'total_reps', coalesce((
      select sum(
        (select sum((d->>'reps')::numeric)
         from jsonb_array_elements(
           coalesce(ws.drops, jsonb_build_array(jsonb_build_object('reps', ws.reps, 'weight', ws.weight)))
         ) d
         where d->>'reps' is not null)
      )
      from workout_sessions s
      join workout_exercises we on we.session_id = s.id
      join workout_sets ws on ws.workout_exercise_id = we.id
        and ws.completed and not coalesce(ws.is_warmup, false)
      where s.user_id = p_friend_id and s.started_at >= p_since
    ), 0),
    'avg_duration', coalesce((
      select avg(s.duration_seconds)
      from workout_sessions s
      where s.user_id = p_friend_id and s.started_at >= p_since
        and s.duration_seconds is not null
    ), 0),
    'distinct_exercises', coalesce((
      select count(distinct we.exercise_id)
      from workout_sessions s
      join workout_exercises we on we.session_id = s.id
      join workout_sets ws on ws.workout_exercise_id = we.id
        and ws.completed and not coalesce(ws.is_warmup, false)
      where s.user_id = p_friend_id and s.started_at >= p_since
    ), 0),
    'weekly_volume', coalesce((
      select json_agg(json_build_object('week', wk, 'volume', vol) order by wk)
      from (
        select date_trunc('week', s.started_at at time zone p_tz) as wk,
               sum(set_volume(ws)) as vol
        from workout_sessions s
        join workout_exercises we on we.session_id = s.id
        join workout_sets ws on ws.workout_exercise_id = we.id
          and ws.completed and not coalesce(ws.is_warmup, false)
        where s.user_id = p_friend_id and s.started_at >= p_since
        group by 1
      ) t
    ), '[]'::json),
    'top_prs', coalesce((
      select json_agg(json_build_object(
        'exercise_id', exercise_id, 'weight', weight, 'orm', orm
      ) order by orm desc)
      from (
        select exercise_id, weight, orm
        from (
        select distinct on (we.exercise_id)
          we.exercise_id, set_max_weight(ws) as weight, set_estimate_1rm(ws) as orm
        from workout_sessions s
        join workout_exercises we on we.session_id = s.id
        join workout_sets ws on ws.workout_exercise_id = we.id
          and ws.completed and not coalesce(ws.is_warmup, false)
        where s.user_id = p_friend_id and s.started_at >= p_since
        order by we.exercise_id, set_estimate_1rm(ws) desc
        ) t
        order by orm desc
        limit 10
      ) u
    ), '[]'::json)
  ) into v_result;

  return v_result;
end $$;
