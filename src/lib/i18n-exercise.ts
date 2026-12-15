// SPDX-License-Identifier: AGPL-3.0-only
// Traducción del vocabulario controlado de free-exercise-db a español.
// Los nombres de ejercicio quedan en inglés (del dataset).

export const MUSCLES_ES: Record<string, string> = {
  abdominals: "Abdominales",
  abductors: "Abductores",
  adductors: "Aductores",
  biceps: "Bíceps",
  calves: "Pantorrillas",
  chest: "Pecho",
  forearms: "Antebrazos",
  glutes: "Glúteos",
  hamstrings: "Isquiotibiales",
  lats: "Dorsales",
  "lower back": "Espalda baja",
  // El vocabulario de free-exercise-db parte la espalda alta en dos: `traps`
  // es SOLO el trapecio superior (sus 15 ejercicios primarios son shrugs,
  // cleans, snatches y remo al mentón) y el trapecio medio/bajo cae dentro de
  // `middle back` junto a los romboides. Con las etiquetas genéricas de antes
  // ("Trapecios" / "Espalda media") la app parecía decir que no entrenabas nada
  // de trapecio cuando en realidad el remo sí trabaja el medio — solo que
  // contado en la otra fila.
  "middle back": "Espalda media y trapecio medio",
  neck: "Cuello",
  quadriceps: "Cuádriceps",
  shoulders: "Hombros",
  // Cabezas del deltoides (grupo derivado del split de "shoulders" para métricas).
  "front delts": "Deltoides anterior",
  "side delts": "Deltoides lateral",
  "rear delts": "Deltoides posterior",
  traps: "Trapecio superior",
  triceps: "Tríceps",
};

/**
 * Vocabulario de GRUPOS-APP: lo que se filtra, lo que se muestra y lo que se
 * guarda al crear o editar un ejercicio.
 *
 * Antes esta lista eran los valores crudos de la base e incluía `shoulders` en
 * vez de las tres cabezas del deltoides, que se trataban como un grupo derivado
 * "sólo para métricas". Eso dejaba a la app diciendo dos cosas: el chip de
 * "Elevaciones laterales" decía *Hombros* y el volumen se le acreditaba a
 * *Deltoides lateral*. Y peor: la cabeza se adivinaba con expresiones regulares
 * en INGLÉS sobre nombres en ESPAÑOL, así que un ejercicio de hombro nuevo caía
 * siempre en anterior, sin aviso.
 *
 * Ahora la cabeza se puede elegir y guardar. El regex de `deltoidHead` queda
 * como respaldo para las filas del catálogo en inglés, que es donde funciona.
 *
 * `shoulders` no está acá a propósito: sigue siendo un valor válido en la base
 * (las filas viejas del dataset lo usan) y el resolver lo traduce a una cabeza,
 * pero ya no es algo que se ofrezca para elegir.
 */
export const MUSCLE_GROUPS: string[] = [
  "abdominals", "abductors", "adductors", "biceps", "calves", "chest",
  "forearms", "front delts", "glutes", "hamstrings", "lats", "lower back",
  "middle back", "neck", "quadriceps", "rear delts", "side delts", "traps",
  "triceps",
];

/**
 * Grupos amplios para FILTRAR al elegir ejercicios. Los 19 grupos-app de arriba
 * son demasiados chips para buscar ("Deltoides lateral", "Espalda media…"):
 * la gente piensa en espalda o piernas. El detalle fino sigue donde importa
 * (métricas, y al corregir los músculos de un ejercicio). Cubren los 19.
 */
export const MUSCLE_FAMILIES: { key: string; label: string; muscles: string[] }[] = [
  { key: "pecho", label: "Pecho", muscles: ["chest"] },
  { key: "espalda", label: "Espalda", muscles: ["lats", "middle back", "lower back", "traps"] },
  { key: "hombros", label: "Hombros", muscles: ["front delts", "side delts", "rear delts", "neck"] },
  { key: "brazos", label: "Brazos", muscles: ["biceps", "triceps", "forearms"] },
  {
    key: "piernas",
    label: "Piernas",
    muscles: ["quadriceps", "hamstrings", "glutes", "calves", "adductors", "abductors"],
  },
  { key: "core", label: "Core", muscles: ["abdominals"] },
];

/** Grupo amplio de un grupo-app (ej. "side delts" → "hombros"), o null. */
export function familyOf(muscle: string | null | undefined): string | null {
  if (!muscle) return null;
  return MUSCLE_FAMILIES.find((f) => f.muscles.includes(muscle))?.key ?? null;
}

/** Tabs de filtro por grupo amplio, con "Todos" primero. */
export const FAMILY_TAB_OPTIONS = [
  { value: "", label: "Todos" },
  ...MUSCLE_FAMILIES.map((f) => ({ value: f.key, label: f.label })),
];

/** Cómo se mide una serie. Ver `MetricKind` en types.ts y la migración 0033. */
export const METRIC_KIND_ES: Record<string, string> = {
  reps_weight: "Reps × peso",
  time: "Tiempo",
  time_load: "Tiempo + carga",
  distance_time: "Distancia + tiempo",
};

export const EQUIPMENT_ES: Record<string, string> = {
  "body only": "Peso corporal",
  machine: "Máquina",
  "other": "Otro",
  cable: "Polea",
  barbell: "Barra",
  dumbbell: "Mancuerna",
  bands: "Bandas",
  kettlebells: "Kettlebell",
  "medicine ball": "Balón medicinal",
  "exercise ball": "Pelota de ejercicio",
  "e-z curl bar": "Barra Z",
  "foam roll": "Rodillo",
};

export const CATEGORY_ES: Record<string, string> = {
  strength: "Fuerza",
  stretching: "Elongación",
  plyometrics: "Pliometría",
  strongman: "Strongman",
  powerlifting: "Powerlifting",
  cardio: "Cardio",
  "olympic weightlifting": "Halterofilia",
};

export const LEVEL_ES: Record<string, string> = {
  beginner: "Principiante",
  intermediate: "Intermedio",
  expert: "Avanzado",
};

export const FORCE_ES: Record<string, string> = {
  push: "Empuje",
  pull: "Tracción",
  static: "Estático",
};

export const MECHANIC_ES: Record<string, string> = {
  compound: "Compuesto",
  isolation: "Aislamiento",
};

const lookup = (map: Record<string, string>, key?: string | null) =>
  key ? map[key.toLowerCase()] ?? key : "";

export const muscleEs = (k?: string | null) => lookup(MUSCLES_ES, k);
export const equipmentEs = (k?: string | null) => lookup(EQUIPMENT_ES, k);
export const categoryEs = (k?: string | null) => lookup(CATEGORY_ES, k);
export const levelEs = (k?: string | null) => lookup(LEVEL_ES, k);
export const forceEs = (k?: string | null) => lookup(FORCE_ES, k);
export const mechanicEs = (k?: string | null) => lookup(MECHANIC_ES, k);
