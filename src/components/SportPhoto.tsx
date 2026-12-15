// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { useState } from "react";
import { sportOf, sportPhoto } from "@/lib/sports";
import { clsx } from "@/lib/clsx";

/** Foto del deporte; si no carga (o no hay), el ícono sobre el fondo de placeholder. */
export function SportPhoto({
  sport,
  className,
  iconClassName = "size-5",
}: {
  sport: string;
  className?: string;
  iconClassName?: string;
}) {
  const [error, setError] = useState(false);
  const s = sportOf(sport);
  if (error) {
    return (
      <span
        className={clsx(
          "grid place-items-center bg-surface-2 text-muted",
          className,
        )}
      >
        <s.Icon className={iconClassName} aria-hidden />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={sportPhoto(sport)}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setError(true)}
      className={clsx("object-cover bg-surface-2", className)}
    />
  );
}
