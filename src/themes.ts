import type { Colors, PaletteKey, Pattern } from "./patterns/types";

export interface Theme {
  id: string;
  name: string;
  palette: Record<PaletteKey, string>;
}

export const THEMES: Theme[] = [
  { id: "blackout", name: "Blackout", palette: { bg: "#000000", ink: "#ffffff", ink2: "#e4e4e4", muted: "#2e2e2e", accent: "#ffffff", accent2: "#9a9a9a" } },
  { id: "warzone", name: "Warzone", palette: { bg: "#2f4be0", ink: "#ff2fa6", ink2: "#34d6c4", muted: "#1c2bb0", accent: "#ff6a2b", accent2: "#8be9ff" } },
  { id: "whiteout", name: "Whiteout", palette: { bg: "#f6f6f4", ink: "#151515", ink2: "#4a4a4a", muted: "#d9d9d6", accent: "#151515", accent2: "#8c8c8c" } },
  { id: "hazard", name: "Hazard", palette: { bg: "#f5c400", ink: "#111111", ink2: "#2b2400", muted: "#d9ab00", accent: "#111111", accent2: "#5c4b00" } },
  { id: "redline", name: "Red Alert", palette: { bg: "#b5121b", ink: "#ffe9e6", ink2: "#ffb3aa", muted: "#8a0c13", accent: "#ffffff", accent2: "#ff7a6e" } },
  { id: "tokyo", name: "Tokyo Night", palette: { bg: "#1a1b26", ink: "#c0caf5", ink2: "#7aa2f7", muted: "#2f334d", accent: "#bb9af7", accent2: "#7dcfff" } },
  { id: "neon", name: "Neon Circuit", palette: { bg: "#04070a", ink: "#7dff5a", ink2: "#1fae3a", muted: "#0e2416", accent: "#d4ffc4", accent2: "#00e5ff" } },
  { id: "blueprint", name: "Blueprint", palette: { bg: "#0d3b66", ink: "#eef5ff", ink2: "#9cc3ff", muted: "#1f5287", accent: "#ffd166", accent2: "#ffffff" } },
  { id: "solar", name: "Solar Flare", palette: { bg: "#140600", ink: "#ff8a1f", ink2: "#c25400", muted: "#3a1600", accent: "#ffd23f", accent2: "#ff3d00" } },
  { id: "woodland", name: "Woodland", palette: { bg: "#3a4a2c", ink: "#1c1f15", ink2: "#6b5d3f", muted: "#55683c", accent: "#c7b37a", accent2: "#8a7a4f" } },
  { id: "desert", name: "Desert", palette: { bg: "#d8c7a3", ink: "#6b5236", ink2: "#a88c62", muted: "#c4ae84", accent: "#4a3a28", accent2: "#efe3c8" } },
  { id: "carrara", name: "Carrara", palette: { bg: "#f3f1ed", ink: "#56524d", ink2: "#9c968f", muted: "#dcd8d1", accent: "#b48a4a", accent2: "#7a756e" } },
  { id: "nord", name: "Nord", palette: { bg: "#2e3440", ink: "#eceff4", ink2: "#88c0d0", muted: "#3b4252", accent: "#ebcb8b", accent2: "#a3be8c" } },
  { id: "gruvbox", name: "Gruvbox", palette: { bg: "#282828", ink: "#ebdbb2", ink2: "#d79921", muted: "#3c3836", accent: "#fb4934", accent2: "#b8bb26" } },
  { id: "mocha", name: "Catppuccin", palette: { bg: "#1e1e2e", ink: "#cdd6f4", ink2: "#89b4fa", muted: "#313244", accent: "#f5c2e7", accent2: "#a6e3a1" } },
  { id: "dracula", name: "Dracula", palette: { bg: "#282a36", ink: "#f8f8f2", ink2: "#bd93f9", muted: "#383a4a", accent: "#ff79c6", accent2: "#50fa7b" } },
  { id: "candy", name: "Cotton Candy", palette: { bg: "#ffd6ec", ink: "#5b3df5", ink2: "#9b8bff", muted: "#ffc0e1", accent: "#ff4fa3", accent2: "#7fe3ff" } },
];

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

/** Resolves every role of a pattern: theme palette first, then per-element overrides. */
export function resolveColors(pattern: Pattern, theme: Theme, overrides: Colors = {}): Colors {
  const out: Colors = {};
  for (const role of pattern.roles) out[role.key] = overrides[role.key] ?? theme.palette[role.from];
  return out;
}
