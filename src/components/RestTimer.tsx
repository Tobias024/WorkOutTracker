// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { useEffect, useRef } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button, IconButton } from "@/components/ui";
import { formatClock } from "@/lib/format";
import { clsx } from "@/lib/clsx";

const R = 18;
const CIRC = 2 * Math.PI * R;

/**
 * Banner de descanso: cronómetro CRECIENTE (no cuenta regresiva) — el tiempo
 * transcurrido nunca baja, solo lo frena arrancar la próxima serie (onStart).
 * El objetivo sugerido se ve en el anillo, que se completa al alcanzarlo, y
 * al llegar vibra una sola vez — pero el número sigue sumando después, no
 * se reinicia ni resta.
 *
 * `panel`: media pantalla fija abajo, al frente de todo, para que no se olvide
 * tocar "Arrancar serie" (es la única señal que mide el descanso). `compact`:
 * la franja del encabezado, cuando se lo minimiza para editar algo de abajo.
 */
export function RestTimer({
  elapsed,
  startedAt,
  targetSeconds,
  hint,
  onAdd,
  onStart,
  layout = "compact",
  onToggleLayout,
}: {
  /** Segundos transcurridos desde que arrancó el descanso. */
  elapsed: number;
  /** Epoch del arranque: identifica el descanso para vibrar una sola vez. */
  startedAt: number;
  targetSeconds: number;
  /** Texto de la banda objetivo, ej. "compuesto 2–3 min". */
  hint: string | null;
  onAdd: (seconds: number) => void;
  onStart: () => void;
  layout?: "panel" | "compact";
  /** Minimizar (panel → compact) o agrandar (compact → panel). */
  onToggleLayout?: () => void;
}) {
  const done = elapsed >= targetSeconds;
  const frac = targetSeconds > 0 ? Math.min(1, elapsed / targetSeconds) : 0;

  // Flag por descanso: sumar "+30 s" después de vibrar no debe volver a vibrar
  // salvo que el descanso sea otro (otro startedAt).
  const vibratedFor = useRef<number | null>(null);
  useEffect(() => {
    if (!done || vibratedFor.current === startedAt) return;
    vibratedFor.current = startedAt;
    try {
      navigator.vibrate?.([200, 100, 200]);
    } catch {
      // vibrate no está disponible en todos los navegadores
    }
  }, [done, startedAt]);

  const label = formatClock(elapsed);
  const caption = done
    ? "Listo para la próxima serie"
    : `Descanso${hint ? ` · ${hint}` : ""}`;
  const panel = layout === "panel";

  const ring = (
    <svg
      viewBox="0 0 44 44"
      className={clsx("shrink-0 -rotate-90", panel ? "size-36" : "size-11")}
      aria-hidden
    >
      <circle
        cx="22"
        cy="22"
        r={R}
        fill="none"
        strokeWidth={panel ? 3 : 4}
        className="stroke-surface-2"
      />
      <circle
        cx="22"
        cy="22"
        r={R}
        fill="none"
        strokeWidth={panel ? 3 : 4}
        strokeLinecap="round"
        strokeDasharray={CIRC}
        strokeDashoffset={CIRC * (1 - frac)}
        className={clsx(
          "transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none",
          done ? "stroke-success" : "stroke-primary",
        )}
      />
    </svg>
  );

  if (panel) {
    return (
      <div
        className={clsx(
          "card relative flex h-full flex-col items-center justify-center gap-4 rounded-b-none px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 shadow-2xl ring-2",
          done ? "ring-success" : "ring-primary/50",
        )}
      >
        {onToggleLayout && (
          <IconButton
            label="Minimizar el descanso"
            onClick={onToggleLayout}
            className="absolute right-2 top-2"
          >
            <ChevronDown className="size-5" />
          </IconButton>
        )}
        <div className="relative grid place-items-center">
          {ring}
          <p
            role="timer"
            aria-label="Descanso"
            className={clsx(
              "absolute text-4xl font-extrabold tabular-nums",
              done ? "text-success-fg" : "text-primary",
            )}
          >
            {label}
          </p>
        </div>
        <p className="text-sm text-muted">{caption}</p>
        <div className="grid w-full max-w-md grid-cols-[auto_1fr] gap-2">
          <Button
            variant="secondary"
            className="h-14 px-5"
            onClick={() => onAdd(30)}
          >
            +30 s
          </Button>
          <Button className="h-14 text-lg" onClick={onStart}>
            Arrancar serie
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={clsx(
        "card flex flex-col gap-2 p-3 shadow-lg ring-1",
        done ? "ring-success" : "ring-primary/40",
      )}
    >
      <div className="flex items-center gap-3">
        {ring}
        <div className="min-w-0 flex-1" role="timer" aria-label="Descanso">
          <p
            className={clsx(
              "text-2xl font-extrabold tabular-nums leading-none",
              done ? "text-success-fg" : "text-primary",
            )}
          >
            {label}
          </p>
          <p className="mt-1 truncate text-xs text-muted">{caption}</p>
        </div>
        {onToggleLayout && (
          <IconButton label="Agrandar el descanso" onClick={onToggleLayout}>
            <ChevronUp className="size-5" />
          </IconButton>
        )}
      </div>
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <Button
          variant="secondary"
          className="h-11 px-4"
          onClick={() => onAdd(30)}
        >
          +30 s
        </Button>
        <Button className="h-11" onClick={onStart}>
          Arrancar serie
        </Button>
      </div>
    </div>
  );
}
