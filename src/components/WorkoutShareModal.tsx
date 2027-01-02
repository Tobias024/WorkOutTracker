// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { useState } from "react";
import { CircleCheck, FileDown, FileSpreadsheet, Share2 } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { copyToClipboard } from "@/lib/clipboard";
import { fmtNum, formatDuration, formatVolume } from "@/lib/format";
import { toast } from "@/lib/toast";
import {
  downloadWorkoutPdf,
  downloadWorkoutXlsx,
  sharedStats,
  type SharedWorkout,
} from "@/lib/workout-share";

/**
 * Compartir un entreno terminado: link público (se ve sin la app), PDF o
 * Excel. Se abre solo al terminar (como la celebración de PR) y desde el menú
 * ⋯ de un entreno ya cerrado. No se cierra tocando afuera: al terminar,
 * cerrar navega a Registro.
 */
export function WorkoutShareModal({
  open,
  workout,
  celebrate,
  getLink,
  onClose,
}: {
  open: boolean;
  workout: SharedWorkout | null;
  /** Al terminar: título de felicitación y "Listo" en vez de "Cerrar". */
  celebrate?: boolean;
  /** Genera (o devuelve) el link público del entreno. */
  getLink: () => Promise<string>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState<"link" | "pdf" | "xlsx" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);

  if (!workout) return null;
  const st = sharedStats(workout);

  async function run(kind: "link" | "pdf" | "xlsx") {
    if (!workout) return;
    setBusy(kind);
    setError(null);
    try {
      if (kind === "pdf") await downloadWorkoutPdf(workout);
      else if (kind === "xlsx") await downloadWorkoutXlsx(workout);
      else {
        const url = link ?? (await getLink());
        setLink(url);
        if (typeof navigator !== "undefined" && "share" in navigator) {
          try {
            await navigator.share({ title: workout.name, url });
          } catch {
            // Cancelar la hoja nativa tira AbortError: no es un error.
          }
        } else if (await copyToClipboard(url)) toast("Link copiado");
      }
    } catch {
      setError(
        kind === "link"
          ? "No pudimos generar el link. Revisá la conexión y probá de nuevo."
          : "No pudimos generar el archivo. Probá de nuevo.",
      );
    }
    setBusy(null);
  }

  function close() {
    setError(null);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={close}
      dismissible={false}
      hideClose={celebrate}
      title={celebrate ? "Entreno terminado" : "Compartir entreno"}
      footer={
        <div className="flex flex-col gap-2">
          <Button className="w-full" loading={busy === "link"} disabled={!!busy} onClick={() => run("link")}>
            <Share2 className="size-4" /> Compartir link
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" loading={busy === "pdf"} disabled={!!busy} onClick={() => run("pdf")}>
              <FileDown className="size-4" /> PDF
            </Button>
            <Button variant="secondary" loading={busy === "xlsx"} disabled={!!busy} onClick={() => run("xlsx")}>
              <FileSpreadsheet className="size-4" /> Excel
            </Button>
          </div>
          <Button variant="ghost" className="w-full" disabled={!!busy} onClick={close}>
            {celebrate ? "Listo" : "Cerrar"}
          </Button>
        </div>
      }
    >
      <div className="text-center">
        {celebrate && (
          <div className="size-[74px] rounded-full bg-primary/15 grid place-items-center mx-auto mb-4">
            <CircleCheck className="size-9 text-primary" />
          </div>
        )}
        <h2 className="text-xl font-extrabold tracking-tight">{workout.name}</h2>
        <div className="flex gap-4 justify-center mt-4 mb-1">
          <Stat value={formatDuration(workout.duration_seconds)} label="duración" />
          <div className="w-px bg-border" />
          <Stat value={fmtNum(st.sets)} label="series" primary />
          {st.volume > 0 && (
            <>
              <div className="w-px bg-border" />
              <Stat value={formatVolume(st.volume)} label="volumen" />
            </>
          )}
        </div>
        <p className="text-xs text-muted mt-4">
          El link se abre sin la app. Se comparten tus series; nunca notas ni
          peso corporal.
        </p>
        {link && (
          <button
            type="button"
            onClick={async () => {
              if (await copyToClipboard(link)) toast("Link copiado");
            }}
            className="mt-2 max-w-full truncate text-xs text-primary underline-offset-2 hover:underline"
          >
            {link}
          </button>
        )}
        {error && (
          <p role="alert" className="text-xs text-danger mt-2">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

function Stat({ value, label, primary }: { value: string; label: string; primary?: boolean }) {
  return (
    <div>
      <p className={primary ? "text-xl font-extrabold text-primary" : "text-xl font-extrabold"}>
        {value}
      </p>
      <p className="text-xs text-muted mt-0.5">{label}</p>
    </div>
  );
}
