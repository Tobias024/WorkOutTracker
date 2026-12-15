// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { Dumbbell } from "lucide-react";
import { useState } from "react";
import { clsx } from "@/lib/clsx";

const RAW_PREFIX =
  "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/";

/** Las del catálogo pasan por `/ex-img` (ver app/ex-img/[...path]/route.ts). */
function proxied(src: string): string {
  return src.startsWith(RAW_PREFIX) ? `/ex-img/${src.slice(RAW_PREFIX.length)}` : src;
}

/**
 * Imagen de ejercicio con fallback. Se usa <img> nativo porque las imágenes
 * vienen del dataset free-exercise-db (no se optimizan con next/image).
 */
export function ExerciseImage({
  src,
  alt,
  className,
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [error, setError] = useState(false);

  if (!src || error) {
    return (
      <div
        className={clsx(
          "grid place-items-center bg-surface-2 text-muted",
          className,
        )}
      >
        <Dumbbell className="size-6" />
      </div>
    );
  }

  return (
    // Fondo de placeholder, no blanco: la foto (JPEG opaco) lo tapa al cargar,
    // y mientras tanto un recuadro blanco parecía una imagen rota.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={proxied(src)}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setError(true)}
      className={clsx("object-cover bg-surface-2", className)}
    />
  );
}
