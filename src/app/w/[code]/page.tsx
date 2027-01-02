// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Dumbbell, FileDown, FileSpreadsheet } from "lucide-react";
import { Button, Spinner, buttonClasses } from "@/components/ui";
import { fmtNum, formatDate, formatDuration, formatVolume } from "@/lib/format";
import { getUserId } from "@/lib/supabase/client";
import {
  downloadWorkoutPdf,
  downloadWorkoutXlsx,
  fetchSharedWorkout,
  formatSharedSet,
  sharedStats,
  type SharedWorkout,
} from "@/lib/workout-share";

type Load =
  | { kind: "loading" }
  | { kind: "network" }
  | { kind: "notfound" }
  | { kind: "ok"; workout: SharedWorkout };

function Brand() {
  return (
    <Link href="/" className="inline-flex items-center gap-2 min-h-11">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" width={32} height={32} className="size-8" />
      <span className="text-lg font-bold tracking-wide">WOLF</span>
    </Link>
  );
}

/**
 * Entreno compartido (público, sin cuenta): lo que hizo, serie por serie, y
 * descarga en PDF o Excel. Vive fuera de (app) y /w está en PUBLIC_PATHS.
 */
export default function SharedWorkoutPage() {
  const { code } = useParams<{ code: string }>();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [authed, setAuthed] = useState(false);
  const [busy, setBusy] = useState<"pdf" | "xlsx" | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      getUserId().then((uid) => setAuthed(!!uid)).catch(() => {});
      try {
        const w = await fetchSharedWorkout(code);
        setLoad(w ? { kind: "ok", workout: w } : { kind: "notfound" });
      } catch {
        // Un error de red no es "link inválido": se distingue para reintentar.
        setLoad({ kind: "network" });
      }
    })();
  }, [code, attempt]);

  async function download(kind: "pdf" | "xlsx", w: SharedWorkout) {
    setBusy(kind);
    setFileError(null);
    try {
      if (kind === "pdf") await downloadWorkoutPdf(w);
      else await downloadWorkoutXlsx(w);
    } catch {
      setFileError("No pudimos generar el archivo. Probá de nuevo.");
    }
    setBusy(null);
  }

  if (load.kind === "loading") {
    return (
      <main className="min-h-dvh grid place-items-center">
        <Spinner />
      </main>
    );
  }

  if (load.kind !== "ok") {
    const network = load.kind === "network";
    return (
      <main className="min-h-dvh flex flex-col items-center justify-center px-6 text-center">
        <div className="card p-8 max-w-sm">
          <h1 className="text-xl font-bold">
            {network ? "No pudimos cargar el entreno" : "Entreno no encontrado"}
          </h1>
          <p className="text-sm text-muted mt-1 mb-5">
            {network
              ? "Revisá tu conexión y probá de nuevo."
              : "Este link ya no existe o el entreno se borró."}
          </p>
          {network ? (
            <Button
              className="w-full"
              onClick={() => {
                setLoad({ kind: "loading" });
                setAttempt((n) => n + 1);
              }}
            >
              Reintentar
            </Button>
          ) : (
            <Link
              href={authed ? "/rutinas" : "/login?mode=signup"}
              className={buttonClasses({ variant: "secondary", className: "w-full" })}
            >
              {authed ? "Ir al inicio" : "Conocé WOLF"}
            </Link>
          )}
        </div>
      </main>
    );
  }

  const w = load.workout;
  const st = sharedStats(w);

  return (
    <main className="min-h-dvh px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-44">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4">
          <Brand />
          {w.owner && (
            <p className="text-sm text-muted">
              Entreno de <strong className="text-fg">{w.owner}</strong>
            </p>
          )}
        </div>
        <div className="flex items-center gap-3 mb-1">
          <div className="size-11 rounded-md bg-primary/15 grid place-items-center shrink-0">
            <Dumbbell className="size-6 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted">{formatDate(w.started_at ?? w.ended_at)}</p>
            <h1 className="text-2xl font-bold break-words">{w.name}</h1>
          </div>
        </div>

        <div className="card grid grid-cols-3 divide-x divide-border text-center py-3 my-4">
          <Stat value={formatDuration(w.duration_seconds)} label="duración" />
          <Stat value={fmtNum(st.sets)} label="series" />
          <Stat value={st.volume > 0 ? formatVolume(st.volume) : "—"} label="volumen" />
        </div>

        <ul className="flex flex-col gap-2">
          {w.exercises.map((ex, i) => {
            let n = 0;
            return (
              <li key={i} className="card p-3">
                <p className="font-semibold mb-1.5">{ex.name}</p>
                <ol className="flex flex-col gap-1 text-sm">
                  {ex.sets.map((s, j) => (
                    <li key={j} className="flex gap-3">
                      <span className="w-16 shrink-0 text-muted">
                        {s.is_warmup ? "Calent." : `Serie ${++n}`}
                      </span>
                      <span className="tabular-nums">{formatSharedSet(s, ex.metric_kind)}</span>
                    </li>
                  ))}
                </ol>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="fixed inset-x-0 bottom-0 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-bg/95 backdrop-blur border-t border-border">
        <div className="mx-auto max-w-2xl flex flex-col gap-2">
          {fileError && (
            <p role="alert" className="text-sm text-danger">
              {fileError}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" loading={busy === "pdf"} disabled={!!busy} onClick={() => download("pdf", w)}>
              <FileDown className="size-4" /> Descargar PDF
            </Button>
            <Button variant="secondary" loading={busy === "xlsx"} disabled={!!busy} onClick={() => download("xlsx", w)}>
              <FileSpreadsheet className="size-4" /> Descargar Excel
            </Button>
          </div>
          {!authed && (
            <Link
              href="/login?mode=signup"
              className={buttonClasses({ variant: "ghost", className: "w-full" })}
            >
              Registrá tus entrenos con WOLF
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-lg font-extrabold tabular-nums">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
