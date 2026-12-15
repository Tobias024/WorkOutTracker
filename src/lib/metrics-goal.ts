// SPDX-License-Identifier: AGPL-3.0-only
import type { HistorySession } from "@/hooks/useHistory";
import type {
  Exercise,
  SleepLog,
  BodyWeightLog,
  BodyMeasurement,
  TrainingProfile,
} from "@/lib/types";
import { goalParams } from "@/lib/goal-params";
import {
  localMidnight,
  directMuscles,
  bestSetE1rm,
  sessionDate,
  weekStart,
  isCountableSet,
  isHardSet,
  landmarkFor,
  rirOf,
  muscleContributions,
  calendarDaysBetween,
  trainsMuscle,
} from "@/lib/metrics";

// Helpers de métricas por objetivo (Fase 2). Todo se calcula desde el historial.
// El objetivo ya no sólo decide QUÉ se muestra: también los umbrales con los que
// se cuenta (serie efectiva, zonas de RIR) — ver goal-params.ts.
// Ver Asset/spec-metricas-por-objetivo.md.

const WEEK = 7 * 86400000;
const DAY = 86400000;

export interface Pt {
  /** Timestamp (ms) del bucket/medición: ordena y alinea (la etiqueta d/m no tiene año). */
  t: number;
  label: string;
  value: number;
}

function weekLabel(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

function weeklySorted(map: Map<number, number>): Pt[] {
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([wk, v]) => ({ t: wk, label: weekLabel(wk), value: v }));
}

function ms(s: HistorySession): number {
  return new Date(sessionDate(s)).getTime();
}

/**
 * Sets efectivos por músculo en una sesión, usando la MISMA capa de contribución
 * que el volumen (`muscleContributions`: overrides curados + split de deltoides).
 * Antes leía `secondary_muscles` crudos, que en los ejercicios custom están
 * vacíos → un secundario curado (ej. antebrazos en un curl custom) recibía cero.
 */
function sessionMuscleSets(
  s: HistorySession,
  exMap: Map<string, Exercise>,
): Map<string, number> {
  const per = new Map<string, number>();
  for (const we of s.workout_exercises) {
    const ex = exMap.get(we.exercise_id);
    if (!ex) continue;
    // El cardio no cuenta como trabajo muscular: correr tiene `quadriceps` de
    // primario en el dataset, así que sin esto una corrida resetearía la
    // recencia de cuádriceps. Los isométricos sí cuentan (una plancha entrena
    // el abdomen), aunque no sumen volumen de fuerza.
    if (!trainsMuscle(ex.metric_kind)) continue;
    const n = we.workout_sets.filter(isCountableSet).length;
    if (!n) continue;
    for (const c of muscleContributions(ex))
      per.set(c.muscle, (per.get(c.muscle) ?? 0) + n * c.weight);
  }
  return per;
}

/** Umbral de contribución ponderada (≈1 serie efectiva) para considerar un
 *  músculo "entrenado" ese día e ignorar participación incidental. */
const RECOVERY_MIN_SETS = 1;

/**
 * Los pesos son 1.0 / 0.5, así que las sumas caen en binarios exactos y el
 * épsilon es defensivo, no obligatorio. Se deja igual: la versión anterior usaba
 * 0.3 y `3 * 0.3` da 0.8999999999999999, o sea que un umbral de 0.9 tampoco
 * habría alcanzado. Comparar flotantes acumulados contra un entero sin margen es
 * la clase de bug que ya mordió una vez.
 */
const EPSILON = 1e-9;

/**
 * Universo de la card de recencia: se siembra con esta lista y después se
 * recorta a los grupos que APARECEN alguna vez en el historial.
 *
 * Sembrarla entera tenía sentido —un grupo en cero es lo que más conviene ver—
 * pero la lista incluía grupos que la rutina del usuario no toca nunca, y esos
 * quedaban clavados en "sin trabajo" para siempre. El caso testigo era
 * `traps`: el trapecio SUPERIOR lo entrenan encogimientos y remo al mentón, y
 * quien no hace ninguno de los dos leía un hueco permanente que no podía
 * cerrar. Peor todavía, las otras dos cards de la misma pantalla sí se arman
 * sólo con lo que hay en los datos, así que la pantalla se contradecía sola.
 *
 * Recortar contra el historial COMPLETO (no la ventana) conserva lo valioso:
 * un grupo entrenado hace tres meses sigue apareciendo como "hace 90d", que es
 * justamente la señal que la card existe para dar.
 *
 * Se dejan afuera `neck`, `abductors` y `adductors` (especialidad, no parte de
 * un programa de hipertrofia típico) y `shoulders` (inalcanzable: `baseToGroup`
 * siempre lo reescribe a una cabeza del deltoides).
 */
const RECENCY_GROUPS = [
  "chest", "lats", "middle back", "lower back", "traps",
  "front delts", "side delts", "rear delts",
  "biceps", "triceps", "forearms",
  "quadriceps", "hamstrings", "glutes", "calves", "abdominals",
];

// ── Fuerza / Hipertrofia: e1RM por ejercicio ────────────────────────────────

export interface ExerciseSeries {
  exId: string;
  name: string;
  series: Pt[];
  count: number;
  last: number;
  deltaPct: number | null;
}

/** Mejor 1RM estimado por semana para cada ejercicio (ordenado por frecuencia). */
export function e1rmSeriesByExercise(
  sessions: HistorySession[],
  exMap: Map<string, Exercise>,
  weeks = 12,
): ExerciseSeries[] {
  const cutoff = Date.now() - weeks * WEEK;
  const byEx = new Map<string, Map<number, number>>();
  const count = new Map<string, number>();
  for (const s of sessions) {
    const t = ms(s);
    if (t < cutoff) continue;
    const wk = weekStart(new Date(t)).getTime();
    for (const we of s.workout_exercises) {
      for (const set of we.workout_sets) {
        if (!isCountableSet(set)) continue;
        // Recorre las bajadas: si la serie base quedó sin reps (drop-sets
        // viejos), el e1RM sale igual de la bajada completa.
        const e = bestSetE1rm(set);
        if (e <= 0) continue;
        let m = byEx.get(we.exercise_id);
        if (!m) {
          m = new Map();
          byEx.set(we.exercise_id, m);
        }
        m.set(wk, Math.max(m.get(wk) ?? 0, e));
        count.set(we.exercise_id, (count.get(we.exercise_id) ?? 0) + 1);
      }
    }
  }
  const out: ExerciseSeries[] = [];
  for (const [exId, m] of byEx) {
    const series = weeklySorted(m).map((p) => ({
      t: p.t,
    label: p.label,
      value: Math.round(p.value),
    }));
    if (series.length === 0) continue;
    const last = series[series.length - 1].value;
    const first = series[0].value;
    out.push({
      exId,
      name: exMap.get(exId)?.name ?? "Ejercicio",
      series,
      count: count.get(exId) ?? 0,
      last,
      deltaPct: first ? Math.round(((last - first) / first) * 100) : null,
    });
  }
  return out.sort((a, b) => b.count - a.count);
}

// ── Fuerza: distribución de intensidad (%1RM) ───────────────────────────────

export interface IntensityDist {
  light: number;
  medium: number;
  heavy: number;
  total: number;
}

function refE1rm(sessions: HistorySession[], cutoff: number): Map<string, number> {
  const ref = new Map<string, number>();
  for (const s of sessions) {
    if (ms(s) < cutoff) continue;
    for (const we of s.workout_exercises)
      for (const set of we.workout_sets) {
        if (!isCountableSet(set)) continue;
        const e = bestSetE1rm(set);
        if (e <= 0) continue;
        ref.set(we.exercise_id, Math.max(ref.get(we.exercise_id) ?? 0, e));
      }
  }
  return ref;
}

/** Reparto de series por zona de %1RM (ref = mejor 1RM estimado del período). */
export function intensityZones(
  sessions: HistorySession[],
  days = 28,
): IntensityDist {
  const cutoff = Date.now() - days * DAY;
  const ref = refE1rm(sessions, cutoff);
  let light = 0,
    medium = 0,
    heavy = 0;
  for (const s of sessions) {
    if (ms(s) < cutoff) continue;
    for (const we of s.workout_exercises) {
      const r = ref.get(we.exercise_id);
      if (!r) continue;
      for (const set of we.workout_sets) {
        if (!isCountableSet(set) || !set.weight) continue;
        const pct = set.weight / r;
        if (pct < 0.7) light++;
        else if (pct <= 0.85) medium++;
        else heavy++;
      }
    }
  }
  return { light, medium, heavy, total: light + medium + heavy };
}

/** RIR promedio semanal de series pesadas (>85% del 1RM estimado). */
export function heavyRirTrend(
  sessions: HistorySession[],
  weeks = 12,
): Pt[] {
  const cutoff = Date.now() - weeks * WEEK;
  const ref = refE1rm(sessions, cutoff);
  const sum = new Map<number, { s: number; n: number }>();
  for (const s of sessions) {
    const t = ms(s);
    if (t < cutoff) continue;
    const wk = weekStart(new Date(t)).getTime();
    for (const we of s.workout_exercises) {
      const r = ref.get(we.exercise_id);
      if (!r) continue;
      for (const set of we.workout_sets) {
        if (!isCountableSet(set) || !set.weight || set.weight / r < 0.85) continue;
        const rir = rirOf(set);
        if (rir == null) continue;
        const a = sum.get(wk) ?? { s: 0, n: 0 };
        a.s += rir;
        a.n++;
        sum.set(wk, a);
      }
    }
  }
  const m = new Map<number, number>();
  for (const [wk, a] of sum) m.set(wk, a.n ? a.s / a.n : 0);
  return weeklySorted(m).map((p) => ({
    t: p.t,
    label: p.label,
    value: Math.round(p.value * 10) / 10,
  }));
}

// ── Fuerza: frecuencia por patrón ───────────────────────────────────────────

export interface PatternRow {
  label: string;
  value: number;
}

function patternsOf(ex: Exercise): string[] {
  const out: string[] = [];
  // Motores primarios RESUELTOS, no la columna cruda: el resto del módulo ya
  // usa la capa de contribución (ver el cabezal de sessionMuscleSets) y esto
  // se había quedado atrás, así que un ejercicio con override curado se
  // clasificaba por un primario que las métricas no usaban.
  const prim = directMuscles(ex);
  if (prim.includes("quadriceps")) out.push("squat");
  if (
    prim.includes("hamstrings") ||
    prim.includes("glutes") ||
    prim.includes("lower back")
  )
    out.push("hinge");
  if (ex.force === "push") out.push("push");
  if (ex.force === "pull") out.push("pull");
  return out;
}

/** Sesiones por semana que trabajaron cada patrón (sentadilla/bisagra/empuje/tirón). */
export function patternFrequency(
  sessions: HistorySession[],
  exMap: Map<string, Exercise>,
  weeks = 8,
): PatternRow[] {
  const cutoff = Date.now() - weeks * WEEK;
  const counts = new Map<string, number>();
  const weeksWith = new Set<number>();
  for (const s of sessions) {
    const t = ms(s);
    if (t < cutoff) continue;
    weeksWith.add(weekStart(new Date(t)).getTime());
    const pats = new Set<string>();
    for (const we of s.workout_exercises) {
      const ex = exMap.get(we.exercise_id);
      if (!ex || !we.workout_sets.some(isCountableSet)) continue;
      for (const p of patternsOf(ex)) pats.add(p);
    }
    for (const p of pats) counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  const wks = Math.max(1, weeksWith.size);
  const LABELS: [string, string][] = [
    ["squat", "Sentadilla"],
    ["hinge", "Bisagra"],
    ["push", "Empuje"],
    ["pull", "Tirón"],
  ];
  return LABELS.map(([key, label]) => ({
    label,
    value: Math.round(((counts.get(key) ?? 0) / wks) * 10) / 10,
  }));
}

// ── Proximidad al fallo: músculos FUERA de la zona de RIR ───────────────────

export interface MuscleRirZone {
  muscle: string;
  /** Series ponderadas dentro de la zona productiva del objetivo. */
  inZone: number;
  /** Más cerca del fallo de lo que el objetivo pide. 0 si el perfil no penaliza. */
  tooClose: number;
  /** Lejos del fallo: no suma volumen efectivo. */
  tooFar: number;
  /** Series contables SIN RIR cargado. No entran en el reparto, pero se informan. */
  unrated: number;
  /** inZone + tooClose + tooFar. */
  rated: number;
  /** Proporción del volumen con RIR que cayó fuera de zona, 0-1. */
  outPct: number;
}

/**
 * Reparto de series por zona de RIR, por músculo.
 *
 * Antes esto alimentaba una barra apilada por músculo, y para hipertrofia esa
 * barra no podía decir nada: `rirTooCloseBelow` es null (Robinson 2024 no
 * penaliza acercarse al fallo), así que con todas las series en zona las ocho
 * barras salían idénticas y llenas. Un gráfico donde el caso bueno y el caso
 * malo se ven igual no es un gráfico.
 *
 * Ahora devuelve el reparto crudo y ordenado por qué tan afuera está cada
 * músculo; **quién entra en la lista lo decide la UI**, para que pueda
 * distinguir "está todo en zona" de "no hay datos" — dos cosas que una lista
 * vacía confunde.
 *
 * Novedad respecto de la versión anterior: las series sin RIR cargado se
 * cuentan en `unrated` en vez de descartarse en silencio. Sin ese número, la
 * card afirmaría que está todo bien sobre tres series de cuarenta.
 */
export function rirZoneByMuscle(
  sessions: HistorySession[],
  exMap: Map<string, Exercise>,
  days = 30,
  profile?: TrainingProfile | null,
): MuscleRirZone[] {
  const gp = goalParams(profile);
  const cutoff = Date.now() - days * DAY;
  type Acc = { inZone: number; tooClose: number; tooFar: number; unrated: number };
  const acc = new Map<string, Acc>();
  for (const s of sessions) {
    if (ms(s) < cutoff) continue;
    for (const we of s.workout_exercises) {
      const ex = exMap.get(we.exercise_id);
      if (!ex) continue;
      const contribs = muscleContributions(ex);
      for (const set of we.workout_sets) {
        if (!isCountableSet(set)) continue;
        const rir = rirOf(set);
        // Los cortes son los del objetivo: para fuerza un RIR 4 es zona
        // productiva y no "lejos del fallo" (Robinson 2024, ref "19").
        const key: keyof Acc =
          rir == null
            ? "unrated"
            : gp.rirTooCloseBelow != null && rir < gp.rirTooCloseBelow
              ? "tooClose"
              : rir <= gp.rirProductiveMax
                ? "inZone"
                : "tooFar";
        for (const c of contribs) {
          const a = acc.get(c.muscle) ?? {
            inZone: 0,
            tooClose: 0,
            tooFar: 0,
            unrated: 0,
          };
          a[key] += c.weight;
          acc.set(c.muscle, a);
        }
      }
    }
  }
  return [...acc.entries()]
    .map(([muscle, a]) => {
      const rated = a.inZone + a.tooClose + a.tooFar;
      return {
        muscle,
        ...a,
        rated,
        outPct: rated > 0 ? (a.tooClose + a.tooFar) / rated : 0,
      };
    })
    .filter((x) => x.rated + x.unrated > 0)
    .sort((a, b) => b.outPct - a.outPct || b.rated - a.rated);
}

/**
 * Proporción del volumen fuera de zona a partir de la cual un músculo entra en
 * la lista.
 *
 * **Es heurística de producto, no sale de ningún paper** — igual que
 * `repTolerance` en goal-params.ts, y conviene decirlo donde se muestre. Con
 * tres o cuatro series por sesión, una serie fuera de zona es ruido
 * (autorregulación, una serie que salió mal); un tercio del volumen del mes ya
 * es un patrón que se puede corregir.
 *
 * Va como PROPORCIÓN y no como conteo por la misma razón por la que
 * `GOAL_LANDMARKS` usa un solo par de anclas para todos los músculos: así las
 * filas son comparables entre grupos con volúmenes muy distintos.
 */
export const RIR_OUT_SHARE = 1 / 3;

/**
 * Series con RIR mínimas para afirmar un patrón. Reusa el "~4 series" de
 * Pelland (ref "16") como lo que realmente es —un piso de DETECCIÓN, no un
 * MEV—, que es la misma advertencia escrita en `GOAL_LANDMARKS`.
 */
export const RIR_MIN_RATED = 4;

// ── Hipertrofia: días desde la última sesión por músculo ────────────────────

export interface MuscleDays {
  muscle: string;
  /** null = nunca registró trabajo. NO es lo mismo que "hace mucho". */
  days: number | null;
}

export function daysSinceLastByMuscle(
  sessions: HistorySession[],
  exMap: Map<string, Exercise>,
  now: number = Date.now(),
): MuscleDays[] {
  const last = new Map<string, number>();
  for (const s of sessions) {
    const t = ms(s);
    // Cuenta el músculo (directo o indirecto) solo si superó el umbral de sets
    // ponderados ese día — así el trabajo compuesto real cuenta (2 series
    // indirectas ya llegan a 1.0), pero la participación incidental no.
    for (const [m, sets] of sessionMuscleSets(s, exMap)) {
      if (sets >= RECOVERY_MIN_SETS - EPSILON)
        last.set(m, Math.max(last.get(m) ?? 0, t));
    }
  }
  // Todo grupo que el usuario tocó alguna vez, aunque ese día no llegara al
  // umbral de series: define el universo de la card. Sin esto la lista fija
  // mostraría grupos que su rutina no entrena.
  const known = new Set<string>();
  for (const s of sessions)
    for (const m of sessionMuscleSets(s, exMap).keys()) known.add(m);

  return RECENCY_GROUPS.filter((m) => known.has(m))
    .map((muscle) => {
      const t = last.get(muscle);
      return { muscle, days: t == null ? null : calendarDaysBetween(t, now) };
    })
    .sort((a, b) => {
    // Los que nunca se entrenaron van primero: son la señal más fuerte.
    if (a.days == null || b.days == null) return (b.days == null ? 1 : 0) - (a.days == null ? 1 : 0);
    return b.days - a.days;
  });
}

// ── Resistencia: reps por serie / densidad / test de reps ───────────────────

export function repsPerSetWeekly(
  sessions: HistorySession[],
  weeks = 12,
): Pt[] {
  const cutoff = Date.now() - weeks * WEEK;
  const sum = new Map<number, { s: number; n: number }>();
  for (const s of sessions) {
    const t = ms(s);
    if (t < cutoff) continue;
    const wk = weekStart(new Date(t)).getTime();
    for (const we of s.workout_exercises)
      for (const set of we.workout_sets) {
        if (!isCountableSet(set) || set.reps == null) continue;
        const a = sum.get(wk) ?? { s: 0, n: 0 };
        a.s += set.reps;
        a.n++;
        sum.set(wk, a);
      }
  }
  const m = new Map<number, number>();
  for (const [wk, a] of sum) m.set(wk, a.n ? a.s / a.n : 0);
  return weeklySorted(m).map((p) => ({
    t: p.t,
    label: p.label,
    value: Math.round(p.value * 10) / 10,
  }));
}

export function sessionDensityWeekly(
  sessions: HistorySession[],
  weeks = 12,
): Pt[] {
  const cutoff = Date.now() - weeks * WEEK;
  const agg = new Map<number, { reps: number; min: number }>();
  for (const s of sessions) {
    const t = ms(s);
    if (t < cutoff || !s.duration_seconds) continue;
    const wk = weekStart(new Date(t)).getTime();
    let reps = 0;
    // Tiempo de las series que no aportan reps (cardio e isométricos). Se
    // descuenta del denominador: si no, una corrida de 20' infla los minutos con
    // numerador cero y la densidad se desploma sin que hayas entrenado peor.
    let noRepSeconds = 0;
    for (const we of s.workout_exercises)
      for (const set of we.workout_sets) {
        if (!isCountableSet(set)) continue;
        if (set.reps) reps += set.reps;
        else if (set.duration_seconds) noRepSeconds += set.duration_seconds;
      }
    const minutes = Math.max(0, s.duration_seconds - noRepSeconds) / 60;
    if (!minutes) continue;
    const a = agg.get(wk) ?? { reps: 0, min: 0 };
    a.reps += reps;
    a.min += minutes;
    agg.set(wk, a);
  }
  const m = new Map<number, number>();
  for (const [wk, a] of agg) m.set(wk, a.min ? a.reps / a.min : 0);
  return weeklySorted(m).map((p) => ({
    t: p.t,
    label: p.label,
    value: Math.round(p.value * 10) / 10,
  }));
}

export interface MaxRepsRow {
  name: string;
  current: number;
  previous: number;
}

/** Máximo de reps en una serie, mes actual vs mes anterior, top ejercicios. */
export function maxRepsTest(
  sessions: HistorySession[],
  exMap: Map<string, Exercise>,
  topN = 6,
): MaxRepsRow[] {
  const now = new Date();
  const curStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  const cur = new Map<string, number>();
  const prev = new Map<string, number>();
  const count = new Map<string, number>();
  for (const s of sessions) {
    const t = ms(s);
    for (const we of s.workout_exercises)
      for (const set of we.workout_sets) {
        if (!isCountableSet(set) || set.reps == null) continue;
        count.set(we.exercise_id, (count.get(we.exercise_id) ?? 0) + 1);
        if (t >= curStart)
          cur.set(we.exercise_id, Math.max(cur.get(we.exercise_id) ?? 0, set.reps));
        else if (t >= prevStart)
          prev.set(
            we.exercise_id,
            Math.max(prev.get(we.exercise_id) ?? 0, set.reps),
          );
      }
  }
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([exId]) => ({
      name: exMap.get(exId)?.name ?? "Ejercicio",
      current: cur.get(exId) ?? 0,
      previous: prev.get(exId) ?? 0,
    }))
    .filter((r) => r.current > 0 || r.previous > 0);
}

// ── Composición: peso corporal / retención de fuerza ────────────────────────

export interface BwSeries {
  points: Pt[];
  ma: Pt[];
  ratePctPerWeek: number | null;
  last: number | null;
}

/** Ventana y mínimos de la tasa de cambio de peso (regresión sobre la media móvil). */
const RATE_WINDOW_DAYS = 28;
const RATE_MIN_POINTS = 4;
const RATE_MIN_SPAN_DAYS = 10;

/**
 * Tasa de cambio en %/semana = pendiente OLS de la media móvil de 7 días sobre
 * los últimos 28 días, dividida por el nivel actual de esa media.
 *
 * Antes se calculaba con el primer y el último punto CRUDO de toda la ventana
 * (120 días): dos mediciones sueltas — justo las que la card declara ruidosas
 * (±1-2 kg de agua/glucógeno) — y encima promediadas sobre 4 meses, o sea una
 * tasa histórica presentada como si fuera la actual. La pendiente de la línea
 * que se dibuja es lo que el usuario está mirando y lo que se puede accionar.
 *
 * null si no hay suficientes mediciones recientes o el tramo es muy corto: sin
 * eso la pendiente es ruido, y es preferible no mostrar número.
 */
function trendRatePctPerWeek(
  ma: { t: number; v: number }[],
  ref: number,
): number | null {
  const win = ma.filter((p) => p.t >= ref - RATE_WINDOW_DAYS * DAY);
  if (win.length < RATE_MIN_POINTS) return null;
  const spanDays = (win[win.length - 1].t - win[0].t) / DAY;
  if (spanDays < RATE_MIN_SPAN_DAYS) return null;

  // x en días desde el primer punto de la ventana; y en kg de la media móvil.
  const n = win.length;
  const xs = win.map((p) => (p.t - win[0].t) / DAY);
  const ys = win.map((p) => p.v);
  const mx = xs.reduce((a, x) => a + x, 0) / n;
  const my = ys.reduce((a, y) => a + y, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  if (den === 0) return null;
  const level = ys[n - 1]; // nivel actual de la media móvil
  if (!level) return null;
  const pctPerWeek = ((num / den) * 7 * 100) / level;
  return Math.round(pctPerWeek * 100) / 100;
}

/** Media móvil de 7 días + tasa %/semana a partir de puntos {t, w} ordenados. */
function weightTrendFromRaw(
  raw: { t: number; w: number }[],
  ref: number = Date.now(),
): BwSeries {
  if (raw.length === 0)
    return { points: [], ma: [], ratePctPerWeek: null, last: null };
  const points = raw.map((r) => ({ t: r.t, label: weekLabel(r.t), value: r.w }));
  // Media móvil trailing de 7 días en cada medición (con su timestamp, que la
  // regresión necesita: los registros son irregulares, no una serie diaria).
  const maRaw = raw.map((r) => {
    const from = r.t - 7 * DAY;
    const win = raw.filter((x) => x.t >= from && x.t <= r.t);
    return { t: r.t, v: win.reduce((a, x) => a + x.w, 0) / win.length };
  });
  const ma = maRaw.map((p) => ({
    t: p.t,
    label: weekLabel(p.t),
    value: Math.round(p.v * 10) / 10,
  }));
  return {
    points,
    ma,
    ratePctPerWeek: trendRatePctPerWeek(maRaw, ref),
    last: raw[raw.length - 1].w,
  };
}

/** Peso corporal (solo sesiones): puntos crudos + media móvil + tasa %/semana. */
export function bodyweightSeries(
  sessions: HistorySession[],
  days = 120,
): BwSeries {
  const cutoff = Date.now() - days * DAY;
  const raw = sessions
    .filter((s) => s.body_weight_kg != null && ms(s) >= cutoff)
    .map((s) => ({ t: ms(s), w: s.body_weight_kg as number }))
    .sort((a, b) => a.t - b.t);
  return weightTrendFromRaw(raw);
}

const dayKeyOf = (t: number): string => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Descarta pesos claramente erróneos (fat-finger) para que no abran la escala. */
const isPlausibleWeight = (w: number): boolean =>
  Number.isFinite(w) && w >= 25 && w <= 400;

/**
 * Tendencia de peso mergeando los logs diarios (`body_weight_logs`) con el
 * body_weight_kg de las sesiones. Dedup por día calendario; el log gana sobre
 * la sesión (es el registro explícito). Así no se pierde la historia previa.
 */
export function bodyWeightTrend(
  logs: BodyWeightLog[],
  sessions: HistorySession[],
  days = 120,
): BwSeries {
  const cutoff = Date.now() - days * DAY;
  const byDay = new Map<string, { t: number; w: number }>();
  for (const s of sessions) {
    if (s.body_weight_kg == null || !isPlausibleWeight(s.body_weight_kg)) continue;
    const t = ms(s);
    if (t < cutoff) continue;
    byDay.set(dayKeyOf(t), { t, w: s.body_weight_kg });
  }
  for (const l of logs) {
    const w = Number(l.weight_kg);
    if (!isPlausibleWeight(w)) continue;
    const t = new Date(l.weighed_on + "T12:00:00").getTime();
    if (t < cutoff) continue;
    byDay.set(l.weighed_on, { t, w }); // log pisa a la sesión
  }
  const raw = [...byDay.values()].sort((a, b) => a.t - b.t);
  return weightTrendFromRaw(raw);
}

/** Índice de retención de fuerza: e1RM del ejercicio más frecuente, base=100. */
export function strengthRetentionIndex(
  sessions: HistorySession[],
  exMap: Map<string, Exercise>,
  weeks = 16,
): { name: string; series: Pt[] } {
  const series = e1rmSeriesByExercise(sessions, exMap, weeks);
  const top = series[0];
  if (!top || !top.series[0]?.value) return { name: "", series: [] };
  const base = top.series[0].value;
  return {
    name: top.name,
    series: top.series.map((p) => ({
      t: p.t,
    label: p.label,
      value: Math.round((p.value / base) * 100),
    })),
  };
}

// ── Datos capturados (Fase 3): sueño / medidas / descanso ───────────────────

function labelFromDate(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d}/${m}`;
}

/** Sueño de los últimos `days` días de calendario (barras) + promedio. */
export function sleepSeries(
  rows: SleepLog[],
  days = 14,
): { points: Pt[]; avg: number | null } {
  // Ventana real por FECHA (no las últimas N filas): así el conteo coincide con
  // lo registrado en las 2 semanas y no arrastra logs viejos del historial.
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - (days - 1));
  const cutoffKey = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, "0")}-${String(cutoff.getDate()).padStart(2, "0")}`;
  // rows viene ordenado asc por slept_on ("YYYY-MM-DD" → comparación lexicográfica ok).
  const recent = rows.filter((r) => r.slept_on >= cutoffKey);
  const points = recent.map((r) => ({
    t: localMidnight(r.slept_on).getTime(),
    label: labelFromDate(r.slept_on),
    value: r.hours,
  }));
  const avg = recent.length
    ? Math.round((recent.reduce((a, r) => a + r.hours, 0) / recent.length) * 10) /
      10
    : null;
  return { points, avg };
}

/** Series por sitio de circunferencia (para líneas mensuales). */
export function measurementSeries(
  rows: BodyMeasurement[],
): { name: string; points: Pt[] }[] {
  const sites: [keyof BodyMeasurement, string][] = [
    ["arm_cm", "Brazo"],
    ["chest_cm", "Pecho"],
    ["waist_cm", "Cintura"],
    ["thigh_cm", "Muslo"],
  ];
  return sites
    .map(([key, name]) => ({
      name,
      points: rows
        .filter((r) => r[key] != null)
        .map((r) => ({ t: localMidnight(r.measured_on).getTime(), label: labelFromDate(r.measured_on), value: Number(r[key]) })),
    }))
    .filter((s) => s.points.length > 0);
}

/** Serie de cintura (para Pérdida de grasa). */
export function waistSeries(rows: BodyMeasurement[]): Pt[] {
  return rows
    .filter((r) => r.waist_cm != null)
    .map((r) => ({ t: localMidnight(r.measured_on).getTime(), label: labelFromDate(r.measured_on), value: Number(r.waist_cm) }));
}

// ── Base (Fase 4): Listo para entrenar ──────────────────────────────────────

export interface Readiness {
  muscle: string;
  days: number;
  lag: number;
  /** Series que faltan para cubrir el MEV esta semana (0 si ya está cubierto). */
  missingSets: number;
  score: number;
}

/**
 * Peso de cada término del score de "listo para entrenar".
 *
 * El rezago de volumen manda. Estaban al revés (recuperación 0.6 / rezago 0.4),
 * y eso contradecía la evidencia que el resto del módulo ya usa: Pelland et al.
 * 2026 (ref "16") encuentra que, con volumen igualado, la frecuencia por sí sola
 * tiene un efecto despreciable sobre la hipertrofia — el intervalo creíble de su
 * pendiente incluye el cero. El volumen, en cambio, sí tiene una relación
 * dosis-respuesta clara. Priorizar "hace mucho que no lo tocás" por sobre "te
 * falta volumen" ordenaba la lista por la variable que menos importa.
 *
 * La recuperación no se elimina: sigue sirviendo como desempate y evita sugerir
 * un grupo entrenado ayer. Sólo deja de ser el criterio principal.
 */
const LAG_WEIGHT = 0.6;
const RECOVERY_WEIGHT = 0.4;

/**
 * Ranking de grupos musculares "listos": combina rezago de volumen (series
 * efectivas de la última semana por debajo del MEV del objetivo) y recuperación
 * (días desde la última vez). Responde "qué conviene entrenar hoy".
 */
export function readinessByMuscle(
  sessions: HistorySession[],
  exMap: Map<string, Exercise>,
  now: number = Date.now(),
  profile?: TrainingProfile | null,
): Readiness[] {
  return readinessAll(sessions, exMap, now, profile)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

/**
 * Score de cada grupo trabajado en `sessions`, sin ordenar ni recortar. Un grupo
 * ausente vale READY_MAX (sin series en la semana = rezago 1, y recuperado):
 * por eso alcanza con pasarle una ventana corta de historial (≥ 7 días para el
 * rezago; a partir de 3 días la recuperación ya satura).
 */
function readinessAll(
  sessions: HistorySession[],
  exMap: Map<string, Exercise>,
  now: number,
  profile?: TrainingProfile | null,
): Readiness[] {
  const lastAt = new Map<string, number>();
  for (const s of sessions) {
    const t = ms(s);
    for (const [mu, sets] of sessionMuscleSets(s, exMap)) {
      if (sets >= RECOVERY_MIN_SETS - EPSILON)
        lastAt.set(mu, Math.max(lastAt.get(mu) ?? 0, t));
    }
  }
  const cutoff = now - 7 * DAY;
  const hard = new Map<string, number>();
  for (const s of sessions) {
    if (ms(s) < cutoff) continue;
    for (const we of s.workout_exercises) {
      const ex = exMap.get(we.exercise_id);
      if (!ex) continue;
      const contribs = muscleContributions(ex);
      for (const set of we.workout_sets) {
        if (!isHardSet(set, profile)) continue;
        for (const c of contribs)
          hard.set(c.muscle, (hard.get(c.muscle) ?? 0) + c.weight);
      }
    }
  }
  const out: Readiness[] = [];
  const mev = landmarkFor(profile).mev;
  for (const [mu, t] of lastAt) {
    const days = calendarDaysBetween(t, now);
    const sets = hard.get(mu) ?? 0;
    const lag = mev > 0 ? Math.max(0, Math.min(1, (mev - sets) / mev)) : 0;
    const recovery = Math.min(1, days / 3);
    out.push({
      muscle: mu,
      days,
      lag,
      missingSets: Math.max(0, Math.ceil(mev - sets - EPSILON)),
      score: lag * LAG_WEIGHT + recovery * RECOVERY_WEIGHT,
    });
  }
  return out;
}

const READY_MAX = LAG_WEIGHT + RECOVERY_WEIGHT;

/** Ventana de "rotación": rutinas hechas en estos días compiten por la sugerencia. */
export const SUGGEST_WINDOW_DAYS = 14;
/** Una rutina nunca hecha compite si se creó hace menos que esto (si no, es una plantilla abandonada). */
const NEW_ROUTINE_DAYS = 28;

export interface RoutineSuggestion {
  routineId: string;
  /** Músculos de la rutina mejor puntuados en "listo para entrenar" (máx. 2). */
  readyMuscles: string[];
}

/**
 * Rutina para "Seguir entrenando". Mezcla dos señales, mitad y mitad:
 * - qué tan listos están los músculos que trabaja (promedio ponderado del score
 *   de "listo para entrenar" por contribución, así una rutina larga no gana
 *   por tener más ejercicios);
 * - hace cuánto no se hace, dentro de la rotación de las últimas 2 semanas
 *   (la recién hecha vale 0, la de hace 14 días vale 1).
 *
 * Compiten las hechas en la ventana y las NUEVAS (nunca hechas, creadas hace
 * menos de NEW_ROUTINE_DAYS), que valen recencia 1: si no, al armar varias
 * rutinas y hacer una, la única candidata era la recién hecha. Una rutina
 * vieja nunca usada o abandonada hace meses no compite: ganaría siempre por
 * recencia. Si no hay ninguna de esas, se cae al score de músculos entre todas
 * las que alguna vez se hicieron.
 *
 * `sessions` alcanza con las de los últimos SUGGEST_WINDOW_DAYS (ver readinessAll).
 */
export function suggestRoutine(
  routines: { id: string; exercise_ids: string[]; created_at: string }[],
  lastByRoutine: Map<string, number>,
  sessions: HistorySession[],
  exMap: Map<string, Exercise>,
  now: number,
  profile?: TrainingProfile | null,
): RoutineSuggestion | null {
  const ready = new Map(
    readinessAll(sessions, exMap, now, profile).map((r) => [r.muscle, r.score]),
  );
  const scoreOf = (mu: string) => (ready.get(mu) ?? READY_MAX) / READY_MAX;

  const withExercises = routines.filter((r) => r.exercise_ids.length > 0);
  const candidates = withExercises.filter((r) => lastByRoutine.has(r.id));
  const fresh = withExercises.filter(
    (r) =>
      !lastByRoutine.has(r.id) &&
      now - new Date(r.created_at).getTime() <= NEW_ROUTINE_DAYS * DAY,
  );
  const rotation = [
    ...candidates.filter(
      (r) => now - lastByRoutine.get(r.id)! <= SUGGEST_WINDOW_DAYS * DAY,
    ),
    ...fresh,
  ];
  const pool = rotation.length > 0 ? rotation : candidates;

  let best: { r: (typeof routines)[number]; total: number; muscles: Map<string, number> } | null =
    null;
  for (const r of pool) {
    const muscles = new Map<string, number>();
    for (const exId of r.exercise_ids) {
      const ex = exMap.get(exId);
      if (!ex) continue;
      for (const c of muscleContributions(ex))
        muscles.set(c.muscle, (muscles.get(c.muscle) ?? 0) + c.weight);
    }
    let weight = 0;
    let sum = 0;
    for (const [mu, w] of muscles) {
      weight += w;
      sum += w * scoreOf(mu);
    }
    const readiness = weight > 0 ? sum / weight : 0;
    const last = lastByRoutine.get(r.id);
    // Nunca hecha = la que más tiempo lleva sin hacerse.
    const recency =
      rotation.length === 0
        ? 0
        : last == null
          ? 1
          : Math.min(1, (now - last) / DAY / SUGGEST_WINDOW_DAYS);
    const total = 0.5 * readiness + 0.5 * recency;
    if (!best || total > best.total) best = { r, total, muscles };
  }
  if (!best) return null;

  // Para el "por qué": los grupos con más peso en la rutina entre los más listos.
  const readyMuscles = [...best.muscles.entries()]
    .filter(([mu]) => scoreOf(mu) >= 0.75)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([mu]) => mu);
  return { routineId: best.r.id, readyMuscles };
}

/** Descansos mínimos en la ventana para que el promedio signifique algo. */
const REST_MIN_SAMPLES = 5;

/**
 * Descanso más largo que se considera un descanso de verdad (segundos).
 *
 * Se exporta porque lo usan dos lugares que tienen que coincidir: el promedio
 * de acá (descarta outliers) y el cronómetro de la sesión, que ahora sobrevive
 * al cierre de la PWA y necesita el mismo corte para no revivir un descanso de
 * ayer. Si los dos números se separan, la UI mide algo que la métrica después
 * tira a la basura.
 */
export const REST_MAX_SECONDS = 10 * 60;

/**
 * Descanso medio entre series (segundos), MEDIDO: promedia el `rest_seconds`
 * que guarda el cronómetro de descanso por serie. Se ignoran nulos y outliers
 * (> cap minutos).
 *
 * Ventana móvil de `days` (no todo el historial): el promedio de por vida se
 * congela a los pocos meses y deja de responder a cualquier cambio de conducta.
 * Además ese corte deja afuera los `rest_seconds` viejos, medidos con la regla
 * anterior (se cerraban al COMPLETAR la serie siguiente, así que incluían su
 * ejecución y sobreestimaban el descanso ~20-45 s).
 *
 * avgSec = null con menos de REST_MIN_SAMPLES muestras: el descanso sólo se
 * guarda cuando hubo señal real de arranque de la serie siguiente, así que un
 * usuario puede tener pocas y un promedio de 2 no es un promedio.
 */
export function avgRestBetweenSets(
  sessions: HistorySession[],
  capS = REST_MAX_SECONDS,
  days = 30,
): { avgSec: number | null; samples: number } {
  let sum = 0;
  let n = 0;
  const cutoff = Date.now() - days * DAY;
  for (const s of sessions) {
    if (ms(s) < cutoff) continue;
    for (const we of s.workout_exercises) {
      for (const set of we.workout_sets) {
        const r = set.rest_seconds;
        if (r == null || r <= 0 || r > capS) continue;
        sum += r;
        n++;
      }
    }
  }
  return {
    avgSec: n >= REST_MIN_SAMPLES ? Math.round(sum / n) : null,
    samples: n,
  };
}

