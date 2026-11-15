/** What is painted behind the glass: a preset gradient (own light and dark colours) or an uploaded image. */
export type BackgroundSetting =
  | { type: "preset"; id: string }
  | { type: "image"; url: string; path: string };

interface Preset {
  id: string;
  /** [top-left, bottom-right] corner colours, per colour scheme */
  light: [string, string];
  dark: [string, string];
}

export const BACKGROUND_PRESETS: Preset[] = [
  { id: "aurora", light: ["oklch(0.82 0.15 320)", "oklch(0.8 0.13 235)"], dark: ["oklch(0.42 0.17 320)", "oklch(0.4 0.14 250)"] },
  { id: "sunset", light: ["oklch(0.85 0.14 60)", "oklch(0.8 0.15 10)"], dark: ["oklch(0.45 0.14 50)", "oklch(0.4 0.16 15)"] },
  { id: "ocean", light: ["oklch(0.84 0.1 200)", "oklch(0.78 0.12 255)"], dark: ["oklch(0.4 0.1 210)", "oklch(0.36 0.13 260)"] },
  { id: "forest", light: ["oklch(0.87 0.13 140)", "oklch(0.82 0.1 190)"], dark: ["oklch(0.4 0.12 150)", "oklch(0.36 0.09 195)"] },
  { id: "lavender", light: ["oklch(0.83 0.12 290)", "oklch(0.82 0.11 340)"], dark: ["oklch(0.4 0.15 290)", "oklch(0.4 0.14 340)"] },
  { id: "mono", light: ["oklch(0.9 0 0)", "oklch(0.85 0 0)"], dark: ["oklch(0.3 0 0)", "oklch(0.24 0 0)"] },
];

export const DEFAULT_BACKGROUND: BackgroundSetting = { type: "preset", id: "aurora" };

export function isBackgroundSetting(v: unknown): v is BackgroundSetting {
  if (!v || typeof v !== "object") return false;
  const b = v as Record<string, unknown>;
  if (b.type === "preset") return typeof b.id === "string";
  if (b.type === "image") return typeof b.url === "string" && typeof b.path === "string";
  return false;
}

/** CSS `background-image` value for the setting in the given colour scheme. */
export function backgroundCss(bg: BackgroundSetting, dark: boolean): string {
  if (bg.type === "image") {
    // a veil keeps text readable over any picture
    const veil = dark ? "rgba(0,0,0,0.5)" : "rgba(255,255,255,0.35)";
    return `linear-gradient(${veil}, ${veil}), url("${encodeURI(bg.url)}")`;
  }
  const preset = BACKGROUND_PRESETS.find((p) => p.id === bg.id) ?? BACKGROUND_PRESETS[0];
  const [a, b] = dark ? preset.dark : preset.light;
  const alpha = dark ? "80%" : "85%";
  return [
    `radial-gradient(85rem 70rem at 0% 0%, color-mix(in oklch, ${a} ${alpha}, transparent), transparent 62%)`,
    `radial-gradient(85rem 70rem at 100% 100%, color-mix(in oklch, ${b} ${alpha}, transparent), transparent 62%)`,
  ].join(", ");
}
