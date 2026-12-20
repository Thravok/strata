import { rows, type Device } from "./types";

const est = { estimated: true };

const iphones = rows("apple", "phone", "Apple", [
  ["iPhone 18 Pro Max", 2026, 1320, 2868, 3, est],
  ["iPhone 18 Pro", 2026, 1206, 2622, 3, est],
  ["iPhone Air", 2025, 1260, 2736, 3],
  ["iPhone 17 Pro Max", 2025, 1320, 2868, 3],
  ["iPhone 17 Pro", 2025, 1206, 2622, 3],
  ["iPhone 17", 2025, 1206, 2622, 3],
  ["iPhone 17e", 2026, 1170, 2532, 3, est],
  ["iPhone 16e", 2025, 1170, 2532, 3],
  ["iPhone 16 Pro Max", 2024, 1320, 2868, 3],
  ["iPhone 16 Pro", 2024, 1206, 2622, 3],
  ["iPhone 16 Plus", 2024, 1290, 2796, 3],
  ["iPhone 16", 2024, 1179, 2556, 3],
  ["iPhone 15 Pro Max", 2023, 1290, 2796, 3],
  ["iPhone 15 Pro", 2023, 1179, 2556, 3],
  ["iPhone 15 Plus", 2023, 1290, 2796, 3],
  ["iPhone 15", 2023, 1179, 2556, 3],
  ["iPhone 14 Pro Max", 2022, 1290, 2796, 3],
  ["iPhone 14 Pro", 2022, 1179, 2556, 3],
  ["iPhone 14 Plus", 2022, 1284, 2778, 3],
  ["iPhone 14", 2022, 1170, 2532, 3],
  ["iPhone 13 Pro Max", 2021, 1284, 2778, 3],
  ["iPhone 13 Pro", 2021, 1170, 2532, 3],
  ["iPhone 13", 2021, 1170, 2532, 3],
  ["iPhone 13 mini", 2021, 1080, 2340, 3],
  ["iPhone 12 Pro Max", 2020, 1284, 2778, 3],
  ["iPhone 12 Pro", 2020, 1170, 2532, 3],
  ["iPhone 12", 2020, 1170, 2532, 3],
  ["iPhone 12 mini", 2020, 1080, 2340, 3],
  ["iPhone 11 Pro Max", 2019, 1242, 2688, 3],
  ["iPhone 11 Pro", 2019, 1125, 2436, 3],
  ["iPhone 11", 2019, 828, 1792, 2],
  ["iPhone SE (3rd gen)", 2022, 750, 1334, 2, { aliases: ["se 2", "se 3", "iphone se 2022"] }],
], () => 3);

const ipads = rows("apple", "tablet", "Apple", [
  ['iPad Pro 13" (M5)', 2025, 2064, 2752, 2],
  ['iPad Pro 11" (M5)', 2025, 1668, 2420, 2],
  ['iPad Pro 13" (M4)', 2024, 2064, 2752, 2],
  ['iPad Pro 11" (M4)', 2024, 1668, 2420, 2],
  ['iPad Pro 12.9" (3rd–6th gen)', 2018, 2048, 2732, 2],
  ['iPad Pro 11" (1st–4th gen)', 2018, 1668, 2388, 2],
  ['iPad Air 13" (M2–M4)', 2024, 2048, 2732, 2],
  ['iPad Air 11" (M2–M4)', 2024, 1640, 2360, 2],
  ["iPad Air (4th/5th gen)", 2020, 1640, 2360, 2],
  ["iPad mini (A17 Pro)", 2024, 1488, 2266, 2],
  ["iPad mini (6th gen)", 2021, 1488, 2266, 2],
  ["iPad (A16)", 2025, 1640, 2360, 2, { aliases: ["ipad 11th gen"] }],
  ["iPad (10th gen)", 2022, 1640, 2360, 2],
  ["iPad (9th gen)", 2021, 1620, 2160, 2],
], () => 2);

const macs = rows("apple", "laptop", "Apple", [
  ['MacBook Pro 16" (M1 Pro – M5)', 2021, 3456, 2234, 2, { aliases: ["mbp 16"] }],
  ['MacBook Pro 14" (M1 Pro – M5)', 2021, 3024, 1964, 2, { aliases: ["mbp 14"] }],
  ['MacBook Air 15" (M2 – M4)', 2023, 2880, 1864, 2, { aliases: ["mba 15"] }],
  ['MacBook Air 13" (M2 – M4)', 2022, 2560, 1664, 2, { aliases: ["mba 13"] }],
  ['MacBook Air 13" (M1)', 2020, 2560, 1600, 2],
  ['MacBook Pro 13" (M1/M2)', 2020, 2560, 1600, 2],
  ['MacBook Pro 16" (Intel)', 2019, 3072, 1920, 2],
], () => 2);

const desktops = rows("apple", "desktop", "Apple", [
  ['iMac 24" (4.5K)', 2021, 4480, 2520, 2],
  ["Studio Display (5K)", 2022, 5120, 2880, 2, { aliases: ["mac studio", "mac mini"] }],
  ["Pro Display XDR (6K)", 2019, 6016, 3384, 2, { aliases: ["xdr"] }],
  ['iMac 27" (5K)', 2014, 5120, 2880, 2],
], () => 2);

export const APPLE: Device[] = [...iphones, ...ipads, ...macs, ...desktops];
