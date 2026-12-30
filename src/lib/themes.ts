// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Temas de la app. Los colores de cada uno viven en globals.css (tokens
 * `--color-*` por `data-theme`) y los de gráficos en chart-theme.ts; acá sólo
 * la lista, para el selector y para el script que lo aplica antes del paint.
 *
 * "girly" es la clave histórica de Floral: se guarda en localStorage, así que
 * no se renombra.
 */
export type Theme =
  | "classic"
  | "acero"
  | "amatista"
  | "girly"
  | "marino"
  | "lavanda";

export interface ThemeInfo {
  key: Theme;
  label: string;
  dark: boolean;
  /** Muestra del selector: fondo, principal y acento. */
  swatch: { bg: string; primary: string; accent: string };
}

/**
 * Orden del selector: oscuros y claros, y en cada grupo uno más sobrio y uno
 * más femenino. Para sumar uno: acá, en globals.css (normal y daltónico) y
 * en chart-theme.ts.
 */
export const THEMES: ThemeInfo[] = [
  { key: "classic", label: "Clásico", dark: true, swatch: { bg: "#09090a", primary: "#cda548", accent: "#e8c468" } },
  { key: "acero", label: "Acero", dark: true, swatch: { bg: "#0a0d12", primary: "#5aa9e6", accent: "#9cc9ee" } },
  { key: "amatista", label: "Amatista", dark: true, swatch: { bg: "#110a12", primary: "#e58fc2", accent: "#f3b6d6" } },
  { key: "marino", label: "Marino", dark: false, swatch: { bg: "#eaeef2", primary: "#1f4e79", accent: "#c7772d" } },
  { key: "girly", label: "Floral", dark: false, swatch: { bg: "#f6ebe1", primary: "#86395a", accent: "#d98c6a" } },
  { key: "lavanda", label: "Lavanda", dark: false, swatch: { bg: "#efeaf6", primary: "#6a3fa0", accent: "#d989b0" } },
];

export const THEME_KEYS = THEMES.map((t) => t.key);

export function isTheme(v: unknown): v is Theme {
  return typeof v === "string" && (THEME_KEYS as string[]).includes(v);
}

/** Color de la barra del sistema (PWA): el fondo del tema. */
export function metaColorOf(theme: Theme): string {
  return THEMES.find((t) => t.key === theme)?.swatch.bg ?? "#09090a";
}
