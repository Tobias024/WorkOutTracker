// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import type { Activity } from "@/lib/types";

/**
 * Actividades del usuario (deportes fuera del gym), más nueva primero. Cuelga
 * de ["history"] para que las invalidaciones del historial la alcancen. Son
 * filas chicas y pocas: se bajan todas (la RLS filtra por usuario).
 */
export const activitiesQueryOptions = queryOptions({
  queryKey: ["history", "activities"],
  staleTime: 5 * 60_000,
  queryFn: async (): Promise<Activity[]> => {
    const { data, error } = await createClient()
      .from("activities")
      .select("*")
      .order("started_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Activity[];
  },
});

export function useActivities() {
  return useQuery(activitiesQueryOptions);
}

export interface NewActivity {
  sport: string;
  started_at: string;
  duration_seconds: number;
  distance_m: number | null;
  rpe: number | null;
}

export function useCreateActivity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: NewActivity) => {
      const supabase = createClient();
      const { error } = await supabase.from("activities").insert(a);
      if (error) throw error;
      // Un día con actividad cuenta para la racha: no hay "terminar sesión"
      // que dispare los logros, así que se recalculan acá. Un fallo no
      // deshace la actividad (ya quedó guardada).
      await supabase.rpc("refresh_streak_milestones").then(
        () => undefined,
        () => undefined,
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["history"] });
      qc.invalidateQueries({ queryKey: ["scoreboard"], refetchType: "none" });
      qc.invalidateQueries({ queryKey: ["achievements"] });
    },
  });
}

export function useDeleteActivity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await createClient()
        .from("activities")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["history"] });
      qc.invalidateQueries({ queryKey: ["scoreboard"], refetchType: "none" });
    },
  });
}
