// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { useColorblind } from "@/hooks/useColorblind";
import { useTheme, type Theme } from "@/hooks/useTheme";

/**
 * Paleta para gráficos recharts. recharts necesita strings de color literales
 * (var() no resuelve en atributos SVG), así que en vez de leer los tokens CSS
 * elegimos la paleta según el tema activo.
 */
export interface ChartColors {
  axis: string;
  primary: string;
  accent: string;
  /** Neutral apagado (ej. lado "Aislamiento" del balance de patrones). */
  neutral: string;
  /** 7 colores distinguibles (≥3:1 vs surface) para donas/categorías. */
  categorical: string[];
  /** Color de la porción "Otros". */
  other: string;
  /** Colores por serie para líneas múltiples. */
  series: string[];
  /** Estilo del tooltip (contentStyle de recharts). */
  tip: {
    background: string;
    border: string;
    borderRadius: number;
    color: string;
    fontSize: number;
  };
  /** Color del label del tooltip (labelStyle). */
  tipLabel: string;
}

export const CLASSIC_CAT = [
  "#cda548",
  "#7bb0d1",
  "#6fc29b",
  "#d19a6f",
  "#b08fd1",
  "#e07a8c",
  "#9c9a92",
];
// Oliva en vez del ocre #a8681f: con visión normal el ocre y el terracota
// #c4693f se parecían (ΔE 16.6); con oliva el par más parecido sube a 34.
export const GIRLY_CAT = [
  "#86395a",
  "#c4693f",
  "#2a7048",
  "#3d7fa8",
  "#8a6bb0",
  "#7a6a12",
  "#8c7a78",
];
/** Okabe-Ito-like, sin verde (modo daltónico). Todas ≥3:1 vs su surface. */
export const CLASSIC_CAT_CB = [
  "#cda548",
  "#56b4e9",
  "#d55e00",
  "#cc79a7",
  "#b08fd1",
  "#f0e442",
  "#9c9a92",
];
/**
 * Floral daltónico. Elegida simulando protan/deutan/tritan: la anterior tenía
 * pares que en daltonismo eran casi el mismo color (azul~violeta ΔE 4.5,
 * vermellón~mostaza ΔE 6). Ésta separa por luminosidad además de tono (gris
 * oscuro y marrón): el par más parecido en cualquier simulación queda en 12.8.
 */
export const GIRLY_CAT_CB = [
  "#86395a",
  "#0072b2",
  "#c24f00",
  "#3a3a3a",
  "#d17a00",
  "#5c3a1e",
  "#8c7a78",
];

const classic: ChartColors = {
  axis: "#9c9a92",
  primary: "#cda548",
  accent: "#e8c468",
  neutral: "#6b6860",
  categorical: CLASSIC_CAT,
  other: "#9c9a92",
  series: ["#cda548", "#7bb0d1", "#8fbf7b", "#d19a6f"],
  tip: {
    background: "#1c1c1a",
    border: "1px solid #2e2c27",
    borderRadius: 8,
    color: "#f2f1ed",
    fontSize: 12,
  },
  tipLabel: "#9c9a92",
};

const girly: ChartColors = {
  axis: "#7d5562",
  primary: "#86395a",
  accent: "#d98c6a",
  neutral: "#917974",
  categorical: GIRLY_CAT,
  other: "#8c7a78",
  // Familias distintas (malva / azul / verde / naranja): con dos rosados
  // contiguos la barra empuje/tirón no se distinguía. Todos ≥3:1 vs surface.
  series: ["#86395a", "#3d7fa8", "#2a7048", "#c4693f"],
  tip: {
    background: "#fdf6f0",
    border: "1px solid #e6c9c6",
    borderRadius: 8,
    color: "#4a2b39",
    fontSize: 12,
  },
  tipLabel: "#7d5562",
};

/** Tooltip con los colores de superficie/borde/texto del tema. */
function tip(background: string, border: string, color: string) {
  return { background, border: `1px solid ${border}`, borderRadius: 8, color, fontSize: 12 };
}

/*
 * Temas nuevos. Categóricas elegidas por búsqueda exhaustiva sobre un pool de
 * colores: maximizan el ΔE76 mínimo entre pares (normal ≥26, daltónico ≥16
 * simulando protan/deutan/tritan, Machado 2009) con todos ≥3:1 vs surface.
 * Referencia: Clásico da 24.4 normal y 8.9 daltónico.
 */
const acero: ChartColors = {
  axis: "#8fa0b3",
  primary: "#5aa9e6",
  accent: "#9cc9ee",
  neutral: "#5d6b7a",
  categorical: ["#5aa9e6", "#009e73", "#5eead4", "#8b5cf6", "#a3e635", "#b08fd1", "#8fa0b3"],
  other: "#8fa0b3",
  series: ["#5aa9e6", "#009e73", "#5eead4", "#8b5cf6"],
  tip: tip("#1a222d", "#2a3542", "#e8eef5"),
  tipLabel: "#8fa0b3",
};
const amatista: ChartColors = {
  axis: "#b097aa",
  primary: "#e58fc2",
  accent: "#f3b6d6",
  neutral: "#76606f",
  categorical: ["#e58fc2", "#009e73", "#38bdf8", "#5eead4", "#8b5cf6", "#a3e635", "#b097aa"],
  other: "#b097aa",
  series: ["#e58fc2", "#009e73", "#38bdf8", "#5eead4"],
  tip: tip("#241823", "#3a2838", "#f6eef4"),
  tipLabel: "#b097aa",
};
const marino: ChartColors = {
  axis: "#4f5f71",
  primary: "#1f4e79",
  accent: "#c7772d",
  neutral: "#7a8796",
  categorical: ["#1f4e79", "#00695c", "#4d7c0f", "#5c3a1e", "#6a3fa0", "#7a6a12", "#6f7883"],
  other: "#6f7883",
  series: ["#1f4e79", "#00695c", "#4d7c0f", "#5c3a1e"],
  tip: tip("#f7f9fb", "#c9d3de", "#16212e"),
  tipLabel: "#4f5f71",
};
const lavanda: ChartColors = {
  axis: "#655679",
  primary: "#6a3fa0",
  accent: "#d989b0",
  neutral: "#877c99",
  categorical: ["#6a3fa0", "#2a7048", "#7a6a12", "#7c2d12", "#9a3d6c", "#d17a00", "#757580"],
  other: "#757580",
  series: ["#6a3fa0", "#2a7048", "#7a6a12", "#7c2d12"],
  tip: tip("#faf7fd", "#d6cae6", "#2e2240"),
  tipLabel: "#655679",
};

/** Paleta normal y la daltónica (categóricas + series) por tema. */
const PALETTES: Record<Theme, { base: ChartColors; cb: { categorical: string[]; series: string[] } }> = {
  classic: {
    base: classic,
    cb: { categorical: CLASSIC_CAT_CB, series: ["#cda548", "#56b4e9", "#cc79a7", "#d55e00"] },
  },
  girly: {
    base: girly,
    // Floral: marrón en vez del rosa #b3367a, que con el malva de la serie 1
    // se confundía incluso con visión normal (ΔE 10.6 en deuteranopía).
    cb: { categorical: GIRLY_CAT_CB, series: ["#86395a", "#c24f00", "#0072b2", "#5c3a1e"] },
  },
  acero: {
    base: acero,
    cb: {
      categorical: ["#5aa9e6", "#8b5cf6", "#a3e635", "#d19a6f", "#d55e00", "#e8e8e8", "#8fa0b3"],
      series: ["#5aa9e6", "#8b5cf6", "#a3e635", "#d19a6f"],
    },
  },
  amatista: {
    base: amatista,
    // Gris en "Otros": el malva del tema se pegaba al rosa principal en daltonismo.
    cb: {
      categorical: ["#e58fc2", "#60a5fa", "#e8e8e8", "#ef4444", "#facc15", "#fb923c", "#7c7c84"],
      series: ["#e58fc2", "#60a5fa", "#e8e8e8", "#ef4444"],
    },
  },
  marino: {
    base: marino,
    cb: {
      categorical: ["#1f4e79", "#0072b2", "#3a3a3a", "#5c3a1e", "#c24f00", "#c4693f", "#6f7883"],
      series: ["#1f4e79", "#c24f00", "#0072b2", "#5c3a1e"],
    },
  },
  lavanda: {
    base: lavanda,
    cb: {
      categorical: ["#6a3fa0", "#3a3a3a", "#3d7fa8", "#5c3a1e", "#c24f00", "#c4693f", "#757580"],
      series: ["#6a3fa0", "#c24f00", "#3d7fa8", "#5c3a1e"],
    },
  },
};

/** Devuelve la paleta de gráficos del tema activo. */
export function useChartColors(): ChartColors {
  const { theme } = useTheme();
  const { colorblind } = useColorblind();
  const p = PALETTES[theme] ?? PALETTES.classic;
  return colorblind ? { ...p.base, ...p.cb } : p.base;
}
