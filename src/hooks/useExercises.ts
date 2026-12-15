// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { nanoid } from "nanoid";
import { createClient, getUserId } from "@/lib/supabase/client";
import type { Exercise, MetricKind } from "@/lib/types";
import { directMuscles, worksMuscle } from "@/lib/muscle-contributions";
import { MUSCLE_FAMILIES } from "@/lib/i18n-exercise";

// Catálogo sin el array `instructions` (el más pesado y sólo lo usa el modal de
// detalle, que lo trae on-demand con useExerciseInstructions). Aliviana el fetch
// que alimenta a useExerciseMap, usado en muchas pantallas.
const LIST_COLUMNS =
  "id, slug, name, metric_kind, category, equipment, primary_muscles, secondary_muscles, mechanic, level, force, images, is_custom, created_by, created_at";

/** Catálogo completo (cacheado largo: cambia poco). Sin `instructions`. */
export function useExercises() {
  return useQuery({
    queryKey: ["exercises"],
    staleTime: 1000 * 60 * 60,
    queryFn: async (): Promise<Exercise[]> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("exercises")
        .select(LIST_COLUMNS)
        .order("name");
      if (error) throw error;
      return (data ?? []) as unknown as Exercise[];
    },
  });
}

/** Datos mínimos para crear un ejercicio custom (los que alimentan los cálculos). */
export type NewExercise = {
  name: string;
  metric_kind: MetricKind;
  primary_muscles: string[]; // ≥1
  secondary_muscles: string[];
  mechanic: string; // compound | isolation
  force: string; // push | pull | static
  equipment: string | null;
  imageUrl: string | null;
  description: string | null;
};

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "ex"
  );
}

/** Crea un ejercicio custom (is_custom=true, propio). Con la RLS global (0030)
 *  queda visible para todos. Devuelve el ejercicio creado para seleccionarlo. */
export function useCreateExercise() {
  const qc = useQueryClient();
  return useMutation({
    // El error se muestra inline en el modal, no como toast global.
    meta: { silent: true },
    mutationFn: async (ex: NewExercise): Promise<Exercise> => {
      const supabase = createClient();
      const uid = await getUserId();
      if (!uid) throw new Error("No autenticado");
      const row = {
        slug: `${slugify(ex.name)}-${nanoid(6)}`,
        name: ex.name.trim(),
        metric_kind: ex.metric_kind,
        // La categoría se deriva del tipo de medición: antes estaba clavada en
        // "strength", así que era imposible crear un ejercicio de cardio.
        category: ex.metric_kind === "distance_time" ? "cardio" : "strength",
        equipment: ex.equipment,
        primary_muscles: ex.primary_muscles,
        secondary_muscles: ex.secondary_muscles,
        mechanic: ex.mechanic,
        level: null,
        force: ex.force,
        instructions: ex.description ? [ex.description] : [],
        images: ex.imageUrl ? [ex.imageUrl] : [],
        is_custom: true,
        created_by: uid,
      };
      const { data, error } = await supabase
        .from("exercises")
        .insert(row)
        .select(LIST_COLUMNS)
        .single();
      if (error) throw error;
      return data as unknown as Exercise;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["exercises"] }),
  });
}

/**
 * Corrige los músculos de un ejercicio PROPIO.
 *
 * Hasta acá el mapeo ejercicio→músculo sólo se podía arreglar tocando el repo
 * (la tabla de overrides en TS), aunque la RLS permitiera el update desde
 * siempre: `exercises_mutate` con `created_by = auth.uid()` (migración 0002).
 * Los ejercicios del catálogo global tienen `created_by` null, así que ésos
 * siguen siendo cosa del código.
 *
 * Ojo con el alcance: por la RLS de la 0030 los custom son visibles para todo
 * el mundo, así que si otra persona usa este ejercicio, corregirlo también le
 * mueve los números a ella. Es lo correcto —el mapeo o está bien o está mal—
 * pero conviene saberlo.
 */
export function useUpdateExerciseMuscles() {
  const qc = useQueryClient();
  return useMutation({
    // El error se muestra inline en el modal, no como toast global.
    meta: { silent: true },
    mutationFn: async (args: {
      id: string;
      primary_muscles: string[];
      secondary_muscles: string[];
    }): Promise<void> => {
      const supabase = createClient();
      const { error } = await supabase
        .from("exercises")
        .update({
          primary_muscles: args.primary_muscles,
          secondary_muscles: args.secondary_muscles.filter(
            (m) => !args.primary_muscles.includes(m),
          ),
        })
        .eq("id", args.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["exercises"] });
      // Los músculos alimentan todas las métricas por grupo: sin esto Registro
      // sigue mostrando el reparto viejo hasta el próximo refetch.
      qc.invalidateQueries({ queryKey: ["history"] });
    },
  });
}

/** Instrucciones de un ejercicio, on-demand (para el modal de detalle). */
export function useExerciseInstructions(exerciseId?: string) {
  return useQuery({
    queryKey: ["exercise-instructions", exerciseId],
    enabled: !!exerciseId,
    staleTime: 1000 * 60 * 60,
    queryFn: async (): Promise<string[]> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("exercises")
        .select("instructions")
        .eq("id", exerciseId as string)
        .single();
      if (error) throw error;
      return data?.instructions ?? [];
    },
  });
}

export interface ExerciseUsage {
  /** Epoch ms de la última sesión en que se hizo. */
  lastAt: number;
  /** En cuántas sesiones se hizo (0 si la base todavía no lo devuelve). */
  uses: number;
}

/** Uso propio por ejercicio (última vez y cantidad de sesiones), sin bajar el historial. */
export function useExerciseUsage() {
  return useQuery({
    queryKey: ["history", "exercise-last-used"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Map<string, ExerciseUsage>> => {
      const { data, error } = await createClient().rpc("exercise_last_used");
      if (error) throw error;
      return new Map(
        (data ?? []).map((r) => [
          r.exercise_id,
          { lastAt: new Date(r.last_at).getTime(), uses: r.uses ?? 0 },
        ]),
      );
    },
  });
}

export function useExerciseMap() {
  const { data } = useExercises();
  return useMemo(() => {
    const map = new Map<string, Exercise>();
    (data ?? []).forEach((e) => map.set(e.id, e));
    return map;
  }, [data]);
}

/** Minúsculas y sin diacríticos, para comparar búsquedas. */
function normalizeText(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/**
 * Filtra el catálogo en memoria por texto / músculo / equipo. `muscle` puede
 * ser un grupo-app ("side delts") o un grupo amplio de MUSCLE_FAMILIES
 * ("hombros"): el amplio mira sólo los músculos PRINCIPALES, si no "Brazos"
 * traería press de banca y remos por su tríceps/bíceps indirecto.
 */
export function filterExercises(
  list: Exercise[],
  query: string,
  muscle?: string,
  equipment?: string,
): Exercise[] {
  // Sin tildes y por palabras: "pres inclin" o "sentadilla bulgara" tienen que
  // encontrar "Press inclinado" / "Sentadilla búlgara".
  const tokens = normalizeText(query).split(/\s+/).filter(Boolean);
  const family = muscle
    ? MUSCLE_FAMILIES.find((f) => f.key === muscle)
    : undefined;
  return list.filter((e) => {
    if (family) {
      if (tokens.length) {
        const name = normalizeText(e.name);
        if (!tokens.every((t) => name.includes(t))) return false;
      }
      if (equipment && e.equipment !== equipment) return false;
      return directMuscles(e).some((m) => family.muscles.includes(m));
    }
    if (tokens.length) {
      const name = normalizeText(e.name);
      if (!tokens.every((t) => name.includes(t))) return false;
    }
    if (equipment && e.equipment !== equipment) return false;
    // Último porque es el único que no es una comparación suelta: resuelve la
    // contribución del ejercicio. Va por el músculo RESUELTO (grupo-app) y no
    // por la columna cruda, porque si no el chip "Deltoides lateral" no
    // matchearía ninguna fila — en la base esas filas dicen `shoulders`.
    if (muscle && !worksMuscle(e, muscle)) return false;
    return true;
  });
}
