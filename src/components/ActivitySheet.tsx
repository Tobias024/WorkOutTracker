// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { useState } from "react";
import { Button, Field, Input, Modal } from "@/components/ui";
import { useCreateActivity } from "@/hooks/useActivities";
import { SPORTS } from "@/lib/sports";
import { SportPhoto } from "@/components/SportPhoto";
import { clsx } from "@/lib/clsx";
import { toast } from "@/lib/toast";

const RPE_OPTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** Número tipeado (acepta coma decimal); null si está vacío o no es válido. */
function num(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (!t) return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}

/**
 * Registro de una actividad (deporte fuera del gym) en un solo paso: deporte,
 * cuándo, minutos, distancia si el deporte la usa, y esfuerzo (RPE 1-10, no
 * RIR: no hay series). Montar sólo abierta, así arranca limpia cada vez.
 * `initialWhen` (datetime-local) lo calcula quien la abre: Date.now() no va
 * en el render.
 */
export function ActivitySheet({
  initialWhen,
  onClose,
}: {
  initialWhen: string;
  onClose: () => void;
}) {
  const create = useCreateActivity();
  const [sport, setSport] = useState<string | null>(null);
  const [when, setWhen] = useState(initialWhen);
  const [minutes, setMinutes] = useState("");
  const [km, setKm] = useState("");
  const [rpe, setRpe] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const chosen = SPORTS.find((s) => s.key === sport) ?? null;

  async function save() {
    setError(null);
    const mins = num(minutes);
    const dist = chosen?.distance ? num(km) : null;
    if (!chosen) return setError("Elegí el deporte.");
    if (mins == null || mins <= 0 || mins > 24 * 60)
      return setError("Cargá cuántos minutos duró.");
    if (dist != null && dist <= 0) return setError("La distancia tiene que ser mayor a 0.");
    const started = when ? new Date(when) : null;
    if (!started || Number.isNaN(started.getTime()))
      return setError("Revisá el día y la hora.");
    try {
      await create.mutateAsync({
        sport: chosen.key,
        started_at: started.toISOString(),
        duration_seconds: Math.round(mins * 60),
        distance_m: dist == null ? null : Math.round(dist * 1000),
        rpe,
      });
      toast(`${chosen.label} registrado`, { tone: "success" });
      onClose();
    } catch {
      setError("No pudimos guardarla. Revisá la conexión y probá de nuevo.");
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Registrar actividad"
      dismissible={!create.isPending}
      footer={
        <Button
          size="lg"
          className="w-full"
          loading={create.isPending}
          onClick={() => void save()}
        >
          Guardar
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div
          role="radiogroup"
          aria-label="Deporte"
          className="grid grid-cols-2 gap-2"
        >
          {SPORTS.map((s) => {
            const active = s.key === sport;
            return (
              <button
                key={s.key}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={s.label}
                onClick={() => setSport(s.key)}
                className={clsx(
                  "flex flex-col overflow-hidden rounded-md text-left text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  active
                    ? "bg-primary/15 text-fg ring-2 ring-primary"
                    : "bg-surface-2 text-fg ring-1 ring-border hover:ring-primary/50",
                )}
              >
                <SportPhoto sport={s.key} className="h-16 w-full" />
                <span className="px-2.5 py-1.5 leading-tight">{s.label}</span>
              </button>
            );
          })}
        </div>

        <Field label="Cuándo">
          <Input
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Minutos">
            <Input
              inputMode="numeric"
              placeholder="60"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </Field>
          {chosen?.distance && (
            <Field label="Distancia (km)" optional>
              <Input
                inputMode="decimal"
                placeholder="5"
                value={km}
                onChange={(e) => setKm(e.target.value)}
              />
            </Field>
          )}
        </div>

        <div>
          <p className="text-sm font-medium">
            Esfuerzo <span className="font-normal text-muted">(opcional)</span>
          </p>
          <p className="mb-2 text-xs text-muted">1 muy suave · 10 a tope</p>
          <div role="radiogroup" aria-label="Esfuerzo" className="grid grid-cols-5 gap-1.5">
            {RPE_OPTS.map((v) => {
              const active = rpe === v;
              return (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={`Esfuerzo ${v}`}
                  onClick={() => setRpe(active ? null : v)}
                  className={clsx(
                    "h-10 rounded-md text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    active
                      ? "bg-primary text-primary-fg"
                      : "bg-surface-2 text-muted ring-1 ring-border hover:text-fg",
                  )}
                >
                  {v}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
