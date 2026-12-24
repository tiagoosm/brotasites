import { createRandom, type Personality, personalities } from "@brotasites/catalog";
import { type EngineInput, seedFor } from "./input.js";
import { redoPersonalities } from "./redo.js";
import { startingTrios } from "./starting-points.js";

// Which personality each direction starts from. The feelings use the personalities' words, so
// a client who chose "elegante" gets an elegant first direction. E62: what the feelings leave
// open comes from one of the trade's trios, drawn from the round's seed, so the 3 directions
// always start from 3 different personalities.

export function directionPersonalities(
  input: EngineInput,
): [Personality, Personality, Personality] {
  const trio = createRandom(`${seedFor(input)}|trio`).pick(startingTrios(input));
  const base = [...new Set([...input.feelings, ...trio, ...personalities])].slice(0, 3) as [
    Personality,
    Personality,
    Personality,
  ];
  // E41: a redo rotates (at least 2 new against the round before) and follows the chips.
  const reasons = input.feedback?.reasons ?? [];
  if ((input.previous?.length ?? 0) === 0 && reasons.length === 0) return base;
  return redoPersonalities(base, input.round, reasons, input.previous ?? []);
}
