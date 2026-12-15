// SPDX-License-Identifier: AGPL-3.0-only
import {
  Bike,
  Footprints,
  HandFist,
  Kayak,
  Mountain,
  MountainSnow,
  Volleyball,
  WavesHorizontal,
  WavesLadder,
  type LucideIcon,
} from "lucide-react";

/**
 * Deportes de "Actividad" (tabla activities, 0057). La clave es lo que se
 * guarda; sumar uno es agregarlo acá (la base sólo valida el formato).
 *
 * `distance`: se pide distancia además del tiempo. El remo en bote es el de
 * agua: el ergómetro del gym sigue siendo un ejercicio del catálogo.
 * Los de pelota comparten ícono: lucide no tiene uno por deporte.
 */
export interface Sport {
  key: string;
  label: string;
  /** Respaldo si la foto no carga (y para deportes sin foto). */
  Icon: LucideIcon;
  distance: boolean;
}

/**
 * Foto del deporte (licencia libre; autor y licencia en public/activities/CREDITS.md).
 * Si el archivo no existe, SportPhoto cae al ícono.
 */
export function sportPhoto(key: string): string {
  return `/activities/${key}.jpg`;
}

/** Ordenados por popularidad: los más comunes primero en el selector. */
export const SPORTS: Sport[] = [
  { key: "futbol", label: "Fútbol", Icon: Volleyball, distance: false },
  { key: "running", label: "Running", Icon: Footprints, distance: true },
  { key: "ciclismo", label: "Ciclismo", Icon: Bike, distance: true },
  { key: "padel_tenis", label: "Pádel / tenis", Icon: Volleyball, distance: false },
  { key: "natacion", label: "Natación", Icon: WavesLadder, distance: true },
  { key: "basquet", label: "Básquet", Icon: Volleyball, distance: false },
  { key: "trekking", label: "Trekking", Icon: Mountain, distance: true },
  { key: "boxeo", label: "Boxeo / artes marciales", Icon: HandFist, distance: false },
  { key: "escalada", label: "Escalada", Icon: MountainSnow, distance: false },
  { key: "kayak", label: "Kayak", Icon: Kayak, distance: true },
  { key: "remo", label: "Remo en bote", Icon: WavesHorizontal, distance: true },
];

const BY_KEY = new Map(SPORTS.map((s) => [s.key, s]));

/** Deporte por clave; uno desconocido (agregado después) cae a un genérico. */
export function sportOf(key: string): Sport {
  return (
    BY_KEY.get(key) ?? { key, label: key, Icon: Mountain, distance: false }
  );
}
