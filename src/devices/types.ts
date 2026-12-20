export type Platform = "apple" | "android" | "other";
export type Category = "phone" | "tablet" | "laptop" | "desktop" | "monitor" | "handheld";

export interface Device {
  id: string;
  platform: Platform;
  category: Category;
  brand: string;
  name: string;
  year: number;
  /** Physical pixels; phones/tablets portrait, computers landscape. */
  w: number;
  h: number;
  /** Device pixel ratio the OS renders at. */
  scale: number;
  aliases?: string[];
  /** Resolution not confirmed (e.g. unreleased or newly announced hardware). */
  estimated?: boolean;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  phone: "Phones",
  tablet: "Tablets",
  laptop: "Laptops",
  desktop: "Desktops & displays",
  monitor: "Monitors",
  handheld: "Handhelds",
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type Row = [name: string, year: number, w: number, h: number, scale?: number, extra?: Partial<Device>];

/** Compact table helper so device lists stay readable. */
export function rows(platform: Platform, category: Category, brand: string, list: Row[], defaultScale: (w: number) => number): Device[] {
  return list.map(([name, year, w, h, scale, extra]) => ({
    id: slug(`${brand}-${name}`),
    platform,
    category,
    brand,
    name,
    year,
    w,
    h,
    scale: scale ?? defaultScale(w),
    ...extra,
  }));
}

/** Android reports ~411dp wide for most phones; derive a typical DPR from the pixel width. */
export const androidScale = (w: number) => Math.round((w / 411) * 8) / 8;
