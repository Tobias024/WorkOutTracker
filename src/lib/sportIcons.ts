// SPDX-License-Identifier: AGPL-3.0-only
import { createLucideIcon } from "lucide-react";

/**
 * Íconos de deportes de pelota que lucide no trae. Mismo formato que los de
 * lucide (grilla 24×24, trazo, sin relleno) para que se vean iguales.
 */

/** Pelota de fútbol: pentágono central con costuras hacia el borde. */
export const SoccerBall = createLucideIcon("soccer-ball", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "ball" }],
  ["path", { d: "M12 8l3.8 2.76-1.45 4.48h-4.7L8.2 10.76z", key: "pent" }],
  ["path", { d: "M12 8V2", key: "s1" }],
  ["path", { d: "m15.8 10.76 5.7-1.86", key: "s2" }],
  ["path", { d: "m14.35 15.24 3.53 4.85", key: "s3" }],
  ["path", { d: "m9.65 15.24-3.53 4.85", key: "s4" }],
  ["path", { d: "M8.2 10.76 2.5 8.9", key: "s5" }],
]);

/** Pelota de básquet: cruz central y dos gajos curvos. */
export const Basketball = createLucideIcon("basketball", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "ball" }],
  ["path", { d: "M12 2v20", key: "v" }],
  ["path", { d: "M2 12h20", key: "h" }],
  ["path", { d: "M4.93 4.93c3.9 3.9 3.9 10.24 0 14.14", key: "l" }],
  ["path", { d: "M19.07 4.93c-3.9 3.9-3.9 10.24 0 14.14", key: "r" }],
]);

/** Raqueta con pelota: sirve para pádel y tenis. */
export const Racket = createLucideIcon("racket", [
  ["ellipse", { cx: "15", cy: "9", rx: "5.5", ry: "7", transform: "rotate(45 15 9)", key: "head" }],
  ["path", { d: "M13 3v12M17 3v12M10.5 6h9M10.5 12h9", transform: "rotate(45 15 9)", key: "strings" }],
  ["path", { d: "M10.05 13.95 4 20", key: "grip" }],
  ["circle", { cx: "5", cy: "5", r: "2", key: "ball" }],
]);
