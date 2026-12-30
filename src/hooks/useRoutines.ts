// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { nanoid } from "nanoid";
import { createClient, getUserId } from "@/lib/supabase/client";
import type { Routine, RoutineExercise, RoutineSet } from "@/lib/types";

export type RoutineExerciseWithSets = RoutineExercise & { sets: RoutineSet[] };

/** Objetivo planeado de una serie (sin id). */
export type SetPlan = {
  target_reps: number | null;
  target_weight: number | null;
  target_duration_seconds?: number | null;
  target_distance_m?: number | null;
};

/** Rutina de la lista + ids de sus ejercicios (para contar y resumir músculos). */
export type RoutineSummary = Routine & { exercise_ids: string[] };

export function useRoutines() {
  return useQuery({
    queryKey: ["routines"],
    queryFn: async (): Promise<RoutineSummary[]> => {
      const supabase = createClient();
      // Solo `exercise_id` de cada fila: es lo más barato que alcanza para
      // mostrar "6 ejercicios · Pecho, Tríceps" (los músculos salen del
      // catálogo, que ya está en cache).
      const { data, error } = await supabase
        .from("routines")
        .select("*, routine_exercises(exercise_id)")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as unknown as (Routine & {
        routine_exercises: { exercise_id: string }[] | null;
      })[];
      return rows.map(({ routine_exercises, ...r }) => ({
        ...r,
        exercise_ids: (routine_exercises ?? []).map((x) => x.exercise_id),
      }));
    },
  });
}

type RoutineData = { routine: Routine; exercises: RoutineExerciseWithSets[] };

export function useRoutine(id: string) {
  return useQuery({
    queryKey: ["routine", id],
    queryFn: async () => {
      const supabase = createClient();
      const [{ data: routine, error: e1 }, { data: exercises, error: e2 }] =
        await Promise.all([
          supabase.from("routines").select("*").eq("id", id).single(),
          supabase
            .from("routine_exercises")
            .select("*, routine_sets(*)")
            .eq("routine_id", id)
            .order("position"),
        ]);
      if (e1) throw e1;
      if (e2) throw e2;

      const rows = (exercises ?? []) as unknown as (RoutineExercise & {
        routine_sets: RoutineSet[];
      })[];
      const mapped: RoutineExerciseWithSets[] = rows.map((e) => {
        const { routine_sets, ...rex } = e;
        return {
          ...rex,
          sets: (routine_sets ?? []).sort(
            (a, b) => a.set_number - b.set_number,
          ),
        };
      });

      return {
        routine: routine as Routine,
        exercises: mapped,
      };
    },
  });
}

export function useCreateRoutine() {
  const qc = useQueryClient();
  return useMutation({
    // El error se muestra inline en la pantalla, no como toast global.
    meta: { silent: true },
    mutationFn: async (name: string): Promise<Routine> => {
      const supabase = createClient();
      const uid = await getUserId();
      if (!uid) throw new Error("No autenticado");
      const { data, error } = await supabase
        .from("routines")
        .insert({ name, owner_id: uid })
        .select()
        .single();
      if (error) throw error;
      return data as Routine;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["routines"] }),
  });
}

/** Crea una rutina completa desde datos parseados (import de Excel). */
export function useImportRoutine() {
  const qc = useQueryClient();
  return useMutation({
    // El error se muestra inline en la pantalla, no como toast global.
    meta: { silent: true },
    mutationFn: async ({
      name,
      items,
    }: {
      name: string;
      items: { exerciseId: string; plans: SetPlan[] }[];
    }): Promise<string> => {
      const supabase = createClient();
      const uid = await getUserId();
      if (!uid) throw new Error("No autenticado");

      const { data: routine, error } = await supabase
        .from("routines")
        .insert({ name, owner_id: uid })
        .select()
        .single();
      if (error) throw error;

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const plans = it.plans.length
          ? it.plans
          : [
              {
                target_reps: null,
                target_weight: null,
                target_duration_seconds: null,
                target_distance_m: null,
              } as SetPlan,
            ];
        const { data: rex, error: e1 } = await supabase
          .from("routine_exercises")
          .insert({
            routine_id: routine.id,
            exercise_id: it.exerciseId,
            position: i,
            target_sets: plans.length,
            target_reps: plans[0].target_reps,
          })
          .select()
          .single();
        if (e1) throw e1;
        const { error: e2 } = await supabase.from("routine_sets").insert(
          plans.map((p, si) => ({
            routine_exercise_id: rex.id,
            set_number: si + 1,
            target_reps: p.target_reps,
            target_weight: p.target_weight,
            target_duration_seconds: p.target_duration_seconds ?? null,
            target_distance_m: p.target_distance_m ?? null,
          })),
        );
        if (e2) throw e2;
      }
      return routine.id as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["routines"] }),
  });
}

export function useDeleteRoutine() {
  const qc = useQueryClient();
  return useMutation({
    // El error se muestra inline en la pantalla, no como toast global.
    meta: { silent: true },
    mutationFn: async (id: string) => {
      const supabase = createClient();
      const { error } = await supabase.from("routines").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["routines"] }),
  });
}

/** Archiva o desarchiva una rutina (sale de la lista y de "Seguir entrenando"). */
export function useSetRoutineArchived() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const supabase = createClient();
      const { error } = await supabase
        .from("routines")
        .update({ archived_at: archived ? new Date().toISOString() : null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, { id }) => {
      qc.invalidateQueries({ queryKey: ["routine", id] });
      qc.invalidateQueries({ queryKey: ["routines"] });
    },
  });
}

export function useUpdateRoutine(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Routine>) => {
      const supabase = createClient();
      const { error } = await supabase
        .from("routines")
        .update(patch)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["routine", id] });
      qc.invalidateQueries({ queryKey: ["routines"] });
    },
  });
}

/** Operaciones sobre los ejercicios de una rutina. */
export function useRoutineExerciseOps(routineId: string) {
  const qc = useQueryClient();
  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ["routine", routineId] });
  // Todas las operaciones de la rutina comparten scope: TanStack las corre de
  // a una, en orden. Así dos altas seguidas no leen el mismo max(position), y
  // mover/quitar/editar una fila recién agregada espera a que exista.
  const scope = { id: `routine-${routineId}` };

  /**
   * Agrega un ejercicio con 3×10 por defecto. Es optimista (el picker queda
   * abierto y la fila tiene que aparecer al toque) y con rollback si falla.
   */
  const add = useMutation({
    mutationKey: ["routine-add", routineId],
    scope,
    mutationFn: async ({
      id,
      exerciseId,
    }: {
      /** UUID generado en el cliente (newId): la fila optimista ya usa el id
       *  real, así mover/quitar/editar no mandan un id falso a Postgres. */
      id: string;
      exerciseId: string;
      /** Solo para la fila optimista; la real se calcula contra la base. */
      position: number;
    }) => {
      const supabase = createClient();
      // Con varias altas seguidas el `position` del render puede repetirse:
      // se toma el máximo real + 1.
      const { data: last } = await supabase
        .from("routine_exercises")
        .select("position")
        .eq("routine_id", routineId)
        .order("position", { ascending: false })
        .limit(1);
      const position = (last?.[0]?.position ?? -1) + 1;
      const { data: rex, error } = await supabase
        .from("routine_exercises")
        .insert({
          id,
          routine_id: routineId,
          exercise_id: exerciseId,
          position,
          target_sets: 3,
          target_reps: 10,
        })
        .select()
        .single();
      if (error) throw error;
      // Series planeadas por defecto: 3×10 sin peso.
      const { error: e2 } = await supabase.from("routine_sets").insert(
        [1, 2, 3].map((n) => ({
          routine_exercise_id: rex.id,
          set_number: n,
          target_reps: 10,
        })),
      );
      if (e2) throw e2;
    },
    onMutate: async ({ id, exerciseId, position }) => {
      await qc.cancelQueries({ queryKey: ["routine", routineId] });
      const prev = qc.getQueryData<RoutineData>(["routine", routineId]);
      if (prev) {
        const tempId = id;
        const row: RoutineExerciseWithSets = {
          id: tempId,
          routine_id: routineId,
          exercise_id: exerciseId,
          position,
          target_sets: 3,
          target_reps: 10,
          notes: null,
          superset_group: null,
          sets: [1, 2, 3].map((n) => ({
            id: `${tempId}-${n}`,
            routine_exercise_id: tempId,
            set_number: n,
            target_reps: 10,
            target_weight: null,
            target_duration_seconds: null,
            target_distance_m: null,
          })),
        };
        qc.setQueryData<RoutineData>(["routine", routineId], {
          ...prev,
          exercises: [...prev.exercises, row],
        });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["routine", routineId], ctx.prev);
    },
    onSettled: () => {
      // Con altas en vuelo, refetchear ahora pisaría las filas optimistas de
      // las que todavía no terminaron: se espera a la última.
      if (qc.isMutating({ mutationKey: ["routine-add", routineId] }) <= 1) {
        invalidate();
      }
    },
  });

  /**
   * Reemplaza el plan de series de un ejercicio. Mantiene set_number contiguo
   * (1..N) vía upsert + borrado del sobrante, y sincroniza target_sets/reps
   * en routine_exercises (que siguen usándose para la vista previa al
   * compartir).
   */
  const saveSets = useMutation({
    scope,
    mutationFn: async ({
      rexId,
      plans,
    }: {
      rexId: string;
      plans: SetPlan[];
    }) => {
      const supabase = createClient();
      const list = plans.length ? plans : [{ target_reps: null, target_weight: null }];

      const { error: e1 } = await supabase.from("routine_sets").upsert(
        list.map((p, i) => ({
          routine_exercise_id: rexId,
          set_number: i + 1,
          target_reps: p.target_reps,
          target_weight: p.target_weight,
          target_duration_seconds: p.target_duration_seconds ?? null,
          target_distance_m: p.target_distance_m ?? null,
        })),
        { onConflict: "routine_exercise_id,set_number" },
      );
      if (e1) throw e1;

      const { error: e2 } = await supabase
        .from("routine_sets")
        .delete()
        .eq("routine_exercise_id", rexId)
        .gt("set_number", list.length);
      if (e2) throw e2;

      const { error: e3 } = await supabase
        .from("routine_exercises")
        .update({ target_sets: list.length, target_reps: list[0].target_reps })
        .eq("id", rexId);
      if (e3) throw e3;
    },
    onSuccess: invalidate,
  });

  const update = useMutation({
    scope,
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<RoutineExercise>;
    }) => {
      const supabase = createClient();
      const { error } = await supabase
        .from("routine_exercises")
        .update(patch)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const remove = useMutation({
    scope,
    mutationFn: async (id: string) => {
      const supabase = createClient();
      const { error } = await supabase
        .from("routine_exercises")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  /** Cambia el ejercicio de una fila conservando sus series/reps/peso. */
  const replace = useMutation({
    scope,
    mutationFn: async ({ id, exerciseId }: { id: string; exerciseId: string }) => {
      const supabase = createClient();
      const { error } = await supabase
        .from("routine_exercises")
        .update({ exercise_id: exerciseId })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  /** Intercambia la posición de dos ejercicios, con update optimista (la UI
   *  responde al instante; sin esto "se trababa" esperando el refetch). */
  const swap = useMutation({
    scope,
    mutationFn: async ({
      a,
      b,
    }: {
      a: RoutineExercise;
      b: RoutineExercise;
    }) => {
      const supabase = createClient();
      const { error } = await supabase.rpc("swap_positions", {
        p_a: a.id,
        p_b: b.id,
      });
      if (error) throw error;
    },
    onMutate: async ({ a, b }) => {
      await qc.cancelQueries({ queryKey: ["routine", routineId] });
      const prev = qc.getQueryData<RoutineData>(["routine", routineId]);
      if (prev) {
        const exercises = prev.exercises
          .map((e) =>
            e.id === a.id
              ? { ...e, position: b.position }
              : e.id === b.id
                ? { ...e, position: a.position }
                : e,
          )
          .sort((x, y) => x.position - y.position);
        qc.setQueryData(["routine", routineId], { ...prev, exercises });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["routine", routineId], ctx.prev);
    },
    onSettled: invalidate,
  });

  return { add, update, remove, replace, swap, saveSets };
}

/**
 * Asegura un share_code para cada rutina dada y devuelve los códigos en el
 * mismo orden. Reutiliza la lógica de useShareRoutine para compartir en tanda.
 */
export function useEnsureShareCodes() {
  const qc = useQueryClient();
  return useMutation({
    // El error se muestra inline en la pantalla, no como toast global.
    meta: { silent: true },
    mutationFn: async (routines: Routine[]): Promise<string[]> => {
      const supabase = createClient();
      const codes: string[] = [];
      const updates: Promise<void>[] = [];
      for (const r of routines) {
        if (r.share_code) {
          codes.push(r.share_code);
          continue;
        }
        const code = nanoid(10);
        codes.push(code);
        updates.push(
          (async () => {
            const { error } = await supabase
              .from("routines")
              .update({ share_code: code })
              .eq("id", r.id);
            if (error) throw error;
          })(),
        );
      }
      await Promise.all(updates);
      return codes;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["routines"] }),
  });
}

/** Genera (o devuelve) el share_code de una rutina. */
export function useShareRoutine() {
  const qc = useQueryClient();
  return useMutation({
    // El error se muestra inline en la pantalla, no como toast global.
    meta: { silent: true },
    mutationFn: async (routine: Routine): Promise<string> => {
      if (routine.share_code) return routine.share_code;
      const supabase = createClient();
      const code = nanoid(10);
      const { error } = await supabase
        .from("routines")
        .update({ share_code: code })
        .eq("id", routine.id);
      if (error) throw error;
      return code;
    },
    onSuccess: (_code, routine) => {
      qc.invalidateQueries({ queryKey: ["routine", routine.id] });
      qc.invalidateQueries({ queryKey: ["routines"] });
    },
  });
}
