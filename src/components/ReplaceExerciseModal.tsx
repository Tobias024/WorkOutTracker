// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Modal, Input, Spinner, Badge, Tabs, Button } from "@/components/ui";
import { ExerciseImage } from "@/components/ExerciseImage";
import {
  useExercises,
  useExerciseUsage,
  filterExercises,
} from "@/hooks/useExercises";
import {
  FAMILY_TAB_OPTIONS,
  MUSCLE_FAMILIES,
  familyOf,
  muscleEs,
  equipmentEs,
} from "@/lib/i18n-exercise";
import { primaryMuscle, worksMuscle } from "@/lib/muscle-contributions";
import type { Exercise } from "@/lib/types";

const LIMIT = 60;

/**
 * Reemplazo de un ejercicio durante el entreno. Montar sólo mientras está
 * abierto: el filtro arranca en el músculo del ejercicio a reemplazar y así se
 * reinicia en cada apertura.
 */
export function ReplaceExerciseModal({
  onClose,
  currentId,
  currentName,
  currentMuscle,
  canSaveForFuture,
  onReplace,
}: {
  onClose: () => void;
  currentId?: string;
  currentName: string;
  currentMuscle?: string;
  canSaveForFuture: boolean;
  onReplace: (newExercise: Exercise, saveForFuture: boolean) => void;
}) {
  const { data, isLoading } = useExercises();
  const { data: usage } = useExerciseUsage();
  const [query, setQuery] = useState("");
  // Filtro inicial: el grupo amplio del ejercicio (Hombros para unas laterales);
  // dentro, el orden por tier pone primero los del mismo músculo exacto.
  const currentFamily = familyOf(currentMuscle);
  const [muscle, setMuscle] = useState(currentFamily ?? "");
  const [saveForFuture, setSaveForFuture] = useState(false);

  // Orden: primero los que tienen el músculo como PRINCIPAL (un press de banca
  // trabaja tríceps pero no reemplaza una extensión), después los que lo
  // trabajan de forma indirecta, el resto al final. Dentro de cada grupo, los
  // más usados (sesiones), y a igual uso el más reciente.
  const { list, total } = useMemo(() => {
    const tier = (ex: Exercise) =>
      !currentMuscle
        ? 0
        : primaryMuscle(ex) === currentMuscle
          ? 0
          : worksMuscle(ex, currentMuscle)
            ? 1
            : 2;
    const sorted = filterExercises(data ?? [], query, muscle || undefined)
      .filter((ex) => ex.id !== currentId)
      .sort((a, b) => {
        const t = tier(a) - tier(b);
        if (t !== 0) return t;
        const ua = usage?.get(a.id);
        const ub = usage?.get(b.id);
        return (
          (ub?.uses ?? 0) - (ua?.uses ?? 0) ||
          (ub?.lastAt ?? 0) - (ua?.lastAt ?? 0)
        );
      });
    return { list: sorted.slice(0, LIMIT), total: sorted.length };
  }, [data, query, muscle, currentId, currentMuscle, usage]);

  const filteredByCurrent = !!currentFamily && muscle === currentFamily;
  const familyLabel = (key: string) =>
    MUSCLE_FAMILIES.find((f) => f.key === key)?.label ?? key;

  return (
    <Modal
      open
      full
      onClose={onClose}
      title={`Reemplazar "${currentName}"`}
      // El toggle va en el pie fijo: siempre a la vista sin scrollear la lista.
      footer={
        canSaveForFuture ? (
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={saveForFuture}
              onChange={(e) => setSaveForFuture(e.target.checked)}
              className="size-5 accent-[var(--color-primary)]"
            />
            <span>
              Usar este cambio las próximas veces que hagas esta rutina
              <span className="block text-xs text-muted">
                Si no, aplica solo a hoy
              </span>
            </span>
          </label>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        {/* Búsqueda + filtro pegados arriba mientras se scrollea la lista. */}
        <div className="sticky top-0 z-10 bg-surface -mx-4 -mt-4 px-4 pt-4 pb-2 flex flex-col gap-3 border-b border-border">
          <div className="relative">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <Input
              placeholder="Buscar reemplazo…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <Tabs
            scroll
            value={muscle}
            onChange={setMuscle}
            options={FAMILY_TAB_OPTIONS}
          />
        </div>

        {isLoading ? (
          <div className="grid place-items-center py-10">
            <Spinner />
          </div>
        ) : list.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-muted">
              No encontramos ejercicios
              {query ? ` para "${query}"` : ""}
              {muscle ? ` en ${familyLabel(muscle)}` : ""}.
            </p>
            {muscle && (
              <Button variant="secondary" size="sm" onClick={() => setMuscle("")}>
                Buscar en todos los músculos
              </Button>
            )}
          </div>
        ) : (
          <>
            {filteredByCurrent && !query && (
              <h3 className="text-xs font-semibold uppercase text-muted">
                {familyLabel(muscle)} · primero{" "}
                {muscleEs(currentMuscle).toLowerCase()}, los que más hacés arriba
              </h3>
            )}
            <ul className="flex flex-col gap-1.5">
              {list.map((ex) => {
                const uses = usage?.get(ex.id)?.uses ?? 0;
                const done = usage?.has(ex.id) ?? false;
                return (
                  <li key={ex.id}>
                    <button
                      onClick={() => {
                        onReplace(ex, saveForFuture);
                        onClose();
                      }}
                      className="w-full flex items-center gap-3 rounded-md p-2 hover:bg-surface-2 text-left transition"
                    >
                      <ExerciseImage
                        src={ex.images[0]}
                        alt={ex.name}
                        className="size-12 rounded shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate">{ex.name}</p>
                        <div className="flex gap-1.5 mt-0.5 flex-wrap">
                          {done && (
                            <Badge className="bg-primary/15 text-primary ring-primary/30">
                              {uses > 0
                                ? `Hecho ${uses} ${uses === 1 ? "vez" : "veces"}`
                                : "Hecho"}
                            </Badge>
                          )}
                          {primaryMuscle(ex) && (
                            <Badge>{muscleEs(primaryMuscle(ex))}</Badge>
                          )}
                          {ex.equipment && <Badge>{equipmentEs(ex.equipment)}</Badge>}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            {total > LIMIT && (
              <p className="text-center text-xs text-muted">
                Mostrando {LIMIT} de {total}. Escribí para afinar.
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
