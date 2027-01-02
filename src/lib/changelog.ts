// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Novedades por versión. Es la fuente de verdad de la versión de la app: no se
 * lee `package.json` a propósito (está en 0.1.0 y no lo consume nadie, así que
 * acoplarlos sólo agrega una segunda cosa que se olvida de actualizar).
 *
 * Al agregar un release, ponelo PRIMERO en el array. `notable: true` sólo si
 * vale la pena interrumpir a alguien con un popup: los arreglos chicos entran
 * igual a la lista pero no lo disparan. Ver WhatsNewModal.
 */
export interface Release {
  version: string;
  /** ISO YYYY-MM-DD. */
  date: string;
  /** Dispara el popup de novedades. Sin esto, la entrada sólo queda listada. */
  notable?: boolean;
  items: string[];
}

/** Más nueva primero. `CHANGELOG[0].version` es la versión actual. */
export const CHANGELOG: Release[] = [
  {
    version: "0.8.1",
    date: "2027-01-02",
    items: [
      "El mapa de constancia de Registro ahora pinta los días con actividades (fútbol, running…), y al tocarlos te dice cuál hiciste.",
    ],
  },
  {
    version: "0.8.0",
    date: "2027-01-02",
    notable: true,
    items: [
      "Nuevo: al terminar un entreno podés compartirlo. El link se abre aunque la otra persona no tenga la app, y también lo podés bajar en PDF o Excel.",
      "Los entrenos ya terminados tienen el botón de compartir arriba a la derecha.",
      "Se comparten tus series (reps, peso, tiempo, distancia); nunca notas ni peso corporal.",
    ],
  },
  {
    version: "0.7.5",
    date: "2026-12-30",
    notable: true,
    items: [
      "Nuevo: archivá las rutinas que ya no usás desde su menú ⋯. Salen de la lista y de “Seguir entrenando”, y las recuperás en “Rutinas archivadas”, al pie de la lista.",
      "“Seguir entrenando” ahora te sugiere también la rutina que llevás más de 2 semanas sin hacer, en vez de dejarla afuera.",
      "Ranking: las medallas son oro, plata y bronce en todos los temas, y “Fuerza rel.” aparece antes que “1RM”.",
    ],
  },
  {
    version: "0.7.4",
    date: "2026-12-30",
    notable: true,
    items: [
      "Cuatro temas nuevos: Acero y Amatista (oscuros), Marino y Lavanda (claros). Se eligen en Perfil → Apariencia, y todos tienen su versión para el modo daltónico.",
      "Ranking: si empatás, “Tu puesto” te dice con quién, y en la lista aparecés primero entre los empatados.",
    ],
  },
  {
    version: "0.7.3",
    date: "2026-12-30",
    items: [
      "Podés archivar rutinas que ya no usás (menú ⋯ de la rutina): salen de la lista y de “Seguir entrenando”. Las ves en “Rutinas archivadas”, al pie de la lista, y las desarchivás de ahí.",
      "“Seguir entrenando” ya no deja afuera una rutina por llevar más de 2 semanas sin hacerla: ahora es justamente la que más chances tiene.",
      "En Ranking, “Fuerza rel.” aparece antes que “1RM”.",
    ],
  },
  {
    version: "0.7.2",
    date: "2026-12-19",
    items: [
      "Sumamos vóley a las actividades, y fútbol, básquet y pádel/tenis tienen ahora su propio ícono.",
    ],
  },
  {
    version: "0.7.1",
    date: "2026-12-15",
    items: [
      "Sumamos running a las actividades, y los deportes aparecen ordenados por los más elegidos.",
    ],
  },
  {
    version: "0.7.0",
    date: "2026-12-15",
    notable: true,
    items: [
      "Nuevo: registrá actividades fuera del gym — kayak, remo, ciclismo, natación, trekking, fútbol, básquet, pádel/tenis, escalada y boxeo. Desde Rutinas, “Registrar actividad”: deporte, minutos, distancia si aplica y cuánto esfuerzo te costó.",
      "Un día con actividad cuenta como día entrenado: suma a tu racha, a “Días esta semana” y a la frecuencia del ranking. No suma a volumen, series ni músculos.",
      "En Registro aparecen junto a tus entrenos, con su propio contador de minutos activos por semana.",
    ],
  },
  {
    version: "0.6.4",
    date: "2026-12-15",
    items: [
      "Las imágenes del catálogo de ejercicios cargan desde la app misma: con datos móviles o muchas a la vez a veces quedaban en blanco. Además quedan guardadas en el teléfono, así que la segunda vez aparecen al instante.",
    ],
  },
  {
    version: "0.6.3",
    date: "2026-12-15",
    items: [
      "Elegir un ejercicio es más simple: los filtros son Pecho, Espalda, Hombros, Brazos, Piernas y Core, y el buscador ya no abre el teclado solo al entrar.",
    ],
  },
  {
    version: "0.6.2",
    date: "2026-12-15",
    items: [
      "“Seguir entrenando” ahora también te sugiere las rutinas nuevas que todavía no hiciste, en vez de repetirte la única que ya hiciste.",
    ],
  },
  {
    version: "0.6.1",
    date: "2026-12-07",
    items: [
      "Los avisos de ranking ya no llegan el lunes con todos en 0: cuentan la misma semana que ves en el ranking (de lunes a domingo), un empate no cuenta como pasar a nadie, y solo te avisan si tenés series esa semana.",
    ],
  },
  {
    version: "0.6.0",
    date: "2026-12-05",
    notable: true,
    items: [
      "El descanso ahora ocupa media pantalla, al frente de todo, para que no te olvides de tocar “Arrancar serie”. Si necesitás editar algo de abajo, lo minimizás con la flechita.",
      "Cada serie tiene su botón “+ bajada”, sin pasar por el menú ⋮.",
      "El RIR se puede cargar siempre: aparece en la serie que estás por hacer aunque antes tengas un calentamiento, y al tildar la última serie del ejercicio ya no salta al siguiente hasta que cargues el RIR (o arranques la serie siguiente).",
      "Cambiar un ejercicio en medio del entreno usa toda la pantalla, así el teclado no tapa la lista, y arranca filtrado por el mismo músculo con los que más hacés primero.",
      "Los modos floral y floral daltónico tienen colores más fáciles de distinguir en las métricas y gráficos, y el dorado de “mejoraste” se lee mejor.",
    ],
  },
  {
    version: "0.5.5",
    date: "2026-12-01",
    items: [
      "Si hacés más reps que el plan llegando al fallo, la app ya no te dice “subí el peso”: el peso estaba bien, y te sugiere en cuántas reps cortar. “Subí el peso” queda para cuando te sobraban reps.",
    ],
  },
  {
    version: "0.5.4",
    date: "2026-11-26",
    items: [
      "Vuelve el recuadro dorado en los ejercicios donde superaste lo de la última vez, aunque ya los hayas terminado.",
    ],
  },
  {
    version: "0.5.3",
    date: "2026-11-26",
    notable: true,
    items: [
      "“Seguir entrenando” ya no te sugiere la rutina que acabás de hacer: elige entre las de tus últimas 2 semanas la que hace más que no hacés y trabaja los músculos que tenés listos para entrenar.",
      "Empezar una rutina es mucho más rápido, y ya no aparece “Guardando…” mientras arranca.",
    ],
  },
  {
    version: "0.5.2",
    date: "2026-11-26",
    items: [
      "Al lado del número de cada serie hay un botón ⋮ que abre el mismo menú (agregar bajada, comentario, eliminar): antes solo se abría tocando el número, y no era obvio.",
      "El descanso vuelve a ser un cronómetro que suma: el anillo se completa en vez de vaciarse, y el número no cuenta para atrás.",
    ],
  },
  {
    version: "0.5.1",
    date: "2026-11-26",
    notable: true,
    items: [
      "“Olvidé mi contraseña” vuelve a funcionar: el link del mail te lleva directo a elegir la contraseña nueva, en vez de dejarte en el login.",
    ],
  },
  {
    version: "0.5.0",
    date: "2026-11-25",
    notable: true,
    items: [
      "Entrenar es más cómodo: botones y campos más grandes, el descanso es una cuenta regresiva que vibra cuando termina, y antes de cerrar el entreno ves un resumen de lo que hiciste.",
      "Si borrás una serie, un ejercicio o una rutina por error, tenés unos segundos para deshacerlo. Y si algo no se pudo guardar, la app te avisa en vez de fallar en silencio.",
      "Perfil ahora tiene su propio tab y junta tus amigos, los avisos, la apariencia y el nuevo modo daltónico, que cambia el verde por celeste para distinguir mejor subidas y bajadas.",
      "Registro es más claro: lo de esta semana arriba, gráficos con leyenda y semanas de lunes a domingo. Y el ranking trata bien los empates: mismo valor, mismo puesto.",
      "La app abre y cambia de pantalla más rápido, y durante el entreno la pantalla está más liviana. Rutinas y el buscador de ejercicios cargan sin bajar todo tu historial.",
      "Podés editar una serie apenas la agregás, sin que aparezca “No se pudo guardar”. Y en el perfil de un amigo ves sus 10 mejores marcas.",
      "Las bajadas ya no pierden reps ni peso aunque toques ✓ sin cerrar el teclado, y arreglamos las que ya tenías guardadas con huecos.",
      "Para completar una serie tienen que estar las reps. Tu progreso de 1RM y el Excel ahora también cuentan las bajadas.",
    ],
  },
  {
    version: "0.4.1",
    date: "2026-11-25",
    notable: true,
    items: [
      "La conexión con tu IA ya no se corta cada hora: una vez que la autorizás, queda conectada sin que tengas que volver a iniciar sesión.",
      "Si tu IA dejó de responder en estos días, reconectala una vez desde los conectores de tu asistente y listo.",
    ],
  },
  {
    version: "0.4.0",
    date: "2026-11-18",
    notable: true,
    items: [
      "Ya podés conectar tu propia IA (Claude, ChatGPT, etc.) a WOLF: entrá a Mi perfil, copiá el link y pegalo en los conectores de tu asistente. Te va a pedir iniciar sesión y confirmar el acceso.",
      "Una vez conectada, tu IA puede ver tu catálogo de ejercicios y tu progreso, armar o editar tus rutinas, y registrar tus entrenamientos por vos — reemplaza tener que descargar el Excel y volver a subirlo a mano.",
      "Desde Mi perfil vas a ver qué IA están conectadas a tu cuenta, y podés desconectarlas cuando quieras.",
    ],
  },
  {
    version: "0.3.0",
    date: "2026-09-20",
    notable: true,
    items: [
      "La sugerencia de carga ahora cruza reps y RIR: te dice si subir el peso, bajarlo, o si el peso está bien y lo que faltó fueron las reps.",
      "Cada objetivo tiene su rango de reps y de RIR; los ves en el ⓘ de cada serie.",
      "Si el plan de una serie queda fuera del rango de tu objetivo, la app lo avisa en vez de acompañarlo — en la sesión y en el editor de rutina.",
      "El cronómetro de descanso ya no se pierde: sobrevive a salir de la pantalla, recargar y cerrar la app. Sólo lo corta el botón, que ahora dice “Comenzar”.",
      "Los ejercicios por tiempo se cargan en dos campos, minutos y segundos, sin depender de que el teclado tenga “:”.",
      "Los músculos de cada ejercicio se muestran igual en la ficha, en la rutina y en las métricas; los que creaste vos se pueden corregir a mano.",
      "“Proximidad al fallo” pasa a listar sólo los músculos fuera de la zona de RIR, y dice qué porcentaje de tus series tiene el RIR cargado.",
      "El Excel exporta tus comentarios y notas, y trae una pestaña que explica cada columna.",
    ],
  },
  {
    version: "0.2.0",
    date: "2026-09-03",
    notable: true,
    items: [
      "Los campos de peso y reps arrancan vacíos: lo que escribís es lo que hiciste, y en gris ves lo de la última vez.",
      "El plan de cada serie queda visible toda la sesión en el chip ⓘ, incluso después de cargar el peso.",
      "La caja del peso se pinta si las reps se alejan del plan, y te dice si conviene subir o bajar la carga.",
      "El ejercicio se marca en dorado cuando superás lo de la última vez.",
      "Las zonas de RIR y las series efectivas ahora dependen de tu objetivo: para fuerza no hace falta llegar al fallo.",
    ],
  },
];

export const CURRENT_VERSION = CHANGELOG[0]?.version ?? "0.0.0";

/** Clave de localStorage, con el prefijo `wot-` del resto de la app. */
export const SEEN_VERSION_KEY = "wot-seen-version";

/** Orden de versiones semver simple ("0.10.0" > "0.9.0", que un compare de strings invierte). */
function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * Releases notables posteriores a `seen`. Si el usuario se salteó versiones se
 * juntan en un solo popup en vez de encadenarse de a uno.
 */
export function releasesSince(seen: string): Release[] {
  return CHANGELOG.filter(
    (r) => r.notable && compareVersions(r.version, seen) > 0,
  );
}
