// SPDX-License-Identifier: AGPL-3.0-only
import { nanoid } from "nanoid";
import { createClient } from "@/lib/supabase/client";
import { downloadWorkbook, type SheetCell, type SheetSpec } from "@/lib/export-xlsx";
import {
  fmtNum,
  formatClock,
  formatDate,
  formatDistance,
  formatDuration,
  formatVolume,
} from "@/lib/format";
import type { Exercise, MetricKind, SetDrop, WorkoutSession, WorkoutSet } from "@/lib/types";

/**
 * Entreno terminado en la forma que se comparte: lo mismo que devuelve
 * workout_share_preview (0059) y lo que se arma localmente para que el dueño
 * descargue sin pasar por la red. Sólo series completadas; nunca notas,
 * comentarios, RPE ni peso corporal.
 */
export interface SharedWorkout {
  name: string;
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  owner: string | null;
  exercises: {
    name: string;
    metric_kind: MetricKind | null;
    sets: {
      reps: number | null;
      weight: number | null;
      duration_seconds: number | null;
      distance_m: number | null;
      is_warmup: boolean;
      drops: SetDrop[] | null;
    }[];
  }[];
}

/** Arma el SharedWorkout desde la sesión cargada en la pantalla de entreno. */
export function sharedFromSession(
  session: WorkoutSession,
  exercises: { exercise_id: string; sets: WorkoutSet[] }[],
  exMap: Map<string, Exercise>,
  owner: string | null,
): SharedWorkout {
  return {
    name: session.name,
    started_at: session.started_at,
    ended_at: session.ended_at,
    duration_seconds: session.duration_seconds,
    owner,
    exercises: exercises
      .map((we) => {
        const ex = exMap.get(we.exercise_id);
        return {
          name: ex?.name ?? "Ejercicio",
          metric_kind: ex?.metric_kind ?? null,
          sets: we.sets
            .filter((s) => s.completed)
            .map((s) => ({
              reps: s.reps,
              weight: s.weight,
              duration_seconds: s.duration_seconds,
              distance_m: s.distance_m,
              is_warmup: !!s.is_warmup,
              drops: s.drops,
            })),
        };
      })
      .filter((e) => e.sets.length > 0),
  };
}

/** Genera (o devuelve) el código del link público del entreno. */
export async function ensureWorkoutShareCode(
  sessionId: string,
  existing: string | null | undefined,
): Promise<string> {
  if (existing) return existing;
  const code = nanoid(10);
  const { error } = await createClient()
    .from("workout_sessions")
    .update({ share_code: code } as never)
    .eq("id", sessionId);
  if (error) throw error;
  return code;
}

export function workoutShareUrl(code: string): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
  return `${base}/w/${code}`;
}

/** Entreno compartido por código (sin sesión). null si no existe. */
export async function fetchSharedWorkout(code: string): Promise<SharedWorkout | null> {
  const supabase = createClient();
  // workout_share_preview (0059) todavía no está en los tipos generados.
  const { data, error } = await (
    supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>,
    ) => PromiseLike<{ data: unknown; error: unknown }>
  ).call(supabase, "workout_share_preview", { p_code: code });
  if (error) throw error;
  return (data as SharedWorkout | null) ?? null;
}

type SharedSet = SharedWorkout["exercises"][number]["sets"][number];

/** "10 × 60 kg", "10 × 60 → 8 × 50 kg", "45 s · 20 kg", "2,5 km en 12:30". */
export function formatSharedSet(s: SharedSet, kind: MetricKind | null): string {
  const w = (kg: number | null) => (kg == null ? "" : ` × ${fmtNum(kg, 1)}`);
  if (kind === "distance_time") {
    const d = formatDistance(s.distance_m);
    return s.duration_seconds ? `${d} en ${formatClock(s.duration_seconds)}` : d;
  }
  if (kind === "time" || kind === "time_load") {
    const t = s.duration_seconds ? formatClock(s.duration_seconds) : "—";
    return s.weight ? `${t} · ${fmtNum(s.weight, 1)} kg` : t;
  }
  const parts = [{ reps: s.reps, weight: s.weight }, ...(s.drops ?? [])];
  const txt = parts.map((p) => `${p.reps ?? "—"}${w(p.weight)}`).join(" → ");
  return parts.some((p) => p.weight != null) ? `${txt} kg` : `${txt} reps`;
}

/** Series efectivas (sin calentamiento) y tonelaje, con las bajadas incluidas. */
export function sharedStats(w: SharedWorkout) {
  let sets = 0;
  let volume = 0;
  for (const ex of w.exercises)
    for (const s of ex.sets) {
      if (s.is_warmup) continue;
      sets += 1;
      for (const p of [{ reps: s.reps, weight: s.weight }, ...(s.drops ?? [])])
        volume += (p.reps ?? 0) * (p.weight ?? 0);
    }
  return { exercises: w.exercises.length, sets, volume };
}

function fileBase(w: SharedWorkout): string {
  const day = (w.started_at ?? w.ended_at ?? new Date().toISOString()).slice(0, 10);
  return `wolf-entreno-${day}`;
}

function summaryLine(w: SharedWorkout): string {
  const st = sharedStats(w);
  return [
    formatDate(w.started_at ?? w.ended_at),
    w.duration_seconds ? formatDuration(w.duration_seconds) : null,
    `${st.exercises} ejercicio${st.exercises === 1 ? "" : "s"}`,
    `${st.sets} series`,
    st.volume > 0 ? formatVolume(st.volume) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Excel: una fila por serie (y por bajada), con el resumen arriba. */
export async function downloadWorkoutXlsx(w: SharedWorkout): Promise<void> {
  const rows: SheetCell[][] = [
    ["ejercicio", "serie", "tipo", "reps", "peso_kg", "duracion_seg", "distancia_m"],
  ];
  for (const ex of w.exercises) {
    let n = 0;
    for (const s of ex.sets) {
      const label = s.is_warmup ? "C" : String(++n);
      rows.push([
        ex.name,
        label,
        s.is_warmup ? "calentamiento" : "efectiva",
        s.reps,
        s.weight,
        s.duration_seconds,
        s.distance_m,
      ]);
      (s.drops ?? []).forEach((d, i) =>
        rows.push([ex.name, `${label}.${i + 1}`, "bajada", d.reps, d.weight, null, null]),
      );
    }
  }
  const resumen: SheetCell[][] = [
    [w.name],
    [summaryLine(w)],
    ...(w.owner ? [[`Entreno de ${w.owner}`]] : []),
    [""],
    ["Hecho con WOLF. Una fila por serie en la hoja 'Series'."],
  ];
  const sheets: SheetSpec[] = [
    { name: "Series", rows },
    { name: "Resumen", rows: resumen },
  ];
  await downloadWorkbook(`${fileBase(w)}.xlsx`, sheets);
}

/**
 * PDF A4 con el resumen y una tabla por ejercicio. jsPDF se importa dinámico
 * (como exceljs): el chunk sólo baja al descargar. Fuente Helvetica estándar
 * (WinAnsi): cubre acentos, ñ, º y ×, pero no la flecha →, así que en el PDF
 * las bajadas se unen con ">".
 */
export async function downloadWorkoutPdf(w: SharedWorkout): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 16;
  let y = M;

  const ink = [32, 30, 26] as const;
  const muted = [110, 106, 98] as const;
  const gold = [168, 130, 40] as const;
  const line = [225, 221, 212] as const;

  function ensure(space: number) {
    if (y + space > H - M) {
      doc.addPage();
      y = M;
    }
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...gold);
  doc.text("WOLF", M, y);
  y += 8;

  doc.setTextColor(...ink);
  doc.setFontSize(20);
  for (const l of doc.splitTextToSize(w.name, W - 2 * M) as string[]) {
    doc.text(l, M, y);
    y += 8;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(...muted);
  doc.text(summaryLine(w), M, y);
  y += 5;
  if (w.owner) {
    doc.text(`Entreno de ${w.owner}`, M, y);
    y += 5;
  }
  y += 4;

  for (const ex of w.exercises) {
    ensure(18);
    doc.setDrawColor(...line);
    doc.line(M, y, W - M, y);
    y += 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...ink);
    doc.text(ex.name, M, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    let n = 0;
    for (const s of ex.sets) {
      ensure(6);
      const label = s.is_warmup ? "Calent." : `Serie ${++n}`;
      doc.setTextColor(...muted);
      doc.text(label, M + 2, y);
      doc.setTextColor(...ink);
      doc.text(formatSharedSet(s, ex.metric_kind).replaceAll("→", ">"), M + 26, y);
      y += 5.5;
    }
    y += 2;
  }

  // Pie en cada página.
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8.5);
    doc.setTextColor(...muted);
    doc.text("Hecho con WOLF", M, H - 8);
    if (pages > 1) doc.text(`${i} / ${pages}`, W - M, H - 8, { align: "right" });
  }

  doc.save(`${fileBase(w)}.pdf`);
}
