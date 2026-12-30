// SPDX-License-Identifier: AGPL-3.0-only
// Tipos de la base de datos (alineados con supabase/migrations).
// Se usan `type` (no `interface`) para que sean asignables a Record<string, unknown>,
// requisito de los genéricos de supabase-js.

export type FriendshipStatus = "pending" | "accepted";

export type Sex = "male" | "female";

/** @deprecated Reemplazado por training_profile + body_objective. Se conserva
 *  la columna y se sincroniza para no romper el scoreboard. */
/** Serie de la sesión anterior de una rutina (para el Δ de tonelaje). */
export interface PrevRoutineSet {
  reps: number | null;
  weight: number | null;
  completed: boolean;
  is_warmup: boolean;
  rpe: number | null;
  drops: SetDrop[] | null;
}

/** Lo que se muestra de un amigo: nunca peso, altura ni perfil de entrenamiento. */
export type FriendSummary = Pick<Profile, "id" | "username" | "display_name" | "goal">;

export type Goal = "fuerza" | "hipertrofia" | "resistencia" | "perdida_grasa";

/** Perfil de entrenamiento: qué métricas de entrenamiento se priorizan. */
export type TrainingProfile = "fuerza" | "hipertrofia" | "resistencia";

/** Objetivo corporal: modificador de composición (énfasis de seguimiento). */
export type BodyObjective = "superavit" | "mantenimiento" | "deficit";

export type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  sex: Sex | null;
  /** @deprecated usar training_profile + body_objective. */
  goal: Goal | null;
  training_profile: TrainingProfile | null;
  body_objective: BodyObjective | null;
  height_cm: number | null;
  weight_kg: number | null;
  /** Días de la semana que el usuario planea entrenar (0=domingo … 6=sábado). */
  planned_weekdays: number[];
  /** Desde cuándo rige la meta de días (para no juzgar días previos). */
  planned_since: string | null;
  created_at: string;
};

/**
 * Cómo se mide una serie de este ejercicio. Vive en el ejercicio y no en la
 * serie porque es una propiedad del movimiento: una plancha siempre se mide en
 * tiempo. Ver la migración 0033.
 */
export type MetricKind = "reps_weight" | "time" | "time_load" | "distance_time";

export const METRIC_KINDS: MetricKind[] = [
  "reps_weight",
  "time",
  "time_load",
  "distance_time",
];

export type Exercise = {
  id: string;
  slug: string;
  name: string;
  metric_kind: MetricKind;
  category: string | null;
  equipment: string | null;
  primary_muscles: string[];
  secondary_muscles: string[];
  mechanic: string | null;
  level: string | null;
  force: string | null;
  instructions: string[];
  images: string[];
  is_custom: boolean;
  created_by: string | null;
  created_at: string;
};

export type Routine = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  share_code: string | null;
  created_at: string;
  updated_at: string;
  /** Archivada: fuera de la lista y de "Seguir entrenando" (0058). Null = activa. */
  archived_at?: string | null;
};

export type RoutineExercise = {
  id: string;
  routine_id: string;
  exercise_id: string;
  position: number;
  target_sets: number | null;
  target_reps: number | null;
  notes: string | null;
  superset_group: number | null;
};

export type RoutineSet = {
  id: string;
  routine_exercise_id: string;
  set_number: number;
  target_reps: number | null;
  target_weight: number | null;
  target_duration_seconds: number | null;
  target_distance_m: number | null;
};

export type WorkoutSession = {
  id: string;
  user_id: string;
  routine_id: string | null;
  name: string;
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  body_weight_kg: number | null;
  notes: string | null;
  created_at: string;
};

export type WorkoutExercise = {
  id: string;
  session_id: string;
  exercise_id: string;
  routine_exercise_id: string | null;
  position: number;
  replaced_from_exercise_id: string | null;
  notes: string | null;
};

export type SetDrop = {
  reps: number | null;
  weight: number | null;
};

export type WorkoutSet = {
  id: string;
  workout_exercise_id: string;
  set_number: number;
  reps: number | null;
  weight: number | null;
  rpe: number | null;
  comment: string | null;
  is_warmup: boolean;
  completed: boolean;
  /** Timestamp de cuándo se completó (trigger). */
  completed_at: string | null;
  /** Descanso tomado tras esta serie (segundos), medido con el cronómetro. */
  rest_seconds: number | null;
  /** Bajadas de peso sin descanso dentro de la misma serie. null = serie simple (usar reps/weight). */
  drops: SetDrop[] | null;
  /** Duración del trabajo (metric_kind 'time' | 'time_load' | 'distance_time'). */
  duration_seconds: number | null;
  /** Distancia en METROS (metric_kind 'distance_time'); se muestra en km. */
  distance_m: number | null;
  /**
   * Snapshot del plan al arrancar la sesión (de routine_sets.target_*). Vive
   * aparte de reps/weight para que el plan siga disponible como referencia
   * después de que el usuario registre lo que realmente hizo.
   * null = serie agregada a mano durante el entreno, sin plan que comparar.
   */
  planned_reps: number | null;
  planned_weight: number | null;
  planned_duration_seconds: number | null;
  planned_distance_m: number | null;
};

/** Deporte fuera del gym (0057). No suma a volumen, 1RM ni músculos. */
export type Activity = {
  id: string;
  user_id: string;
  /** Clave de SPORTS (src/lib/sports.ts). */
  sport: string;
  started_at: string;
  duration_seconds: number;
  distance_m: number | null;
  /** Esfuerzo percibido 1-10 (no es el RIR de las series). */
  rpe: number | null;
  notes: string | null;
  created_at: string;
};

export type SleepLog = {
  user_id: string;
  slept_on: string;
  hours: number;
  created_at: string;
};

export type BodyWeightLog = {
  user_id: string;
  weighed_on: string;
  weight_kg: number;
  created_at: string;
};

export type BodyMeasurement = {
  id: string;
  user_id: string;
  measured_on: string;
  arm_cm: number | null;
  chest_cm: number | null;
  waist_cm: number | null;
  thigh_cm: number | null;
  bodyfat_pct: number | null;
  created_at: string;
};

/** Nota fija del usuario sobre un ejercicio, compartida entre todas sus rutinas. */
export type UserExerciseNote = {
  user_id: string;
  exercise_id: string;
  note: string;
  updated_at: string;
};

export type ExerciseSubstitution = {
  id: string;
  user_id: string;
  routine_exercise_id: string;
  substitute_exercise_id: string;
  created_at: string;
};

export type WeeklyPlanOverrideRow = {
  user_id: string;
  week_start: string;
  weekdays: number[];
  created_at: string;
};

export type PushSubscription = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  created_at: string;
};

export type Friendship = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendshipStatus;
  created_at: string;
};

export type Invite = {
  code: string;
  inviter_id: string;
  expires_at: string | null;
  used_by: string | null;
  created_at: string;
};

export type RoutinePreview = {
  name: string;
  description: string | null;
  exercises: {
    name: string;
    image: string | null;
    target_sets: number | null;
    target_reps: number | null;
  }[];
};

// Filas devueltas por RPCs de scoreboard.
export type ScoreboardRow = {
  user_id: string;
  username: string;
  display_name: string | null;
  value: number;
};

export type FriendMetrics = {
  total_volume: number;
  session_count: number;
  frequency_days: number;
  hard_sets: number;
  total_reps: number;
  avg_duration: number;
  distinct_exercises: number;
  weekly_volume: { week: string; volume: number }[];
  top_prs: { exercise_id: string; weight: number; orm: number }[];
};

export type CommonExerciseMax = {
  exercise_id: string;
  my_weight: number;
  my_orm: number;
  friend_weight: number;
  friend_orm: number;
};

export type AchievementKind = "e1rm_pr" | "streak_milestone" | "volume_pr_week";

export type Achievement = {
  id: string;
  user_id: string;
  kind: AchievementKind;
  payload: Record<string, unknown>;
  created_at: string;
};

/** Fila devuelta por record_session_achievements (PR de e1RM para el modal). */
export type SessionPr = {
  exercise_id: string;
  weight: number;
  orm: number;
  prev_orm: number;
};

// ───────────────── Servidor MCP / bridge OAuth ─────────────────

export type McpProgressRow = {
  exercise_id: string;
  slug: string | null;
  name: string | null;
  best_e1rm: number;
  last_weight: number | null;
  last_reps: number | null;
  last_date: string | null;
  times: number;
};

export type McpRoutineSetItem = {
  reps?: number | null;
  weight?: number | null;
  duration_seconds?: number | null;
  distance_m?: number | null;
};

export type McpRoutineItem = {
  slug: string;
  sets: McpRoutineSetItem[];
};

export type McpRoutineDetail = {
  id: string;
  name: string;
  description: string | null;
  exercises: {
    exercise_id: string;
    slug: string;
    name: string;
    position: number;
    notes: string | null;
    sets: {
      set_number: number;
      target_reps: number | null;
      target_weight: number | null;
      target_duration_seconds: number | null;
      target_distance_m: number | null;
    }[];
  }[];
};

export type McpLogSetItem = {
  reps?: number | null;
  weight?: number | null;
  duration_seconds?: number | null;
  distance_m?: number | null;
  comment?: string | null;
};

export type McpLogExerciseItem = {
  slug: string;
  notes?: string | null;
  sets: McpLogSetItem[];
};

export type OAuthTokenPair = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
};

export type OAuthConnection = {
  id: string;
  client_name: string;
  created_at: string;
  access_token_expires_at: string;
};

type Table<T extends Record<string, unknown>> = {
  Row: T;
  Insert: Partial<T>;
  Update: Partial<T>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile>;
      exercises: Table<Exercise>;
      routines: Table<Routine>;
      routine_exercises: Table<RoutineExercise>;
      routine_sets: Table<RoutineSet>;
      workout_sessions: Table<WorkoutSession>;
      workout_exercises: Table<WorkoutExercise>;
      workout_sets: Table<WorkoutSet>;
      exercise_substitutions: Table<ExerciseSubstitution>;
      user_exercise_notes: Table<UserExerciseNote>;
      sleep_logs: Table<SleepLog>;
      activities: Table<Activity>;
      body_weight_logs: Table<BodyWeightLog>;
      body_measurements: Table<BodyMeasurement>;
      friendships: Table<Friendship>;
      invites: Table<Invite>;
      push_subscriptions: Table<PushSubscription>;
      weekly_plan_overrides: Table<WeeklyPlanOverrideRow>;
      achievements: Table<Achievement>;
    };
    Views: Record<string, never>;
    Functions: {
      import_routine: {
        Args: { p_share_code: string };
        Returns: string;
      };
      accept_invite: {
        Args: { p_code: string };
        Returns: string;
      };
      create_invite: {
        Args: Record<string, never>;
        Returns: string;
      };
      preview_routine: {
        Args: { p_share_code: string };
        Returns: RoutinePreview;
      };
      scoreboard_stats: {
        Args: {
          p_metric: string;
          p_since: string;
          p_exercise_id?: string;
          p_sex?: string | null;
          p_until?: string | null;
          /** Zona IANA para agrupar por día local (default 'UTC' en la RPC). */
          p_tz?: string;
        };
        Returns: ScoreboardRow[];
      };
      detect_rank_overtakes: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          kind: "overtaken" | "gained";
          other_name: string | null;
          other_id: string | null;
          new_rank: number;
        }[];
      };
      friend_metrics: {
        Args: { p_friend_id: string; p_since: string; p_tz?: string };
        Returns: FriendMetrics;
      };
      common_exercise_maxes: {
        Args: { p_friend_id: string; p_since?: string };
        Returns: CommonExerciseMax[];
      };
      record_session_achievements: {
        Args: { p_session_id: string };
        Returns: SessionPr[];
      };

      // ── Bridge OAuth (servidor MCP) ──
      register_oauth_client: {
        Args: { p_client_name: string; p_redirect_uris: string[] };
        Returns: string;
      };
      get_oauth_client_public_info: {
        Args: { p_client_id: string };
        Returns: string | null;
      };
      create_oauth_code: {
        Args: {
          p_client_id: string;
          p_redirect_uri: string;
          p_code_challenge: string;
          p_code_challenge_method?: string;
          p_resource?: string | null;
        };
        Returns: string;
      };
      exchange_oauth_code: {
        Args: {
          p_code: string;
          p_code_verifier: string;
          p_client_id: string;
          p_redirect_uri: string;
          p_resource?: string | null;
        };
        Returns: OAuthTokenPair[];
      };
      refresh_oauth_token: {
        Args: { p_refresh_token: string; p_client_id: string };
        Returns: OAuthTokenPair[];
      };
      list_my_oauth_connections: {
        Args: Record<string, never>;
        Returns: OAuthConnection[];
      };
      revoke_oauth_connection: {
        Args: { p_id: string };
        Returns: null;
      };

      // ── Tools del servidor MCP ──
      mcp_authenticate: {
        Args: { p_access_token: string };
        Returns: string;
      };
      mcp_list_exercises: {
        Args: { p_access_token: string };
        Returns: Exercise[];
      };
      mcp_get_progress: {
        Args: { p_access_token: string };
        Returns: McpProgressRow[];
      };
      mcp_list_routines: {
        Args: { p_access_token: string };
        Returns: Routine[];
      };
      mcp_get_routine: {
        Args: { p_access_token: string; p_routine_id: string };
        Returns: McpRoutineDetail;
      };
      mcp_create_routine: {
        Args: {
          p_access_token: string;
          p_name: string;
          p_description: string | null;
          p_items: McpRoutineItem[];
        };
        Returns: string;
      };
      mcp_update_routine: {
        Args: {
          p_access_token: string;
          p_routine_id: string;
          p_name: string;
          p_description: string | null;
          p_items: McpRoutineItem[];
        };
        Returns: null;
      };
      mcp_delete_routine: {
        Args: { p_access_token: string; p_routine_id: string };
        Returns: null;
      };
      mcp_log_workout_session: {
        Args: {
          p_access_token: string;
          p_name: string | null;
          p_started_at: string | null;
          p_ended_at: string | null;
          p_routine_id: string | null;
          p_exercises: McpLogExerciseItem[];
        };
        Returns: string;
      };
      /** Amigos aceptados con sólo los campos públicos (0040). */
      my_friends: {
        Args: Record<string, never>;
        Returns: FriendSummary[];
      };
      /** Recalcula los hitos de racha (sesiones + actividades) del usuario (0057). */
      refresh_streak_milestones: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      /** Último uso (started_at ?? created_at) por ejercicio, sesiones propias incl. activas (0046). */
      exercise_last_used: {
        Args: Record<string, never>;
        /** `uses` = sesiones en que se hizo (0055); ausente si la migración no corrió. */
        Returns: { exercise_id: string; last_at: string; uses?: number }[];
      };
      /** Sesión más reciente (por created_at) de cada rutina propia (0046). */
      last_session_by_routine: {
        Args: Record<string, never>;
        Returns: { routine_id: string; created_at: string; last_at: string }[];
      };
      /** Series de la última sesión TERMINADA de la rutina, excluyendo p_exclude (0046). */
      previous_routine_session_sets: {
        Args: { p_routine_id: string; p_exclude: string };
        Returns: PrevRoutineSet[];
      };
      /** Intercambia la posición de dos ejercicios de la misma rutina, atómico (0040). */
      swap_positions: {
        Args: { p_a: string; p_b: string };
        Returns: undefined;
      };
    };
  };
};
