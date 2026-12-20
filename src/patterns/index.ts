import { camo } from "./camo";
import { carbon } from "./carbon";
import { circuit } from "./circuit";
import { damascamo } from "./damascamo";
import { damascus } from "./damascus";
import { glitch } from "./glitch";
import { marble } from "./marble";
import { matrix } from "./matrix";
import { swarm } from "./swarm";
import { topo } from "./topo";
import type { Params, Pattern } from "./types";

export const PATTERNS: Pattern[] = [topo, circuit, swarm, matrix, camo, glitch, carbon, marble, damascus, damascamo];

export function getPattern(id: string): Pattern {
  return PATTERNS.find((p) => p.id === id) ?? topo;
}

export function defaultParams(p: Pattern): Params {
  return Object.fromEntries(p.params.map((d) => [d.key, d.default]));
}
