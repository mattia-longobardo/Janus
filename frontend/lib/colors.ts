import { vars } from "@/lib/vars";

/** The palette (styles/tokens.css, light values): the key used by data-g, the colour saved in Janus. */
export const PALETTE = [
  { key: "server", hex: "#3F6FD8" },
  { key: "media", hex: "#7F55D6" },
  { key: "iot", hex: "#B8468F" },
  { key: "famiglia", hex: "#2F8A9E" },
  { key: "ospiti", hex: "#9A7240" },
  { key: "lavoro", hex: "#5F7189" },
  { key: "c7", hex: "#6E7A1E" },
  { key: "c8", hex: "#A6552F" },
] as const;

export type PaletteKey = (typeof PALETTE)[number]["key"];

/** Colours saved before the palette existed count as the nearest token up to this Oklab distance (about "same hue"). */
const NEAR = 0.13;
const HEX = /^#[0-9a-f]{6}$/i;

function oklab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** The palette key of a saved colour, or null when it is a custom one. Lightness counts half: dark-theme tones of a hue still match. */
export function paletteKey(hex: string | null | undefined): PaletteKey | null {
  if (!hex || !HEX.test(hex)) return null;
  const [l, a, b] = oklab(hex);
  let best: PaletteKey | null = null;
  let min = NEAR;
  for (const entry of PALETTE) {
    const [l2, a2, b2] = oklab(entry.hex);
    const d = Math.hypot((l - l2) / 2, a - a2, b - b2);
    if (d < min) [best, min] = [entry.key, d];
  }
  return best;
}

/** Spread on an element to give it (and its children) the group colour as --gc. */
export function colorProps(hex: string | null | undefined): { "data-g": string; ref?: ReturnType<typeof vars>["ref"] } {
  const key = paletteKey(hex);
  if (key) return { "data-g": key };
  return hex && HEX.test(hex) ? { "data-g": "custom", ...vars({ "--gc": hex }) } : { "data-g": "infra" };
}
