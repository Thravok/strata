import { rows, type Device } from "./types";

const one = () => 1;

export const OTHER: Device[] = [
  ...rows("other", "monitor", "Monitor", [
    ["1080p (Full HD)", 2010, 1920, 1080, 1, { aliases: ["fhd"] }],
    ["1440p (QHD)", 2014, 2560, 1440, 1, { aliases: ["qhd", "2k"] }],
    ["4K UHD at 150%", 2016, 3840, 2160, 1.5, { aliases: ["uhd"] }],
    ["4K UHD at 200%", 2016, 3840, 2160, 2, { aliases: ["uhd"] }],
    ["5K", 2018, 5120, 2880, 2],
    ["6K", 2023, 6144, 3456, 2],
    ["8K", 2020, 7680, 4320, 2],
    ["Ultrawide 3440×1440", 2016, 3440, 1440, 1],
    ["Ultrawide 3840×1600", 2018, 3840, 1600, 1],
    ["5K2K ultrawide", 2021, 5120, 2160, 1.25],
    ["Super ultrawide 5120×1440", 2019, 5120, 1440, 1],
  ], one),
  ...rows("other", "laptop", "Windows & Linux", [
    ['Surface Laptop 13.8"', 2024, 2304, 1536, 1.5],
    ['Surface Laptop 15"', 2024, 2496, 1664, 1.5],
    ["Surface Pro (11th ed.)", 2024, 2880, 1920, 2],
    ['Dell XPS 13 (FHD+)', 2024, 1920, 1200, 1.25],
    ['Dell XPS 14 (3.2K)', 2024, 3200, 2000, 2],
    ['Framework Laptop 13 (2.8K)', 2024, 2880, 1920, 2],
    ['Framework Laptop 13', 2021, 2256, 1504, 1.5],
    ['Framework Laptop 16', 2024, 2560, 1600, 1.5],
    ['ThinkPad X1 Carbon (2.8K)', 2024, 2880, 1800, 2],
    ['Laptop 1920×1080', 2015, 1920, 1080, 1.25],
  ], one),
  ...rows("other", "handheld", "Handheld", [
    ["Steam Deck OLED", 2023, 1280, 800, 1],
    ["ROG Ally X", 2024, 1920, 1080, 1.25],
    ["Legion Go", 2023, 2560, 1600, 1.5],
    ["Nintendo Switch 2", 2025, 1920, 1080, 1],
  ], one),
];
